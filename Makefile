# PLaMo 3 Translate 8B (MLX 4-bit): local API server and web UI.
# Run `make` or `make help` for the list of targets.
# Works with the GNU Make 3.81 bundled with macOS.

SHELL := /bin/bash
.DEFAULT_GOAL := help

MODEL_REPO ?= pfnet/plamo-3-translate-8b-MLX-4bit
MODEL_DIR ?= models/plamo-3-translate-8b-MLX-4bit
API_PORT ?= 8721
WEB_PORT ?= 5173
SERVER_TIMEOUT ?= 120
WEB_TIMEOUT ?= 30

# Both servers are bound to localhost only (mlx_lm.server is not hardened).
HOST := 127.0.0.1
API_URL := http://$(HOST):$(API_PORT)
WEB_URL := http://$(HOST):$(WEB_PORT)/

SERVICE := scripts/service.sh
RUN_DIR := .run

# Global command installed by `make install`.
COMMAND := plamo-translate
BIN_DIR ?= $(HOME)/.local/bin

# Stamp files let `make setup` skip steps that are already done, so it can be
# rerun offline once everything is in place.
VENV_STAMP := .venv/.make-synced
WEB_STAMP := web/node_modules/.make-installed
MODEL_STAMP := $(MODEL_DIR)/.make-downloaded

.PHONY: help setup venv web-deps model \
	start stop restart status logs open \
	server-start server-stop server-restart server-status server-logs \
	web-start web-stop web-restart web-status web-logs \
	install uninstall \
	demo api-demo web-build web-lint clean \
	check-server-deps check-web-deps

##@ Help

help: ## Show this help
	@awk 'BEGIN {FS = ":.*## "} \
		/^##@ / {printf "\n\033[1m%s\033[0m\n", substr($$0, 5); next} \
		/^[a-zA-Z_-]+:.*## / {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)
	@echo
	@echo "Variables: API_PORT=$(API_PORT) WEB_PORT=$(WEB_PORT) SERVER_TIMEOUT=$(SERVER_TIMEOUT)"

##@ Setup (online, once)

setup: venv web-deps model ## Install Python and web dependencies and download the model
	@echo "Setup complete. Run 'make start' to launch the API server and the web UI."

venv: $(VENV_STAMP) ## Install Python dependencies (uv sync)

$(VENV_STAMP): pyproject.toml uv.lock
	uv sync
	@touch $@

web-deps: $(WEB_STAMP) ## Install web UI dependencies (npm ci)

$(WEB_STAMP): web/package.json web/package-lock.json
	cd web && npm ci
	@touch $@

model: $(MODEL_STAMP) ## Download the model weights into models/ (~5.7 GB)

$(MODEL_STAMP): | $(VENV_STAMP)
	uv run hf download $(MODEL_REPO) --local-dir $(MODEL_DIR)
	@touch $@

##@ API server + web UI (offline)

start: server-start web-start ## Start the API server, then the web UI
	@echo "Web UI: $(WEB_URL)"

stop: web-stop server-stop ## Stop the web UI and the API server

restart: ## Restart both
	@$(MAKE) --no-print-directory stop
	@$(MAKE) --no-print-directory start

status: server-status web-status ## Show the state of both

logs: ## Follow both logs (Ctrl+C to quit)
	@tail -n 20 -F $(RUN_DIR)/server.log $(RUN_DIR)/web.log

open: ## Open the web UI in the default browser
	@echo "Opening $(WEB_URL)"
	@open $(WEB_URL)

##@ API server only

server-start: check-server-deps ## Start the API server in the background (port API_PORT)
	@$(SERVICE) start server $(API_PORT) $(API_URL)/health $(SERVER_TIMEOUT) $(MODEL_DIR) \
		env HF_HUB_OFFLINE=1 uv run --offline --project $(CURDIR) python serve.py \
		--model . --trust-remote-code --host $(HOST) --port $(API_PORT)

