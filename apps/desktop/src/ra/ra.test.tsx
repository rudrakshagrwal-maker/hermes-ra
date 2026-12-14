// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RosterRow } from '@/plugins/hermes-bots/types'

import { Projects } from './pages'
import { brandForBot } from './roster'

const bot = (name: string, title?: string): RosterRow =>
  ({ name, title }) as unknown as RosterRow

afterEach(cleanup)

describe('ra roster and Projects page', () => {
  it('maps Claudia and SAFURE bots to safure, EcoValley to ecovalley, A2Z to a2z, and others to ea', () => {
    expect(brandForBot(bot('claudia', 'Claudia'))).toBe('safure')
    expect(brandForBot(bot('tess', 'Tess'))).toBe('safure')
    expect(brandForBot(bot('eva', 'EcoValley Ops'))).toBe('ecovalley')
    expect(brandForBot(bot('a2z-sales', 'A2Z Desk'))).toBe('a2z')
    expect(brandForBot(bot('default', 'Hermes EA'))).toBe('ea')
  })

  it('renders one card per company and opens the chosen company space', () => {
    const open = vi.fn()
    render(<Projects bots={[bot('claudia', 'Claudia'), bot('tess', 'Tess')]} open={open} />)

    expect(screen.getByText('Claudia, Tess')).toBeTruthy()
    expect(screen.getAllByText('No agents yet')).toHaveLength(2)

    fireEvent.click(screen.getByRole('button', { name: /SAFURE/ }))
    expect(open).toHaveBeenCalledWith('safure')
  })
})
