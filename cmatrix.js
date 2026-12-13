.pragma library

// omoney engine — a line-for-line port of the terminal model in cmatrix 2.0
// (https://github.com/abishekvashok/cmatrix, cmatrix.c: var_init() and the
// main `while (1)` loop). The screen is a grid of COLS x (LINES + 1) cells,
// only every second column is used (`j += 2`), row 0 is an off-screen staging
// row and rows 1..LINES are what the terminal shows. Every call to `tick()`
// is exactly one iteration of cmatrix's loop, which upstream follows with
// `napms(update * 10)` — 40 ms by default, i.e. a 25 Hz terminal refresh.
//
// This file has no QML dependencies so it can be unit-tested with node.

var EMPTY = -1      // upstream: val == -1
var SPACE = -2      // upstream: val == ' '
var HEAD_MARK = -3  // upstream (old style only): val == 0, drawn as a white '&'
var PIPE = -4       // upstream (old style only): val == 1, drawn as '|'

var NO_GLYPH = 255  // frame byte meaning "nothing to draw in this cell"

// Palette slots referenced by frame color bytes. Slot 1 is cmatrix's
// `mcolor` (-C, green by default); the rest are the ncurses pairs the
// rainbow mode cycles through.
var COLOR_HEAD = 0     // COLOR_WHITE
var COLOR_MATRIX = 1   // mcolor
var COLOR_GREEN = 2
var COLOR_BLUE = 3
var COLOR_BLACK = 4
var COLOR_YELLOW = 5
var COLOR_CYAN = 6
var COLOR_MAGENTA = 7
var RAINBOW_COLORS = [COLOR_GREEN, COLOR_BLUE, COLOR_BLACK, COLOR_YELLOW, COLOR_CYAN, COLOR_MAGENTA]

var SPECIAL_AMP = 0     // offset of '&' after the charset glyphs
var SPECIAL_PIPE = 1    // offset of '|'
var SPECIAL_LAMBDA = 2  // offset of 'λ'

function rangeGlyphs(from, to) {
  var out = []
  for (var code = from; code < to; code++) out.push(String.fromCharCode(code))
  return out
}

// cmatrix picks `rand() % randnum + randmin` with these ranges. The extra
// "currency" set is omoney's own: a four-glyph money rain.
function charsetInfo(name) {
  switch (String(name || "ascii")) {
  case "katakana": // -c: half-width kana, U+FF66 .. U+FF9C
    return { randmin: 0xff66, glyphs: rangeGlyphs(0xff66, 0xff9d) }
  case "console":  // -l / -x: the mtx console font range 166 .. 216
    return { randmin: 166, glyphs: rangeGlyphs(166, 217) }
  case "currency": // omoney: the money rain, dollar/euro/pound/yen
    return { randmin: 0x24, glyphs: ["$", "€", "£", "¥"] }
  default:         // plain terminal: printable ASCII '!' .. 'z'
    return { randmin: 33, glyphs: rangeGlyphs(33, 123) }
  }
}

// The atlas holds the charset plus the three glyphs cmatrix prints directly.
function glyphTable(charset) {
  var info = charsetInfo(charset)
  return {
    randmin: info.randmin,
    count: info.glyphs.length,
    glyphs: info.glyphs.concat(["&", "|", "λ"])
  }
}

function defaultRandom(n) {
  return n > 0 ? Math.floor(Math.random() * n) : 0
}

// Options are normalized once per change (see prepareOptions) rather than on
// every tick; a prepared object is passed straight through.
function normalizeOptions(opts) {
  opts = opts || {}
  if (opts.__prepared) return opts
  return {
    __prepared: true,
    asynch: !!opts.asynch,
    bold: opts.bold === 2 ? 2 : (opts.bold === 1 ? 1 : 0),
    changes: !!opts.changes,
    oldstyle: !!opts.oldstyle,
    rainbow: !!opts.rainbow,
    lambda: !!opts.lambda,
    charset: opts.charset || "ascii",
    fastIdle: opts.fastIdle !== false,
    random: typeof opts.random === "function" ? opts.random : defaultRandom
  }
}

function prepareOptions(opts) {
  return normalizeOptions(opts)
}

