import { useEffect } from 'react'
import { useLocation, Outlet, Link, NavLink } from 'react-router-dom'
import { ArrowLeft, Bell, CloudOff, CloudUpload, CircleHelp, FileText, House, Leaf, Wifi } from 'lucide-react'
import { FarmerProvider } from './FarmerContext.jsx'
import { useFarmer } from './useFarmer.js'
import { translate } from './translations.js'
import './farmer.css'

const pageTitles = {
  '/farmer/capture': 'captureTitle',
  '/farmer/analyzing': 'analyzingOnDeviceTitle',
  '/farmer/result': 'resultOnDeviceTitle',
  '/farmer/success': 'successTitle',
  '/farmer/reports': 'reportsTitle',
  '/farmer/help': 'helpTitle',
}

function FarmerFrame() {
  const { isOnline, language, pendingSyncCount, setLanguage } = useFarmer()
  const { pathname } = useLocation()
  const t = (key) => translate(language, key)
  const isHome = pathname === '/farmer'
  const reportDetail = pathname.startsWith('/farmer/reports/')
  const titleKey = reportDetail ? 'reportDetails' : pageTitles[pathname]
  const navItems = [
    { to: '/farmer', label: t('home'), icon: House, end: true },
    { to: '/farmer/reports', label: t('reports'), icon: FileText },
    { to: '/farmer/help', label: t('help'), icon: CircleHelp },
  ]

  useEffect(() => {
    document.documentElement.lang = language
    return () => {
      document.documentElement.lang = 'en'
    }
  }, [language])

  return (
    <div className={`farmer-app${isHome ? ' farmer-app--home' : ''}`}>
      <header className="farmer-header">
        <div className="farmer-header__inner">
          {isHome ? (
            <Link aria-label={t('appName')} className="farmer-brand" to="/farmer">
              <span className="farmer-brand__mark">
                <Leaf aria-hidden="true" size={23} />
              </span>
              <span className="farmer-brand__copy">
                <strong>{t('appName')}</strong>
                <small>{t('tagline')}</small>
              </span>
            </Link>
          ) : (
            <div className="farmer-page-brand">
              <Link
                aria-label={t('back')}
                className="farmer-back"
                to="/farmer"
              >
                <ArrowLeft aria-hidden="true" size={20} />
              </Link>
              <span className="farmer-brand__mark farmer-brand__mark--small">
                <Leaf aria-hidden="true" size={18} />
              </span>
              <span className="farmer-page-brand__title">
                <strong>{t('appName')}</strong>
                <small>{titleKey ? t(titleKey) : t('reportDetails')}</small>
              </span>
            </div>
          )}

          <div className="farmer-header__actions">
            <span
              className={`farmer-connectivity ${isOnline ? 'is-online' : 'is-offline'}`}
              role="status"
            >
              {isOnline ? (
                <Wifi aria-hidden="true" size={14} />
              ) : (
                <CloudOff aria-hidden="true" size={14} />
              )}
              <span>{isOnline ? t('onlineStatus') : t('offlineStatus')}</span>
            </span>
            {pendingSyncCount > 0 && (
              <Link
                aria-label={`${pendingSyncCount} ${t('pendingSyncLabel')}`}
                className="farmer-pending-sync"
                to="/farmer/reports"
              >
                <CloudUpload aria-hidden="true" size={14} />
                <span>{pendingSyncCount}</span>
              </Link>
            )}
            <button
              aria-label={t('switchLanguage')}
              className="farmer-language"
              onClick={() => setLanguage(language === 'mr' ? 'en' : 'mr')}
              type="button"
            >
              {t('language')}
            </button>
            {isHome && (
              <Link
                aria-label={t('notifications')}
                className="farmer-notifications"
                to="/farmer/reports"
              >
                <Bell aria-hidden="true" size={20} />
                <span aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="farmer-main">
        <Outlet />
      </main>

      <nav aria-label={t('navigation')} className="farmer-bottom-nav">
        <div className="farmer-bottom-nav__inner">
          {navItems.map(({ end, icon: Icon, label, to }) => (
            <NavLink
              aria-label={label}
              className={({ isActive }) =>
                `farmer-bottom-nav__item${isActive ? ' is-active' : ''}`
              }
              end={end}
              key={to}
              to={to}
            >
              <Icon aria-hidden="true" size={21} strokeWidth={2} />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}

export default function FarmerLayout() {
  return (
    <FarmerProvider>
      <FarmerFrame />
    </FarmerProvider>
  )
}
