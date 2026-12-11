import { useEffect, useRef, useState } from 'react'

import fragment from './orb.frag?raw'
import vertex from './orb.vert?raw'
import safure from './assets/safure.svg'
import ecovalley from './assets/ecovalley.png'
import a2z from './assets/a2z.webp'

export type Brand = 'ea' | 'safure' | 'ecovalley' | 'a2z'

const logo = { a2z, ecovalley, safure, ea: undefined }
const palettes = {
  ea: [0x4d708b, 0x6fd4e5, 0xb7e5f5, 0x152638, 0xf1fbff],
  safure: [0x0874df, 0x06beef, 0x80edff, 0x061135, 0xc8fbff],
  ecovalley: [0x089565, 0x11c2a0, 0xb3f880, 0x06352e, 0xe2ffd0],
  a2z: [0x116aca, 0x70dafe, 0x519bef, 0x091b4a, 0xd2f2ff]
}

interface Target {
  canvas: HTMLCanvasElement
  brand: Brand
  animate: boolean
}

const targets = new Set<Target>()
const size = 80
let renderer: ReturnType<typeof makeRenderer>
let initialized = false
let frame = 0
const dirty = new Set<Target>()

function makeRenderer() {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false })
  if (!gl) return

  const program = gl.createProgram()
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment]
  ] as const) {
    const shader = gl.createShader(kind)
    if (!shader) return
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
  gl.useProgram(program)
  gl.viewport(0, 0, size, size)
  const u = (name: string) => gl.getUniformLocation(program, name)
  const time = u('uTime')
  const awake = u('uAwake')
  const energy = u('uEnergy')
  const colors = ['uColor1', 'uColor2', 'uColor3', 'uColorDeep', 'uColorCore'].map(u)
  gl.uniform2f(u('uResolution'), size, size)
  gl.uniform1f(u('uSwirl'), 0.65)
  gl.uniform1f(u('uOrbit'), 0.35)
  gl.uniform1f(u('uPulse'), 0.18)

  return (target: Target, ms: number) => {
    if (!target.canvas.getClientRects().length) return
    gl.uniform1f(time, target.animate ? ms / 1000 : 0)
    gl.uniform1f(awake, target.animate ? 0.84 : 0.43)
    gl.uniform1f(energy, target.animate ? 0.74 : 0.36)
    palettes[target.brand].forEach((rgb, i) =>
      gl.uniform3f(colors[i], (rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255)
    )
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    const output = target.canvas.getContext('2d')
    output?.clearRect(0, 0, size, size)
    output?.drawImage(canvas, 0, 0)
  }
}

function scheduleDraw() {
  if (frame || document.hidden || (!dirty.size && ![...targets].some(t => t.animate))) return
  frame = window.setTimeout(() => {
    frame = 0
    if (document.hidden) return
    if (!initialized) {
      renderer = makeRenderer()
      initialized = true
    }
    if (!renderer) return
    for (const target of targets) {
      if (target.animate || dirty.has(target)) renderer(target, performance.now())
    }
    dirty.clear()
    scheduleDraw()
  }, 66)
}

function redrawVisible() {
  if (document.hidden) {
    window.clearTimeout(frame)
    frame = 0
  } else {
    for (const target of targets) dirty.add(target)
    scheduleDraw()
  }
}

export function Orb({ brand, working = false }: { brand: Brand; working?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [hover, setHover] = useState(false)

  useEffect(() => {
    const node = canvas.current
    if (!node) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const target = { canvas: node, brand, animate: false }
    const update = () => {
      target.animate = !motion.matches && (working || hover)
      dirty.add(target)
      scheduleDraw()
    }
    if (!targets.size) document.addEventListener('visibilitychange', redrawVisible)
    targets.add(target)
    motion.addEventListener('change', update)
    update()

    return () => {
      motion.removeEventListener('change', update)
      targets.delete(target)
      dirty.delete(target)
      if (!targets.size) {
        document.removeEventListener('visibilitychange', redrawVisible)
        window.clearTimeout(frame)
        frame = 0
      }
    }
  }, [brand, working, hover])

  return (
    <span
      className="ra-orb"
      data-brand={brand}
      aria-hidden="true"
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      <canvas ref={canvas} width={size} height={size} />
      {logo[brand] ? <img src={logo[brand]} alt="" /> : <b>H</b>}
    </span>
  )
}
