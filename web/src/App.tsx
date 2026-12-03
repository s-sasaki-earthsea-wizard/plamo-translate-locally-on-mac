import { useEffect, useRef, useState } from 'react'
import { checkHealth, translate, type Form, type ServerHealth } from './api'
import * as Icon from './icons'
import { LANGUAGES, QUICK_LANGUAGES, htmlLang, languageName } from './languages'
import { readingFor, toReading } from './reading'

type Status =
  | { kind: 'idle' }
  | { kind: 'running'; startedAt: number }
  | { kind: 'done' }
  | { kind: 'cancelled' }
  | { kind: 'error'; message: string }

type ReadingState = { kind: 'loading' } | { kind: 'done'; text: string } | { kind: 'error' }

interface Result {
  id: number
  text: string
  /** Target language the text was translated into. */
  lang: string
  form?: Form
  seconds: number
  reading?: ReadingState
}

const FORMS: ReadonlyArray<{ value: '' | Form; label: string; hint: string }> = [
  { value: '', label: 'Default', hint: 'Let the model choose' },
  { value: 'polite', label: 'Polite', hint: 'です・ます調' },
  { value: 'plain', label: 'Plain', hint: 'だ・である調' },
]

const FORM_BADGE: Readonly<Record<Form, string>> = {
  polite: 'Polite (です・ます)',
  plain: 'Plain (だ・である)',
}

const HEALTH_LABEL: Readonly<Record<ServerHealth | 'checking', string>> = {
  checking: 'Checking server…',
  ok: 'Server ready',
  loading: 'Server not ready',
  offline: 'Server offline',
}

const HEALTH_POLL_MS = 15_000

