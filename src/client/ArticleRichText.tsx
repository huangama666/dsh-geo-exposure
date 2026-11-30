/** Rich article editing with Markdown retained for preview and export. */
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { TableKit } from '@tiptap/extension-table'
import { Markdown } from '@tiptap/markdown'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import { StarterKit } from '@tiptap/starter-kit'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { GeoModal as Modal } from './GeoModal.tsx'
import { GeoIcon } from './GeoIcon.tsx'
import type { CopyKey } from './locales.ts'

const formattingIcons = {
  richBold: 'bold', richItalic: 'italic', richCode: 'code', richCodeBlock: 'codeBlock', richBulletList: 'list',
  richLink: 'link', richUnlink: 'unlink', richQuote: 'quote', richUndo: 'undo', richRedo: 'redo',
} as const

function allowedLink(value: string): boolean {
  return /^(https?:\/\/|mailto:|#)\S+$/iu.test(value)
}

/** Edit a Markdown article as formatted text without replacing selection on parent updates.
 * @param props - Markdown value, localized controls, and the edit callback.
 * @returns Formatting toolbar, editable article, and link dialog.
 */
export function ArticleRichText({ t, labelledBy, value, disabled, onChange }: PropsLocale<'yuanbao-search'> & {
  labelledBy: string
  value: string
  disabled: boolean
  onChange: (markdown: string) => void
}): ReactNode {
  const id = useId()
  const lastValue = useRef(value)
  const [linkOpen, setLinkOpen] = useState(false)
  const [link, setLink] = useState('')
  const [linkError, setLinkError] = useState(false)
  const editor = useEditor({
    extensions: [StarterKit.configure({
      underline: false,
      link: { openOnClick: false, isAllowedUri: allowedLink },
    }), Markdown, TableKit],
    content: value,
    contentType: 'markdown',
    editable: !disabled,
    editorProps: { attributes: {
      class: 'yb-rich-document', role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': labelledBy,
    } },
    onUpdate: ({ editor: current }) => {
      const markdown = current.getMarkdown()
      lastValue.current = markdown
      onChange(markdown)
    },
  })
  useEffect(() => {
    if (value !== lastValue.current) {
      editor.commands.setContent(value, { contentType: 'markdown', emitUpdate: false })
      lastValue.current = value
    }
  }, [editor, value])
  useEffect(() => { editor.setEditable(!disabled, false) }, [editor, disabled])
  const state = useEditorState({ editor, selector: ({ editor: current }) => ({
    bold: current.isActive('bold'), italic: current.isActive('italic'), strike: current.isActive('strike'),
    code: current.isActive('code'), bulletList: current.isActive('bulletList'), orderedList: current.isActive('orderedList'),
    blockquote: current.isActive('blockquote'), codeBlock: current.isActive('codeBlock'),
    link: current.isActive('link'), table: current.isActive('table'), selectionEmpty: current.state.selection.empty,
    heading: [1, 2, 3, 4, 5, 6].find(level => current.isActive('heading', { level })) ?? 0,
    undo: current.can().undo(), redo: current.can().redo(),
  }) })

  function control(label: CopyKey, action: () => void, pressed?: boolean, unavailable = false): ReactNode {
    const icon = label in formattingIcons ? formattingIcons[label as keyof typeof formattingIcons] : undefined
    return <Button type="button" size="sm" variant={pressed ? 'outline' : 'ghost'} aria-pressed={pressed}
      className={icon ? 'yb-format-icon' : undefined} aria-label={t(label)} title={t(label)}
      disabled={disabled || unavailable} onMouseDown={(event) => { event.preventDefault() }} onClick={action}>
      {icon ? <GeoIcon name={icon} /> : t(label)}
    </Button>
  }

  function applyLink(): void {
    const href = link.trim()
    if (!allowedLink(href)) { setLinkError(true); return }
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
    setLinkOpen(false)
  }

  return <div className="yb-rich-editor" data-disabled={disabled}>
    <div className="yb-rich-toolbar" role="group" aria-label={t('richToolbar')}>
      <select aria-label={t('richBlock')} disabled={disabled} value={state.heading} onChange={(event) => {
        const level = Number(event.target.value)
        if (level === 0) editor.chain().focus().setParagraph().run()
        else if (level === 1 || level === 2 || level === 3 || level === 4 || level === 5 || level === 6) {
          editor.chain().focus().setHeading({ level }).run()
        }
      }}>
        <option value={0}>{t('richParagraph')}</option>
        <option value={1}>{t('richHeading1')}</option><option value={2}>{t('richHeading2')}</option>
        <option value={3}>{t('richHeading3')}</option><option value={4}>{t('richHeading4')}</option>
        <option value={5}>{t('richHeading5')}</option><option value={6}>{t('richHeading6')}</option>
      </select>
      {control('richUndo', () => { editor.chain().focus().undo().run() }, undefined, !state.undo)}
      {control('richRedo', () => { editor.chain().focus().redo().run() }, undefined, !state.redo)}
      {control('richBold', () => { editor.chain().focus().toggleBold().run() }, state.bold)}
      {control('richItalic', () => { editor.chain().focus().toggleItalic().run() }, state.italic)}
      {control('richStrike', () => { editor.chain().focus().toggleStrike().run() }, state.strike)}
      {control('richCode', () => { editor.chain().focus().toggleCode().run() }, state.code)}
      {control('richBulletList', () => { editor.chain().focus().toggleBulletList().run() }, state.bulletList)}
      {control('richOrderedList', () => { editor.chain().focus().toggleOrderedList().run() }, state.orderedList)}
      {control('richQuote', () => { editor.chain().focus().toggleBlockquote().run() }, state.blockquote)}
      {control('richCodeBlock', () => { editor.chain().focus().toggleCodeBlock().run() }, state.codeBlock)}
      {control('richLink', () => {
        const href: unknown = editor.getAttributes('link').href
        setLink(typeof href === 'string' ? href : '')
        setLinkError(false)
        setLinkOpen(true)
      }, state.link, state.selectionEmpty && !state.link)}
      {state.link && control('richUnlink', () => { editor.chain().focus().extendMarkRange('link').unsetLink().run() })}
      {control('richTable', () => { editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() }, undefined, state.table)}
      {state.table && <>
        {control('richAddRow', () => { editor.chain().focus().addRowAfter().run() })}
        {control('richAddColumn', () => { editor.chain().focus().addColumnAfter().run() })}
        {control('richDeleteTable', () => { editor.chain().focus().deleteTable().run() })}
      </>}
    </div>
    <EditorContent editor={editor} />
    <Modal open={linkOpen} onClose={() => { setLinkOpen(false) }} closeLabel={t('closeProjectDialog')}
      title={t('richLink')} footer={<>
        <Button type="button" variant="outline" onClick={() => { setLinkOpen(false) }}>{t('cancel')}</Button>
        <Button type="button" variant="primary" disabled={disabled} onClick={applyLink}>{t('richLinkApply')}</Button>
      </>}>
      <label className="yb-rich-link" htmlFor={`${id}-link`}>{t('richLinkUrl')}
        <Input id={`${id}-link`} value={link} data-modal-autofocus="" aria-invalid={linkError}
          aria-describedby={linkError ? `${id}-error` : undefined} onChange={(event) => { setLink(event.target.value); setLinkError(false) }} />
      </label>
      {linkError && <p id={`${id}-error`} className="yb-error" role="alert">{t('richLinkInvalid')}</p>}
    </Modal>
  </div>
}
