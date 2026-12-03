# plamo-translate-locally-on-mac

Run [PLaMo 3 Translate 8B (MLX 4-bit)](https://huggingface.co/pfnet/plamo-3-translate-8b-MLX-4bit) locally on Apple Silicon, fully offline after setup.

Built with PLaMo.
This is an unofficial personal project, not affiliated with or endorsed by Preferred Networks, Inc.
The repository contains no model weights or model code; `make setup` downloads the model from Hugging Face.
See [License](#license) for the terms that apply to the code and to the model.

## Requirements

- Apple Silicon Mac (verified on M5 / 32 GB / macOS 27.2.1)
- [uv](https://docs.astral.sh/uv/)
- About 6 GB of free space on the local disk (weights are kept on the internal SSD so translation works without network or NAS)

Verified versions (locked in `uv.lock`): mlx 0.32.5, mlx-lm 0.32.2, transformers 5.25.1, numba 0.68.1, Python 3.12.

## Quick start (make)

```sh
make setup    # online, once: uv sync, npm ci in web/, model download
make start    # API server (127.0.0.1:8721), then web UI (127.0.0.1:5173), in the background
make open     # open the web UI in the browser
make status   # state of both
make stop     # stop both
```

Run `make` (or `make help`) for all targets. Each service also has its own targets: `server-start` / `server-stop` / `server-restart` / `server-status` / `server-logs` and `web-start` / `web-stop` / `web-restart` / `web-status` / `web-logs`.

- `make start` waits until each service answers (`/health` for the API server) and prints the last lines of the log if a service exits during startup.
- PID files and logs go to `.run/` (`server.log`, `web.log`; the previous run's log is kept as `*.log.prev`). `make logs` follows both.
- Ports can be changed per call, e.g. `make start API_PORT=8731 WEB_PORT=5183`; the web UI proxy follows `API_PORT`.
- `make stop` only stops processes started by `make start`. A server started by hand is reported and left running, and `make start` refuses to use a port that is already taken.
- `make setup` uses stamp files, so it is a no-op once everything is in place and can be rerun offline.

### Global command

`make install` symlinks [bin/plamo-translate](bin/plamo-translate) into `~/.local/bin` (set `BIN_DIR` to change it), so the services can be controlled from any directory:

```sh
plamo-translate start     # start both if needed, then open the web UI in the browser
plamo-translate status    # also: stop / restart / open / logs / help
```

The command is a thin wrapper around this Makefile; it finds the repository by resolving its symlink (override with `PLAMO_TRANSLATE_HOME`), and `API_PORT` / `WEB_PORT` from the environment are honored. `make uninstall` removes the symlink, and neither target touches a file that is not a link to this repository.

The sections below describe the same steps without make.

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

The demo connects to `http://127.0.0.1:8721`; set `PLAMO_API_TARGET` (the same variable as the web UI proxy) to use another server. `make api-demo` sets it from `API_PORT`.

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

The code in this repository is licensed under the [Apache License 2.0](LICENSE).
It covers only the files in this repository.

The model is not part of this repository and is not covered by the Apache License 2.0.
It is distributed by Preferred Networks, Inc. under the [PLaMo Community License](https://plamo.preferredai.jp/info/plamo-community-license-en) ([Japanese](https://plamo.preferredai.jp/info/plamo-community-license-ja)), and using the model binds you to that license.
Personal and academic use is free; use in business or for profit, including internal use within an organization, requires prior registration with PFN and is subject to the license's revenue condition.
After `make setup`, the license text is in `models/plamo-3-translate-8b-MLX-4bit/LICENSE/` (`en` and `ja`); read it and the [model card](https://huggingface.co/pfnet/plamo-3-translate-8b-MLX-4bit) for the full terms.

The web UI loads [pinyin-pro](https://github.com/zh-lx/pinyin-pro) and [es-hangul](https://github.com/toss/es-hangul), both MIT, as npm dependencies.