export default function App() {
  const [source, setSource] = useState('')
  const [sourceLang, setSourceLang] = useState('')
  const [targetLang, setTargetLang] = useState('ja')
  const [form, setForm] = useState<'' | Form>('')
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [result, setResult] = useState<Result | null>(null)
  const [now, setNow] = useState(0)
  const [copied, setCopied] = useState(false)
  const [healthKey, setHealthKey] = useState(0)
  const health = useServerHealth(healthKey)
  const abortRef = useRef<AbortController | null>(null)
  const runIdRef = useRef(0)
  const copyTimerRef = useRef<number | undefined>(undefined)

  const running = status.kind === 'running'
  const canTranslate = !running && source.trim() !== ''
  const isJa = targetLang === 'ja'

  // Tick the elapsed time while a request is in flight.
  useEffect(() => {
    if (status.kind !== 'running') return
    const id = window.setInterval(() => setNow(performance.now()), 100)
    return () => window.clearInterval(id)
  }, [status.kind])

  useEffect(() => () => window.clearTimeout(copyTimerRef.current), [])

  async function run() {
    if (!canTranslate) return
    const id = ++runIdRef.current
    const controller = new AbortController()
    abortRef.current = controller
    const lang = targetLang
    // form is only valid with target_lang="ja"; the template rejects it otherwise.
    const sentForm = lang === 'ja' && form ? form : undefined
    // Clear the previous result so a failure is not shown next to a stale translation.
    setResult(null)
    setCopied(false)
    const t0 = performance.now()
    setNow(t0)
    setStatus({ kind: 'running', startedAt: t0 })
    try {
      const text = await translate(source, {
        targetLang: lang,
        sourceLang: sourceLang || undefined,
        form: sentForm,
        signal: controller.signal,
      })
      const reading = readingFor(lang)
      setResult({
        id,
        text,
        lang,
        form: sentForm,
        seconds: (performance.now() - t0) / 1000,
        reading: reading ? { kind: 'loading' } : undefined,
      })
      setStatus({ kind: 'done' })
      if (reading) {
        const update = (r: ReadingState) =>
          setResult((prev) => (prev?.id === id ? { ...prev, reading: r } : prev))
        toReading(text, lang).then(
          (t) => update({ kind: 'done', text: t }),
          () => update({ kind: 'error' }),
        )
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') {
        setStatus({ kind: 'cancelled' })
      } else {
        setStatus({ kind: 'error', message: e instanceof Error ? e.message : String(e) })
        // Re-probe right away: the server may have gone away.
        setHealthKey((k) => k + 1)
      }
    } finally {
      abortRef.current = null
    }
  }

  function cancel() {
    abortRef.current?.abort()
  }

  function clear() {
    setSource('')
    setResult(null)
    setStatus({ kind: 'idle' })
  }

  function swap() {
    if (!sourceLang || running) return
    setSourceLang(targetLang)
    setTargetLang(sourceLang)
    // Carry the translation over so it can be translated back.
    if (result) {
      setSource(result.text)
      setResult(null)
      setStatus({ kind: 'idle' })
    }
  }

  async function copy() {
    if (!result) return
    try {
      await navigator.clipboard.writeText(result.text)
    } catch {
      return
    }
    setCopied(true)
    window.clearTimeout(copyTimerRef.current)
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 1600)
  }

  const statusLine =
    status.kind === 'running'
      ? `Translating… ${((now - status.startedAt) / 1000).toFixed(1)} s`
      : status.kind === 'done' && result
        ? `Done in ${result.seconds.toFixed(1)} s`
        : status.kind === 'cancelled'
          ? 'Cancelled'
          : status.kind === 'error'
            ? 'Failed'
            : ''

  const outLang = result?.lang ?? targetLang
  const reading = result ? readingFor(result.lang) : undefined

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">訳</div>
            <div className="brand-text">
              <span className="brand-name">PLaMo 3 Translate</span>
              <span className="brand-sub">Runs locally via mlx_lm.server</span>
            </div>
          </div>
          <div className={`health health-${health}`} role="status">
            <span className="health-dot" aria-hidden="true" />
            {HEALTH_LABEL[health]}
          </div>
        </div>
      </header>

      <main className="main">
        <section className="card" aria-label="Translator">
          <div className="toolbar">
            <div className="lang-row">
              <LanguageField
                id="src-lang"
                label="From"
                value={sourceLang}
                onChange={setSourceLang}
                withAuto
              />
              <button
                type="button"
                className="icon-btn boxed swap"
                aria-label="Swap languages"
                title={sourceLang ? 'Swap languages' : 'Pick a source language to swap'}
                disabled={!sourceLang || running}
                onClick={swap}
              >
                <Icon.Swap />
              </button>
              <LanguageField id="tgt-lang" label="To" value={targetLang} onChange={setTargetLang} />
            </div>

            <div className="field" role="group" aria-labelledby="style-label">
              <span id="style-label" className="field-label">
                Japanese style
              </span>
              <div className="style-row">
                <div className={isJa ? 'segmented' : 'segmented is-off'}>
                  {FORMS.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      className={isJa && form === f.value ? 'seg on' : 'seg'}
                      aria-pressed={isJa && form === f.value}
                      title={f.hint}
                      disabled={!isJa}
                      onClick={() => setForm(f.value)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                {!isJa && <span className="style-hint">Only when translating into Japanese</span>}
              </div>
            </div>
          </div>

          <div className="panes">
            <div className="pane pane-src">
              <div className="pane-head">
                <label htmlFor="src-text" className="pane-title">
                  {sourceLang ? languageName(sourceLang) : 'Source · auto detect'}
                </label>
                <span className="pane-meta">{source.length.toLocaleString()} chars</span>
              </div>
              <textarea
                id="src-text"
                className="src-text"
                lang={sourceLang ? htmlLang(sourceLang) : undefined}
                value={source}
                onChange={(e) => setSource(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault()
                    void run()
                  } else if (e.key === 'Escape' && running) {
                    e.preventDefault()
                    cancel()
                  }
                }}
                placeholder="Type or paste text to translate"
                autoFocus
              />
              <div className="pane-foot">
                <button type="button" className="icon-btn" disabled={!source || running} onClick={clear}>
                  <Icon.Close />
                  Clear
                </button>
                <div className="actions">
                  <span className="kbd-hint" aria-hidden="true">
                    <kbd>⌘</kbd>
                    <kbd>↵</kbd>
                  </span>
                  {running ? (
                    <button type="button" className="btn-secondary" onClick={cancel}>
                      <Icon.Spinner />
                      Cancel
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={!canTranslate}
                      onClick={() => void run()}
                      title="Translate (⌘↵)"
                    >
                      Translate
                      <Icon.ArrowRight />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="pane pane-out">
              <div className="pane-head">
                <h2 className="pane-title">{languageName(outLang)}</h2>
                {result?.form && <span className="pane-meta">{FORM_BADGE[result.form]}</span>}
              </div>
              <div className="out-body" aria-live="polite" aria-busy={running}>
                {status.kind === 'idle' && <p className="out-placeholder">The translation will appear here.</p>}
                {status.kind === 'cancelled' && (
                  <p className="out-placeholder">Translation cancelled. Your text is still on the left.</p>
                )}
                {status.kind === 'running' && (
                  <div className="skeleton" aria-label="Translating">
                    <div className="sk" style={{ width: '92%' }} />
                    <div className="sk" style={{ width: '78%' }} />
                    <div className="sk" style={{ width: '54%' }} />
                  </div>
                )}
                {status.kind === 'done' && result && (
                  <p className="out-text fade" lang={htmlLang(result.lang)}>
                    {result.text}
                  </p>
                )}
                {status.kind === 'error' && (
                  <div className="error fade" role="alert">
                    <Icon.Alert />
                    <div className="error-body">
                      <strong className="error-title">Translation failed</strong>
                      <code className="error-detail">{status.message}</code>
                      <span className="error-hint">
                        Check that the API server (serve.py) is running. Input and output together must fit
                        in 32,768 tokens.
                      </span>
                      <div>
                        <button type="button" className="btn-secondary" onClick={() => void run()}>
                          Retry
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              {status.kind === 'done' && result && reading && result.reading && (
                <div className="reading fade">
                  <span className="reading-label">{reading.label}</span>
                  {result.reading.kind === 'loading' && <div className="sk" style={{ width: '60%' }} />}
                  {result.reading.kind === 'done' && (
                    <p className="reading-text" lang={reading.lang}>
                      {result.reading.text}
                    </p>
                  )}
                  {result.reading.kind === 'error' && (
                    <p className="reading-error">Could not generate the {reading.label.toLowerCase()}.</p>
                  )}
                </div>
              )}
              <div className="pane-foot">
                <span className="pane-meta">{statusLine}</span>
                <button
                  type="button"
                  className="icon-btn"
                  disabled={status.kind !== 'done' || !result}
                  onClick={() => void copy()}
                >
                  {copied ? <Icon.Check /> : <Icon.Copy />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}

function LanguageField({
  id,
  label,
  value,
  onChange,
  withAuto = false,
}: {
  id: string
  label: string
  value: string
  onChange: (code: string) => void
  withAuto?: boolean
}) {
  const quick = withAuto ? [{ code: '', label: 'Auto' }, ...QUICK_LANGUAGES] : QUICK_LANGUAGES
  return (
    <div className="field lang-field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="select-wrap">
        <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
          {withAuto && <option value="">Auto detect</option>}
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name} ({l.code})
            </option>
          ))}
        </select>
        <Icon.ChevronDown />
      </div>
      <div className="chips" role="group" aria-label={`Quick ${label.toLowerCase()} languages`}>
        {quick.map((q) => (
          <button
            key={q.code || 'auto'}
            type="button"
            className={value === q.code ? 'chip on' : 'chip'}
            aria-pressed={value === q.code}
            lang={q.code ? htmlLang(q.code) : undefined}
            title={q.code ? languageName(q.code) : 'Auto detect'}
            onClick={() => onChange(q.code)}
          >
            {q.label}
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * Poll /health so the header shows whether the API server can take requests.
 * Changing `refreshKey` probes again immediately.
 */
function useServerHealth(refreshKey: number): ServerHealth | 'checking' {
  const [health, setHealth] = useState<ServerHealth | 'checking'>('checking')

  useEffect(() => {
    let controller: AbortController | null = null
    const probe = () => {
      controller?.abort()
      const c = new AbortController()
      controller = c
      checkHealth(c.signal).then(setHealth, () => {})
    }
    probe()
    const id = window.setInterval(probe, HEALTH_POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') probe()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
      controller?.abort()
    }
  }, [refreshKey])

  return health
}
