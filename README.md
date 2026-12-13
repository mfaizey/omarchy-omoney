# omoney

An [Omarchy](https://omarchy.org) theme whose wallpaper is a money rain:
dollar, euro, pound and yen signs falling in gold.

![omoney](theme/omoney/preview.png)

Boot / unlock splash, styled from the same palette:

![omoney boot screen](theme/omoney/preview-unlock.png)

The desktop *is* the terminal: the omoney dark-vault palette on the terminal's
background colour, with the rain from [cmatrix](https://github.com/abishekvashok/cmatrix)
falling behind your windows — same terminal cadence, same green tails and
golden heads the terminal would show, drawn with the system monospace font
on a real character grid. The glyph set is omoney's own: `$ € £ ¥` instead of
cmatrix's ASCII or kana ranges.

Two parts, two repos:

| Part | Repo | What it is |
| --- | --- | --- |
| Plugin | [omarchy-omoney](https://github.com/mfaizey/omarchy-omoney) (this repo) | `io.github.mfaizey.omoney`, an Omarchy shell (Quickshell) service that renders the rain on the Wayland `bottom` layer of every monitor |
| Theme | [omarchy-omoney-theme](https://github.com/mfaizey/omarchy-omoney-theme) | The dark-vault gold palette + icons + a solid terminal-background wallpaper + `omoney.toml`, which switches the rain on |

The theme lives in `theme/omoney/` here and is published as its own repo
(Omarchy installs themes from a repo root, and themes can't carry code).

## Install

```bash
omarchy plugin add https://github.com/mfaizey/omarchy-omoney.git --enable
omarchy theme install https://github.com/mfaizey/omarchy-omoney-theme.git
```

Switching to any other theme with `omarchy theme set` hides the rain
instantly; switching back brings it back. The plugin only draws while the
active theme ships an `omoney.toml`, so any theme can opt in by adding one.

Remove it again with:

```bash
omarchy plugin remove io.github.mfaizey.omoney
omarchy theme remove omoney          # or just switch to another theme
```

The plugin writes nothing outside `~/.config/omarchy/shell.json` (its own
entry, added by `omarchy plugin enable`) and needs no extra packages.

From a checkout instead: `./install.sh` symlinks this directory as the plugin
and `theme/omoney` as the theme, enables the plugin and applies the theme
(`--no-theme` to skip that). `./uninstall.sh` reverses it. Both only touch
links that point into this checkout — anything else is left alone — and
`uninstall.sh` keeps the theme link while omoney is still the active theme.

## How it works

Reading `cmatrix.c` shows there is no animation in it at all. The terminal is
a `COLS x LINES` grid; every 40 ms (`napms(update * 10)`) the loop walks every
second column, writes a new random head cell, clears one tail cell, and
ncurses repaints only the cells that changed. Nothing ever moves — cells are
written and erased on a fixed grid, and *that* is the look.

`cmatrix.js` is a line-for-line port of `var_init()` and that main loop
(new-style and old-style scrolling, `-a` pacing classes, `-k` mutations,
`-b`/`-B` bold parity, `-m` lambda, `-r` rainbow, the `matrix[0]` staging row
and the `' '` sentinel included). The one addition is the `"currency"`
charset: a four-glyph set (`$ € £ ¥`) that replaces cmatrix's ASCII/kana
ranges. The one liberty: a column that is still counting down `spaces[]` and
holds no glyphs is not walked, which the tests show is unobservable (same
cells, same randomness). It has no QML in it, so
`node --test tests/*.test.js` runs it against the invariants of the C code;
`settings.js` (option precedence, ANSI colour mapping) is covered the same way.

Rendering mirrors the terminal too:

- `stateCanvas` is a `COLS x LINES` pixel image — one pixel per terminal cell
  holding glyph index, palette slot and bold flag. Each tick repaints only the
  cells cmatrix wrote (a few hundred), exactly what ncurses does. The canvas
  item is sized in logical pixels divided by the window's device pixel ratio
  and each cell painted as a `1/dpr` square, so on a scaled monitor (say
  1.25) the image is still exactly one texel per cell instead of a 1.25×
  image with antialiased, smeared cell values.
- `atlasCanvas` draws the charset once with the system monospace font at the
  configured pixel size (14 px here; the shell's base size is 12 px, the
  terminal's 9 pt), regular and bold.
- `shaders/money.frag` runs once per screen pixel on the GPU: find the cell,
  read its state, sample the glyph, colour it. Cost is flat regardless of how
  many cells changed.

The layer itself is opaque in the theme's terminal `background` colour, so
Hyprland blends nothing and the wallpaper beneath is occluded; the rain
stops whenever it can't be seen (fullscreen window on that monitor, another
theme) and slows down on battery. It does not pause on the session lock:
Omarchy 4.5+ scopes a plugin's shell API to its own service, so `omarchy.lock`
is not observable from a third-party plugin — and the layer sits below the
lock surface anyway.

The cell grid comes from `FontMetrics` (advance of `M`, ascent + descent),
rounded to whole pixels like a terminal emulator, so glyphs land on the same
7 x 16 px cells alacritty would use with the default font. Tails are the
theme's ANSI green (`green` in `colors.toml`) and heads are ANSI yellow
(`yellow`) — the pairs ncurses asks for, mapped the way Omarchy's terminal
templates map them.

Cost on a 1080p laptop panel (Intel Iris Xe): about 11 % of one core in
the shell plus ~2 % in Hyprland at 25 Hz — less than alacritty +
cmatrix fullscreen. It scales linearly with `update_delay`, drops to ~0 while
paused (fullscreen window, another theme), and slows down on battery.

## Configuration

Every knob is a cmatrix flag (plus the `"currency"` glyph set). The theme's
`omoney.toml` carries the defaults; the plugin's entry in
`~/.config/omarchy/shell.json` overrides them per machine (either key style
works):

```json
{ "id": "io.github.mfaizey.omoney", "bold": "partial", "asynchronous": true }
```

| Key | cmatrix | Default | Notes |
| --- | --- | --- | --- |
| `update_delay` | `-u` | `10` | 0–10, sleeps `delay * 10` ms per tick (4 = 25 Hz, 10 = 10 Hz slow motion) |
| `asynchronous` | `-a` | `false` | columns advance in three pacing classes |
| `bold` | `-n` / `-b` / `-B` | `"none"` | `"partial"` bolds even character codes + heads, `"all"` bolds everything |
| `charset` | `-c` / `-l` | `"ascii"` | `"currency"` for omoney's `$ € £ ¥` money rain, `"katakana"` (half-width kana) or `"console"` (mtx font range) |
| `lambda` | `-m` | `false` | every tail glyph is λ |
| `changes` | `-k` | `false` | glyphs mutate while scrolling |
| `oldstyle` | `-o` | `false` | old-style scrolling |
| `rainbow` | `-r` | `false` | random ANSI colour per cell per frame |
| `color` | `-C` | `"green"` | ANSI name resolved through the theme, or `#rrggbb` |
| `head_color` | | `"yellow"` | ANSI name or `#rrggbb` |
| `opacity` | | `1.0` | rain opacity |
| `backdrop_opacity` | | `0.0` | black scrim between rain and wallpaper |
| `start` | | `"wake"` | `"wake"`: each time the rain appears it starts as an empty terminal that fills up, like launching cmatrix; `"full"`: start mid-run |
| `pause_when_covered` | | `true` | stop on a monitor while a fullscreen window is on its active workspace |
| `on_battery` | | `"slow"` | `"slow"` raises the delay to `battery_update_delay`, `"pause"` stops, `"ignore"` keeps mains settings |
| `battery_update_delay` | | `10` | tick delay used on battery with `on_battery = "slow"` |
| `font_family` / `font_size` | | system / `14` | pin the face / pixel size |
| `always_on` | | `false` | draw under every theme, not just ones with `omoney.toml` |
| `paused` | | `false` | keep the plugin loaded but idle |

IPC:

```bash
omarchy-shell omoney status    # JSON: active theme, grid, palette, cadence
omarchy-shell omoney pause
omarchy-shell omoney resume
omarchy-shell omoney toggle
omarchy-shell omoney wake      # replay the empty-terminal fill
```

## Development

```bash
node --test tests/*.test.js  # engine (cmatrix.js) and settings (settings.js) tests
quickshell -p Preview.qml    # renderer in a window with live per-tick timings
./build-shaders.sh           # after editing shaders/money.frag
```

`install.sh` symlinks the checkout, so edits are live: the shell hot-reloads
plugin QML, and theme changes apply on the next `omarchy theme set omoney`.
The theme repo is a `git subtree split` of `theme/omoney`:

```bash
git subtree split --prefix=theme/omoney -b theme-split
git push git@github.com:mfaizey/omarchy-omoney-theme.git theme-split:main
```

## License

GPL-3.0-or-later. `cmatrix.js` is a derivative of cmatrix
(© Chris Allegretta, Abishek V Ashok and contributors, GPL-3.0). The
dark-vault gold palette is original to omoney.