/** Keep GEO search attempts and results in a profile-local SQLite database. */
import { randomUUID } from 'node:crypto'
import { closeSync, mkdirSync, openSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { keywordSamples, keywordTrend } from './analytics.ts'
import { keywordKey, resolveKeyword, type KeywordId, type SavedKeyword } from './creation-options.ts'
import { resolveOfficialDomains } from './domains.ts'
import { HISTORY_FAILURE_HEADER } from './paths.ts'
import { failure, readJsonBody, record, reply, string } from './provider-access.ts'
import { DEFAULT_PROJECT_ID, type GeoProject, type HistoryPage, type ProjectId, type ResultGroup,
  type RunId, type RunState, type RunSummary, type SearchError, type SearchRun, type SearchScope } from './types.ts'

type Handler = (request: Request) => Promise<Response>
type RunInput = Pick<RunSummary, 'scope' | 'query' | 'brand'>
type SearchOutcome = { groups: ResultGroup[]; error?: SearchError; httpStatus?: number }
const SCHEMA_VERSION = 4
const PAGE_SIZE = 20

const SUMMARY = `id, created_at AS createdAt, scope, query, brand,
  result_count AS resultCount, failure_count AS failureCount, state, owner_pid`

function openHistory(profile: string): DatabaseSync {
  const directory = join(profile, 'geo-exposure')
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const path = join(directory, 'history.sqlite')
  closeSync(openSync(path, 'a', 0o600))
  const db = new DatabaseSync(path)
  try {
    db.exec('PRAGMA busy_timeout = 1000; PRAGMA foreign_keys = ON;')
    db.exec('BEGIN IMMEDIATE')
    const version = db.prepare('PRAGMA user_version').get()?.user_version
    if (version !== 0 && version !== 1 && version !== 2 && version !== 3 && version !== SCHEMA_VERSION) {
      throw new Error('Unsupported GEO history database version')
    }
    if (version === 0) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT);
        CREATE TABLE IF NOT EXISTS runs (
          sequence INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, project_id TEXT NOT NULL REFERENCES projects(id),
          created_at INTEGER NOT NULL, scope TEXT NOT NULL, query TEXT NOT NULL, brand TEXT NOT NULL,
          result_count INTEGER NOT NULL, failure_count INTEGER NOT NULL, groups TEXT NOT NULL CHECK (json_valid(groups))
        );
        CREATE INDEX IF NOT EXISTS runs_project_sequence ON runs (project_id, sequence DESC);
        INSERT OR IGNORE INTO projects VALUES ('default', NULL);
      `)
    }
    if (version === 0 || version === 1) {
      db.exec(`
        ALTER TABLE runs ADD COLUMN parameters TEXT CHECK (parameters IS NULL OR json_valid(parameters));
        ALTER TABLE runs ADD COLUMN match_term TEXT;
        ALTER TABLE runs ADD COLUMN state TEXT NOT NULL DEFAULT 'empty'
          CHECK (state IN ('running', 'succeeded', 'empty', 'partial', 'failed', 'cancelled', 'interrupted'));
        ALTER TABLE runs ADD COLUMN owner_pid INTEGER;
        ALTER TABLE runs ADD COLUMN error TEXT;
        ALTER TABLE runs ADD COLUMN http_status INTEGER;
        UPDATE runs SET state = CASE
          WHEN failure_count > 0 AND NOT EXISTS (
            SELECT 1 FROM json_each(groups) WHERE json_extract(value, '$.error') IS NOT 'cancelled'
          ) THEN 'cancelled'
          WHEN failure_count > 0 AND failure_count = json_array_length(groups) THEN 'failed'
          WHEN failure_count > 0 THEN 'partial'
          WHEN result_count > 0 THEN 'succeeded'
          ELSE 'empty'
        END;
      `)
    }
    if (version === 0 || version === 1 || version === 2) {
      db.exec(`
        ALTER TABLE projects ADD COLUMN official_domains TEXT NOT NULL DEFAULT '[]'
          CHECK (json_valid(official_domains));
        CREATE INDEX IF NOT EXISTS runs_project_created ON runs (project_id, created_at);
      `)
    }
    if (version !== SCHEMA_VERSION) {
      db.exec(`
        CREATE TABLE keywords (
          id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
          term_key TEXT NOT NULL, term TEXT NOT NULL, question TEXT NOT NULL, intent TEXT NOT NULL,
          UNIQUE (project_id, term_key)
        );
        PRAGMA user_version = ${SCHEMA_VERSION};
      `)
    }
    db.exec('COMMIT')
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

function isOwnerAlive(pid: unknown): boolean {
  if (typeof pid !== 'number' || !Number.isSafeInteger(pid) || pid <= 0) return false
  if (pid === process.pid) return true
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== 'ESRCH'
  }
}

function executionState(groups: ResultGroup[], error: SearchError | undefined, aborted: boolean): RunState {
  if (aborted || error === 'cancelled' || (groups.length > 0 && groups.every(group => group.error === 'cancelled'))) return 'cancelled'
  if (error || (groups.length > 0 && groups.every(group => group.error))) return 'failed'
  if (groups.some(group => group.error)) return 'partial'
  return groups.some(group => group.results.length > 0) ? 'succeeded' : 'empty'
}

async function outcome(scope: SearchScope, response: Response): Promise<SearchOutcome> {
  const body: unknown = await response.clone().json()
  if (response.ok) {
    const groups = scope === 'all' ? body as ResultGroup[] : [{ ...record(body), provider: scope }] as ResultGroup[]
    return { groups }
  }
  const fields = record(body)
  const error = (string(fields.error) || 'upstream') as SearchError
  const groups: ResultGroup[] = scope === 'all'
    ? (Array.isArray(fields.groups) ? fields.groups as ResultGroup[] : [])
    : [{ ...fields, provider: scope, results: [], error, status: response.status }]
  return { groups, error, httpStatus: response.status }
}

function summary(row: Record<string, unknown>): RunSummary {
  const state = row.state === 'running' && !isOwnerAlive(row.owner_pid) ? 'interrupted' : row.state as RunState
  return {
    state, id: String(row.id) as RunId, createdAt: Number(row.createdAt), scope: String(row.scope) as SearchScope,
    query: String(row.query), brand: String(row.brand), resultCount: Number(row.resultCount), failureCount: Number(row.failureCount),
  }
}

function projectOf(row: Record<string, unknown>): GeoProject {
  return { id: String(row.id) as ProjectId, name: typeof row.name === 'string' ? row.name : null,
    officialDomains: JSON.parse(String(row.official_domains)) }
}

function keywordOf(row: Record<string, unknown>): SavedKeyword {
  return { id: String(row.id) as KeywordId, term: String(row.term), question: String(row.question), intent: String(row.intent) }
}

/** Open history lazily and use one transaction per write.
 * @param profile - Directory of the active Harness profile.
 * @param warn - Report a database error to the Host log.
 * @returns Project, library, and history routes, a search wrapper, and a disposer.
 */
export function createHistory(profile: string, warn: (error: unknown) => void) {
  let database: DatabaseSync | undefined
  let closed = false
  function db(): DatabaseSync {
    if (closed) throw new Error('GEO history is closed')
    return database ??= openHistory(profile)
  }
  function hasProject(id: string): boolean {
    return db().prepare('SELECT 1 FROM projects WHERE id = ?').get(id) !== undefined
  }
  function findProject(id: string): GeoProject | undefined {
    const row = db().prepare('SELECT id, name, official_domains FROM projects WHERE id = ?').get(id)
    return row && projectOf(row)
  }
  function removeProject(id: string): Response {
    if (!id) return failure('projectMissing', 404)
    if (id === DEFAULT_PROJECT_ID) return failure('defaultProjectProtected', 409)
    const connection = db()
    connection.exec('BEGIN IMMEDIATE')
    try {
      connection.prepare('DELETE FROM runs WHERE project_id = ?').run(id)
      connection.prepare('DELETE FROM projects WHERE id = ?').run(id)
      connection.exec('COMMIT')
    } catch (error) {
      connection.exec('ROLLBACK')
      throw error
    }
    return new Response(null, { status: 204 })
  }
  const pending = new Set<RunId>()
  function begin(project: string, input: RunInput, parameters: object): RunId | undefined {
    const id = randomUUID() as RunId
    const result = db().prepare(`INSERT INTO runs
      (id, project_id, created_at, scope, query, brand, result_count, failure_count, groups, parameters, match_term, state, owner_pid)
      SELECT ?, id, ?, ?, ?, ?, 0, 0, '[]', ?, ?, 'running', ? FROM projects WHERE id = ?`)
      .run(id, Date.now(), input.scope, input.query, input.brand, JSON.stringify(parameters), input.brand || input.query, process.pid, project)
    if (result.changes === 0) return undefined
    pending.add(id)
    return id
  }
  function finish(id: RunId, response: SearchOutcome, aborted: boolean): boolean {
    const { groups, error, httpStatus } = response
    const result = db().prepare(`UPDATE runs SET state = ?, owner_pid = NULL, result_count = ?, failure_count = ?, groups = ?, error = ?, http_status = ?
      WHERE id = ?`)
      .run(executionState(groups, error, aborted), groups.reduce((total, group) => total + group.results.length, 0),
        groups.filter(group => group.error).length, JSON.stringify(groups), error ?? null, httpStatus ?? null, id)
    pending.delete(id)
    return result.changes > 0
  }
  function unavailable(error: unknown): Response {
    if (!closed) warn(error)
    return failure('historyUnavailable', 503)
  }
  return {
    findKeyword(projectId: ProjectId, keywordId: KeywordId): SavedKeyword | undefined {
      const row = db().prepare('SELECT id, term, question, intent FROM keywords WHERE project_id = ? AND id = ?').get(projectId, keywordId)
      return row && keywordOf(row)
    },
    async keywords(request: Request): Promise<Response> {
      try {
        if (request.method === 'GET') {
          const projectId = new URL(request.url).searchParams.get('projectId')
          if (!projectId || !hasProject(projectId)) return failure('projectMissing', 404)
          return reply(db().prepare('SELECT id, term, question, intent FROM keywords WHERE project_id = ? ORDER BY rowid DESC')
            .all(projectId).map(keywordOf))
        }
        const body = record(await readJsonBody(request))
        const projectId = string(body.projectId)
        if (!projectId) return failure('invalid', 400)
        if (body.action === 'delete' && typeof body.keywordId === 'string' && body.keywordId) {
          db().prepare('DELETE FROM keywords WHERE project_id = ? AND id = ?').run(projectId, body.keywordId)
          return new Response(null, { status: 204 })
        }
        const keyword = resolveKeyword(body.keyword)
        if (body.action !== 'adopt' || !keyword) return failure('invalid', 400)
        const row = db().prepare(`INSERT INTO keywords (id, project_id, term_key, term, question, intent)
          SELECT ?, id, ?, ?, ?, ? FROM projects WHERE id = ?
          ON CONFLICT (project_id, term_key) DO UPDATE SET term_key = excluded.term_key
          RETURNING id, term, question, intent`).get(randomUUID(), keywordKey(keyword.term), keyword.term, keyword.question, keyword.intent, projectId)
        return row ? reply(keywordOf(row)) : failure('projectMissing', 404)
      } catch (error) {
        if (!closed) warn(error)
        return failure('keywordLibraryUnavailable', 503)
      }
    },
    async projects(request: Request): Promise<Response> {
      try {
        if (request.method === 'GET') {
          return reply(db().prepare('SELECT id, name, official_domains FROM projects ORDER BY rowid').all().map(projectOf))
        }
        const body = record(await readJsonBody(request))
        if (body.action === 'delete') return removeProject(string(body.projectId))
        if (body.action !== undefined) return failure('invalid', 400)
        const name = body.name === undefined ? null : string(body.name).trim()
        if (name !== null && (!name || name.length > 80)) return failure('invalidProjectName', 400)
        const officialDomains = body.officialDomains === undefined ? null : resolveOfficialDomains(body.officialDomains)
        if (officialDomains === undefined) return failure('invalidOfficialDomains', 400)
        if (body.projectId !== undefined) {
          if (name === null && officialDomains === null) return failure('invalid', 400)
          const row = db().prepare(`UPDATE projects
            SET name = COALESCE(?, name), official_domains = COALESCE(?, official_domains)
            WHERE id = ? RETURNING id, name, official_domains`)
            .get(name, officialDomains === null ? null : JSON.stringify(officialDomains), string(body.projectId))
          return row ? reply(projectOf(row)) : failure('projectMissing', 404)
        }
        if (name === null) return failure('invalidProjectName', 400)
        const id = randomUUID() as ProjectId
        const domains = officialDomains ?? []
        db().prepare('INSERT INTO projects (id, name, official_domains) VALUES (?, ?, ?)').run(id, name, JSON.stringify(domains))
        return reply({ id, name, officialDomains: domains }, 201)
      } catch (error) {
        return unavailable(error)
      }
    },
    async analytics(request: Request): Promise<Response> {
      const params = new URL(request.url).searchParams
      const range = params.get('days') ?? '30'
      const query = params.get('query')?.trim() ?? ''
      if (!['7', '30', '90'].includes(range) || query.length > 1500) return failure('invalid', 400)
      try {
        const project = findProject(params.get('projectId') ?? DEFAULT_PROJECT_ID)
        if (!project) return failure('projectMissing', 404)
        const domains = project.officialDomains ?? []
        const runId = params.get('runId')
        if (runId !== null) {
          const trend = keywordTrend(db(), project.id, domains, Number(range), runId)
          return trend ? reply(trend) : failure('runMissing', 404)
        }
        return reply(keywordSamples(db(), project.id, domains, Number(range), query, params.get('before')))
      } catch (error) {
        return unavailable(error)
      }
    },
    async history(request: Request): Promise<Response> {
      const params = new URL(request.url).searchParams
      const project = params.get('projectId') ?? DEFAULT_PROJECT_ID
      const run = params.get('runId')
      const before = params.get('before')
      try {
        if (!hasProject(project)) return failure('projectMissing', 404)
        if (run !== null) {
          const row = db().prepare(`SELECT ${SUMMARY}, groups, match_term, parameters, error, http_status FROM runs WHERE project_id = ? AND id = ?`).get(project, run)
          if (!row) return failure('runMissing', 404)
          const fields = summary(row)
          const saved: SearchRun = { ...fields, groups: JSON.parse(String(row.groups)),
            matchTerm: String(row.match_term ?? (fields.brand || fields.query)),
            parameters: row.parameters === null ? null : record(JSON.parse(String(row.parameters))),
            ...(typeof row.error === 'string' ? { error: row.error as SearchError } : {}),
            ...(typeof row.http_status === 'number' ? { httpStatus: row.http_status } : {}),
          }
          return reply(saved)
        }
        const condition = before === null ? '' : 'AND sequence < (SELECT sequence FROM runs WHERE project_id = ? AND id = ?)'
        const cursor = before === null ? [] : [project, before]
        const rows = db().prepare(`SELECT ${SUMMARY} FROM runs WHERE project_id = ? ${condition} ORDER BY sequence DESC LIMIT ?`)
          .all(project, ...cursor, PAGE_SIZE + 1)
        const runs = rows.slice(0, PAGE_SIZE).map(summary)
        const next = rows.length > PAGE_SIZE ? runs.at(-1)?.id : undefined
        const page: HistoryPage = { runs, ...(next ? { next } : {}) }
        return reply(page)
      } catch (error) {
        return unavailable(error)
      }
    },
    wrap<Input extends object>(scope: SearchScope, handler: (request: Request, input?: Input) => Promise<Response>,
      resolveInput: (value: unknown) => Input | undefined): Handler {
      return async request => {
        const body = record(await readJsonBody(request.clone()))
        const meta = record(body.geo)
        const keyword = (string(body.query) || string(body.Query) || string(body.search_query) || string(body.text_query)).trim()
        const project = meta.projectId === undefined ? DEFAULT_PROJECT_ID : string(meta.projectId)
        const parameters = resolveInput(body)
        if (!keyword || !parameters) return handler(request)
        try {
          if (!hasProject(project)) return failure('projectMissing', 404)
        } catch (error) {
          return unavailable(error)
        }
        const provider = scope === 'glm' && body.search_engine === 'search_pro_quark' ? 'quark' : scope
        const query = string(meta.keyword).trim() || keyword
        const brand = string(meta.brand).trim().slice(0, 200)
        let id: RunId | undefined
        try {
          id = begin(project, { scope: provider, query, brand }, parameters)
          if (id === undefined) return failure('projectMissing', 404)
        } catch (error) {
          if (!closed) warn(error)
        }
        let response: Response
        try {
          response = request.signal.aborted ? failure('cancelled', 503) : await handler(request, parameters)
        } catch (_error) {
          response = request.signal.aborted ? failure('cancelled', 503) : failure('upstream', 502)
        }
        if (id) {
          try {
            const saved = finish(id, await outcome(provider, response), request.signal.aborted)
            return saved ? response : failure('projectMissing', 404)
          } catch (error) {
            if (!closed) {
              warn(error)
              try {
                db().prepare("UPDATE runs SET state = 'interrupted', owner_pid = NULL WHERE id = ?").run(id)
                pending.delete(id)
              } catch (cleanupError) {
                warn(cleanupError)
              }
            }
          }
        }
        response.headers.set(HISTORY_FAILURE_HEADER, '1')
        return response
      }
    },
    dispose(): void {
      closed = true
      if (!database) return
      try {
        const interrupt = database.prepare("UPDATE runs SET state = 'interrupted', owner_pid = NULL WHERE id = ?")
        for (const id of pending) interrupt.run(id)
      } catch (error) {
        warn(error)
      } finally {
        database.close()
        database = undefined
        pending.clear()
      }
    },
  }
}
