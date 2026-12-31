import { useEffect, useMemo, useState } from 'react'
import type { CSSProperties, FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { HierarchyRow, Person, RecentUpdate, UpdateKind, WorkspaceId } from '../data/workspaces'
import { documentsPath, useDocumentCount } from '../data/documents'
import { profilePath } from '../data/profiles'
import { useWorkspaces, workspaceById } from '../data/workspaces'
import { loadGoals, type GoalRow } from '../data/writes'

type UpdateTab = 'all' | 'meetings' | 'files' | 'discussions'

type WorkspaceHomeProps = {
  workspaceId: WorkspaceId
}

const UPDATE_LABEL: Record<UpdateKind, string> = {
  meeting: 'Meeting',
  discussion: 'Discussion',
  slides: 'Slides',
  image: 'Image',
  doc: 'Doc',
}

const FILE_KINDS: UpdateKind[] = ['slides', 'image', 'doc']
const STACK_LIMIT = 7
const AVATAR_TONES = ['#5a5a5a', '#6e6e6e', '#4a4a4a', '#7a7a7a', '#3d3d3d']

function WorkspaceHome({ workspaceId }: WorkspaceHomeProps) {
  useWorkspaces()
  const documentTotal = useDocumentCount(workspaceId)
  const [updateTab, setUpdateTab] = useState<UpdateTab>('all')
  const [watching, setWatching] = useState(true)
  const [copied, setCopied] = useState(false)
  const [memberQuery, setMemberQuery] = useState('')

  // Track workspace tasks, loading status, and request errors.
  const [tasks, setTasks] = useState<GoalRow[]>([])
  const [tasksLoading, setTasksLoading] = useState(false)
  const [tasksError, setTasksError] = useState('')

  const workspace = workspaceById(workspaceId)

  const isSandbox = import.meta.env.VITE_SANDBOX === '1'

  useEffect(() => {
    setUpdateTab('all')
    setMemberQuery('')
    setCopied(false)
  }, [workspaceId])

  // Reload tasks when the user switches workspaces.
  useEffect(() => {
    let cancelled = false

    setTasks([])
    setTasksError('')

    // Sandbox tasks come from the existing workspace fixtures.
    if (isSandbox || !workspace?.siteKey || !workspace?.pageKey) {
      setTasksLoading(false)
      return
    }

    setTasksLoading(true)

    loadGoals([
      {
        siteKey: workspace.siteKey,
        pageKey: workspace.pageKey,
        name: workspace.name,
      },
    ])
      .then((rows) => {
        if (!cancelled) {
          setTasks(rows.filter((row) => row.state !== 5 && row.state !== 6))
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setTasksError(
            error instanceof Error ? error.message : 'Could not load tasks.',
          )
        }
      })
      .finally(() => {
        if (!cancelled) {
          setTasksLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [
    isSandbox,
    workspaceId,
    workspace?.siteKey,
    workspace?.pageKey,
    workspace?.name,
  ])

  // Use fixture data in the sandbox and real task data in Weaver.
  const displayTasks = isSandbox
    ? (workspace?.actionItems ?? []).map((item) => ({
        id: item.id,
        title: item.title,
        detail: item.meta,
      }))
    : tasks.map((task) => ({
        id: task.id,
        title: task.synopsis,
        detail: task.duedate
          ? `Due ${new Date(task.duedate).toLocaleDateString()}`
          : 'No due date',
      }))

  const updates = useMemo(() => {
    const rows = workspace?.updates ?? []
    if (updateTab === 'meetings') {
      return rows.filter((row) => row.kind === 'meeting')
    }
    if (updateTab === 'discussions') {
      return rows.filter((row) => row.kind === 'discussion')
    }
    if (updateTab === 'files') {
      return rows.filter((row) => FILE_KINDS.includes(row.kind))
    }
    return rows
  }, [updateTab, workspace])

  const people = workspace?.people ?? []
  const you = people.find((person) => person.you) ?? people[0]
  const others = people.filter((person) => !person.you)
  const query = memberQuery.trim().toLowerCase()
  const matchedPeople = query
    ? others.filter(
        (person) =>
          person.name.toLowerCase().includes(query) ||
          person.initials.toLowerCase().includes(query),
      )
    : others
  const stackedPeople = query ? matchedPeople : matchedPeople.slice(0, STACK_LIMIT)
  const overflowCount = query
    ? 0
    : Math.max(0, (workspace?.members ?? 0) - 1 - stackedPeople.length)

  async function copyZoom() {
    try {
      await navigator.clipboard.writeText(workspace?.nextMeeting.zoomCopy ?? '')
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  if (!workspace) {
    return <p className="profile-empty">That workspace is not in your list.</p>
  }

  return (
    <>
      <section className="workspace-introduction" aria-labelledby="page-title">
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <span className="breadcrumb-item">
            <img src="/house0.svg" alt="" width={12} height={12} />
            <Link to="/">Home</Link>
          </span>
          {workspace.breadcrumbs.map((crumb, index) => {
            const isLast = index === workspace.breadcrumbs.length - 1
            return (
              <span key={crumb.label} className="breadcrumb-item">
                <img src="/chevron-right0.svg" alt="" width={12} height={12} />
                {crumb.path && !isLast ? (
                  <Link to={crumb.path}>{crumb.label}</Link>
                ) : (
                  <span aria-current="page">{crumb.label}</span>
                )}
              </span>
            )
          })}
        </nav>

        <div className="identity-and-membership">
          <div className="workspace-identity">
            <div className="title-row">
              <h1 id="page-title">{workspace.name}</h1>
              <p className="status-badge">
                <span className="status-dot" aria-hidden="true" />
                Active
              </p>
            </div>
          </div>

          <div className="membership-access">
            <button
              className="chip"
              type="button"
              aria-pressed={watching}
              onClick={() => setWatching((isWatching) => !isWatching)}
            >
              <img src="/eye0.svg" alt="" width={15} height={15} />
              {watching ? 'Following' : 'Follow'}
            </button>
            <Link className="chip" to="/settings">
              <SlidersIcon />
              Settings
            </Link>
          </div>
        </div>

        <div className="workspace-details">
          <p className="watch-description">
            Follow to get notified about new meetings, discussions
            and documents in this workspace.
          </p>

          {/* Display the workspace aim when provided by Weaver. */}
          {workspace.description?.trim() && (
            <p className="description">
              <strong>Aim: </strong>
              {workspace.description}
            </p>
          )}
        </div>
      </section>

      <div className="home-grid">
        <div className="home-main">
          <article className="next-meeting" id="meetings">
            <p className="eyebrow">
              <img src="/calendar1.svg" alt="" width={16} height={16} />
              Next meeting
            </p>
            <div className="meeting-summary">
              <div className="date-tile">
                <span>{workspace.nextMeeting.month}</span>
                <strong>{workspace.nextMeeting.day}</strong>
              </div>
              <div>
                <h2>{workspace.nextMeeting.title}</h2>
                <p>{workspace.nextMeeting.when}</p>
              </div>
            </div>
            <div className="zoom-row">
              <span className="zoom-chip">{workspace.nextMeeting.zoomLabel}</span>
              <button className="copy-link" type="button" onClick={copyZoom}>
                {copied ? 'Copied' : 'Copy link'}
              </button>
            </div>
            <div className="meeting-actions">
              <Link
                className="button-ghost meeting-agenda"
                to={workspace.nextMeeting.to}
              >
                View agenda
              </Link>

              <Link
                className="button-light meeting-zoom"
                to={workspace.nextMeeting.to}
              >
                <CameraIcon />
                Join Zoom
              </Link>

              <Link
                className="button-solid meeting-open"
                to={workspace.nextMeeting.to}
              >
                Open meeting
              </Link>
            </div>
          </article>

          {/* Mobile workspace task summary */}
          <section className="panel workspace-tasks" aria-labelledby="tasks-title">
            <div className="card-heading">
              <h2 id="tasks-title">
                <img src="/check0.svg" alt="" width={16} height={16} />
                Tasks
              </h2>

              <Link
                className="view-all"
                to={`/action-items?workspace=${workspaceId}`}
              >
                View all
              </Link>
            </div>

            {tasksLoading ? (
              <p role="status">Loading tasks...</p>
            ) : tasksError ? (
              <p className="form-error">{tasksError}</p>
            ) : displayTasks.length === 0 ? (
              <p className="profile-empty">No open tasks.</p>
            ) : (
              <ul className="workspace-task-list">
                {displayTasks.map((task) => (
                  <li key={task.id} className="workspace-task-row">
                    <div className="workspace-task-details">
                      <strong>{task.title}</strong>
                      <span>{task.detail}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <Link
              className="workspace-add-task"
              to={`/action-items?workspace=${workspaceId}`}
            >
              + Add task
            </Link>
          </section>

          <section className="panel recent-updates" aria-labelledby="updates-title">
            <div className="card-heading">
              <h2 id="updates-title">
                <img src="/bell0.svg" alt="" width={16} height={16} />
                Recent Updates
              </h2>
              <Link className="view-all" to="/notifications">
                View all
              </Link>
            </div>
            <div className="update-tabs" role="tablist" aria-label="Update type">
              <UpdateTabButton tab="all" current={updateTab} onSelect={setUpdateTab}>
                All
              </UpdateTabButton>
              <UpdateTabButton tab="meetings" current={updateTab} onSelect={setUpdateTab}>
                Meetings
              </UpdateTabButton>
              <UpdateTabButton tab="files" current={updateTab} onSelect={setUpdateTab}>
                Documents
              </UpdateTabButton>
              <UpdateTabButton tab="discussions" current={updateTab} onSelect={setUpdateTab}>
                Discussions
              </UpdateTabButton>
            </div>
            <ul className="update-list">
              {updates.map((row) => (
                <li key={row.id}>
                  <UpdateRow row={row} />
                </li>
              ))}
            </ul>
          </section>

          <section className="panel my-actions" aria-labelledby="actions-title">
            <div className="card-heading">
              <h2 id="actions-title">
                <img src="/check0.svg" alt="" width={16} height={16} />
                My Action Items
              </h2>
              <Link className="view-all" to="/action-items">
                View all
              </Link>
            </div>

            {workspace.myActionItems.length === 0 ? (
              <div className="empty-actions">
                <span className="icon-tile">
                  <img src="/check1.svg" alt="" width={20} height={20} />
                </span>
                <div>
                  <strong>You&apos;re all caught up</strong>
                  <p>No action items are assigned to you right now.</p>
                </div>
                <Link className="chip" to="/action-items">
                  + Add action item
                </Link>
              </div>
            ) : (
              <ul className="update-list">
                {workspace.myActionItems.map((item) => (
                  <li key={item.id}>
                    <Link className="update-row" to={item.to}>
                      <span className="icon-tile">
                        <img src="/check0.svg" alt="" width={18} height={18} />
                      </span>
                      <span className="update-text">
                        <strong>{item.title}</strong>
                        <span>{item.meta}</span>
                      </span>
                      <img src="/chev0.svg" alt="" width={16} height={16} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="home-side">
          <article className="panel at-a-glance">
            <p className="eyebrow muted">At a glance</p>
            <ul>
              <li>
                <Link className="glance-link" to="/action-items">
                  <span className="icon-tile">
                    <img src="/check1.svg" alt="" width={18} height={18} />
                  </span>
                  <span className="glance-copy">
                    <strong>{workspace.openActions}</strong>
                    <span>Open action items</span>
                  </span>
                </Link>
              </li>
              <li>
                <Link className="glance-link" to={documentsPath(workspaceId)}>
                  <span className="icon-tile">
                    <img src="/file1.svg" alt="" width={18} height={18} />
                  </span>
                  <span className="glance-copy">
                    <strong>{documentTotal}</strong>
                    <span>Documents</span>
                  </span>
                </Link>
              </li>
              <li>
                <Link className="glance-link" to={`/profile?workspace=${workspaceId}`}>
                  <span className="icon-tile">
                    <img src="/users1.svg" alt="" width={18} height={18} />
                  </span>
                  <span className="glance-copy">
                    <strong>{workspace.members}</strong>
                    <span>Members</span>
                  </span>
                </Link>
              </li>
            </ul>
          </article>

          <section className="panel people-card" aria-labelledby="people-title">
            <div className="card-heading">
              <h2 id="people-title">
                <img src="/users0.svg" alt="" width={16} height={16} />
                People
              </h2>
              <Link className="view-all" to={`/profile?workspace=${workspaceId}`}>
                View all
              </Link>
            </div>

            {you ? (
              <div className="people-you">
                <Link
                  className="person-avatar lg"
                  to={profilePath(you.name, workspaceId)}
                  aria-label={`${you.name} profile`}
                >
                  {you.initials}
                </Link>

                <div className="people-you-text">
                  <strong>
                    <Link to={profilePath(you.name, workspaceId)}>
                      You · {you.name}
                    </Link>
                  </strong>

                  <div className="people-role-row">
                    <span className="people-role-badge">
                      {you.role === 'steward' ? 'Steward' : 'Member'}
                    </span>

                    {watching ? (
                      <span className="people-watching">
                        <span className="watching-dot" aria-hidden="true" />
                        Following
                      </span>
                    ) : null}
                  </div>
                </div>

                <Link
                  className="people-settings"
                  to="/settings"
                  aria-label="Account settings"
                >
                  <SlidersIcon />
                </Link>
              </div>
            ) : null}

            <p className="people-count">
              {workspace.members} members
              <span aria-hidden="true"> · </span>
              {workspace.stewards} stewards
            </p>

            <div className="member-stack" aria-label="Workspace members">
              {stackedPeople.map((person, index) => (
                <MemberAvatar
                  key={person.initials}
                  person={person}
                  index={index}
                  workspaceId={workspaceId}
                />
              ))}
              {overflowCount > 0 ? (
                <Link
                  className="person-avatar overflow"
                  to={`/profile?workspace=${workspaceId}`}
                  aria-label={`${overflowCount} more members`}
                >
                  +{overflowCount}
                </Link>
              ) : null}
              {query && stackedPeople.length === 0 ? (
                <span className="member-empty">No matching members</span>
              ) : null}
            </div>

            <div className="people-actions">
              <form
                className="member-search"
                onSubmit={(event: FormEvent<HTMLFormElement>) => event.preventDefault()}
              >
                <img src="/search1.png" alt="" width={14} height={14} />
                <label className="visually-hidden" htmlFor="find-member">
                  Find a member
                </label>
                <input
                  id="find-member"
                  type="search"
                  value={memberQuery}
                  onChange={(event) => setMemberQuery(event.target.value)}
                  placeholder="Find a member..."
                />
              </form>

              <Link className="invite-member" to={`/profile?workspace=${workspaceId}`}>
                <img src="/user-plus0.svg" alt="" width={15} height={15} />
                Invite member
              </Link>
            </div>
          </section>

          <section className="panel hierarchy" aria-labelledby="hierarchy-title">
            <div className="card-heading">
              <h2 id="hierarchy-title">
                <img src="/layers0.svg" alt="" width={16} height={16} />
                Workspace Hierarchy
              </h2>
              <Link className="view-all" to="/workspaces">
                View map
              </Link>
            </div>
            <div className="hierarchy-tree">
              {workspace.hierarchy.map((item, index) => {
                const next = workspace.hierarchy[index + 1]
                const isLast = !next || next.level <= item.level
                const current = item.path === workspace.path
                return (
                  <HierarchyItem
                    key={item.name}
                    item={item}
                    current={current}
                    isLast={isLast}
                  />
                )
              })}
            </div>
          </section>
        </div>
      </div>
    </>
  )
}

function HierarchyItem({
  item,
  current,
  isLast,
}: {
  item: HierarchyRow
  current: boolean
  isLast: boolean
}) {
  const className = `hierarchy-row level-${item.level}${current ? ' current' : ''}${isLast ? ' last' : ''}`
  const body = (
    <>
      <span className={`node${current ? ' filled' : ''}`} aria-hidden="true" />
      <span>
        <strong>{item.name}</strong>
        <span className="hierarchy-detail">{item.detail}</span>
      </span>
    </>
  )

  if (current) {
    return <div className={className}>{body}</div>
  }

  return (
    <Link className={className} to={item.path}>
      {body}
    </Link>
  )
}

function UpdateTabButton({
  tab,
  current,
  onSelect,
  children,
}: {
  tab: UpdateTab
  current: UpdateTab
  onSelect: (tab: UpdateTab) => void
  children: string
}) {
  const selected = tab === current
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      className={selected ? 'active' : undefined}
      onClick={() => onSelect(tab)}
    >
      {children}
    </button>
  )
}

/* Format ISO dates while preserving existing relative date labels. */
function formatUpdateDate(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return date
  }

  const parsedDate = new Date(`${date}T00:00:00`)

  if (Number.isNaN(parsedDate.getTime())) {
    return date
  }

  return parsedDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
}

function UpdateRow({ row }: { row: RecentUpdate }) {
  return (
    <Link className={`update-row update-${row.kind}`} to={row.to}>
      <span className="icon-tile">
        <img src={row.icon} alt="" width={18} height={18} />
      </span>
      <span className="update-text">
        <strong>{row.title}</strong>
        <span>{row.detail}</span>
      </span>
      <span className="tag">{UPDATE_LABEL[row.kind]}</span>
      <time>{formatUpdateDate(row.date)}</time>
      <img src="/chev0.svg" alt="" width={16} height={16} />
    </Link>
  )
}

function MemberAvatar({
  person,
  index,
  workspaceId,
}: {
  person: Person
  index: number
  workspaceId: WorkspaceId
}) {
  return (
    <Link
      className="person-avatar"
      to={profilePath(person.name, workspaceId)}
      title={person.name}
      aria-label={`${person.name} profile`}
      style={{
        '--avatar-tone': AVATAR_TONES[index % AVATAR_TONES.length],
      } as CSSProperties}
    >
      {person.initials}
    </Link>
  )
}

function SlidersIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3 4.5h4.5M11 4.5h2M7.5 3v3M3 11.5h8M13 11.5h0M11 10v3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="7.5" cy="4.5" r="1.6" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="11" cy="11.5" r="1.6" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

function CameraIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="1.5" y="4" width="9" height="8" rx="1.6" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10.5 7.2L14.2 5v6.2L10.5 9" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  )
}

export default WorkspaceHome
