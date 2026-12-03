// Minimal client for the OpenAI-compatible endpoint served by serve.py.

const MODEL = '.'
const STOP = ['<|plamo:tag|>', '<|plamo:bos|>']

export type Form = 'polite' | 'plain'

export interface TranslateOptions {
  targetLang: string
  sourceLang?: string
  form?: Form
  maxTokens?: number
  signal?: AbortSignal
}

interface ChatCompletion {
  choices?: { message?: { content?: string } }[]
  error?: unknown
}

/**
 * Translate `text` and return the translated string.
 *
 * mlx_lm.server reports errors raised before generation (e.g. context limit)
 * as HTTP 404 with {"error": ...}, so the body is checked, not only the status.
 */
export async function translate(text: string, opts: TranslateOptions): Promise<string> {
  const kwargs: Record<string, unknown> = { target_lang: opts.targetLang }
  if (opts.sourceLang) kwargs.source_lang = opts.sourceLang
  if (opts.form) kwargs.form = opts.form

  const res = await fetch('/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: 'user', content: text }],
      chat_template_kwargs: kwargs,
      temperature: 0,
      max_tokens: opts.maxTokens ?? 4096,
      stop: STOP,
    }),
    signal: opts.signal,
  })

  const raw = await res.text()
  let body: ChatCompletion | undefined
  try {
    body = JSON.parse(raw) as ChatCompletion
  } catch {
    // Non-JSON body: the proxy could not reach the server, or similar.
  }

  if (!res.ok || body?.error !== undefined) {
    const detail = body?.error !== undefined ? formatError(body.error) : raw.slice(0, 300)
    throw new Error(`HTTP ${res.status}: ${detail || res.statusText}`)
  }
  const content = body?.choices?.[0]?.message?.content
  if (typeof content !== 'string') {
    throw new Error('Unexpected response: no choices[0].message.content')
  }
  return content
}

function formatError(error: unknown): string {
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message)
  }
  return JSON.stringify(error)
}

export type ServerHealth = 'ok' | 'loading' | 'offline'

/**
 * Probe mlx_lm.server's /health: 200 when ready, 503 while the model is not
 * usable yet. Anything else (proxy error, no response) counts as offline.
 */
export async function checkHealth(signal?: AbortSignal): Promise<ServerHealth> {
  try {
    const res = await fetch('/health', { signal, cache: 'no-store' })
    if (res.ok) return 'ok'
    return res.status === 503 ? 'loading' : 'offline'
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    return 'offline'
  }
}
