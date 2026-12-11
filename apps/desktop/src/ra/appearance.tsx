import { useState } from 'react'

const appearanceKey = 'hermes-ra.appearance'
const paintingKey = 'hermes-ra.painting'

export function usePaintedAppearance() {
  const [painted, setPainted] = useState(() => localStorage.getItem(appearanceKey) === 'painted')
  const [selected, setSelected] = useState(() => localStorage.getItem(paintingKey) ?? '')
  function choose(path: string) {
    localStorage.setItem(paintingKey, path)
    setSelected(path)
  }
  function change(value: boolean) {
    localStorage.setItem(appearanceKey, value ? 'painted' : 'black')
    setPainted(value)
  }
  return { painted, change, selected, choose }
}
