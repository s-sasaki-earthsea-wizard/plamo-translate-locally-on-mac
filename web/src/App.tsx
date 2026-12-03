import { useRef, useState } from 'react'
import { translate, type Form } from './api'
import { LANGUAGES } from './languages'

type Status =
  | { kind: 'idle' }
  | { kind: 'running' }
  | { kind: 'done'; seconds: number }
  | { kind: 'error'; message: string }

export default function App() {
  const [source, setSource] = useState('')
  const [sourceLang, setSourceLang] = useState('')
  const [targetLang, setTargetLang] = useState('ja')
  const [form, setForm] = useState<'' | Form>('')
  const [output, setOutput] = useState('')
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const abortRef = useRef<AbortController | null>(null)

  const running = status.kind === 'running'
  const canTranslate = !running && source.trim() !== ''

  async function run() {
    if (!canTranslate) return
    const controller = new AbortController()
    abortRef.current = controller
    // Clear the previous result so a failure is not shown next to a stale translation.
    setOutput('')
    setStatus({ kind: 'running' })
    const t0 = performance.now()
    try {
      const result = await translate(source, {
        targetLang,
        sourceLang: sourceLang || undefined,
        // form is only valid with target_lang="ja"; the template rejects it otherwise.
        form: targetLang === 'ja' && form ? form : undefined,
        signal: controller.signal,
      })
      setOutput(result)
      setStatus({ kind: 'done', seconds: (performance.now() - t0) / 1000 })
    } catch (e) {
      const message =
        e instanceof DOMException && e.name === 'AbortError'
          ? 'Cancelled.'
          : e instanceof Error
            ? e.message
            : String(e)
      setStatus({ kind: 'error', message })
    } finally {
      abortRef.current = null
    }
  }

  return (
    <main>
      <h1>PLaMo 3 Translate</h1>

      <div className="controls">
        <label>
          From{' '}
          <select value={sourceLang} onChange={(e) => setSourceLang(e.target.value)}>
            <option value="">Auto detect</option>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name} ({l.code})
              </option>
            ))}
          </select>
        </label>
        <label>
          To{' '}
          <select value={targetLang} onChange={(e) => setTargetLang(e.target.value)}>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name} ({l.code})
              </option>
            ))}
          </select>
        </label>
        <label>
          Style{' '}
          <select
            value={form}
            onChange={(e) => setForm(e.target.value as '' | Form)}
            disabled={targetLang !== 'ja'}
            title="Only available when translating into Japanese (ja)"
          >
            <option value="">Default</option>
            <option value="polite">Polite</option>
            <option value="plain">Plain</option>
          </select>
        </label>
      </div>

      <div className="panes">
        <textarea
          value={source}
          onChange={(e) => setSource(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              void run()
            }
          }}
          placeholder="Text to translate (Cmd+Enter to translate)"
          autoFocus
        />
        <textarea value={output} readOnly placeholder="Translation" />
      </div>

      <div className="actions">
        <button onClick={() => void run()} disabled={!canTranslate}>
          {running ? 'Translating…' : 'Translate'}
        </button>
        {running && <button onClick={() => abortRef.current?.abort()}>Cancel</button>}
        <span className={status.kind === 'error' ? 'status error' : 'status'}>
          {status.kind === 'done' && `Done in ${status.seconds.toFixed(1)} s`}
          {status.kind === 'error' && status.message}
        </span>
      </div>
    </main>
  )
}
