/** GEO dialog chrome uses the shell's modal lifecycle and focus ownership. */
import { Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode } from 'react'
import { GeoIcon } from './GeoIcon.tsx'

/** Render a GEO dialog with shared focus containment and localized controls.
 * @param props - Dialog state, title, content and actions.
 * @returns A body-portaled modal while open.
 */
export function GeoModal({ open, onClose, closeLabel, title, description, children, footer, className = '', tone }: {
  open: boolean
  onClose: () => void
  closeLabel: string
  title: string
  description?: string | undefined
  children?: ReactNode
  footer?: ReactNode
  className?: string
  tone?: 'warning'
}): ReactNode {
  return <Modal open={open} onClose={onClose} title={title} headless className={`yb-dialog ${className}`} backdropBlur={false}>
    <header className="yb-dialog-heading"><h2>{title}</h2>
      <button type="button" className="yb-icon-button" onClick={onClose} aria-label={closeLabel} title={closeLabel}><GeoIcon name="close" /></button>
    </header>
    {description && <p className="yb-dialog-confirmation" data-tone={tone}>{description}</p>}
    {children && <div className="yb-dialog-body">{children}</div>}
    {footer && <footer className="yb-dialog-actions">{footer}</footer>}
  </Modal>
}
