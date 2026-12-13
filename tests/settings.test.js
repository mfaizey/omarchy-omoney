// Run with: node --test tests/
const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")

function loadLibrary(name) {
  const source = fs.readFileSync(path.join(__dirname, "..", name), "utf8")
  const context = { Math, Number, String, RegExp }
  vm.createContext(context)
  vm.runInContext(source.replace(/^\.pragma library\s*/, ""), context)
  return context
}

function plain(value) { return JSON.parse(JSON.stringify(value)) }

const S = loadLibrary("settings.js")

const omoneyPalette = {
  background: "#100D08", foreground: "#F4E8C8", accent: "#D9A441",
  green: "#9BAE6E", blue: "#6E97C4", yellow: "#F5C542", cyan: "#58B8AE", magenta: "#C46E9A", red: "#E4573F"
}
const shellFallbacks = { foreground: "#ffffff", background: "#000000", accent: "#00ff00", urgent: "#ff0000" }

test("shell.json entry beats the theme file, which beats defaults, in either key style", () => {
  const merged = S.merge({ updateDelay: 2, bold: "all" }, { update_delay: 8, bold: "partial", asynchronous: true })
  assert.equal(merged.update_delay, 2)
  assert.equal(merged.bold, "all")
  assert.equal(merged.asynchronous, true)
  assert.equal(merged.charset, "ascii")
  assert.equal(S.merge({}, {}).on_battery, "slow")
})

test("resolve types and clamps every knob", () => {
  const r = S.resolve({ update_delay: "99", opacity: 4, charset: "klingon", on_battery: "PAUSE" }, { start: "full" })
  assert.equal(r.updateDelay, 10)
  assert.equal(r.opacity, 1)
  assert.equal(r.charset, "ascii")
  assert.equal(S.resolve({ charset: "currency" }, {}).charset, "currency")
  assert.equal(r.onBattery, "pause")
  assert.equal(r.start, "full")
  assert.equal(r.boldLevel, 0)
  assert.equal(S.resolve({ bold: "partial" }, {}).boldLevel, 1)
  assert.equal(S.resolve({ bold: "B" }, {}).boldLevel, 2)
  assert.equal(S.resolve({ start: "sideways" }, {}).start, "wake")
  assert.equal(S.resolve({ pause_when_covered: "false" }, {}).pauseWhenCovered, false)
})

test("ncurses pairs map to the terminal's ANSI slots from colors.toml", () => {
  const p = plain(S.palette(S.resolve({}, {}), omoneyPalette, shellFallbacks))
  assert.deepEqual(p, ["#F5C542", "#9BAE6E", "#9BAE6E", "#6E97C4", "#100D08", "#F5C542", "#58B8AE", "#C46E9A"])
})

test("-C accepts ANSI names and hex literals, and falls back sanely", () => {
  assert.equal(S.palette(S.resolve({ color: "cyan" }, {}), omoneyPalette, shellFallbacks)[1], "#58B8AE")
  assert.equal(S.palette(S.resolve({ color: "#123456" }, {}), omoneyPalette, shellFallbacks)[1], "#123456")
  assert.equal(S.palette(S.resolve({ color: "chartreuse" }, {}), omoneyPalette, shellFallbacks)[1], "#9BAE6E")
  assert.equal(S.palette(S.resolve({ head_color: "#F7E8B2" }, {}), omoneyPalette, shellFallbacks)[0], "#F7E8B2")
  // No colors.toml at all: use what the shell's Color singleton knows.
  const p = plain(S.palette(S.resolve({}, {}), {}, shellFallbacks))
  assert.equal(p[0], "#00ff00")
  assert.equal(p[1], "#00ff00")
  assert.equal(p[4], "#000000")
  assert.equal(S.ansi(omoneyPalette, "black", shellFallbacks), "#100D08")
})
