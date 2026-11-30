/** Run keyword authoring in tool-free, logged Harness sessions. */
import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-agent-default-model'
import { createUserMessage, ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import { SessionId, type TurnEndReason } from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-system-prompt'
import type {} from '@deepseek-ai/dsh-tools'
import { PartialArguments } from '@deepseek-ai/dsh-util-values'
import { CREATION_COUNTS, CREATION_LIMITS, DRAFT_STREAM_TYPE, creationText, draftTextFields, keywordKey, resolveAnalysis, resolveArticle, resolveKeyword,
  type CreationInput, type DraftStreamFrame, type KeywordAnalysis, type KeywordArticle, type KeywordCandidate, type KeywordId, type SavedKeyword } from './creation-options.ts'
import { KEYWORD_ANALYSIS_PROMPT, KEYWORD_ARTICLE_PROMPT } from './creation-prompts.ts'
import { failure, readJsonBody, record, reply } from './provider-access.ts'
import type { ProjectId } from './types.ts'

type ModelInput = Extract<CreationInput, { kind: 'expand' }>
  | { kind: 'analyze'; keyword: KeywordCandidate; material: string }
  | { kind: 'draft'; keyword: KeywordCandidate; material: string; analysis: KeywordAnalysis }
type FindKeyword = (projectId: ProjectId, keywordId: KeywordId) => SavedKeyword | undefined
type ModelOutput = { keywords: KeywordCandidate[] } | KeywordAnalysis | KeywordArticle
type CreationFailure = { readonly error: Extract<DraftStreamFrame, { type: 'error' }>['error']; readonly status: number }
type CreationResult = { readonly output: ModelOutput } | CreationFailure
type TextStream = { start: () => void; delta: (text: string) => void }

const outputLimit = 100_000

const PROMPTS: Record<ModelInput['kind'], string> = {
  expand: 'Propose exactly the supplied count of distinct, specific long-tail search terms relevant to the seed. For each term, write a question a person would ask an AI about the same need and summarize the user\'s search intent in a short phrase. Cover different needs when relevant. Match the seed\'s language. Return only valid JSON with this structure: {"keywords":[{"term":"...","question":"...","intent":"..."}]}.',
  analyze: KEYWORD_ANALYSIS_PROMPT,
  draft: KEYWORD_ARTICLE_PROMPT,
}

function inputOf(value: unknown): CreationInput | undefined {
  const { kind, seed, count = CREATION_COUNTS.default, projectId, keywordId, term, material, analysis } = record(value)
  if (kind === 'expand') {
    const text = creationText(seed, CREATION_LIMITS.seed)
    if (!text || typeof count !== 'number' || !Number.isInteger(count) || count < CREATION_COUNTS.min || count > CREATION_COUNTS.max) return undefined
    return { kind, seed: text, count }
  }
  if (kind !== 'article' && kind !== 'analyze' && kind !== 'draft') return undefined
  const notes = creationText(material ?? '', CREATION_LIMITS.material)
  if (typeof projectId !== 'string' || !projectId.trim() || notes === undefined) return undefined
  const base = { projectId: projectId as ProjectId, material: notes }
  if (kind === 'article') {
    return typeof keywordId === 'string' && keywordId.trim() && term === undefined
      ? { kind, ...base, keywordId: keywordId as KeywordId } : undefined
  }
  const phrase = creationText(term, CREATION_LIMITS.term)
  const source = typeof keywordId === 'string' && keywordId.trim() && term === undefined ? { keywordId: keywordId as KeywordId }
    : keywordId === undefined && phrase ? { term: phrase } : undefined
  if (!source) return undefined
  if (kind === 'analyze') return { kind, ...base, ...source }
  const plan = resolveAnalysis(analysis)
  return plan ? { kind, ...base, ...source, analysis: plan } : undefined
}

function keywordList(value: unknown, count: number): KeywordCandidate[] | undefined {
  if (!Array.isArray(value) || value.length !== count) return undefined
  const seen = new Set<string>()
  const keywords: KeywordCandidate[] = []
  for (const item of value) {
    const keyword = resolveKeyword(item)
    if (!keyword) return undefined
    const key = keywordKey(keyword.term)
    if (seen.has(key)) return undefined
    seen.add(key)
    keywords.push(keyword)
  }
  return keywords
}

function outputOf(input: ModelInput, text: string): ModelOutput | undefined {
  if (text.length > outputLimit) return undefined
  const trimmed = text.trim()
  const json = /^```(?:json)?\s*\n([\s\S]*?)\n```$/i.exec(trimmed)?.[1] ?? trimmed
  let raw: Record<string, unknown>
  try { raw = record(JSON.parse(json)) } catch (_error) { return undefined }
  if (input.kind === 'expand') {
    const keywords = keywordList(raw.keywords, input.count)
    return keywords && { keywords }
  }
  if (input.kind === 'analyze') return resolveAnalysis(raw)
  const article = resolveArticle(raw)
  return article && { ...article, title: input.analysis.title }
}

async function generate(ctx: Context, input: ModelInput, signal: AbortSignal, stream?: TextStream): Promise<CreationResult> {
  const agents = ctx.get('agents')
  const model = ctx.get('agentDefaultModel')?.currentSelection()
  const llm = ctx.get('llm')
  if (!agents || !ctx.get('tools') || !ctx.get('systemPrompt') || !model?.provider || !model.model
    || !llm?.listProviders().some(provider => provider.id === model.provider)) {
    return { error: 'creationModelMissing', status: 503 }
  }

  let selection = model
  const direct = ReasoningEffortId('off')
  if (stream && model.reasoningEffort !== direct) {
    const info = await llm.resolveModelInfo(model.provider, model.model, signal)
    if (info.reasoning?.efforts.some(effort => effort.id === direct)) {
      selection = { ...model, reasoningEffort: direct }
    }
    signal.throwIfAborted()
  }
  const result: { text: string; end?: TurnEndReason } = { text: '' }
  const handle = await agents.create({
    sessionId: SessionId(`geo-creation-${randomUUID()}`),
    meta: { cwd: ctx.profileContext.dir }, agentOptions: selection, signal,
    setup: (agentCtx, agent) => {
      agentCtx.effect(() => agentCtx.tools.restrict({ allow: [] }))
      agentCtx.effect(() => agentCtx.systemPrompt.suppressRuntimeContext())
      agentCtx.effect(() => agentCtx.systemPrompt.section({ name: 'geo-exposure:creation', order: 0,
        text: PROMPTS[input.kind], complete: true, interpolate: false }))
      if (stream) agentCtx.on('agent/assistant-stream', ({ agent: source, frame }) => {
        if (source !== agent || signal.aborted) return
        if (frame.type === 'start') stream.start()
        if (frame.type === 'chunk' && frame.chunk.type === 'text-delta') stream.delta(frame.chunk.text)
      })
      agentCtx.on('session/event', (session, event) => {
        if (session !== agent.session) return
        if (event.type === 'assistant/message') {
          result.text = event.data.message.content.filter(block => block.type === 'text').map(block => block.text).join('')
        } else if (event.type === 'turn/end') result.end = event.data.reason
      })
    },
  })
  const cancel = (): void => { handle.agent.cancel({ kind: 'hook', reason: 'GEO creation request ended' }) }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    signal.throwIfAborted()
    handle.agent.followup(createUserMessage({ content: [{ type: 'text', text: JSON.stringify(input) }], source: { kind: 'user' } }))
    await handle.agent.whenIdle()
    signal.throwIfAborted()
    if (result.end?.kind !== 'completed') return { error: 'creationFailed', status: 502 }
    const output = outputOf(input, result.text)
    return output ? { output } : { error: 'creationOutputInvalid', status: 502 }
  } finally {
    signal.removeEventListener('abort', cancel)
    await handle.dispose()
  }
}