// var_init(): allocate the grid and seed every used column.
function create(cols, lines, opts) {
  var o = normalizeOptions(opts)
  cols = Math.max(1, cols | 0)
  lines = Math.max(4, lines | 0) // upstream needs LINES > 3 for `rand() % (LINES - 3)`

  var table = glyphTable(o.charset)
  var cells = new Int16Array((lines + 1) * cols)
  var heads = new Uint8Array((lines + 1) * cols)
  var length = new Int32Array(cols)
  var spaces = new Int32Array(cols)
  var updates = new Int32Array(cols)

  for (var i = 0; i < cells.length; i++) cells[i] = EMPTY

  // Cells written since the last render, so drawing can be incremental like
  // a terminal instead of re-scanning the whole grid every tick.
  var dirty = new Int32Array(cells.length)
  var dirtyFlags = new Uint8Array(cells.length)

  // Glyph cells per column. A column with none that is still counting down
  // spaces[] has nothing for the per-tick walk to find, so it can be skipped.
  var occupied = new Int32Array(cols)

  for (var j = 0; j < cols; j += 2) {
    spaces[j] = o.random(lines) + 1        // how many blank rows before the next stream
    length[j] = o.random(lines - 3) + 3    // stream length
    cells[cols + j] = SPACE                // matrix[1][j] = ' ' sentinel for creation
    updates[j] = o.random(3) + 1           // -a pacing class
  }

  return {
    cols: cols,
    lines: lines,
    cells: cells,
    heads: heads,
    length: length,
    spaces: spaces,
    updates: updates,
    dirty: dirty,
    dirtyFlags: dirtyFlags,
    occupied: occupied,
    dirtyCount: 0,
    count: 0,
    glyphCount: table.count,
    randmin: table.randmin,
    glyphs: table.glyphs
  }
}

function markDirty(s, idx) {
  if (s.dirtyFlags[idx]) return
  s.dirtyFlags[idx] = 1
  s.dirty[s.dirtyCount++] = idx
}

function setCell(s, idx, value) {
  var old = s.cells[idx]
  if (old === value) return
  s.cells[idx] = value
  if ((old >= 0) !== (value >= 0)) s.occupied[idx % s.cols] += value >= 0 ? 1 : -1
  markDirty(s, idx)
}

function setHead(s, idx, value) {
  if (s.heads[idx] === value) return
  s.heads[idx] = value
  markDirty(s, idx)
}

function clearDirty(s) {
  for (var k = 0; k < s.dirtyCount; k++) s.dirtyFlags[s.dirty[k]] = 0
  s.dirtyCount = 0
}

function tickColumnOldStyle(s, j, o) {
  var cols = s.cols, lines = s.lines, cells = s.cells
  var i
  for (i = lines - 1; i >= 1; i--) setCell(s, i * cols + j, cells[(i - 1) * cols + j])

  var random = o.random(s.glyphCount + 8)
  var below = cells[cols + j]

  if (below === HEAD_MARK) {
    setCell(s, j, PIPE)
  } else if (below === SPACE || below === EMPTY) {
    if (s.spaces[j] > 0) {
      setCell(s, j, SPACE)
      s.spaces[j]--
    } else {
      // Random number to determine whether head of next column of chars has
      // a white 'head' on it.
      if (o.random(3) === 1) setCell(s, j, HEAD_MARK)
      else setCell(s, j, o.random(s.glyphCount))
      s.spaces[j] = o.random(lines) + 1
    }
  } else if (random >= s.glyphCount && below !== PIPE) {
    setCell(s, j, SPACE)
  } else {
    setCell(s, j, o.random(s.glyphCount))
  }
}

function tickColumnNewStyle(s, j, o) {
  var cols = s.cols, lines = s.lines, cells = s.cells, heads = s.heads

  if (cells[j] === EMPTY && cells[cols + j] === SPACE && s.spaces[j] > 0) {
    s.spaces[j]--
    // Upstream walks the column anyway, finds only spaces and does nothing;
    // the walk consumes no randomness, so skipping it is unobservable.
    if (o.fastIdle && s.occupied[j] === 0) return
  } else if (cells[j] === EMPTY && cells[cols + j] === SPACE) {
    s.length[j] = o.random(lines - 3) + 3
    setCell(s, j, o.random(s.glyphCount))
    s.spaces[j] = o.random(lines) + 1
  }

  var i = 0
  var y = 0
  var z = 0
  var firstcoldone = false

  while (i <= lines) {
    // Skip over spaces
    while (i <= lines && cells[i * cols + j] < 0) i++
    if (i > lines) break

    // Go to the head of this column
    z = i
    y = 0
    while (i <= lines && cells[i * cols + j] >= 0) {
      if (heads[i * cols + j]) setHead(s, i * cols + j, 0)
      if (o.changes && o.random(8) === 0) setCell(s, i * cols + j, o.random(s.glyphCount))
      i++
      y++
    }

    if (i > lines) {
      setCell(s, z * cols + j, SPACE)
      continue
    }

    setCell(s, i * cols + j, o.random(s.glyphCount))
    setHead(s, i * cols + j, 1)

    // If we're at the top of the column and it's reached its full length
    // (about to start moving down), we do this to get it moving. This is
    // also how we keep segments not already growing from growing
    // accidentally.
    if (y > s.length[j] || firstcoldone) {
      setCell(s, z * cols + j, SPACE)
      setCell(s, j, EMPTY)
    }
    firstcoldone = true
    i++
  }
}

