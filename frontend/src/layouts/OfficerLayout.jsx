import { useState } from 'react'
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarDays,
  ChevronDown,
  ClipboardCheck,
  Database,
  FileText,
  LayoutDashboard,
  Leaf,
  Map,
  Megaphone,
  Menu,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import '../features/officer/officer.css'

const navigationGroups = [
  {
    label: 'OVERVIEW',
    links: [{ to: '/officer', label: 'Dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    label: 'SURVEILLANCE',
    links: [
      { to: '/officer/surveillance-map', label: 'Surveillance Map', icon: Map },
      { to: '/officer/reports', label: 'Reports', icon: FileText },
      { to: '/officer/outbreak-alerts', label: 'Outbreak Alerts', icon: AlertTriangle, count: '6' },
      { to: '/officer/review-queue', label: 'Review Queue', icon: ClipboardCheck, count: '12' },
      { to: '/officer/advisories', label: 'Advisories', icon: Megaphone },
      { to: '/officer/analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'ADMINISTRATION',
    links: [
      { to: '/officer/master-data', label: 'Master Data', icon: Database },
      { to: '/officer/users-roles', label: 'Users & Roles', icon: Users },
      { to: '/officer/settings', label: 'Settings', icon: Settings },
    ],
  },
]

export default function OfficerLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [dateRange, setDateRange] = useState('week')
  const location = useLocation()
  const navigate = useNavigate()

  function submitSearch(event) {
    event.preventDefault()
    const query = search.trim()
    if (query) navigate(`/officer/reports?search=${encodeURIComponent(query)}`)
  }

  return (
    <div className="portal-shell portal-shell--officer">
      <aside className={`portal-sidebar ${menuOpen ? 'portal-sidebar--open' : ''}`}>
        <Link className="brand officer-brand" to="/officer" onClick={() => setMenuOpen(false)}>
          <span className="brand__mark"><Leaf size={22} /></span>
          <span>CropGuard<small>Crop Disease Surveillance</small></span>
        </Link>
        <nav className="officer-sidebar-nav" aria-label="Officer navigation">
          {navigationGroups.map((group) => (
            <div className="officer-nav-group" key={group.label}>
              <p className="sidebar-label">{group.label}</p>
              {group.links.map(({ to, label, icon: Icon, count, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) => `sidebar-link ${isActive ? 'sidebar-link--active' : ''}`}
                >
                  <Icon size={18} aria-hidden="true" />
                  <span>{label}</span>
                  {count && <span className="officer-nav-count">{count}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <Link to="/" className="sidebar-link" onClick={() => setMenuOpen(false)}>
            <Leaf size={18} aria-hidden="true" />
            <span>Change portal</span>
          </Link>
        </div>
      </aside>

      {menuOpen && (
        <button
          type="button"
          className="sidebar-scrim"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <div className="portal-main">
        <header className="portal-topbar officer-topbar">
          <button
            type="button"
            className="mobile-menu"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <span className="officer-mobile-context">Officer Workspace</span>
          <form className="officer-search" role="search" onSubmit={submitSearch}>
            <Search size={17} aria-hidden="true" />
            <input
              aria-label="Search districts, talukas, villages or reports"
              placeholder="Search district, taluka, village or report..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <button type="submit" className="officer-search-submit" aria-label="Submit search">
              <span>Search</span>
            </button>
          </form>
          <label className="officer-date-select">
            <CalendarDays size={17} aria-hidden="true" />
            <span className="visually-hidden">Dashboard date range</span>
            <select value={dateRange} onChange={(event) => setDateRange(event.target.value)}>
              <option value="week">This Week (10 – 16 Dec 2026)</option>
              <option value="last-week">Last Week (03 – 09 Dec 2026)</option>
              <option value="month">Last 30 Days</option>
            </select>
            <ChevronDown size={15} aria-hidden="true" />
          </label>
          <div className="officer-notification-wrap">
            <button
              type="button"
              className="officer-icon-button"
              aria-label="Notifications"
              aria-expanded={notificationsOpen}
              onClick={() => setNotificationsOpen((open) => !open)}
            >
              <Bell size={19} aria-hidden="true" />
              <span className="officer-notification-dot" />
            </button>
            {notificationsOpen && (
              <div className="officer-notification-panel" role="dialog" aria-label="Recent notifications">
                <div className="officer-notification-heading">
                  <strong>Notifications</strong><span>3 new</span>
                </div>
                <p><AlertTriangle size={15} /> High-risk alert in Baramati, Pune</p>
                <p><ClipboardCheck size={15} /> 12 reports are awaiting review</p>
                <p><Megaphone size={15} /> Advisory draft is ready to review</p>
                <Link to="/officer/outbreak-alerts" onClick={() => setNotificationsOpen(false)}>
                  View outbreak alerts
                </Link>
              </div>
            )}
          </div>
          <div className="officer-profile" aria-label="Agriculture Officer, Pune Division">
            <span className="officer-profile-avatar">A</span>
            <span className="officer-profile-copy"><strong>Agri. Officer</strong><small>Pune Division</small></span>
            <ChevronDown size={15} aria-hidden="true" />
          </div>
        </header>
        <main className="portal-content officer-content" key={location.pathname}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