function generationFailure(signal: AbortSignal, deadline: AbortSignal): CreationFailure {
  if (deadline.aborted) return { error: 'creationTimeout', status: 504 }
  return signal.aborted ? { error: 'cancelled', status: 503 } : { error: 'creationFailed', status: 502 }
}

function draftText(send: (frame: DraftStreamFrame) => void): TextStream {
  let prefix = ''
  let size = 0
  let fields: PartialArguments | undefined
  const sent = { summary: 0, body: 0 }
  return {
    start() {
      if (sent.summary || sent.body) send({ type: 'reset' })
      sent.summary = sent.body = 0
      size = 0
      prefix = ''
      fields = undefined
    },
    delta(text) {
      size += text.length
      if (size > outputLimit) return
      if (fields) fields.append(text)
      else {
        prefix += text
        const start = /^\s*(?:(?:\x60){3}(?:json)?[ \t]*\r?\n\s*)?(?=\{)/iu.exec(prefix)
        if (!start) return
        fields = new PartialArguments()
        fields.append(prefix.slice(start[0].length))
        prefix = ''
      }
      for (const field of draftTextFields) {
        const value = fields.textPrefix(field, CREATION_LIMITS[field])
        if (!value || value.length <= sent[field]) continue
        send({ type: 'delta', field, text: value.slice(sent[field]) })
        sent[field] = value.length
      }
    },
  }
}

function streamDraft(
  ctx: Context, input: Extract<ModelInput, { kind: 'draft' }>, signal: AbortSignal, deadline: AbortSignal,
  track: (completion: Promise<void>) => void,
): Response {
  const consumer = new AbortController()
  const combined = AbortSignal.any([signal, consumer.signal])
  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      function send(frame: DraftStreamFrame): void {
        if (!consumer.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(frame) + '\n'))
      }
      track((async () => {
        try {
          combined.throwIfAborted()
          const result = await generate(ctx, input, combined, draftText(send))
          if ('error' in result) send({ type: 'error', error: result.error })
          else if ('body' in result.output) send({ type: 'article', article: result.output })
          else send({ type: 'error', error: 'creationOutputInvalid' })
        } catch (_error) {
          const result = generationFailure(combined, deadline)
          send({ type: 'error', error: result.error })
        } finally {
          if (!consumer.signal.aborted) controller.close()
        }
      })())
    },
    cancel() { consumer.abort() },
  })
  return new Response(body, { headers: { 'content-type': DRAFT_STREAM_TYPE + '; charset=utf-8', 'cache-control': 'no-store' } })
}

