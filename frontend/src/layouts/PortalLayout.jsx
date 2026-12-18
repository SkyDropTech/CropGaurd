import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Leaf, Menu, X, LayoutDashboard, MapPinned, CircleUserRound } from 'lucide-react'

export default function PortalLayout({ audience, homePath }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  const isFarmer = audience === 'Farmer'
  const links = [{ to: homePath, label: 'Overview', icon: LayoutDashboard, end: true }, { to: `${homePath}/field-map`, label: 'Field map', icon: MapPinned }]
  return <div className={`portal-shell portal-shell--${audience.toLowerCase()}`}>
    <aside className={`portal-sidebar ${menuOpen ? 'portal-sidebar--open' : ''}`}>
      <Link className="brand" to="/"><span className="brand__mark"><Leaf size={21} /></span><span>CropGuard<small>{audience} portal</small></span></Link>
      <p className="sidebar-label">WORKSPACE</p><nav className="sidebar-nav" aria-label={`${audience} navigation`}>{links.map(({ to, label, icon: Icon, end }) => <NavLink key={label} to={to} end={end} onClick={() => setMenuOpen(false)} className={({ isActive }) => `sidebar-link ${isActive ? 'sidebar-link--active' : ''}`}><Icon size={18} />{label}</NavLink>)}</nav>
      <div className="sidebar-bottom"><Link to="/" className="sidebar-link"><CircleUserRound size={18} />Change portal</Link></div>
    </aside>
    {menuOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
    <div className="portal-main"><header className="portal-topbar"><button className="mobile-menu" aria-label={menuOpen ? 'Close menu' : 'Open menu'} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button><span className="topbar-context">{audience} workspace</span><div className="topbar-user"><span className="topbar-avatar">{isFarmer ? 'F' : 'O'}</span><span>{isFarmer ? 'Farmer account' : 'Officer account'}</span></div></header><main className="portal-content" key={location.pathname}><Outlet /></main></div>
  </div>
}
