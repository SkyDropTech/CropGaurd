import { LoaderCircle, Leaf } from 'lucide-react'
import { useEffect, useId } from 'react'

export function Button({ variant = 'primary', size = 'md', className = '', children, type = 'button', ...props }) {
  return <button className={`cg-button cg-button--${variant} cg-button--${size} ${className}`} type={type} {...props}>{children}</button>
}
export function Card({ className = '', children, ...props }) { return <section className={`cg-card ${className}`} {...props}>{children}</section> }
export function Badge({ tone = 'neutral', className = '', children, ...props }) { return <span className={`cg-badge cg-badge--${tone} ${className}`} {...props}>{children}</span> }
export function Input({ label, hint, error, id, className = '', ...props }) {
  const generatedId = useId()
  const inputId = id || props.name || generatedId
  const messageId = `${inputId}-message`
  return <div className="cg-field">{label && <label className="cg-label" htmlFor={inputId}>{label}</label>}<input id={inputId} className={`cg-input ${error ? 'cg-input--error' : ''} ${className}`} aria-invalid={Boolean(error)} aria-describedby={error || hint ? messageId : undefined} {...props} />{(error || hint) && <span className={`cg-hint ${error ? 'cg-hint--error' : ''}`} id={messageId}>{error || hint}</span>}</div>
}
export function Select({ label, hint, error, id, children, className = '', ...props }) {
  const generatedId = useId()
  const selectId = id || props.name || generatedId
  const messageId = `${selectId}-message`
  return <div className="cg-field">{label && <label className="cg-label" htmlFor={selectId}>{label}</label>}<select id={selectId} className={`cg-input cg-select ${error ? 'cg-input--error' : ''} ${className}`} aria-invalid={Boolean(error)} aria-describedby={error || hint ? messageId : undefined} {...props}>{children}</select>{(error || hint) && <span className={`cg-hint ${error ? 'cg-hint--error' : ''}`} id={messageId}>{error || hint}</span>}</div>
}
export function Modal({ open, onClose, title, children, footer, className = '' }) {
  const titleId = useId()
  useEffect(() => {
    if (!open) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, open])
  if (!open) return null
  return <div className="cg-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose?.()}><section className={`cg-modal ${className}`} role="dialog" aria-modal="true" aria-labelledby={titleId}><header className="cg-modal__header"><h2 id={titleId}>{title}</h2><button type="button" className="cg-icon-button" onClick={onClose} aria-label="Close dialog">×</button></header><div className="cg-modal__content">{children}</div>{footer && <footer className="cg-modal__footer">{footer}</footer>}</section></div>
}
export function PageHeader({ eyebrow, title, description, actions }) { return <header className="page-header"><div>{eyebrow && <p className="page-header__eyebrow">{eyebrow}</p>}<h1>{title}</h1>{description && <p className="page-header__description">{description}</p>}</div>{actions && <div className="page-header__actions">{actions}</div>}</header> }
export function LoadingSpinner({ label = 'Loading', size = 22 }) { return <span className="cg-loading" role="status"><LoaderCircle size={size} className="cg-spinner" aria-hidden="true" /><span>{label}</span></span> }
export function EmptyState({ title = 'Nothing here yet', description, action }) { return <div className="cg-empty"><span className="cg-empty__icon"><Leaf size={25} /></span><h3>{title}</h3>{description && <p>{description}</p>}{action}</div> }
export function StatusIndicator({ status = 'neutral', label, className = '' }) { const labels = { success: 'Active', warning: 'Needs attention', danger: 'Critical', neutral: 'Inactive' }; return <span className={`cg-status cg-status--${status} ${className}`}><span className="cg-status__dot" />{label || labels[status] || status}</span> }
