import { ArrowLeft, ArrowRight, Construction, Leaf } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { Card, PageHeader } from '../../../components/ui/index.jsx'

const sections = {
  'surveillance-map': {
    title: 'Surveillance Map',
    description: 'Explore district-level disease patterns and surveillance coverage.',
  },
  reports: {
    title: 'Reports',
    description: 'Review and manage disease reports submitted from the field.',
  },
  'outbreak-alerts': {
    title: 'Outbreak Alerts',
    description: 'Monitor emerging risks and district outbreak alerts.',
  },
  'review-queue': {
    title: 'Review Queue',
    description: 'Prioritize reports that need an agriculture expert review.',
  },
  advisories: {
    title: 'Advisories',
    description: 'Prepare and coordinate crop health guidance for farmers.',
  },
  analytics: {
    title: 'Analytics',
    description: 'Explore trends across crops, diseases, and locations.',
  },
  'master-data': {
    title: 'Master Data',
    description: 'Maintain district, taluka, village, and crop reference data.',
  },
  'users-roles': {
    title: 'Users & Roles',
    description: 'Manage officer access and organizational responsibilities.',
  },
  settings: {
    title: 'Settings',
    description: 'Configure CropGuard workspace preferences.',
  },
}

const actionMessages = {
  upload: 'Field report intake is ready to be added to the Reports workspace.',
  create: 'Advisory drafting is ready to be added to the Advisories workspace.',
  'add-expert': 'Expert assignment is ready to be added to the Review Queue.',
}

export default function OfficerSectionPage() {
  const location = useLocation()
  const sectionKey = location.pathname.split('/').filter(Boolean).at(-1)
  const section = sections[sectionKey] ?? sections.reports
  const params = new URLSearchParams(location.search)
  const search = params.get('search')
  const actionMessage = actionMessages[params.get('mode')]

  return (
    <div className="officer-section-page">
      <PageHeader
        eyebrow="Officer workspace"
        title={section.title}
        description={section.description}
      />
      <Card className="officer-section-placeholder">
        <span className="officer-section-icon"><Construction size={24} /></span>
        <h2>{search ? 'Search results workspace' : actionMessage ? 'Quick action selected' : `${section.title} workspace`}</h2>
        {search ? (
          <p>Showing the reports workspace for <strong>“{search}”</strong>. Detailed search results will appear here when the reports module is implemented.</p>
        ) : (
          <p>{actionMessage || 'This module is a navigation-ready placeholder. Its detailed workflow will be built separately from the dashboard overview.'}</p>
        )}
        <div className="officer-section-actions">
          <Link className="cg-button cg-button--primary cg-button--md" to="/officer">
            <ArrowLeft size={16} /> Back to Dashboard
          </Link>
          <Link className="officer-text-link" to="/officer/surveillance-map">
            Open Surveillance Map <ArrowRight size={15} />
          </Link>
        </div>
        <div className="officer-section-note"><Leaf size={14} /> CropGuard Agriculture Intelligence · Demo workspace</div>
      </Card>
    </div>
  )
}
