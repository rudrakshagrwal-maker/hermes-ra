import { useEffect, useState } from 'react'

const paintings = Object.entries(
  import.meta.glob<string>('./assets/*.jpg', { eager: true, import: 'default', query: '?url' })
).sort(([a], [b]) => a.localeCompare(b))

const hour = () => Math.floor(Date.now() / 3_600_000)
const appearanceKey = 'hermes-ra.appearance'

export function usePaintedAppearance() {
  const [painted, setPainted] = useState(() => localStorage.getItem(appearanceKey) === 'painted')
  function change(value: boolean) {
    localStorage.setItem(appearanceKey, value ? 'painted' : 'black')
    setPainted(value)
  }
  return { painted, change }
}

export function Painting() {
  const [current, setCurrent] = useState(hour)
  useEffect(() => {
    const timer = window.setTimeout(() => setCurrent(hour()), 3_600_000 - (Date.now() % 3_600_000))
    return () => window.clearTimeout(timer)
  }, [current])

  return (
    <div className="ra-painting" aria-hidden="true">
      <img src={paintings[(current - 1) % paintings.length][1]} alt="" />
      <img key={current} src={paintings[current % paintings.length][1]} alt="" />
    </div>
  )
}