// One iteration of cmatrix's main loop (minus keyboard handling and drawing).
function tick(s, opts) {
  var o = normalizeOptions(opts)

  s.count++
  if (s.count > 4) s.count = 1

  for (var j = 0; j < s.cols; j += 2) {
    if (s.count > s.updates[j] || !o.asynch) {
      if (o.oldstyle) tickColumnOldStyle(s, j, o)
      else tickColumnNewStyle(s, j, o)
    }
  }
}

// The drawing pass. Produces the terminal's visible rows as a byte triple
// (glyph index, palette slot, bold flag) per cell in `frame`, which must be
// a Uint8Array of at least cols * lines * 3 bytes. Mirrors the attron /
// addch sequence that follows each column update upstream.
function renderCell(s, o, frame, row, j) {
  var cols = s.cols
  var out = (row * cols + j) * 3
  var idx = (row + (o.oldstyle ? 0 : 1)) * cols + j
  var val = s.cells[idx]

  if ((j & 1) === 1 || val === EMPTY || val === SPACE) {
    frame[out] = NO_GLYPH
    frame[out + 1] = 0
    frame[out + 2] = 0
    return
  }

  if (val === HEAD_MARK || (s.heads[idx] && !o.rainbow)) {
    frame[out] = val === HEAD_MARK ? s.glyphCount + SPECIAL_AMP : val
    frame[out + 1] = COLOR_HEAD
    frame[out + 2] = o.bold ? 1 : 0
    return
  }

  var color = COLOR_MATRIX
  if (o.rainbow) color = RAINBOW_COLORS[o.random(6)]

  if (val === PIPE) {
    frame[out] = s.glyphCount + SPECIAL_PIPE
    frame[out + 1] = color
    frame[out + 2] = o.bold ? 1 : 0
    return
  }

  var codepoint = val + s.randmin
  var bold = o.bold === 2 || (o.bold === 1 && (codepoint % 2) === 0)
  frame[out] = o.lambda ? s.glyphCount + SPECIAL_LAMBDA : val
  frame[out + 1] = color
  frame[out + 2] = bold ? 1 : 0
}

// Full redraw of every visible cell (a terminal `clear` + repaint).
function render(s, opts, frame) {
  var o = normalizeOptions(opts)
  for (var j = 0; j < s.cols; j++) {
    for (var row = 0; row < s.lines; row++) renderCell(s, o, frame, row, j)
  }
  clearDirty(s)
}

// Incremental redraw: only the cells the last ticks wrote. Appends the
// frame index (row * cols + col) of every re-rendered visible cell to
// `touched` (an Int32Array) starting at `touchedCount` and returns the new
// count. Rainbow mode recolours every cell per frame upstream, so it needs
// render() instead.
function renderDirty(s, opts, frame, touched, touchedCount) {
  var o = normalizeOptions(opts)
  var cols = s.cols, lines = s.lines
  var y0 = o.oldstyle ? 0 : 1
  for (var k = 0; k < s.dirtyCount; k++) {
    var idx = s.dirty[k]
    var j = idx % cols
    if ((j & 1) === 1) continue
    var row = ((idx - j) / cols) - y0
    if (row < 0 || row >= lines) continue
    renderCell(s, o, frame, row, j)
    touched[touchedCount++] = row * cols + j
  }
  clearDirty(s)
  return touchedCount
}

// cmatrix's -u delay maps to napms(update * 10); update 0 means "as fast as
// the terminal can go", which for a compositor is one frame.
function intervalMs(updateDelay) {
  var u = Math.max(0, Math.min(10, Math.round(Number(updateDelay) || 0)))
  return u === 0 ? 16 : u * 10
}

// ---------------------------------------------------------------- settings

// Minimal TOML reader for the flat `key = value` files themes ship.
function parseFlatToml(raw) {
  var out = {}
  var lines = String(raw || "").split("\n")
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].replace(/^\s+|\s+$/g, "")
    if (!line || line.charAt(0) === "#" || line.charAt(0) === "[") continue
    var eq = line.indexOf("=")
    if (eq < 0) continue
    var key = line.substring(0, eq).replace(/^\s+|\s+$/g, "")
    var value = line.substring(eq + 1).replace(/^\s+|\s+$/g, "")
    var quoted = value.match(/^"((?:[^"\\]|\\.)*)"(\s*#.*)?$/)
    if (quoted) {
      out[key] = quoted[1].replace(/\\"/g, "\"")
      continue
    }
    value = value.replace(/\s+#.*$/, "")
    if (value === "true") out[key] = true
    else if (value === "false") out[key] = false
    else if (/^-?\d+(\.\d+)?$/.test(value)) out[key] = Number(value)
    else out[key] = value
  }
  return out
}
