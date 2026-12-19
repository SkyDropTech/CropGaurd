import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import FarmerLayout from './layouts/FarmerLayout.jsx'
import OfficerLayout from './layouts/OfficerLayout.jsx'
import PortalLanding from './pages/PortalLanding.jsx'
import FarmerHome from './features/farmer/pages/FarmerHome.jsx'
import CapturePage from './features/farmer/pages/CapturePage.jsx'
import AnalyzingPage from './features/farmer/pages/AnalyzingPage.jsx'
import ResultPage from './features/farmer/pages/ResultPage.jsx'
import SuccessPage from './features/farmer/pages/SuccessPage.jsx'
import ReportsPage from './features/farmer/pages/ReportsPage.jsx'
import ReportDetailPage from './features/farmer/pages/ReportDetailPage.jsx'
import HelpPage from './features/farmer/pages/HelpPage.jsx'
import OfficerSectionPage from './features/officer/pages/OfficerSectionPage.jsx'
import ReviewQueuePage from './features/officer/pages/ReviewQueuePage.jsx'
import { LoadingSpinner } from './components/ui/index.jsx'

const OfficerDashboard = lazy(() => import('./features/officer/pages/OfficerDashboard.jsx'))
const SurveillanceMapPage = lazy(() => import('./features/officer/pages/SurveillanceMapPage.jsx'))

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<PortalLanding />} />
      <Route path="/farmer" element={<FarmerLayout />}>
        <Route index element={<FarmerHome />} />
        <Route path="capture" element={<CapturePage />} />
        <Route path="analyzing" element={<AnalyzingPage />} />
        <Route path="result" element={<ResultPage />} />
        <Route path="success" element={<SuccessPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="reports/:reportId" element={<ReportDetailPage />} />
        <Route path="help" element={<HelpPage />} />
        <Route path="*" element={<Navigate to="/farmer" replace />} />
      </Route>
      <Route path="/officer" element={<OfficerLayout />}>
        <Route
          index
          element={(
            <Suspense fallback={<div className="officer-route-loading"><LoadingSpinner label="Loading dashboard…" /></div>}>
              <OfficerDashboard />
            </Suspense>
          )}
        />
        <Route
          path="surveillance-map"
          element={(
            <Suspense fallback={<div className="officer-route-loading"><LoadingSpinner label="Loading surveillance map…" /></div>}>
              <SurveillanceMapPage />
            </Suspense>
          )}
        />
        <Route path="reports" element={<OfficerSectionPage />} />
        <Route path="outbreak-alerts" element={<OfficerSectionPage />} />
        <Route path="review-queue" element={<ReviewQueuePage />} />
        <Route path="advisories" element={<OfficerSectionPage />} />
        <Route path="analytics" element={<OfficerSectionPage />} />
        <Route path="master-data" element={<OfficerSectionPage />} />
        <Route path="users-roles" element={<OfficerSectionPage />} />
        <Route path="settings" element={<OfficerSectionPage />} />
        <Route path="field-map" element={<Navigate to="/officer/surveillance-map" replace />} />
        <Route path="*" element={<Navigate to="/officer" replace />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
