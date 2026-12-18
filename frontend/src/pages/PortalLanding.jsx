import { ArrowRight, CheckCircle2, Leaf, MapPinned, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Card } from '../components/ui/index.jsx'

const portals = [
  { title: 'Farmer Portal', audience: 'For growers', description: 'Keep an eye on your crops, explore field insights, and get support when it matters.', to: '/farmer', icon: Leaf, tone: 'farmer', points: ['Crop health and field updates', 'Local guidance in your language'] },
  { title: 'Officer Portal', audience: 'For field teams', description: 'Coordinate field visits and help farming communities respond to crop risks.', to: '/officer', icon: ShieldCheck, tone: 'officer', points: ['Community and field overview', 'Tools for coordinated support'] },
]

export default function PortalLanding() {
  return <main className="landing"><nav className="landing-nav"><Link to="/" className="brand"><span className="brand__mark"><Leaf size={21} /></span><span>CropGuard</span></Link><Badge tone="success"><span className="online-dot" />Foundation preview</Badge></nav>
    <section className="landing-hero"><span className="hero-icon"><Leaf size={21} /></span><p className="hero-kicker">A healthier harvest starts here</p><h1>Protection for every<br /><span>field and farmer.</span></h1><p className="hero-copy">CropGuard brings farmers and field officers together with practical tools to protect crops and build resilient communities.</p><div className="hero-pills"><span><CheckCircle2 size={16} /> Built for the field</span><span><MapPinned size={16} /> Local by design</span></div></section>
    <section className="portal-section"><div className="portal-section__heading"><div><p className="section-kicker">GET STARTED</p><h2>Choose your workspace</h2></div><p>Pick a portal to explore the CropGuard experience.</p></div><div className="portal-cards">{portals.map(({ title, audience, description, to, icon: Icon, tone, points }) => <Card className={`portal-card portal-card--${tone}`} key={to}><div className="portal-card__top"><span className="portal-card__icon"><Icon size={22} /></span><Badge tone={tone === 'farmer' ? 'success' : 'info'}>{audience}</Badge></div><h3>{title}</h3><p className="portal-card__description">{description}</p><ul>{points.map((point) => <li key={point}><CheckCircle2 size={16} />{point}</li>)}</ul><Link className="cg-button cg-button--primary cg-button--md portal-card__button" to={to}>Open {title}<ArrowRight size={17} /></Link></Card>)}</div></section>
    <footer className="landing-footer"><span><Leaf size={15} /> CropGuard</span><span>Growing a stronger future, together.</span></footer></main>
}
