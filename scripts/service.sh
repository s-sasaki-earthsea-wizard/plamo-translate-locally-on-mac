#!/usr/bin/env bash
# Manage a local background service (API server or web UI) with a PID file.
#
# Usage:
#   service.sh start  NAME PORT URL TIMEOUT DIR CMD [ARG...]
#   service.sh stop   NAME PORT
#   service.sh status NAME PORT URL
#
# start   Runs CMD in DIR in the background, writes $RUN_DIR/NAME.pid and
#         $RUN_DIR/NAME.log, and waits up to TIMEOUT seconds until URL answers.
#         Refuses to start when PORT is already taken by another process.
# stop    Sends SIGTERM to the recorded process (SIGKILL after STOP_TIMEOUT s).
#         A process that this script did not start is never killed.
# status  Prints whether the service is running and whether URL answers.
#
# The PID file holds the PID and the process start time, so a stale PID file
# whose PID has been reused by an unrelated process is detected and ignored.
# Written for macOS /bin/bash 3.2.

set -eu

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
RUN_DIR="${RUN_DIR:-$ROOT_DIR/.run}"
STOP_TIMEOUT="${STOP_TIMEOUT:-15}"

die() { echo "error: $*" >&2; exit 1; }

# Start time of a PID as reported by ps (empty if the process is gone).
# The lstart format follows the locale ("Thu Dec  3 ..." vs "木 12/ 3 ..."), so
# ps runs in the C locale: otherwise a PID file written from one shell looks
# stale from a shell with another locale and is removed.
proc_start() { LC_ALL=C ps -o lstart= -p "$1" 2>/dev/null | sed 's/^ *//; s/ *$//' || true; }

# PIDs listening on a TCP port, space separated (empty if none).
port_pids() {
  lsof -nP -t -iTCP:"$1" -sTCP:LISTEN 2>/dev/null | tr '\n' ' ' | sed 's/ *$//' || true
}

# Prints the recorded PID if the PID file points at the process we started.
# Removes a stale PID file.
managed_pid() {
  local pidfile="$RUN_DIR/$1.pid" pid recorded
  [ -f "$pidfile" ] || return 0
  pid="$(sed -n 1p "$pidfile")"
  recorded="$(sed -n 2p "$pidfile")"
  if [ -n "$pid" ] && [ "$(proc_start "$pid")" = "$recorded" ]; then
    echo "$pid"
  else
    rm -f "$pidfile"
  fi
}

url_ok() { curl -fsS -o /dev/null --max-time 2 "$1" 2>/dev/null; }

cmd_start() {
  [ $# -ge 6 ] || die "usage: service.sh start NAME PORT URL TIMEOUT DIR CMD [ARG...]"
  local name="$1" port="$2" url="$3" timeout="$4" dir="$5"
  shift 5
  local pidfile="$RUN_DIR/$name.pid" logfile="$RUN_DIR/$name.log" pid others elapsed

  pid="$(managed_pid "$name")"
  if [ -n "$pid" ]; then
    echo "$name: already running (PID $pid)"
    return 0
  fi
  others="$(port_pids "$port")"
  if [ -n "$others" ]; then
    die "$name: port $port is already in use by PID $others, which was not started by make. Stop it first (e.g. kill $others)."
  fi

  mkdir -p "$RUN_DIR"
  [ -f "$logfile" ] && mv -f "$logfile" "$logfile.prev"
  # Background only the nohup command (not a cd && ... list, which bash would
  # run in an extra subshell). nohup and env exec their argument, so $! is the
  # PID of the command itself.
  (
    cd "$dir"
    nohup "$@" >"$logfile" 2>&1 </dev/null &
    echo $! >"$pidfile.tmp"
  )
  pid="$(cat "$pidfile.tmp")"
  rm -f "$pidfile.tmp"
  printf '%s\n%s\n' "$pid" "$(proc_start "$pid")" >"$pidfile"

  printf '%s: starting (PID %s, log %s) ' "$name" "$pid" "$logfile"
  elapsed=0
  while ! url_ok "$url"; do
    if ! kill -0 "$pid" 2>/dev/null; then
      echo
      rm -f "$pidfile"
      echo "$name: exited during startup. Last lines of the log:" >&2
      tail -n 20 "$logfile" >&2
      return 1
    fi
    if [ "$elapsed" -ge "$timeout" ]; then
      echo
      die "$name: no answer from $url after ${timeout}s; still running as PID $pid. Check the log or run the stop target."
    fi
    printf '.'
    sleep 1
    elapsed=$((elapsed + 1))
  done
  echo " ready (${elapsed}s): $url"
}

cmd_stop() {
  [ $# -eq 2 ] || die "usage: service.sh stop NAME PORT"
  local name="$1" port="$2" pid others waited

  pid="$(managed_pid "$name")"
  if [ -z "$pid" ]; then
    others="$(port_pids "$port")"
    if [ -n "$others" ]; then
      echo "$name: not started by make, but PID $others is listening on port $port; left untouched (stop it with: kill $others)" >&2
    else
      echo "$name: not running"
    fi
    return 0
  fi

  kill -TERM "$pid" 2>/dev/null || true
  waited=0
  while kill -0 "$pid" 2>/dev/null; do
    if [ "$waited" -ge "$STOP_TIMEOUT" ]; then
      echo "$name: still alive after ${STOP_TIMEOUT}s, sending SIGKILL" >&2
      kill -KILL "$pid" 2>/dev/null || true
      break
    fi
    sleep 1
    waited=$((waited + 1))
  done
  rm -f "$RUN_DIR/$name.pid"
  echo "$name: stopped (PID $pid)"
}

cmd_status() {
  [ $# -eq 3 ] || die "usage: service.sh status NAME PORT URL"
  local name="$1" port="$2" url="$3" pid others health

  if url_ok "$url"; then health="answering"; else health="not answering"; fi
  pid="$(managed_pid "$name")"
  if [ -n "$pid" ]; then
    echo "$name: running (PID $pid), $url $health"
  else
    others="$(port_pids "$port")"
    if [ -n "$others" ]; then
      echo "$name: not started by make; PID $others is listening on port $port, $url $health"
    else
      echo "$name: stopped"
    fi
  fi
}

[ $# -ge 1 ] || die "usage: service.sh {start|stop|status} ..."
action="$1"
shift
case "$action" in
  start) cmd_start "$@" ;;
  stop) cmd_stop "$@" ;;
  status) cmd_status "$@" ;;
  *) die "unknown action: $action" ;;
esac
