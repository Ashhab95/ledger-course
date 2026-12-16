#!/usr/bin/env bash
# Shared environment for every course script. Source it: `source scripts/env.sh`
# - Puts nvm's Node 24 LTS first on PATH (Homebrew's Node 23 wins in fresh shells otherwise; see DECISIONS.md D-001)
# - Points JAVA_HOME at an LTS JDK >= 21 (Homebrew OpenJDK 25 preferred; see DECISIONS.md D-002)
# - Makes test runners non-interactive

# --- Node -------------------------------------------------------------------
if [ -z "${LEDGER_NODE_READY:-}" ]; then
  _want_node_major=24
  _nvm_node="$(ls -d "$HOME/.nvm/versions/node/v${_want_node_major}".*/bin 2>/dev/null | sort -V | tail -1)"
  if [ -n "$_nvm_node" ]; then
    export PATH="$_nvm_node:$PATH"
  elif [ -s "$HOME/.nvm/nvm.sh" ]; then
    # shellcheck disable=SC1091
    . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1 && nvm use "$_want_node_major" >/dev/null 2>&1 || true
  fi
  hash -r 2>/dev/null || true
  export LEDGER_NODE_READY=1
fi

# --- Java -------------------------------------------------------------------
_pick_java_home() {
  local c
  for c in \
    "/opt/homebrew/opt/openjdk@25/libexec/openjdk.jdk/Contents/Home" \
    "/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home" \
    "/opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home"; do
    [ -x "$c/bin/java" ] && { echo "$c"; return; }
  done
  for v in 25 21; do
    c="$(/usr/libexec/java_home -v "$v" 2>/dev/null)" && [ -n "$c" ] && { echo "$c"; return; }
  done
  c="$(/usr/libexec/java_home 2>/dev/null)" && echo "$c"
}
if [ -z "${JAVA_HOME:-}" ] || [ ! -x "${JAVA_HOME}/bin/java" ]; then
  JAVA_HOME="$(_pick_java_home)"; export JAVA_HOME
fi
[ -n "${JAVA_HOME:-}" ] && export PATH="$JAVA_HOME/bin:$PATH"

# --- Misc -------------------------------------------------------------------
export CI=true                      # vitest/ng test: run once, no watch
export MAVEN_ARGS="${MAVEN_ARGS:---batch-mode --no-transfer-progress}"
export NX_DAEMON="${NX_DAEMON:-false}"   # deterministic, no stray daemon processes during checks
# The path of THIS file: bash exposes it as BASH_SOURCE[0]; zsh (the macOS default shell) as ${(%):-%x}. The zsh form is
# hidden behind eval because bash cannot even parse it.
if [ -n "${BASH_SOURCE:-}" ]; then _ledger_env_file="${BASH_SOURCE[0]}"
elif [ -n "${ZSH_VERSION:-}" ]; then eval '_ledger_env_file="${(%):-%x}"'
else _ledger_env_file="$0"; fi
export LEDGER_ROOT="${LEDGER_ROOT:-$(cd "$(dirname "$_ledger_env_file")/.." && pwd)}"
unset _ledger_env_file
