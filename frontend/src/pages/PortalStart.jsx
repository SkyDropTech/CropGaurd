import { useLocation } from 'react-router-dom'
import { ArrowRight, Sprout } from 'lucide-react'
import { Button, Card, EmptyState, PageHeader } from '../components/ui/index.jsx'

export default function PortalStart({ audience }) {
  const isFarmer = audience === 'Farmer'
  const location = useLocation()
  const section = location.pathname.endsWith('/field-map') ? 'Field map' : 'Overview'
  return <><PageHeader eyebrow={`${audience} workspace`} title={section} description={isFarmer ? 'Your growing season, in one place.' : 'Tools to support growers in your area.'} actions={<Button variant="secondary"><Sprout size={17} /> Explore CropGuard</Button>} /><Card className="portal-placeholder"><EmptyState title={`${section} is ready for your next step`} description="This page is a foundation placeholder. Dashboard features will be added in a later build." action={<Button variant="ghost">View foundation <ArrowRight size={16} /></Button>} /></Card></>
}
