/** Register the Yuanbao settings page and search workbench as reversible Client effects. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { dictionaries, NS, type CopyKey } from './locales.ts'
import { Settings } from './Settings.tsx'
import { SidebarIcon, Workbench } from './Workbench.tsx'
import styles from './workbench.css?inline'
import articleStyles from './article-editor.css?inline'
import fontStyles from './geist.css?inline'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Yuanbao search workbench and credential form. */
    'yuanbao-search': CopyKey
  }
}

/** Services owning the Client contributions and interface copy. */
export const inject = ['slots', 'locale']

/** Mount both plugin surfaces under their shell-owned slots.
 * @param ctx - Client context owning navigation and settings registrations.
 */
export function apply(ctx: Context): void {
  const panel = NS as MainPanelId
  ctx.effect(() => ctx.locale.register(NS, dictionaries), 'yuanbao-search: dictionaries')
  ctx.effect(() => {
    const style = document.createElement('style')
    style.textContent = fontStyles + '\n' + styles + '\n' + articleStyles
    document.head.append(style)
    return () => { style.remove() }
  }, 'yuanbao-search: styles')
  const t = ctx.locale.bind(NS)
  ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: panel, locale: NS }, Workbench))
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist', id: panel, order: 20, locale: NS, label: () => t('title'),
  }, SidebarIcon))
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section', id: NS, order: 60, label: () => t('title'), locale: NS,
  }, Settings))
}
