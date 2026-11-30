/** Mount the GEO exposure providers and credential routes on the authenticated Harness Host. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-connection'
import type {} from '@deepseek-ai/dsh-app-boot'
import type {} from '@deepseek-ai/dsh-deepseek-account'
import z from '@deepseek-ai/schemastery'
import { createSearchRoutes, resolveYuanbaoInput } from './search.ts'
import { createDeepSeekRoutes, resolveDeepSeekInput } from './deepseek.ts'
import { createGlmRoutes, resolveGlmInput } from './glm.ts'
import { createDoubaoRoutes, resolveDoubaoInput } from './doubao.ts'
import { createKimiRoutes, resolveKimiInput } from './kimi.ts'
import { createBaiduRoutes, resolveBaiduInput } from './baidu.ts'
import { createHistory } from './history.ts'
import { createKeyStore } from './key-store.ts'
import { createBatchSearch, resolveBatchInput } from './batch-search.ts'
import { createContent } from './creation.ts'
import {
  ANALYTICS_PATH, BAIDU_SEARCH_PATH, BAIDU_SETTINGS_PATH, BATCH_SEARCH_PATH, CREATION_PATH, DEEPSEEK_FETCH_PATH, DEEPSEEK_SEARCH_PATH, DEEPSEEK_SETTINGS_PATH,
  DOUBAO_SEARCH_PATH, DOUBAO_SETTINGS_PATH, GLM_SEARCH_PATH, GLM_SETTINGS_PATH,
  HISTORY_PATH, KEYWORDS_PATH, KIMI_SEARCH_PATH, KIMI_SETTINGS_PATH, PROJECTS_PATH, SEARCH_PATH, SETTINGS_PATH,
} from './paths.ts'

/** Loader entry identity. */
export const name = 'yuanbao-search'
/** Host service owning authenticated API requests. */
export const inject = ['connection', 'profileContext', 'credentials']

/** Deployment options for the search providers. */
export interface Config {
  /** Deadline in milliseconds for each search or page fetch, including the upstream response body. */
  timeoutMs: number
  /** Deadline in milliseconds for one keyword expansion or article completion. */
  creationTimeoutMs: number
}

/** Validate the upstream deadline at plugin load. */
export const Config = z.object({
  timeoutMs: z.number().min(1000).max(60000).step(1).default(15000),
  creationTimeoutMs: z.number().min(1000).max(300000).step(1).default(120000),
})

/** Register owner-only routes using the GEO credentials database.
 * @param ctx - Host context owning the API routes.
 * @param config - Validated request deadlines.
 */