server-stop: ## Stop the API server
	@$(SERVICE) stop server $(API_PORT)

server-restart: ## Restart the API server
	@$(MAKE) --no-print-directory server-stop
	@$(MAKE) --no-print-directory server-start

server-status: ## Show the state of the API server
	@$(SERVICE) status server $(API_PORT) $(API_URL)/health

server-logs: ## Follow the API server log
	@tail -n 50 -F $(RUN_DIR)/server.log

##@ Web UI only

web-start: check-web-deps ## Start the web UI (Vite dev server) in the background (port WEB_PORT)
	@$(SERVICE) start web $(WEB_PORT) $(WEB_URL) $(WEB_TIMEOUT) web \
		env PLAMO_API_TARGET=$(API_URL) ./node_modules/.bin/vite --port $(WEB_PORT) --strictPort

web-stop: ## Stop the web UI
	@$(SERVICE) stop web $(WEB_PORT)

web-restart: ## Restart the web UI
	@$(MAKE) --no-print-directory web-stop
	@$(MAKE) --no-print-directory web-start

web-status: ## Show the state of the web UI
	@$(SERVICE) status web $(WEB_PORT) $(WEB_URL)

web-logs: ## Follow the web UI log
	@tail -n 50 -F $(RUN_DIR)/web.log

##@ Global command (plamo-translate)

install: ## Symlink bin/plamo-translate into BIN_DIR (default ~/.local/bin)
	@mkdir -p $(BIN_DIR)
	@src="$(CURDIR)/bin/$(COMMAND)"; dest="$(BIN_DIR)/$(COMMAND)"; \
	if { [ -e "$$dest" ] || [ -L "$$dest" ]; } && [ "$$(readlink "$$dest")" != "$$src" ]; then \
		echo "error: $$dest already exists and is not a link to $$src; remove it first" >&2; exit 1; \
	fi; \
	ln -sfn "$$src" "$$dest" && echo "Installed $$dest -> $$src"
	@case ":$$PATH:" in *":$(BIN_DIR):"*) ;; *) echo "note: $(BIN_DIR) is not in PATH" ;; esac

uninstall: ## Remove the plamo-translate symlink from BIN_DIR
	@src="$(CURDIR)/bin/$(COMMAND)"; dest="$(BIN_DIR)/$(COMMAND)"; \
	if [ -L "$$dest" ] && [ "$$(readlink "$$dest")" = "$$src" ]; then \
		rm "$$dest" && echo "Removed $$dest"; \
	elif [ -e "$$dest" ] || [ -L "$$dest" ]; then \
		echo "error: $$dest is not a link to $$src; left untouched" >&2; exit 1; \
	else \
		echo "$$dest is not installed"; \
	fi

##@ Development

demo: check-server-deps ## Run the in-process translation demo (no server needed)
	HF_HUB_OFFLINE=1 uv run --offline python examples/translate_demo.py

api-demo: ## Run the API client demo against the running server (port API_PORT)
	PLAMO_API_TARGET=$(API_URL) uv run --offline python examples/api_client_demo.py

web-build: check-web-deps ## Type-check and build the web UI into web/dist
	cd web && npm run build

web-lint: check-web-deps ## Lint the web UI (oxlint)
	cd web && npm run lint

clean: ## Remove web/dist, __pycache__ and old logs (keeps running services)
	rm -rf web/dist __pycache__ examples/__pycache__ $(RUN_DIR)/*.log.prev

# Guards: fail early with a hint instead of a long stack trace.
check-server-deps:
	@test -d .venv || { echo "error: .venv not found; run 'make setup' (online) first" >&2; exit 1; }
	@test -f $(MODEL_DIR)/serve.py || { echo "error: model not found in $(MODEL_DIR); run 'make setup' (online) first" >&2; exit 1; }

check-web-deps:
	@test -d web/node_modules || { echo "error: web/node_modules not found; run 'make setup' (online) first" >&2; exit 1; }
