#!/usr/bin/env bash
# Remove omoney from the current user's Omarchy config. The checkout itself
# is left untouched. Only links that point into this checkout are removed: an
# installed theme, another checkout or a real file keeps its place. While
# omoney is the active theme its link is kept, so the desktop keeps working
# until you switch.
set -euo pipefail

repo=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
plugin_id="io.github.mfaizey.omoney"
theme_slug="omoney"
plugins_dir="$HOME/.config/omarchy/plugins"
themes_dir="$HOME/.config/omarchy/themes"
current_theme=$(cat "$HOME/.local/state/omarchy/current/theme.name" 2>/dev/null || true)

omarchy plugin disable "$plugin_id" 2>/dev/null || true

remove_link() {
  local target=$1 source=$2 current
  if [[ ! -L $target ]]; then
    if [[ -e $target ]]; then
      echo "left $target in place: not a symlink into this checkout" >&2
    fi
    return 0
  fi
  current=$(readlink -f -- "$target" 2>/dev/null || true)
  if [[ $current != "$source" ]]; then
    echo "left $target in place: links to ${current:-a missing path}" >&2
    return 0
  fi
  rm -f -- "$target"
  echo "removed $target"
}

remove_link "$plugins_dir/$plugin_id" "$repo"

if [[ $current_theme == "$theme_slug" ]]; then
  echo "note: $theme_slug is still the active theme, so its link is kept;"
  echo "      switch with: omarchy theme set <name>"
else
  remove_link "$themes_dir/$theme_slug" "$repo/theme/$theme_slug"
fi

timeout 5 omarchy-shell shell rescanPlugins >/dev/null 2>&1 || true
echo "omoney removed"
