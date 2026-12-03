# prepare-PLaMo-3-Translate

Run [PLaMo 3 Translate 8B (MLX 4-bit)](https://huggingface.co/pfnet/plamo-3-translate-8b-MLX-4bit) locally on Apple Silicon, fully offline after setup.

## Requirements

- Apple Silicon Mac (verified on M5 / 32 GB / macOS 27.2.1)
- [uv](https://docs.astral.sh/uv/)
- About 6 GB of free space on the local disk (weights are kept on the internal SSD so translation works without network or NAS)

Verified versions (locked in `uv.lock`): mlx 0.32.5, mlx-lm 0.32.2, transformers 5.25.1, numba 0.68.1, Python 3.12.

## Setup (online, once)

```sh
uv sync
uv run hf download pfnet/plamo-3-translate-8b-MLX-4bit \
  --local-dir models/plamo-3-translate-8b-MLX-4bit
```

## Run (offline)

```sh
HF_HUB_OFFLINE=1 uv run --offline python examples/translate_demo.py
```

Options are passed as chat template kwargs, not in the source text:

| kwarg | meaning |
| --- | --- |
| `target_lang` | required, e.g. `en`, `ja`, `zh-hans`, `ko` |
| `source_lang` | optional; auto-detected when omitted |
| `form` | `polite` / `plain`, only with `target_lang="ja"` |
| `glossary` | list of `{"source": ..., "target": ...}`; a hint, not enforced |
| `context` | reference text for disambiguation |

Input + output must fit within 32,768 tokens. Use `temp=0` (greedy).

## API server (OpenAI-compatible, offline)

The bundled `serve.py` imports `server.py` from its own directory, so start it from the model directory:

```sh
cd models/plamo-3-translate-8b-MLX-4bit
HF_HUB_OFFLINE=1 uv run --offline --project ../.. python serve.py \
  --model . --trust-remote-code --host 127.0.0.1 --port 8721
```

- Model id is `.` (set `PLAMO_MLX_SERVED_MODEL_NAME` to use an alias).
- Pass options in `chat_template_kwargs` and always set `"stop": ["<|plamo:tag|>", "<|plamo:bos|>"]`.
- Defaults set by `serve.py`: decode concurrency 4, prompt cache 1 GB.
- Errors raised before generation (e.g. input + `max_tokens` > 32,768) come back as **HTTP 404** with `{"error": ...}`; this is how `mlx_lm.server` reports them, so check the body, not only the status.
- `mlx_lm.server` is not meant for production; keep it bound to `127.0.0.1`.

```sh
curl -s http://127.0.0.1:8721/v1/chat/completions -H 'Content-Type: application/json' -d '{
  "model": ".",
  "messages": [{"role": "user", "content": "The meeting has been rescheduled to next Monday."}],
  "chat_template_kwargs": {"target_lang": "ja"},
  "temperature": 0, "max_tokens": 512,
  "stop": ["<|plamo:tag|>", "<|plamo:bos|>"]
}' | jq -r '.choices[0].message.content'
```

Client examples (parallel requests, translation history, glossary, limit check):

```sh
uv run --offline python examples/api_client_demo.py
```

## Web UI (local, browser)

A minimal React + Vite front end in `web/` calls the API server above. Requires Node.js (verified on v26.12.1).

```sh
# once, online
cd web && npm install

# start the API server (see above), then in another terminal
cd web && npm run dev
```

Open <http://127.0.0.1:5173/>.

- Vite proxies `/v1` and `/health` to `http://127.0.0.1:8721`, so the browser stays on one origin and `serve.py` needs no `--allowed-origins`. Set `PLAMO_API_TARGET` to point elsewhere.
- Features:
  - Source / target language (source auto-detected by default), one-click buttons for ja / en / zh-hans / ko, and a swap button
  - Japanese style (`polite` / `plain`, only for `ja`)
  - Cmd+Enter to translate, Esc to cancel, elapsed time, copy
  - Reading under the translation: pinyin for `zh-hans` / `zh-hant` ([pinyin-pro](https://github.com/zh-lx/pinyin-pro), MIT) and romanization for `ko` (`romanize` from [es-hangul](https://github.com/toss/es-hangul), MIT); both run in the browser and are loaded only when needed
  - Server status badge (polls `/health` every 15 s)
  - Error display (the `error` body of the HTTP 404 described above is shown as is)
- Light and dark themes follow the OS setting. Only system fonts are used, so the UI works offline.
- Both servers bind to `127.0.0.1` only.

## License

The model is distributed under the PLaMo Community License (free for personal and non-commercial use; commercial use requires registration). See `models/plamo-3-translate-8b-MLX-4bit/LICENSE` and the model card.
