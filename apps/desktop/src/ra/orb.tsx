import { lazy, Suspense, useState } from 'react'

import safure from './assets/safure.svg'
import ecovalley from './assets/ecovalley.png'
import a2z from './assets/a2z.webp'

export type Brand = 'ea' | 'safure' | 'ecovalley' | 'a2z'

const logo = { a2z, ecovalley, safure, ea: undefined }
const OrbAnimation = lazy(() => import('./orb-animation').then(module => ({ default: module.OrbAnimation })))

export function Orb({ brand, working = false }: { brand: Brand; working?: boolean }) {
  const [hover, setHover] = useState(false)

  return (
    <span
      className="ra-orb"
      data-brand={brand}
      aria-hidden="true"
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      {(working || hover) && (
        <Suspense fallback={null}>
          <OrbAnimation brand={brand} />
        </Suspense>
      )}
      {logo[brand] ? <img src={logo[brand]} alt="" /> : <b>H</b>}
    </span>
  )
}
