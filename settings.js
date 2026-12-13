.pragma library

// omoney settings: how the plugin's shell.json entry, the theme's
// omoney.toml and the built-in defaults combine, and how cmatrix's ncurses
// colour pairs map onto a theme's colors.toml. Pure JS so `node --test`
// covers it.

var DEFAULTS = {
  update_delay: 4,
  asynchronous: false,
  bold: "none",
  charset: "ascii",
  lambda: false,
  changes: false,
  oldstyle: false,
  rainbow: false,
  color: "green",
  head_color: "yellow",
  opacity: 1.0,
  backdrop_opacity: 0.0,
  start: "wake",
  font_family: "",
  font_size: 0,
  always_on: false,
  paused: false,
  pause_when_covered: true,
  pause_when_locked: true,
  on_battery: "slow",
  battery_update_delay: 6
}

function camel(key) {
  return key.replace(/_([a-z])/g, function (_, c) { return c.toUpperCase() })
}

function lookup(source, key) {
  if (!source) return undefined
  if (source[key] !== undefined && source[key] !== null) return source[key]
  var alt = camel(key)
  if (source[alt] !== undefined && source[alt] !== null) return source[alt]
  return undefined
}

// Precedence: shell.json plugin entry > theme omoney.toml > DEFAULTS.
// Both sources accept snake_case (TOML style) and camelCase (JSON style).
function merge(userSettings, themeSettings) {
  var out = {}
  for (var key in DEFAULTS) {
    var value = lookup(userSettings, key)
    if (value === undefined) value = lookup(themeSettings, key)
    out[key] = value === undefined ? DEFAULTS[key] : value
  }
  return out
}

function number(value, fallback, minimum, maximum) {
  var n = Number(value)
  if (!isFinite(n)) n = fallback
  return Math.max(minimum, Math.min(maximum, n))
}

function bool(value, fallback) {
  if (typeof value === "boolean") return value
  if (value === "true" || value === 1) return true
  if (value === "false" || value === 0) return false
  return fallback
}

function oneOf(value, allowed, fallback) {
  var text = String(value === undefined || value === null ? "" : value).trim().toLowerCase()
  return allowed.indexOf(text) !== -1 ? text : fallback
}

// The 16-colour mapping Omarchy's terminal templates use, so cmatrix's
// COLOR_GREEN is the theme's `green` and COLOR_WHITE its `foreground`.
function ansi(themeColors, name, fallbacks) {
  var c = themeColors || {}
  var f = fallbacks || {}
  switch (String(name || "").toLowerCase()) {
  case "white": return c.foreground || f.foreground
  case "black": return c.background || f.background
  case "green": return c.green || f.accent
  case "red": return c.red || f.urgent
  case "blue": return c.blue || f.accent
  case "yellow": return c.yellow || f.accent
  case "cyan": return c.cyan || f.accent
  case "magenta": return c.magenta || f.accent
  default: return undefined
  }
}

var HEX = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/

function resolveColor(themeColors, value, fallbackName, fallbacks) {
  var text = String(value === undefined || value === null ? "" : value).trim()
  if (HEX.test(text)) return text
  return ansi(themeColors, text, fallbacks) || ansi(themeColors, fallbackName, fallbacks)
}

// Palette slots as cmatrix.js numbers them: COLOR_HEAD, COLOR_MATRIX, then
// the rainbow pairs green, blue, black, yellow, cyan, magenta.
function palette(settings, themeColors, fallbacks) {
  // Accepts either a merged (snake_case) or a resolved (camelCase) object.
  var head = settings.headColor !== undefined ? settings.headColor : settings.head_color
  return [
    resolveColor(themeColors, head, "white", fallbacks),
    resolveColor(themeColors, settings.color, "green", fallbacks),
    ansi(themeColors, "green", fallbacks),
    ansi(themeColors, "blue", fallbacks),
    ansi(themeColors, "black", fallbacks),
    ansi(themeColors, "yellow", fallbacks),
    ansi(themeColors, "cyan", fallbacks),
    ansi(themeColors, "magenta", fallbacks)
  ]
}

function boldLevel(value) {
  if (value === 2 || value === "all" || value === "B") return 2
  if (value === 1 || value === true || value === "partial" || value === "b") return 1
  return 0
}

// Everything the renderer needs, typed and clamped.
function resolve(userSettings, themeSettings) {
  var s = merge(userSettings, themeSettings)
  return {
    updateDelay: Math.round(number(s.update_delay, 4, 0, 10)),
    asynchronous: bool(s.asynchronous, false),
    boldLevel: boldLevel(s.bold),
    charset: oneOf(s.charset, ["ascii", "katakana", "console", "currency"], "ascii"),
    lambda: bool(s.lambda, false),
    changes: bool(s.changes, false),
    oldstyle: bool(s.oldstyle, false),
    rainbow: bool(s.rainbow, false),
    color: s.color,
    headColor: s.head_color,
    opacity: number(s.opacity, 1, 0, 1),
    backdropOpacity: number(s.backdrop_opacity, 0, 0, 1),
    start: oneOf(s.start, ["wake", "full"], "wake"),
    fontFamily: String(s.font_family || "").trim(),
    fontSize: Math.round(number(s.font_size, 0, 0, 72)),
    alwaysOn: bool(s.always_on, false),
    paused: bool(s.paused, false),
    pauseWhenCovered: bool(s.pause_when_covered, true),
    pauseWhenLocked: bool(s.pause_when_locked, true),
    onBattery: oneOf(s.on_battery, ["slow", "pause", "ignore"], "slow"),
    batteryUpdateDelay: Math.round(number(s.battery_update_delay, 6, 0, 10)),
    raw: s
  }
}
