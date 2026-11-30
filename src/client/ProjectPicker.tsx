/** Project switching with delayed, pointer-safe desktop action submenus. */
import { autoUpdate, flip, FloatingFocusManager, FloatingNode, FloatingPortal, FloatingTree, offset, safePolygon,
  shift, useClick, useDismiss, useFloating, useFloatingNodeId, useHover, useInteractions, useRole } from '@floating-ui/react'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { GeoProject, ProjectId } from '../types.ts'
import { DEFAULT_PROJECT_ID } from '../types.ts'
import { GeoIcon } from './GeoIcon.tsx'

type Action = 'rename' | 'domains' | 'delete'
type PickerProps = PropsLocale<'yuanbao-search'> & {
  project: GeoProject
  projects: GeoProject[] | undefined
  disabled: boolean
  onSelect: (project: GeoProject) => void
  onAction: (action: Action, project: GeoProject) => void
  onCreate: () => void
}

function navigate(event: KeyboardEvent<HTMLElement>): void {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
  const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(':scope > button[role="menuitem"]:not(:disabled), :scope > div > button[role="menuitem"]:not(:disabled)')]
    .filter(button => button.getClientRects().length > 0)
  const current = rows.indexOf(document.activeElement as HTMLButtonElement)
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1
    : (current + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length
  event.preventDefault()
  event.stopPropagation()
  rows[next]?.focus()
}

/** Open projects directly; hover or ArrowRight exposes their management actions.
 * @param props - Project data and mutations owned by the workbench.
 * @returns A project trigger and its portaled nested menu.
 */
export function ProjectPicker(props: PickerProps): ReactNode {
  return <FloatingTree><Picker {...props} /></FloatingTree>
}

function Picker({ t, project, projects, disabled, onSelect, onAction, onCreate }: PickerProps): ReactNode {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState<ProjectId>()
  const nodeId = useFloatingNodeId()
  const { refs, floatingStyles, context } = useFloating({ nodeId, open, onOpenChange: (next) => {
    setOpen(next)
    if (!next) setActive(undefined)
  }, placement: 'bottom-end', middleware: [offset(8), flip({ padding: 16 }), shift({ padding: 16 })], whileElementsMounted: autoUpdate })
  const click = useClick(context)
  const dismiss = useDismiss(context)
  const role = useRole(context, { role: 'menu' })
  const { getReferenceProps, getFloatingProps } = useInteractions([click, dismiss, role])
  const close = (): void => { setOpen(false); setActive(undefined) }
  return <FloatingNode id={nodeId}>
    <button type="button" ref={refs.setReference} className="yb-project-trigger" disabled={disabled || !projects}
      {...getReferenceProps()} aria-label={t('projects')}>
      <GeoIcon name="folder" /><span>{project.name ?? t('defaultProject')}</span><GeoIcon name="down" />
    </button>
    {open && <FloatingPortal><FloatingFocusManager context={context} modal={false} returnFocus>
      <div ref={refs.setFloating} style={floatingStyles} className="yb-menu" {...getFloatingProps({ onKeyDown: navigate })}>
        {projects?.map(item => <ProjectRow key={item.id} t={t} project={item} selected={item.id === project.id}
          open={active === item.id} onOpen={(next) => {
            setActive(previous => next ? item.id : previous === item.id ? undefined : previous)
          }}
          onSelect={() => { close(); onSelect(item) }} onAction={(action) => { close(); onAction(action, item) }} />)}
        <button type="button" role="menuitem" className="yb-menu-create" onClick={() => { close(); onCreate() }}>
          <GeoIcon name="add" />{t('newProject')}
        </button>
      </div>
    </FloatingFocusManager></FloatingPortal>}
  </FloatingNode>
}

function ProjectRow({ t, project, selected, open, onOpen, onSelect, onAction }: PropsLocale<'yuanbao-search'> & {
  project: GeoProject
  selected: boolean
  open: boolean
  onOpen: (value: boolean) => void
  onSelect: () => void
  onAction: (action: Action) => void
}): ReactNode {
  const nodeId = useFloatingNodeId()
  const keyboard = useRef(false)
  const { refs, elements, floatingStyles, context } = useFloating({ nodeId, open, onOpenChange: onOpen, placement: 'right-start',
    middleware: [offset(8), flip({ padding: 16 }), shift({ padding: 16, crossAxis: true })], whileElementsMounted: autoUpdate })
  const hover = useHover(context, { mouseOnly: true, delay: { open: 160, close: 240 },
    handleClose: safePolygon({ blockPointerEvents: true, requireIntent: false, buffer: 0 }) })
  const dismiss = useDismiss(context, { bubbles: { escapeKey: false, outsidePress: true } })
  const role = useRole(context, { role: 'menu' })
  const { getReferenceProps, getFloatingProps } = useInteractions([hover, dismiss, role])
  useLayoutEffect(() => {
    if (open && elements.floating && keyboard.current) {
      Array.from(elements.floating.querySelectorAll<HTMLButtonElement>('button')).find(button => button.getClientRects().length > 0)?.focus()
      keyboard.current = false
    }
  }, [open, elements.floating])
  const name = project.name ?? t('defaultProject')
  return <FloatingNode id={nodeId}>
    <div className="yb-project-menu-row">
      <button type="button" ref={refs.setReference} className="yb-project-choice" role="menuitem"
        data-current={selected} {...getReferenceProps({ onClick: onSelect, onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
          if (event.key === 'ArrowRight') { event.preventDefault(); event.stopPropagation(); keyboard.current = true; onOpen(true) }
        } })}>
        <span>{name}</span>{selected && <GeoIcon name="check" />}
      </button>
      <button type="button" className="yb-project-submenu-trigger" aria-label={t('projectActions', { name })}
        aria-haspopup="menu" aria-expanded={open} onClick={() => { keyboard.current = true; onOpen(!open) }}>
        <GeoIcon name="right" />
      </button>
    </div>
    {open && <FloatingPortal><div ref={refs.setFloating} style={floatingStyles} className="yb-menu yb-submenu"
      {...getFloatingProps({ onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'ArrowLeft' || event.key === 'Escape') {
          event.preventDefault(); event.stopPropagation(); onOpen(false)
          if (refs.domReference.current instanceof HTMLElement) refs.domReference.current.focus()
        } else navigate(event)
      } })} aria-label={t('projectActions', { name })}>
      <button type="button" role="menuitem" className="yb-submenu-back" onClick={() => {
        onOpen(false)
        if (refs.domReference.current instanceof HTMLElement) refs.domReference.current.focus()
      }}><GeoIcon name="left" />{t('projects')}</button>
      <button type="button" role="menuitem" onClick={() => { onAction('rename') }}>{t('renameProject')}</button>
      <button type="button" role="menuitem" onClick={() => { onAction('domains') }}>{t('editOfficialDomains')}</button>
      {project.id !== DEFAULT_PROJECT_ID && <button type="button" role="menuitem" onClick={() => { onAction('delete') }}>{t('deleteProject')}</button>}
    </div></FloatingPortal>}
  </FloatingNode>
}
