/** Reicon glyphs share one visual size throughout the GEO plugin. */
import { Add, ChevronDown, ArrowLeft, ChevronRight, Check, Xmark, Folder, Globe, History, Search3,
  Bold, Italic, Code, CodeSquare, List, Link, LinkOff, QuoteDown, Undo, Redo } from 'reicon-react'
import type { ReactNode } from 'react'

const icons = { add: Add, down: ChevronDown, left: ArrowLeft, right: ChevronRight, check: Check,
  close: Xmark, folder: Folder, globe: Globe, history: History, search: Search3,
  bold: Bold, italic: Italic, code: Code, codeBlock: CodeSquare, list: List, link: Link,
  unlink: LinkOff, quote: QuoteDown, undo: Undo, redo: Redo }

/** Render an 18px outline icon in a transparent 24px frame.
 * @param props - Glyph selected by the owning control.
 * @returns Decorative icon; the parent control supplies its accessible name.
 */
export function GeoIcon({ name }: { name: keyof typeof icons }): ReactNode {
  const Icon = icons[name]
  return <span className="yb-icon" aria-hidden="true"><Icon size={18} strokeWidth={1.5} weight="Outline" /></span>
}