export function apply(ctx: Context, config: Config): void {
  const keys = createKeyStore(ctx.profileContext.home, ctx.credentials,
    provider => ctx.logger.warn('Could not remove the legacy GEO credential for %s. GEO will retry on the next credential request.', provider))
  const history = createHistory(ctx.profileContext.dir, error => ctx.logger.warn('GEO search history: %s', String(error)))
  const routes = createSearchRoutes(fetch, keys.forProvider('yuanbao'), config.timeoutMs)
  const deepseek = createDeepSeekRoutes(fetch, keys.forProvider('deepseek'), config.timeoutMs,
    async endpoint => await ctx.get('deepseekAccount')?.resolveToken(endpoint))
  const glm = createGlmRoutes(fetch, keys.forProvider('glm'), config.timeoutMs)
  const doubao = createDoubaoRoutes(fetch, keys.forProvider('doubao'), config.timeoutMs)
  const kimi = createKimiRoutes(fetch, keys.forProvider('kimi'), config.timeoutMs)
  const baidu = createBaiduRoutes(fetch, keys.forProvider('baidu'), config.timeoutMs)
  const creationLifetime = new AbortController()
  const activeCreations = new Set<Promise<void>>()
  function trackCreation(completion: Promise<unknown>): void {
    const pending = completion.then(() => { activeCreations.delete(pending) }, () => { activeCreations.delete(pending) })
    activeCreations.add(pending)
  }
  ctx.effect(() => async () => {
    creationLifetime.abort()
    await Promise.allSettled(activeCreations)
  }, 'geo-exposure: cancel creation requests')
  ctx.connection.fetch.register({ path: CREATION_PATH, methods: ['POST'], requestBody: 'buffered', fetch(request) {
    const response = createContent(ctx, request, history.findKeyword, creationLifetime.signal, config.creationTimeoutMs, trackCreation)
    trackCreation(response)
    return response
  } })
  ctx.effect(() => () => {
    routes.dispose()
    deepseek.dispose()
    glm.dispose()
    doubao.dispose()
    kimi.dispose()
    baidu.dispose()
    keys.dispose()
    history.dispose()
  }, 'geo-exposure: credentials and requests')
  ctx.connection.fetch.register({ path: PROJECTS_PATH, methods: ['GET', 'POST'], requestBody: 'buffered', fetch: history.projects })
  ctx.connection.fetch.register({ path: KEYWORDS_PATH, methods: ['GET', 'POST'], requestBody: 'buffered', fetch: history.keywords })
  ctx.connection.fetch.register({ path: ANALYTICS_PATH, methods: ['GET'], requestBody: 'buffered', fetch: history.analytics })
  ctx.connection.fetch.register({ path: HISTORY_PATH, methods: ['GET'], requestBody: 'buffered', fetch: history.history })
  ctx.connection.fetch.register({ path: SETTINGS_PATH, methods: ['GET', 'POST'], requestBody: 'buffered', fetch: routes.settings })
  ctx.connection.fetch.register({ path: SEARCH_PATH, methods: ['POST'], requestBody: 'buffered', fetch: history.wrap('yuanbao', routes.search, resolveYuanbaoInput) })
  ctx.connection.fetch.register({ path: DEEPSEEK_SETTINGS_PATH, methods: ['GET', 'POST'], requestBody: 'buffered', fetch: deepseek.settings })
  ctx.connection.fetch.register({ path: DEEPSEEK_SEARCH_PATH, methods: ['POST'], requestBody: 'buffered', fetch: history.wrap('deepseek', deepseek.search, resolveDeepSeekInput) })
  ctx.connection.fetch.register({ path: DEEPSEEK_FETCH_PATH, methods: ['POST'], requestBody: 'buffered', fetch: deepseek.page })
  ctx.connection.fetch.register({ path: GLM_SETTINGS_PATH, methods: ['GET', 'POST'], requestBody: 'buffered', fetch: glm.settings })
  ctx.connection.fetch.register({ path: GLM_SEARCH_PATH, methods: ['POST'], requestBody: 'buffered', fetch: history.wrap('glm', glm.search, resolveGlmInput) })
  ctx.connection.fetch.register({ path: DOUBAO_SETTINGS_PATH, methods: ['GET', 'POST'], requestBody: 'buffered', fetch: doubao.settings })
  ctx.connection.fetch.register({ path: DOUBAO_SEARCH_PATH, methods: ['POST'], requestBody: 'buffered', fetch: history.wrap('doubao', doubao.search, resolveDoubaoInput) })
  ctx.connection.fetch.register({ path: KIMI_SETTINGS_PATH, methods: ['GET', 'POST'], requestBody: 'buffered', fetch: kimi.settings })
  ctx.connection.fetch.register({ path: KIMI_SEARCH_PATH, methods: ['POST'], requestBody: 'buffered', fetch: history.wrap('kimi', kimi.search, resolveKimiInput) })
  ctx.connection.fetch.register({ path: BAIDU_SETTINGS_PATH, methods: ['GET', 'POST'], requestBody: 'buffered', fetch: baidu.settings })
  ctx.connection.fetch.register({ path: BAIDU_SEARCH_PATH, methods: ['POST'], requestBody: 'buffered', fetch: history.wrap('baidu', baidu.search, resolveBaiduInput) })
  ctx.connection.fetch.register({
    path: BATCH_SEARCH_PATH, methods: ['POST'], requestBody: 'buffered',
    fetch: history.wrap('all', createBatchSearch({ deepseek: deepseek.search, yuanbao: routes.search, glm: glm.search,
      doubao: doubao.search, kimi: kimi.search, baidu: baidu.search }), resolveBatchInput),
  })
}
