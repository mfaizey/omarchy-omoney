#!/usr/bin/env bash
# Remove omoney from the current user's Omarchy config. The checkout itself
# is left untouched. If omoney is the active theme it is left in place: the
# rain stops as soon as the plugin is gone, so switch whenever you like.
set -euo pipefail

plugin_id="io.github.mfaizey.omoney"
theme_slug="omoney"
plugins_dir="$HOME/.config/omarchy/plugins"
themes_dir="$HOME/.config/omarchy/themes"
current_theme=$(cat "$HOME/.local/state/omarchy/current/theme.name" 2>/dev/null || true)

omarchy plugin disable "$plugin_id" 2>/dev/null || true

if [[ $current_theme == "$theme_slug" ]]; then
  echo "note: omoney is still the active theme; switch with: omarchy theme set <name>"
fi

rm -f "$plugins_dir/$plugin_id" "$themes_dir/$theme_slug"
timeout 5 omarchy-shell shell rescanPlugins >/dev/null 2>&1 || true
echo "omoney removed"
