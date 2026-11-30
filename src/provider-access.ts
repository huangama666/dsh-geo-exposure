/** Per-provider credential access, request deadline, and cancellation. */
import type { SearchError } from './types.ts'

const MAX_RESPONSE_BYTES = 8 * 1024 * 1024

/** Read JSON within the search provider response size limit.
 * @param response - Upstream HTTP response.
 * @returns Parsed JSON, or undefined for a missing or oversized body.
 */
export async function readProviderJson(response: Response): Promise<unknown> {
  const reader = response.body?.getReader()
  if (!reader) return undefined
  const chunks: Uint8Array[] = []
  let bytes = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return JSON.parse(Buffer.concat(chunks, bytes).toString('utf8'))
      bytes += value.byteLength
      if (bytes > MAX_RESPONSE_BYTES) {
        await reader.cancel()
        return undefined
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
}

/** Read object fields from JSON while rejecting arrays and primitives.
 * @param value - Parsed JSON value.
 * @returns Named object fields, or an empty object for other values.
 */
export function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : {}
}

/** Read a text field.
 * @param value - Provider metadata value.
 * @returns Provider text, or an empty string when missing or malformed.
 */
export function string(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

/** Normalize a provider link for display or page fetch.
 * @param value - Provider or caller URL.
 * @returns A normalized HTTP(S) URL without embedded credentials, or an empty string.
 */
export function publicUrl(value: unknown): string {
  const url = URL.parse(string(value))
  return url?.hostname && (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password ? url.href : ''
}

/** Validate a provider score on its native scale.
 * @param value - Provider score.
 * @param max - Inclusive upper bound.
 * @returns A finite score within the inclusive bounds, or undefined.
 */
export function score(value: unknown, max: number): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max ? value : undefined
}

/** Return uncached JSON from an owner-only route.
 * @param body - JSON response fields.
 * @param status - HTTP status, defaulting to 200.
 * @returns The uncached response.
 */
export function reply(body: object, status = 200): Response {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
}

/** Return a stable error code without exposing upstream error text.
 * @param error - Localizable failure code.
 * @param status - HTTP status.
 * @param requestId - Optional sanitized provider request identifier.
 * @returns The uncached error response.
 */
export function failure(error: SearchError, status: number, requestId?: string): Response {
  return reply({ error, ...(requestId ? { requestId } : {}) }, status)
}

/** Decode the JSON body of an authenticated search route request.
 * @param request - Buffered Host request.
 * @returns The decoded body, or undefined for a missing or invalid JSON request.
 */
export async function readJsonBody(request: Request): Promise<unknown> {
  if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') return undefined
  try { return await request.json() } catch (_error) { return undefined }
}

/** Durable storage for a provider key. */
export interface ProviderKeyStore {
  /** Read the current key for one operation. */
  read: () => Promise<string | undefined>
  /** Commit a replacement or clear the key when passed null. */
  write: (key: string | null) => Promise<void>
}

/** Create credential and request handlers for a single provider.
 * @param fetchUpstream - Fetch transport.
 * @param timeoutMs - Deadline covering headers and body.
 * @param keys - Durable key storage for this provider.
 * @param options - Provider-specific key validation and optional endpoint-scoped Harness account access.
 * @returns The settings route, request runner, and activation disposer.
 */
export function createProviderAccess(fetchUpstream: typeof fetch, timeoutMs: number, keys: ProviderKeyStore, options?: {
  account?: { searchEndpoint: string; resolveToken: (endpoint: string) => Promise<string | undefined> }
  validKey?: (key: string) => boolean
}) {
  const account = options?.account
  const validKey = options?.validKey ?? ((key: string) => /^sk-[A-Za-z0-9_-]{3,253}$/.test(key))
  const activation = new AbortController()
  let keyScope = new AbortController()
  const disposed = () => activation.signal.aborted
  return {
    async settings(this: void, request: Request): Promise<Response> {
      try {
        if (request.method === 'POST') {
          const { key } = record(await readJsonBody(request))
          if (disposed() || request.signal.aborted) return failure('unavailable', 503)
          const value = typeof key === 'string' ? key.trim() : key
          if (value !== null && (typeof value !== 'string' || !validKey(value))) return failure('invalid', 400)
          await keys.write(value)
          const previous = keyScope
          keyScope = new AbortController()
          previous.abort()
        }
        if (disposed()) return failure('unavailable', 503)
        const configured = (await keys.read()) !== undefined
        const accountToken = !configured && account
          ? await account.resolveToken(account.searchEndpoint).catch(() => undefined)
          : undefined
        return disposed() ? failure('unavailable', 503) : reply({ configured,
          ...(account ? { harnessAccount: !configured && Boolean(accountToken) } : {}) })
      } catch (_error) {
        return failure('credentialUnavailable', 503)
      }
    },
    async run<Input extends object>(this: void, request: Request, endpoint: string, parse: (body: unknown) => Input | undefined,
      respond: (response: Response, key: string, input: Input) => Promise<Response>): Promise<Response> {
      if (disposed()) return failure('unavailable', 503)
      const scope = keyScope.signal
      let apiKey: string | undefined
      try {
        apiKey = await keys.read()
      } catch (_error) {
        return failure('credentialUnavailable', 503)
      }
      if (!apiKey && !account) return failure('missingKey', 409)
      const input = parse(await readJsonBody(request))
      if (!input) return failure('invalid', 400)
      if (disposed() || request.signal.aborted) return failure('unavailable', 503)
      if (scope.aborted) return failure('cancelled', 503)
      const deadline = AbortSignal.timeout(timeoutMs)
      const signal = AbortSignal.any([scope, activation.signal, request.signal, deadline])
      try {
        const key = apiKey ?? await account?.resolveToken(endpoint)
        signal.throwIfAborted()
        if (!key) return failure('missingKey', 409)
        const headers: Record<string, string> = { 'Content-Type': 'application/json' }
        if (apiKey) headers.Authorization = `Bearer ${key}`
        else headers['x-dsh-auth-token'] = key
        const response = await fetchUpstream(endpoint, {
          method: 'POST', redirect: 'error', signal, headers,
          body: JSON.stringify(input),
        })
        const result = await respond(response, key, input)
        signal.throwIfAborted()
        return result
      } catch (_error) {
        if (scope.aborted || disposed() || request.signal.aborted) return failure('cancelled', 503)
        return deadline.aborted ? failure('timeout', 504) : failure('upstream', 502)
      }
    },
    dispose(this: void): void {
      activation.abort()
    },
  }
}
