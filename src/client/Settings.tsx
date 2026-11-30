/** Password entry in the native Harness Settings modal. */
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ApiError, credential } from './api.ts'
import type { CopyKey } from './locales.ts'
import type { CredentialProvider, CredentialStatus, SearchError } from '../types.ts'

const keyFields: Record<CredentialProvider, { labelKey: CopyKey; hint: CopyKey; link: CopyKey; url: string }> = {
  deepseek: { labelKey: 'deepseekKey', hint: 'deepseekKeyHint', link: 'deepseekKeyDocs', url: 'https://platform.deepseek.com/api_keys' },
  yuanbao: { labelKey: 'yuanbaoKey', hint: 'keyHint', link: 'keyDocs', url: 'https://console.cloud.tencent.com/wsa' },
  glm: { labelKey: 'glmKey', hint: 'glmKeyHint', link: 'glmKeyDocs', url: 'https://bigmodel.cn/apikey/platform' },
  doubao: { labelKey: 'doubaoKey', hint: 'doubaoKeyHint', link: 'doubaoKeyDocs', url: 'https://console.volcengine.com/search-infinity/api-key?tab=post_paid' },
  kimi: { labelKey: 'kimiKey', hint: 'kimiKeyHint', link: 'kimiKeyDocs', url: 'https://platform.kimi.com/console/api-keys' },
  baidu: { labelKey: 'baiduKey', hint: 'baiduKeyHint', link: 'baiduKeyDocs', url: 'https://cloud.baidu.com/doc/qianfan-api/s/Jmwbl4qxs' },
}

/** Render key presence and accept an explicit replacement or removal.
 * @param props - Locale supplied by the settings slot.
 * @returns Credential form for this activation.
 */
export function Settings({ t }: PropsLocale<'yuanbao-search'>): ReactNode {
  return <div className="yb-settings-stack">
    <CredentialForm provider="deepseek" t={t} />
    <CredentialForm provider="yuanbao" t={t} />
    <CredentialForm provider="glm" t={t} />
    <CredentialForm provider="doubao" t={t} />
    <CredentialForm provider="kimi" t={t} />
    <CredentialForm provider="baidu" t={t} />
  </div>
}

function CredentialForm({ provider, t }: PropsLocale<'yuanbao-search'> & { provider: CredentialProvider }): ReactNode {
  const id = useId()
  const field = keyFields[provider]
  const [credentialStatus, setCredentialStatus] = useState<CredentialStatus>()
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<SearchError>()
  const [saved, setSaved] = useState<'keySaved' | 'keyCleared'>()
  const active = useRef<AbortController>()
  useEffect(() => {
    const controller = new AbortController()
    active.current = controller
    void credential(provider, controller.signal).then((status) => {
      if (!controller.signal.aborted) setCredentialStatus(status)
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof ApiError ? reason.code : 'unavailable')
    })
    return () => active.current?.abort()
  }, [provider])

  async function save(next: string | null): Promise<void> {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setError(undefined)
    setSaved(undefined)
    try {
      const status = await credential(provider, controller.signal, next)
      if (controller.signal.aborted) return
      setCredentialStatus(status)
      setKey('')
      setSaved(status.configured ? 'keySaved' : 'keyCleared')
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof ApiError ? reason.code : 'unavailable')
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return <form className="yb-settings" onSubmit={(event) => {
    event.preventDefault()
    if (key.trim() && !busy) void save(key)
  }}>
    <div className="yb-settings-heading">
      <label htmlFor={id}>{t(field.labelKey)}</label>
      <span className="yb-badge" role="status">{t(credentialStatus === undefined && !error ? 'loading' : credentialStatus?.configured ? 'configured' : credentialStatus?.harnessAccount ? 'usingHarnessAccount' : 'unconfigured')}</span>
    </div>
    <Input id={id} type="password" value={key} onChange={(event) => { setKey(event.target.value); setSaved(undefined) }}
      autoComplete="new-password" spellCheck={false} maxLength={256} placeholder={t(field.hint)} disabled={busy} />
    <div className="yb-actions">
      <Button type="submit" variant="primary" disabled={!key.trim() || busy}>{t(busy ? 'saving' : 'save')}</Button>
      {credentialStatus?.configured && <Button className="yb-intent" variant="outline" disabled={busy} onClick={() => { void save(null) }}>{t('clear')}</Button>}
    </div>
    {saved && <p role="status" className="yb-muted">{t(saved)}</p>}
    {error && <p role="alert" className="yb-error">{t(provider === 'glm' && error === 'invalid' ? 'glmKeyInvalid' : error)}</p>}
    <a className="yb-link yb-intent" href={field.url} target="_blank" rel="noreferrer">{t(field.link)}</a>
  </form>
}
