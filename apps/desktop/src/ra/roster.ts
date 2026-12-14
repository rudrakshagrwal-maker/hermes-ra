import { displayName } from '@/plugins/hermes-bots/labels'
import type { RosterRow } from '@/plugins/hermes-bots/types'

import type { Brand } from './orb'

export type CompanyBrand = Exclude<Brand, 'ea'>

export function brandForBot(bot: RosterRow): Brand {
  const name = `${bot.name} ${displayName(bot)}`.toLowerCase()
  if (/safure|piper|tess|claudia/.test(name)) return 'safure'
  if (/eco[ -]?valley/.test(name)) return 'ecovalley'
  if (/a2z/.test(name)) return 'a2z'
  return 'ea'
}

export function visibleBots(bots: RosterRow[]) {
  return bots
    .filter(bot => bot.ui_meta?.['hermes-bots']?.hidden !== true)
    .sort(
      (a, b) =>
        Number(b.ui_meta?.['hermes-bots']?.pinned === true) - Number(a.ui_meta?.['hermes-bots']?.pinned === true)
    )
}
