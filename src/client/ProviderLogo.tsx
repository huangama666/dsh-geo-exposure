/** Identify a search platform with its original brand mark and localized name. */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { ReactNode } from 'react'
import type { Provider } from '../types.ts'
import baidu from './assets/baidu.png'
import deepseek from './assets/deepseek.png'
import doubao from './assets/doubao.png'
import glm from './assets/glm.png'
import kimi from './assets/kimi.png'
import quark from './assets/quark.png'
import yuanbao from './assets/yuanbao.png'
import { providerLabels } from './locales.ts'

const logos = { baidu, deepseek, doubao, glm, kimi, quark, yuanbao } satisfies Record<Provider, string>

/** Identify a platform in a compact search result or history row.
 * @param props - Provider and locale for the visible name.
 * @returns The platform mark with its accessible name.
 */
export function ProviderLogo({ t, provider }: PropsLocale<'yuanbao-search'> & { provider: Provider }): ReactNode {
  const name = t(providerLabels[provider])
  return <span className="yb-provider-logo">
    <span className="yb-provider-mark"><img src={logos[provider]} alt="" width={18} height={18} /></span><span>{name}</span>
  </span>
}
