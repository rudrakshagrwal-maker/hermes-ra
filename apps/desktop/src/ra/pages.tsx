import { useStore } from '@nanostores/react'
import { useQueries } from '@tanstack/react-query'
import { ArrowUpRight } from 'lucide-react'
import { lazy, Suspense, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'

import { $apiRequestScope } from '@/api/client'
import { useConnectorsListQuery } from '@/app/capabilities/connectors/data/queries'
import { agentPageHref } from '@/app/agent-settings/agent-page-route'
import { agentOverviewQueries } from '@/app/agent-settings/overview-queries'
import { CRON_ROUTE, CONNECTIONS_ROUTE, sessionRoute } from '@/app/routes'
import { displayName } from '@/plugins/hermes-bots/labels'
import type { GatewaySource, RosterRow } from '@/plugins/hermes-bots/types'
import {
  $clarifyRequests,
  bareChoice,
  finalizeClarify,
  clearClarifyRequest,
  type ClarifyRequest
} from '@/store/clarify'
import { $gateway } from '@/store/gateway'
import { $itemIndex, ownerKeyOf } from '@/store/item-index'
import { $sessions } from '@/store/session'
import { sessionOwnerRouteFromRow } from '@/store/session-request-router'
import { $artifactRegistry, openArtifact } from '@/store/artifacts'
import { $approvalRequests, answerApproval, clearApprovalRequest, type ApprovalRequest } from '@/store/prompts'
import { sessionTileOwnerRoute, storedSessionIdForRuntimeId } from '@/store/session-states'

import { Orb } from './orb'
import { brandForBot, type CompanyBrand } from './roster'

const ScreenHero = lazy(() => import('@/plugins/hermes-bots/screen-hero').then(m => ({ default: m.ScreenHero })))

export function Page({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="ra-page">
      <header>
        <h1>{title}</h1>
        {action}
      </header>
      <div className="ra-page-body">{children}</div>
    </section>
  )
}

function Decision({
  title,
  detail,
  sessionId,
  children
}: {
  title: string
  detail?: string
  sessionId: string | null
  children: ReactNode
}) {
  const navigate = useNavigate()
  const stored = sessionId ? storedSessionIdForRuntimeId(sessionId) : null
  return (
    <article className="ra-card ra-decision">
      <h3>{title}</h3>
      {detail && <p>{detail}</p>}
      <div className="ra-actions">
        {children}
        {stored && (
          <button onClick={() => navigate(sessionRoute(stored, sessionTileOwnerRoute(stored)))}>Open chat</button>
        )}
      </div>
    </article>
  )
}

function ApprovalCard({ item }: { item: ApprovalRequest }) {
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  async function answer(choice: string) {
    setSending(true)
    setError('')
    try {
      await answerApproval($gateway.get(), item, choice)
      clearApprovalRequest(item.sessionId, item.requestId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The gateway did not accept the decision.')
    } finally {
      setSending(false)
    }
  }
  // Keep requests which need the stock access/permission controls in their existing chat.
  const oneTap = (!item.kind || item.kind === 'command') && Boolean(item.requestId)
  return (
    <Decision
      title={item.description || 'Approval required'}
      detail={item.command || item.risk}
      sessionId={item.sessionId}
    >
      {oneTap && (
        <>
          <button disabled={sending} onClick={() => void answer('once')}>
            Approve once
          </button>
          <button disabled={sending} onClick={() => void answer('deny')}>
            Decline
          </button>
        </>
      )}
      {error && <small role="alert">{error}</small>}
    </Decision>
  )
}

function ClarifyCard({ item }: { item: ClarifyRequest }) {
  const [custom, setCustom] = useState(false)
  const [reply, setReply] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [question] = item.questions
  const simple =
    item.questions.length === 1 && question && !question.multiSelect && item.lockedAnswers?.[question.qid] === undefined
  async function answer(value: string) {
    const gateway = $gateway.get()
    if (!gateway || !question || !value.trim()) return
    setSending(true)
    setError('')
    try {
      await finalizeClarify(gateway, item, { [question.qid]: value.trim() })
      clearClarifyRequest(item.requestId, item.sessionId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The gateway did not accept the answer.')
    } finally {
      setSending(false)
    }
  }
  return (
    <Decision title={question?.question || 'Reply requested'} sessionId={item.sessionId}>
      {simple && (
        <>
          {question.choices?.map(choice => (
            <button key={choice} disabled={sending} onClick={() => void answer(bareChoice(choice))}>
              {bareChoice(choice)}
            </button>
          ))}
          <button disabled={sending} onClick={() => setCustom(!custom)}>
            Other
          </button>
        </>
      )}
      {custom && (
        <form
          className="ra-actions"
          onSubmit={event => {
            event.preventDefault()
            void answer(reply)
          }}
        >
          <input aria-label="Answer" value={reply} onChange={event => setReply(event.target.value)} />
          <button disabled={sending || !reply.trim()}>Send answer</button>
        </form>
      )}
      {error && <small role="alert">{error}</small>}
    </Decision>
  )
}

export function Home({ moving, openBot }: { moving: RosterRow[]; openBot: (bot: RosterRow) => void }) {
  const approvals = Object.values(useStore($approvalRequests))
  const questions = Object.values(useStore($clarifyRequests))
  return (
    <Page title="Home">
      <div className="ra-content ra-home">
        <section>
          <h2>Needs you</h2>
          <p className="ra-muted">{approvals.length + questions.length} decisions waiting for you</p>
          {approvals.map((item, index) => (
            <ApprovalCard key={item.requestId ?? index} item={item} />
          ))}
          {questions.map(item => (
            <ClarifyCard key={item.requestId} item={item} />
          ))}
          {!approvals.length && !questions.length && <p className="ra-muted">No decisions waiting.</p>}
        </section>
        <section>
          <h2>Moving</h2>
          {moving.length ? (
            moving.map(bot => (
              <button className="ra-card ra-line" key={`${bot.connectionId}:${bot.name}`} onClick={() => openBot(bot)}>
                <Orb brand={brandForBot(bot)} working />
                <span>{displayName(bot)}</span>
                <ArrowUpRight size={14} />
              </button>
            ))
          ) : (
            <p className="ra-muted">No running agent chats.</p>
          )}
        </section>
      </div>
    </Page>
  )
}

export function Connections({ sources }: { sources: GatewaySource[] }) {
  const navigate = useNavigate()
  const scope = useStore($apiRequestScope)
  const links = useConnectorsListQuery(scope)
  const connectors = links.data?.connectors ?? []
  return (
    <Page title="Connections" action={<button onClick={() => navigate(CONNECTIONS_ROUTE)}>Manage connections</button>}>
      <div className="ra-content ra-home">
        <h2>Connections</h2>
        <h2>Computers</h2>
        <div className="ra-connection-list">
          {sources.map(source => (
            <div className="ra-line" key={source.connectionId}>
              <i className="ra-dot" data-connected={source.reachable === true} />
              <strong>{source.label || (source.kind === 'local' ? 'This device' : 'Hermes connection')}</strong>
              <span className="ra-muted">
                {source.reachable === true ? 'Connected' : source.reachable === false ? 'Offline' : 'Status unavailable'}
              </span>
            </div>
          ))}
          {!sources.length && <p className="ra-muted">Waiting for the Hermes connection registry.</p>}
        </div>
        <h2>Linked services</h2>
        <div className="ra-connection-list">
          {connectors.map(connection => (
            <div className="ra-line" key={connection.connector}>
              <i className="ra-dot" data-connected={connection.connected} />
              <strong>{connection.connector}</strong>
              <span className="ra-muted">
                {connection.connected ? 'Connected' : (connection.connection_status ?? 'Disconnected')}
              </span>
            </div>
          ))}
          {!connectors.length && (
            <p className="ra-muted">
              {links.isError
                ? 'Connector status unavailable.'
                : links.isPending
                  ? 'Loading connectors...'
                  : 'No linked connectors.'}
            </p>
          )}
        </div>
      </div>
    </Page>
  )
}

const dateText = (value: string | null | undefined) => (value ? new Date(value).toLocaleString() : 'Never')
const localDay = (value: Date) => value.toLocaleDateString('en-CA')

export function Routines({ bots, compact = false }: { bots: RosterRow[]; compact?: boolean }) {
  const navigate = useNavigate()
  const [selected, setSelected] = useState('')
  const queries = useQueries({
    queries: bots.map(bot => ({
      ...agentOverviewQueries.routines({ connectionId: bot.connectionId, profile: bot.targetProfile || bot.name }),
      staleTime: 30_000,
      retry: false
    }))
  })
  const jobs = queries.flatMap((query, index) =>
    (query.data ?? []).map(job => ({
      job,
      label: displayName(bots[index]),
      key: `${bots[index].connectionId}:${bots[index].name}:${job.id}`
    }))
  )
  const today = new Date()
  const week = Array.from({ length: 7 }, (_, offset) => {
    const day = new Date(today)
    day.setDate(today.getDate() - ((today.getDay() + 6) % 7) + offset)
    return day
  })
  const detail = jobs.find(row => row.key === selected)
  const renderBlock = ({ job, label, key }: (typeof jobs)[number]) => (
    <button className="ra-routine" aria-pressed={selected === key} key={key} onClick={() => setSelected(key)}>
      <strong>{job.name || 'Routine'}</strong>
      <small>{label}</small>
      <small>{dateText(job.next_run_at)}</small>
    </button>
  )
  const content = (
    <>
      {queries.some(query => query.isPending) && <p className="ra-muted">Loading routines…</p>}
      {queries.some(query => query.isError) && <p className="ra-muted">Some agents’ schedules are unavailable.</p>}
      {compact ? (
        jobs.map(renderBlock)
      ) : (
        <div className="ra-calendar">
          <div className="ra-calendar-time" aria-hidden="true">
            <span />
            {Array.from({ length: 12 }, (_, index) => (
              <span key={index}>{String(index * 2).padStart(2, '0')}:00</span>
            ))}
          </div>
          {week.map(day => {
            const date = localDay(day)
            const entries = jobs.filter(({ job }) => job.next_run_at && localDay(new Date(job.next_run_at)) === date)
            return (
              <section key={date}>
                <h3 data-today={date === localDay(today)}>
                  {day.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}
                </h3>
                {Array.from({ length: 12 }, (_, index) => (
                  <div className="ra-calendar-slot" key={index}>
                    {entries
                      .filter(({ job }) => Math.floor(new Date(job.next_run_at!).getHours() / 2) === index)
                      .map(renderBlock)}
                  </div>
                ))}
              </section>
            )
          })}
        </div>
      )}
      {detail && (
        <div className="ra-card">
          <h3>{detail.job.name || 'Routine'}</h3>
          <p>{detail.label}</p>
          <p>{detail.job.schedule_display || detail.job.schedule?.display}</p>
          <p>
            Last run {dateText(detail.job.last_run_at)} {detail.job.last_status ?? ''}
          </p>
        </div>
      )}
      {!jobs.length && queries.every(query => !query.isPending && !query.isError) && (
        <p className="ra-muted">No routines found.</p>
      )}
    </>
  )
  return compact ? (
    content
  ) : (
    <Page title="Routines" action={<button onClick={() => navigate(CRON_ROUTE)}>Manage routines</button>}>
      <p className="ra-muted">
        Week of {week[0].toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ?{' '}
        {Intl.DateTimeFormat().resolvedOptions().timeZone}
      </p>
      {content}
    </Page>
  )
}

export function AgentOverview({
  bot,
  open,
  showWorkspace
}: {
  bot: RosterRow
  open: () => void
  showWorkspace: () => void
}) {
  const navigate = useNavigate()
  const registry = useStore($artifactRegistry)
  const stored = bot.canonical_session?.id
  const items = stored ? (registry[stored] ?? []) : []
  return (
    <Page title={`${displayName(bot)} · Overview`} action={<button onClick={open}>Open chat</button>}>
      <h2>Screen</h2>
      <div
        className="ra-card"
        onClickCapture={event => {
          if (event.target instanceof Element && event.target.closest('[data-slot="bot-screen-hero"]')) showWorkspace()
        }}
      >
        <Suspense fallback={<p className="ra-muted">Opening Screen…</p>}>
          <ScreenHero bot={bot} meta={bot.ui_meta?.['hermes-bots']} />
        </Suspense>
        <p className="ra-muted">A live thumbnail appears when this agent has a connected desktop.</p>
      </div>
      <h2>Routines</h2>
      <Routines bots={[bot]} compact />
      <h2>Items</h2>
      <div className="ra-card">
        {items.map(item => (
          <button
            key={item.id}
            onClick={() => {
              showWorkspace()
              openArtifact(item.id)
            }}
          >
            {item.title}
          </button>
        ))}
        {!items.length && <p className="ra-muted">No items loaded for this chat.</p>}
        <button
          onClick={() =>
            navigate(
              agentPageHref(
                { connectionId: bot.connectionId || 'local', profile: bot.name },
                { kind: 'overview', choice: null }
              )
            )
          }
        >
          Open agent settings and items
        </button>
      </div>
    </Page>
  )
}

export const companyNames: Record<CompanyBrand, string> = {
  safure: 'SAFURE',
  ecovalley: 'EcoValley',
  a2z: 'A2Z Livestock'
}

/** One card per company: its agents at a glance, one tap into the company space. */
export function Projects({ bots, open }: { bots: RosterRow[]; open: (brand: CompanyBrand) => void }) {
  return (
    <Page title="Projects">
      {(Object.keys(companyNames) as CompanyBrand[]).map(brand => {
        const team = bots.filter(bot => brandForBot(bot) === brand)
        return (
          <button className="ra-card ra-project-card" key={brand} onClick={() => open(brand)}>
            <Orb brand={brand} />
            <span>
              <strong>{companyNames[brand]}</strong>
              <small>{team.length ? team.map(bot => displayName(bot)).join(', ') : 'No agents yet'}</small>
            </span>
          </button>
        )
      })}
    </Page>
  )
}

export function CompanySpace({
  brand,
  bots,
  openBot,
  openAgent
}: {
  brand: CompanyBrand
  bots: RosterRow[]
  openBot: (bot: RosterRow) => void
  openAgent: (bot: RosterRow) => void
}) {
  const navigate = useNavigate()
  const sessions = useStore($sessions)
  const index = useStore($itemIndex)
  const owns = (connectionId: string | null | undefined, profile: string | undefined) =>
    bots.some(
      bot =>
        ownerKeyOf(bot.connectionId) === ownerKeyOf(connectionId) &&
        (bot.targetProfile || bot.name) === (profile || 'default')
    )
  const chats = sessions.filter(row => !row.hidden && !row.archived && owns(row.connection_id, row.profile)).slice(0, 8)
  const files = Object.values(index)
    .flatMap(owner => Object.values(owner.snapshot.chats))
    .filter(chat => owns(chat.connectionId, chat.profile))
    .flatMap(chat => chat.items.filter(item => item.kind !== 'link').map(item => ({ chat, item })))
    .sort((a, b) => b.item.timestamp - a.item.timestamp)
    .slice(0, 8)

  return (
    <Page title={companyNames[brand]}>
      <h2>Agents</h2>
      <div className="ra-card">
        {bots.map((bot, position) => (
          <div className="ra-line" key={`${bot.connectionId}:${bot.name}`}>
            <Orb brand={brand} />
            <strong>{displayName(bot)}</strong>
            {position === 0 && <small>Lead</small>}
            <button onClick={() => openBot(bot)}>Open chat</button>
            <button onClick={() => openAgent(bot)}>Overview</button>
          </div>
        ))}
        {!bots.length && <p className="ra-muted">No connected agents in this space.</p>}
      </div>
      <h2>Chats</h2>
      <div className="ra-card ra-space-list">
        {chats.map(row => (
          <button
            key={`${row.connection_id}:${row.id}`}
            onClick={() => navigate(sessionRoute(row.id, sessionOwnerRouteFromRow(row)))}
          >
            {row.title || row.preview || 'Untitled chat'}
          </button>
        ))}
        {!chats.length && <p className="ra-muted">No recent chats loaded.</p>}
      </div>
      <h2>Files</h2>
      <div className="ra-card ra-space-list">
        {files.map(({ chat, item }) => (
          <button
            key={`${chat.key}:${item.id}`}
            onClick={() =>
              navigate(sessionRoute(chat.sessionId, { connectionId: chat.connectionId, profile: chat.profile }))
            }
          >
            {item.label}
          </button>
        ))}
        {!files.length && <p className="ra-muted">No indexed files loaded.</p>}
      </div>
    </Page>
  )
}
