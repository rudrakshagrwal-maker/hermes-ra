import { useEffect, useState } from 'react'

const paintings = Object.entries(
  import.meta.glob<string>('./assets/*.jpg', { eager: true, import: 'default', query: '?url' })
).sort(([a], [b]) => a.localeCompare(b))

const hour = () => Math.floor(Date.now() / 3_600_000)

export function Painting({ selected }: { selected: string }) {
  const [current, setCurrent] = useState(hour)
  const pinned = paintings.find(([path]) => path === selected)?.[1]
  useEffect(() => {
    if (pinned) return
    const timer = window.setTimeout(() => setCurrent(hour()), 3_600_000 - (Date.now() % 3_600_000))
    return () => window.clearTimeout(timer)
  }, [current, pinned])

  return (
    <div className="ra-painting" aria-hidden="true">
      {pinned ? (
        <img src={pinned} alt="" />
      ) : (
        <>
          <img src={paintings[(current - 1) % paintings.length][1]} alt="" />
          <img key={current} src={paintings[current % paintings.length][1]} alt="" />
        </>
      )}
    </div>
  )
}

export function PaintingChoices({ selected, choose }: { selected: string; choose: (path: string) => void }) {
  return (
    <section className="ra-card ra-painting-picker">
      <h2>Window paintings</h2>
      <div>
        <button aria-pressed={!selected} onClick={() => choose('')}>
          Rotate hourly
        </button>
        {paintings.map(([path, src]) => {
          const name =
            path
              .split('/')
              .at(-1)
              ?.replace(/\.jpg$/, '') ?? ''
          return (
            <button aria-pressed={selected === path} key={path} onClick={() => choose(path)}>
              <img alt="" src={src} loading="lazy" />
              <span>{name}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
