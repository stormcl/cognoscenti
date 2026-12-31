import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Menu from '../components/Menu'
import {
  cloneMeeting,
  deleteMeeting,
  formatDateLong,
  formatTime,
  parseIsoDate,
  plannedMinutes,
  statusLabel,
  useMeetings,
} from '../data/meetings'
import type { Meeting, MeetingStatus } from '../data/meetings'
import { workspaceFromLocation } from '../data/workspaces'

const FILTERS: { id: 'all' | MeetingStatus; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'running', label: 'Running' },
  { id: 'planned', label: 'Planned' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'planning', label: 'Planning' },
  { id: 'completed', label: 'Completed' },
  { id: 'draft', label: 'Draft' },
]

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

function MyMeetingsPage() {
  const meetings = useMeetings()
  const location = useLocation()
  const workspace = workspaceFromLocation(location.pathname, location.search)
  const requested = new URLSearchParams(location.search).get('workspace')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all')
  const [openSummary, setOpenSummary] = useState<string | null>(null)
  const [monthCursor, setMonthCursor] = useState<Date | null>(null)
  const [selectedDay, setSelectedDay] = useState<string | null>(null)

  const scoped = useMemo(() => {
    if (!requested) {
      return meetings
    }
    return meetings.filter((row) => row.workspaceId === requested)
  }, [meetings, requested])

  const featured = useMemo(() => pickFeatured(scoped), [scoped])
  const rail = useMemo(() => {
    const upcoming = scoped
      .filter((row) => row.id !== featured?.id && row.date && row.status !== 'completed' && row.status !== 'draft')
      .sort(byWhen)
    const today = isoFromDate(new Date())
    const current = upcoming.filter((row) => row.date >= today)
    return (current.length ? current : upcoming).slice(0, 2)
  }, [scoped, featured])

  const hidden = useMemo(() => {
    const ids = new Set<string>()
    if (featured) {
      ids.add(featured.id)
    }
    rail.forEach((row) => ids.add(row.id))
    return ids
  }, [featured, rail])

  const records = useMemo(() => {
    const search = query.trim().toLowerCase()
    return scoped
      .filter((row) => !hidden.has(row.id))
      .filter((row) => filter === 'all' || row.status === filter)
      .filter((row) => {
        if (!search) {
          return true
        }
        return `${row.name} ${row.description} ${row.minutes}`.toLowerCase().includes(search)
      })
      .sort(byWhen)
  }, [scoped, hidden, filter, query])

  const todayIso = isoFromDate(new Date())
  const visibleMonth = monthCursor ?? monthOf(featured?.date) ?? startOfMonth(new Date())
  const todayInView =
    visibleMonth.getFullYear() === new Date().getFullYear() && visibleMonth.getMonth() === new Date().getMonth()
  const selected = selectedDay ?? (todayInView ? todayIso : featured?.date ?? todayIso)
  const dayMeetings = scoped.filter((row) => row.date === selected)
  const dayNote = dayMeetings.length
    ? `${dayMeetings.length} ${dayMeetings.length === 1 ? 'meeting' : 'meetings'} on this day`
    : selected === todayIso
      ? 'No meetings today'
      : 'No meetings on this day'
  const createTo = requested ? `/meetings/new?workspace=${encodeURIComponent(requested)}` : '/meetings/new'

  return (
    <section className="meeting-page meeting-hub">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <span className="breadcrumb-item">
          <img src="/house0.svg" alt="" width={12} height={12} />
          <Link to={workspace.path || '/'}>Workspace Home</Link>
        </span>
        <span className="breadcrumb-item">
          <img src="/chevron-right0.svg" alt="" width={12} height={12} />
          <span>{workspace.name}</span>
        </span>
        <span className="breadcrumb-item">
          <img src="/chevron-right0.svg" alt="" width={12} height={12} />
          <span aria-current="page">Meetings</span>
        </span>
      </nav>

      <header className="meeting-hub-head">
        <div className="meeting-hub-title">
          <h1>Meetings</h1>
          {workspace.name ? <span className="meeting-hub-chip">{workspace.name}</span> : null}
        </div>
        <Link className="button-solid meeting-hub-create" to={createTo}>
          + Create new meeting
        </Link>
      </header>

      <div className="meeting-hub-grid">
        <div className="meeting-hub-main">
          {featured ? <FeaturedMeeting row={featured} /> : null}

          <section className="panel meeting-hub-records" aria-labelledby="records-title">
            <div className="card-heading">
              <h2 id="records-title">
                <img src="/calendar0.svg" alt="" width={16} height={16} />
                Meeting Records
                <span className="meeting-hub-count">{records.length} {records.length === 1 ? 'record' : 'records'}</span>
              </h2>
            </div>
            <div className="records-toolbar">
              <label className="records-search">
                <span className="visually-hidden">Search meetings</span>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search meetings..."
                />
              </label>
              <Link className="button-solid" to="/meetings/attendance">
                Attendance history
              </Link>
              <Menu className="chip" ariaLabel="Filter meetings" label="Filter">
                {FILTERS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    aria-checked={filter === item.id}
                    onClick={() => setFilter(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </Menu>
            </div>
            {records.length ? (
              <div className="table-scroll">
                <table className="records-table">
                  <thead>
                    <tr>
                      <th>Meeting name</th>
                      <th>Date & Time</th>
                      <th>Duration</th>
                      <th>Status</th>
                      <th>
                        <span className="visually-hidden">Settings</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.map((row) => (
                      <RecordRow
                        key={row.id}
                        row={row}
                        open={openSummary === row.id}
                        onToggle={() => setOpenSummary((current) => (current === row.id ? null : row.id))}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="empty-copy">No meeting records yet.</p>
            )}
            <div className="meeting-records-mobile">
              {records.map((row) => (
                <article className="meeting-record-card" key={row.id}>
                  <div className="meeting-record-header">
                    <Link className="meeting-record-title" to={`/meetings/${row.id}`}>
                      {row.name}
                    </Link>
                    <Menu className="gear-btn" ariaLabel={`${row.name} settings`} label="⚙">
                      <Link to={`/meetings/${row.id}`} role="menuitem">
                        View meeting
                      </Link>
                      <button type="button" role="menuitem" onClick={() => cloneMeeting(row.id)}>
                        Clone meeting
                      </button>
                      <button type="button" role="menuitem" onClick={() => deleteMeeting(row.id)}>
                        Delete
                      </button>
                    </Menu>
                  </div>
                  {row.description ? <p className="meeting-record-description">{row.description}</p> : null}
                  <div className="meeting-record-details">
                    <span>
                      {row.date ? `${formatDateLong(row.date)} ${formatTime(row.startTime)}` : 'Date not set'}
                    </span>
                    <span>{plannedMinutes(row) > 0 ? `${plannedMinutes(row)} Min` : '—'}</span>
                  </div>
                  <div className="meeting-record-footer">
                    <span className={`status-pill status-${row.status}`}>{statusLabel(row.status)}</span>
                    <Link to={`/meetings/${row.id}`}>Open meeting</Link>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>

        <aside className="meeting-hub-rail" aria-label="Upcoming meetings">
          <section className="panel meeting-cal-card">
            <div className="card-heading">
              <h2>
                <img src="/calendar0.svg" alt="" width={16} height={16} />
                Upcoming meetings
              </h2>
              <button
                className="view-all"
                type="button"
                onClick={() => {
                  setMonthCursor(startOfMonth(new Date()))
                  setSelectedDay(isoFromDate(new Date()))
                }}
              >
                View all
              </button>
            </div>
            <p className="meeting-cal-note">{dayNote}</p>
            <MeetingCalendar
              month={visibleMonth}
              selected={selected}
              meetings={scoped}
              onSelect={(iso) => setSelectedDay(iso)}
              onMonth={(next) => setMonthCursor(next)}
            />
          </section>

          {rail.map((row) => (
            <RailCard key={row.id} row={row} />
          ))}

          <Link className="button-solid meeting-hub-add" to={createTo}>
            + Add meeting
          </Link>
        </aside>
      </div>
    </section>
  )
}

function FeaturedMeeting({ row }: { row: Meeting }) {
  const live = row.status === 'running'
  const joined = row.participants.filter((person) => person.attended === 'yes').length
  const people = joined || row.participants.length
  const minutes = plannedMinutes(row)
  const when = row.date
    ? `${weekdayLabel(row.date)}, ${formatDateLong(row.date)} · ${formatTime(row.startTime) || 'Time not set'}`
    : 'Date not set'

  return (
    <article className="next-meeting meeting-hub-live">
      <div className="meeting-hub-live-copy">
        <p className="eyebrow">
          <span className={`meeting-hub-kicker${live ? ' is-live' : ''}`}>{live ? 'Live' : 'Next'}</span>
          {people > 0 ? <span className="meeting-hub-people">{people} {joined ? 'joined' : 'invited'}</span> : null}
        </p>
        <h2>{row.name}</h2>
        <p>
          {when}
          {minutes > 0 ? ` (${minutes} MIN)` : ''}
        </p>
      </div>
      <Link className="button-light meeting-hub-join" to={`/meetings/${row.id}`}>
        Join meeting
      </Link>
    </article>
  )
}

function RecordRow({
  row,
  open,
  onToggle,
}: {
  row: Meeting
  open: boolean
  onToggle: () => void
}) {
  const summary = row.minutes || row.description
  const minutes = plannedMinutes(row)

  return (
    <tr>
      <td>
        <Link to={`/meetings/${row.id}`}>
          <strong>{row.name}</strong>
        </Link>
        {summary ? (
          <button className="meeting-summary-toggle" type="button" aria-expanded={open} onClick={onToggle}>
            <img src="/file0.svg" alt="" width={14} height={14} />
            Meeting summary
            <span aria-hidden="true">{open ? '⌃' : '⌄'}</span>
          </button>
        ) : null}
        {open && summary ? <p className="meeting-summary-copy">{summary}</p> : null}
      </td>
      <td>
        {row.date ? (
          <>
            <strong>{formatDateLong(row.date)}</strong>
            <span>{[formatTime(row.startTime), row.timezone].filter(Boolean).join(' ')}</span>
          </>
        ) : (
          'Date not set'
        )}
      </td>
      <td>{minutes > 0 ? `${minutes} Min` : '—'}</td>
      <td>
        <span className={`status-pill status-${row.status}`}>{statusLabel(row.status)}</span>
      </td>
      <td>
        <Menu className="gear-btn" ariaLabel={`${row.name} settings`} label="⚙">
          <Link to={`/meetings/${row.id}`} role="menuitem">
            View meeting
          </Link>
          <button type="button" role="menuitem" onClick={() => cloneMeeting(row.id)}>
            Clone meeting
          </button>
          <button type="button" role="menuitem" onClick={() => deleteMeeting(row.id)}>
            Delete
          </button>
        </Menu>
      </td>
    </tr>
  )
}

function RailCard({ row }: { row: Meeting }) {
  const minutes = plannedMinutes(row)
  const end = minutes > 0 && row.startTime ? endClock(row.startTime, minutes) : ''
  const when = row.date === isoFromDate(new Date()) ? 'Today' : row.date ? formatDateLong(row.date) : 'Date not set'
  const clock = [formatTime(row.startTime), end].filter(Boolean).join('–')

  return (
    <article className="panel meeting-rail-card">
      <div className="meeting-rail-top">
        <h3>{row.name}</h3>
        <span className={`status-pill status-${row.status}`}>{statusLabel(row.status)}</span>
      </div>
      <p>
        {when}
        {clock ? ` · ${clock}` : ''}
      </p>
      {row.description ? <p className="meeting-rail-detail">{row.description}</p> : null}
      <Link className={row.status === 'running' ? 'meeting-hub-join' : 'chip'} to={`/meetings/${row.id}`}>
        {row.status === 'running' ? 'Join meeting' : 'View details'}
      </Link>
    </article>
  )
}

function MeetingCalendar({
  month,
  selected,
  meetings,
  onSelect,
  onMonth,
}: {
  month: Date
  selected: string
  meetings: Meeting[]
  onSelect: (iso: string) => void
  onMonth: (next: Date) => void
}) {
  const marked = useMemo(() => new Set(meetings.map((row) => row.date).filter(Boolean)), [meetings])
  const days = monthMatrix(month)
  const title = month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })

  return (
    <div className="meeting-cal">
      <div className="meeting-cal-bar">
        <button type="button" aria-label="Previous month" onClick={() => onMonth(addMonths(month, -1))}>
          ‹
        </button>
        <strong>{title}</strong>
        <button type="button" aria-label="Next month" onClick={() => onMonth(addMonths(month, 1))}>
          ›
        </button>
      </div>
      <div className="meeting-cal-week" aria-hidden="true">
        {WEEKDAYS.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="meeting-cal-grid">
        {days.map((day) => {
          const iso = isoFromDate(day)
          const outside = day.getMonth() !== month.getMonth()
          const has = marked.has(iso)
          return (
            <button
              key={iso}
              type="button"
              className={`meeting-cal-day${outside ? ' is-outside' : ''}${iso === selected ? ' is-selected' : ''}${has ? ' has-meeting' : ''}`}
              aria-pressed={iso === selected}
              aria-label={formatDateLong(iso)}
              onClick={() => onSelect(iso)}
            >
              {day.getDate()}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function pickFeatured(rows: Meeting[]): Meeting | undefined {
  const running = rows.filter((row) => row.status === 'running').sort(byWhen)
  if (running.length) {
    return running[0]
  }
  const upcoming = rows.filter((row) => row.date && row.status !== 'completed' && row.status !== 'draft').sort(byWhen)
  return upcoming[0]
}

function byWhen(a: Meeting, b: Meeting) {
  return `${a.date}T${a.startTime || '00:00'}`.localeCompare(`${b.date}T${b.startTime || '00:00'}`)
}

function weekdayLabel(iso: string) {
  return parseIsoDate(iso).toLocaleDateString('en-US', { weekday: 'short' })
}

function monthOf(iso: string | undefined) {
  if (!iso) {
    return null
  }
  const date = parseIsoDate(iso)
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function addMonths(date: Date, count: number) {
  return new Date(date.getFullYear(), date.getMonth() + count, 1)
}

function isoFromDate(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function endClock(start: string, minutes: number) {
  const [hours, mins] = start.split(':').map(Number)
  const total = hours * 60 + (mins || 0) + minutes
  const endHours = Math.floor(total / 60) % 24
  const endMinutes = total % 60
  return formatTime(`${String(endHours).padStart(2, '0')}:${String(endMinutes).padStart(2, '0')}`)
}

function monthMatrix(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const start = new Date(first)
  start.setDate(1 - first.getDay())
  const days: Date[] = []
  for (let index = 0; index < 42; index += 1) {
    const day = new Date(start)
    day.setDate(start.getDate() + index)
    days.push(day)
  }
  return days
}

export default MyMeetingsPage
