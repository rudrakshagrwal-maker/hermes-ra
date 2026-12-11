import { useStore } from '@nanostores/react'
import { host, useValue } from '@hermes/plugin-sdk'
import { useQuery } from '@tanstack/react-query'
import { CalendarDays, ExternalLink, House, Link2, Search, Settings, Users } from 'lucide-react'
import { computed } from 'nanostores'
import { lazy, Suspense, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { startSessionDrag } from '@/app/chat/session-drag'
import { AGENTS_ROUTE, SETTINGS_ROUTE } from '@/app/routes'
import { PaneVisibleContext } from '@/components/pane-shell/pane-visibility'
import { focusedSessionTabAnchor } from '@/components/pane-shell/tree/store'
import { setPaneRouteCollapsed } from '@/components/pane-shell/tree/store-route-collapse'
import { isBrowserHostedDesktop } from '@/lib/platform'
import { $botsPaneHosted } from '@/plugins/hermes-bots/bots-pane-host'
import { $openBotChat } from '@/plugins/hermes-bots/bot-state'
import { botRosterKey, botSourceStatus, rosterQueryOptions } from '@/plugins/hermes-bots/data'
import { displayName } from '@/plugins/hermes-bots/labels'
import { openRosterBot } from '@/plugins/hermes-bots/roster-actions'
import type { RosterRow } from '@/plugins/hermes-bots/types'
import { $clarifyRequests } from '@/store/clarify'
import { $focusedAgentOwner } from '@/store/focused-agent'
import { $approvalRequests } from '@/store/prompts'
import { $sessionStates, openSessionTile, runtimeSessionOwner } from '@/store/session-states'

import { usePaintedAppearance } from './appearance'
import { Orb } from './orb'
import { AgentOverview, companyNames, CompanySpace, Connections, Home, Page, Routines } from './pages'
import { brandForBot, type CompanyBrand, visibleBots } from './roster'
import './workspace.css'

const Painting = lazy(() => import('./painting').then(module => ({ default: module.Painting })))

const PaintingChoices = lazy(() => import('./painting').then(module => ({ default: module.PaintingChoices })))

const EMPTY: RosterRow[] = []
const $workingOwners = computed($sessionStates, sessions => {
  const keys = new Set<string>()
  for (const [id, state] of Object.entries(sessions)) {
    if (!(state.busy || state.turnLive) || state.needsInput) continue
    const owner = runtimeSessionOwner(id)
    if (owner && typeof owner === 'object' && owner.profile && owner.connectionId) {
      keys.add(botRosterKey({ name: owner.profile, connectionId: owner.connectionId }))
    }
  }
  return JSON.stringify([...keys].sort())
})
const $decisions = computed(
  [$approvalRequests, $clarifyRequests],
  (approval, clarify) => Object.keys(approval).length + Object.keys(clarify).length
)

const nav = [
  { page: 'home', label: 'Home', icon: House },
  { page: 'agents', label: 'Agents', icon: Users },
  { page: 'connections', label: 'Connections', icon: Link2 },
  { page: 'routines', label: 'Routines', icon: CalendarDays },
  { page: 'settings', label: 'Settings', icon: Settings }
] as const
type View = (typeof nav)[number]['page']
const botMeta = (bot: RosterRow) => bot.ui_meta?.['hermes-bots']

export function RaWorkspace({
  children,
  navigation,
  enabled
}: {
  children: ReactNode
  navigation: ReactNode
  enabled: boolean
}) {
  const stock = import.meta.env.DEV && new URLSearchParams(window.location.search).get('ra') === 'stock'
  return enabled && !stock && (import.meta.env.DEV || !isBrowserHostedDesktop()) ? (
    <Workspace navigation={navigation}>{children}</Workspace>
  ) : (
    <>
      {navigation}
      {children}
    </>
  )
}

function Workspace({ children, navigation }: { children: ReactNode; navigation: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const connectionId = useValue(host.state.connectionId)
  const classicBots = useStore($botsPaneHosted)
  const { data, isPending, isError } = useQuery({
    ...rosterQueryOptions(connectionId),
    refetchInterval: classicBots ? 30_000 : false
  })
  const rawBots = data?.profiles ?? EMPTY
  const bots = useMemo(() => visibleBots(rawBots), [rawBots])
  const workingJSON = useStore($workingOwners)
  const working = useMemo(() => new Set<string>(JSON.parse(workingJSON)), [workingJSON])
  const focused = useStore($focusedAgentOwner)
  const decisions = useStore($decisions)
  const [screen, setScreen] = useState<{ view: View; key: string } | null>(() => ({ view: 'home', key: location.key }))
  const view = screen?.key === location.key ? screen.view : null
  const [openedWorkspace, setOpenedWorkspace] = useState(false)
  if (!view && !openedWorkspace) setOpenedWorkspace(true)
  const mountWorkspace = openedWorkspace || !view
  const show = (next: View) => setScreen({ view: next, key: location.key })
  const [agent, selectAgent] = useState('')
  const [query, setQuery] = useState('')
  const [originalNav, setOriginalNav] = useState(false)
  const { painted, change, selected: painting, choose } = usePaintedAppearance()

  useLayoutEffect(() => {
    if (originalNav || !mountWorkspace) return
    setPaneRouteCollapsed('sessions', true)
    return () => setPaneRouteCollapsed('sessions', false)
  }, [originalNav, mountWorkspace])

  const selected = bots.find(bot => botRosterKey(bot) === agent)
  const machineGroups = useMemo(() => {
    const groups = new Map<string, RosterRow[]>()
    for (const bot of bots) {
      const id = bot.connectionId || 'local'
      const members = groups.get(id) ?? []
      members.push(bot)
      groups.set(id, members)
    }
    return groups
  }, [bots])
  const sources = data?.sources ?? []
  const matches = (bot: RosterRow) =>
    `${displayName(bot, botMeta(bot))} ${bot.last_session?.preview || ''}`
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  const workingBots = bots.filter(bot => working.has(botRosterKey(bot)))
  const focusedKey = focused && botRosterKey({ connectionId: focused.connectionId ?? undefined, name: focused.profile })
  const pinned = bots.find(bot => botMeta(bot)?.pinned && /hermes ea/i.test(displayName(bot, botMeta(bot))))

  async function openBot(bot: RosterRow, intent: 'in-place' | 'tab' | 'split' = 'in-place') {
    const anchor = focusedSessionTabAnchor() ?? 'workspace'
    setOpenedWorkspace(true)
    const opened = await openRosterBot(bot, {
      intent: intent === 'in-place' ? 'in-place' : 'tab',
      label: displayName(bot, botMeta(bot))
    })
    if (!opened) return
    const canonical = $openBotChat.get()
    if (intent === 'split' && canonical?.key === botRosterKey(bot) && canonical.openedSessionId) {
      openSessionTile(canonical.openedSessionId, 'right', anchor)
    }
    setScreen(null)
  }
  function openAgent(bot: RosterRow) {
    selectAgent(botRosterKey(bot))
    show('agents')
  }

  function botRow(bot: RosterRow) {
    const key = botRosterKey(bot)
    const label = displayName(bot, botMeta(bot))
    const stored = bot.canonical_session?.id
    const busy = working.has(key)
    return (
      <div className="ra-bot" data-current={focusedKey === key && !view} key={key}>
        <button
          className="ra-bot-open"
          disabled={!botSourceStatus(bot).available}
          onClick={event => void openBot(bot, event.ctrlKey || event.metaKey ? 'tab' : 'in-place')}
          onPointerDown={event => {
            if (!view && stored && event.button === 0 && !event.metaKey && !event.ctrlKey) {
              startSessionDrag(
                {
                  id: stored,
                  title: label,
                  profile: bot.name,
                  ownerRoute: bot.connectionId
                    ? { connectionId: bot.connectionId, profile: bot.name, targetProfile: bot.targetProfile }
                    : undefined
                },
                event,
                { pins: false }
              )
            }
          }}
        >
          <Orb brand={brandForBot(bot)} working={busy} />
          <span>
            <strong>
              {label}
              {busy && <i className="ra-dot" data-connected="true" />}
            </strong>
            <small>{bot.canonical_session?.preview || bot.last_session?.preview || bot.title || 'Open chat'}</small>
          </span>
        </button>
        <button
          className="ra-bot-overview"
          onClick={() => openAgent(bot)}
          title={`${label} overview`}
          aria-label={`Open ${label} overview`}
        >
          <ExternalLink size={13} />
        </button>
      </div>
    )
  }

  return (
    <div className="ra-workspace" data-painted={painted || undefined}>
      {painted && (
        <Suspense fallback={null}>
          <Painting selected={painting} />
        </Suspense>
      )}
      <aside className="ra-rail">
        <header>
          <button type="button" aria-label="Return to chat" onClick={() => setScreen(null)}>
            H
          </button>
          <strong>Hermes</strong>
        </header>
        <label className="ra-search">
          <Search size={15} />
          <input
            aria-label="Search agents and chats"
            placeholder="Search bots and chats…"
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
        </label>
        <nav aria-label="Hermes">
          {nav
            .filter(item => item.page !== 'settings')
            .map(({ page, icon: Icon, label }) => (
              <button
                key={page}
                aria-current={view === page ? 'page' : undefined}
                onClick={() => {
                  if (page === 'agents') selectAgent('')
                  show(page)
                }}
              >
                <Icon size={16} />
                {label}
                {page === 'home' && decisions > 0 && <span className="ra-count">{decisions}</span>}
              </button>
            ))}
        </nav>
        <div className="ra-tree">
          {pinned && matches(pinned) && <div className="ra-pinned">{botRow(pinned)}</div>}
          <h2>Machines</h2>
          {[...new Set([...sources.map(source => source.connectionId), ...machineGroups.keys()])].map(id => {
            const source = sources.find(item => item.connectionId === id)
            const members = machineGroups.get(id) ?? EMPTY
            const shown = members.filter(bot => bot !== pinned && matches(bot))
            if (query && !shown.length) return null
            return (
              <details key={id} open>
                <summary>
                  <i className="ra-dot" data-connected={source?.reachable === true} />
                  {source?.label ||
                    members[0]?.connectionLabel ||
                    (id === 'local' ? 'This device' : 'Hermes connection')}
                </summary>
                {shown.map(botRow)}
              </details>
            )
          })}
          {isPending && <p className="ra-muted">Loading agents…</p>}
          {isError && <p className="ra-muted">Agent roster unavailable.</p>}
          <h2>Company spaces</h2>
          {Object.entries(companyNames).map(([brand, label]) => (
            <button
              className="ra-space-link"
              key={brand}
              onClick={() => {
                selectAgent(brand)
                show('agents')
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          className="ra-settings-link"
          aria-current={view === 'settings' ? 'page' : undefined}
          onClick={() => show('settings')}
        >
          <Settings size={16} /> Settings
        </button>
      </aside>
      {originalNav && <div className="ra-native-navigation">{navigation}</div>}
      <main className="ra-stage">
        {mountWorkspace && (
          <div className="ra-native-workspace" inert={!!view} aria-hidden={!!view}>
            <PaneVisibleContext.Provider value={!view}>{children}</PaneVisibleContext.Provider>
          </div>
        )}
        {view === 'home' && <Home moving={workingBots} openBot={bot => void openBot(bot)} />}
        {view === 'agents' &&
          (selected ? (
            <AgentOverview bot={selected} open={() => void openBot(selected)} showWorkspace={() => setScreen(null)} />
          ) : Object.hasOwn(companyNames, agent) ? (
            <CompanySpace
              brand={agent as CompanyBrand}
              bots={bots.filter(bot => brandForBot(bot) === agent)}
              openBot={bot => void openBot(bot)}
              openAgent={openAgent}
            />
          ) : (
            <Page
              title="Agents"
              action={
                <button
                  onClick={() => {
                    setScreen(null)
                    navigate(AGENTS_ROUTE)
                  }}
                >
                  Manage agents
                </button>
              }
            >
              <div className="ra-content ra-roster">
                <h2>Agents</h2>
                <p className="ra-muted">Open a chat in a split or view the screen and routines.</p>
                {bots.filter(matches).map(bot => {
                  const key = botRosterKey(bot)
                  const status = botSourceStatus(bot)
                  return (
                    <article className="ra-agent-row" key={key}>
                      <div className="ra-agent-row-title">
                        <Orb brand={brandForBot(bot)} working={working.has(key)} />
                        <div>
                          <h3>{displayName(bot, botMeta(bot))}</h3>
                          <small>{bot.description || bot.title || bot.connectionLabel}</small>
                        </div>
                      </div>
                      <small>{!status.available ? status.label : working.has(key) ? 'Working' : 'Idle'}</small>
                      <div className="ra-actions">
                        <button disabled={!status.available} onClick={() => void openBot(bot, 'split')}>
                          Open in split
                        </button>
                        <button onClick={() => openAgent(bot)}>Overview</button>
                      </div>
                    </article>
                  )
                })}
              </div>
              {!bots.filter(matches).length && <p className="ra-muted">No agents found.</p>}
            </Page>
          ))}
        {view === 'connections' && <Connections sources={sources} />}
        {view === 'routines' && <Routines bots={bots.filter(bot => botSourceStatus(bot).available)} />}
        {view === 'settings' && (
          <Page title="Settings">
            <h2>Appearance</h2>
            <div className="ra-appearance-grid">
              <button className="ra-card" aria-pressed={!painted} onClick={() => change(false)}>
                <span className="ra-appearance-preview" aria-hidden="true">
                  <i />
                  <i />
                </span>
                <strong>Plain black</strong>
                <small>Black window with dark floating panels</small>
              </button>
              <button className="ra-card" aria-pressed={painted} onClick={() => change(true)}>
                <span className="ra-appearance-preview ra-appearance-painted" aria-hidden="true">
                  <i />
                  <i />
                </span>
                <strong>Painted background</strong>
                <small>Rotates hourly with a one-second crossfade</small>
              </button>
            </div>
            {painted && (
              <Suspense fallback={null}>
                <PaintingChoices selected={painting} choose={choose} />
              </Suspense>
            )}
            <h2>Desktop</h2>
            <div className="ra-card ra-actions">
              <button onClick={() => setOriginalNav(!originalNav)}>
                {originalNav ? 'Hide' : 'Show'} stock navigation
              </button>
              <button
                onClick={() => {
                  setScreen(null)
                  navigate(SETTINGS_ROUTE)
                }}
              >
                Hermes settings
              </button>
            </div>
          </Page>
        )}
      </main>
    </div>
  )
}
