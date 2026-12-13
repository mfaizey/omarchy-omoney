#!/usr/bin/env bash
# Install omoney into the current user's Omarchy config.
#
#   ./install.sh            link plugin + theme, enable the plugin, apply the theme
#   ./install.sh --no-theme same, but leave the current theme alone
#
# Everything is symlinked back into this checkout, so editing the repo edits
# the installed plugin and theme (the shell hot-reloads plugin QML on save).
set -euo pipefail

repo=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
plugin_id="io.github.mfaizey.omoney"
theme_slug="omoney"
plugins_dir="$HOME/.config/omarchy/plugins"
themes_dir="$HOME/.config/omarchy/themes"

apply_theme=1
for arg in "$@"; do
  case "$arg" in
    --no-theme) apply_theme=0 ;;
    -h | --help) sed -n '2,8p' "$0"; exit 0 ;;
    *) echo "unknown option: $arg" >&2; exit 1 ;;
  esac
done

command -v omarchy >/dev/null || { echo "omarchy not found on PATH" >&2; exit 1; }
[[ -f $repo/shaders/money.frag.qsb ]] || {
  echo "shaders/money.frag.qsb is missing; run ./build-shaders.sh first" >&2
  exit 1
}

mkdir -p "$plugins_dir" "$themes_dir"

# Only ever replace our own links. A different checkout, an installed theme
# or a real file keeps its place; both targets are checked before either link
# is created, so a refusal leaves the config untouched.
check_target() {
  local target=$1 source=$2 current
  if [[ -L $target ]]; then
    current=$(readlink -f -- "$target" 2>/dev/null || true)
    if [[ $current != "$source" ]]; then
      echo "$target already links to ${current:-a missing path}; move it away first" >&2
      exit 1
    fi
  elif [[ -e $target ]]; then
    echo "$target exists and is not a symlink; move it away first" >&2
    exit 1
  fi
}

check_target "$plugins_dir/$plugin_id" "$repo"
check_target "$themes_dir/$theme_slug" "$repo/theme/$theme_slug"

ln -sfn "$repo" "$plugins_dir/$plugin_id"
ln -sfn "$repo/theme/$theme_slug" "$themes_dir/$theme_slug"
echo "linked $plugins_dir/$plugin_id -> $repo"
echo "linked $themes_dir/$theme_slug -> $repo/theme/$theme_slug"

# Let the running shell discover the plugin. The scan is asynchronous, so
# wait until the registry reports the id before recording it in shell.json.
timeout 5 omarchy-shell shell rescanPlugins >/dev/null 2>&1 || true
for _ in $(seq 1 50); do
  if omarchy plugin list --json 2>/dev/null | grep -q "\"$plugin_id\""; then
    break
  fi
  sleep 0.2
done
omarchy plugin enable "$plugin_id"

if (( apply_theme )); then
  omarchy theme set "$theme_slug"
  echo "theme '$theme_slug' applied"
else
  echo "run: omarchy theme set $theme_slug"
fi
