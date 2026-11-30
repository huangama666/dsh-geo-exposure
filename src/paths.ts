/** Owner-only routes for the search providers. The Yuanbao paths are stable for existing callers. */
export const SETTINGS_PATH = '/api/yuanbao-search.settings'
export const SEARCH_PATH = '/api/yuanbao-search.query'
export const DEEPSEEK_SETTINGS_PATH = '/api/geo-exposure.deepseek.settings'
export const DEEPSEEK_SEARCH_PATH = '/api/geo-exposure.deepseek.search'
export const DEEPSEEK_FETCH_PATH = '/api/geo-exposure.deepseek.fetch'
export const GLM_SETTINGS_PATH = '/api/geo-exposure.glm.settings'
export const GLM_SEARCH_PATH = '/api/geo-exposure.glm.search'
export const DOUBAO_SETTINGS_PATH = '/api/geo-exposure.doubao.settings'
export const DOUBAO_SEARCH_PATH = '/api/geo-exposure.doubao.search'
export const KIMI_SETTINGS_PATH = '/api/geo-exposure.kimi.settings'
export const KIMI_SEARCH_PATH = '/api/geo-exposure.kimi.search'
export const BAIDU_SETTINGS_PATH = '/api/geo-exposure.baidu.settings'
export const BAIDU_SEARCH_PATH = '/api/geo-exposure.baidu.search'
/** Owner-only search across all configured engines. */
export const BATCH_SEARCH_PATH = '/api/geo-exposure.search'
/** Owner-only project list, creation, updates, and removal. */
export const PROJECTS_PATH = '/api/geo-exposure.projects'
/** Owner-only keyword overview and daily trends from saved project searches. */
export const ANALYTICS_PATH = '/api/geo-exposure.analytics'
/** Owner-only search history list and run detail. */
export const HISTORY_PATH = '/api/geo-exposure.history'
/** Owner-only keyword expansion and article drafting via the Harness default model. */
export const CREATION_PATH = '/api/geo-exposure.creation'
/** Owner-only keyword library operations scoped to a project. */
export const KEYWORDS_PATH = '/api/geo-exposure.keywords'
/** Response header set when provider results are available but history could not be written. */
export const HISTORY_FAILURE_HEADER = 'x-geo-history-save-failed'