/** Handle one authenticated creation request.
 * @param ctx - Plugin context with optional Harness model services.
 * @param request - Buffered owner request.
 * @param findKeyword - Lookup limited to the request's project and saved keyword ID.
 * @param lifetime - Aborted when the plugin is unloaded.
 * @param timeoutMs - Maximum time for the complete operation, including both legacy article stages.
 * @param trackStream - Tracks generation and disposal after streaming headers have been sent.
 * @returns Validated JSON output or a stream with a terminal article or failure frame.
 */
export async function createContent(
  ctx: Context, request: Request, findKeyword: FindKeyword, lifetime: AbortSignal, timeoutMs: number,
  trackStream: (completion: Promise<void>) => void,
): Promise<Response> {
  const input = inputOf(await readJsonBody(request))
  if (!input) return failure('invalid', 400)
  let resolved: ModelInput
  if (input.kind === 'expand') resolved = input
  else {
    let keyword: KeywordCandidate | undefined
    try { keyword = input.kind === 'article' || input.keywordId !== undefined ? findKeyword(input.projectId, input.keywordId)
      : { term: input.term, question: '', intent: '' } } catch (error) {
      ctx.logger.warn('Could not open the GEO keyword library: %s', String(error))
      return failure('keywordLibraryUnavailable', 503)
    }
    if (!keyword) return failure('keywordMissing', 404)
    const topic = { term: keyword.term, question: keyword.question, intent: keyword.intent }
    resolved = input.kind === 'draft'
      ? { kind: 'draft', keyword: topic, material: input.material, analysis: input.analysis }
      : { kind: 'analyze', keyword: topic, material: input.material }
  }
  const deadline = AbortSignal.timeout(timeoutMs)
  const signal = AbortSignal.any([request.signal, lifetime, deadline])
  try {
    signal.throwIfAborted()
    if (input.kind === 'draft' && resolved.kind === 'draft'
      && request.headers.get('accept')?.split(',').some(type => type.split(';', 1)[0]?.trim() === DRAFT_STREAM_TYPE)) {
      return streamDraft(ctx, resolved, signal, deadline, trackStream)
    }
    // The original article operation performs both stages without an intervening editor.
    if (input.kind === 'article' && resolved.kind === 'analyze') {
      const result = await generate(ctx, resolved, signal)
      if ('error' in result) return failure(result.error, result.status)
      const analysis = resolveAnalysis(result.output)
      if (!analysis) return failure('creationOutputInvalid', 502)
      resolved = { ...resolved, kind: 'draft', analysis }
    }
    const result = await generate(ctx, resolved, signal)
    return 'error' in result ? failure(result.error, result.status) : reply(result.output)
  } catch (_error) {
    const result = generationFailure(signal, deadline)
    return failure(result.error, result.status)
  }
}
