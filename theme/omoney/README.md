# omoney — Omarchy theme

The desktop is the terminal: the omoney dark-vault palette on the terminal's
background colour, with dollar, euro, pound and yen signs raining down in
green behind your windows, each stream led by a golden head.

![omoney](preview.png)

Boot / unlock splash, styled from the same palette:

![omoney boot screen](preview-unlock.png)

## Install

The rain is rendered by a small Omarchy shell plugin (themes can't run
code), so it's two commands:

```bash
omarchy plugin add https://github.com/mfaizey/omarchy-omoney.git --enable
omarchy theme install https://github.com/mfaizey/omarchy-omoney-theme.git
```

Without the plugin you get the gold-on-black palette on a plain dark
wallpaper. Switching to any other theme hides the rain; `omoney.toml` in this
repo is what switches it on, and every key in it is a `cmatrix` flag (`-u`,
`-a`, `-b`, `-c`, `-k`, `-m`, `-o`, `-r`, `-C`) — edit it in
`~/.config/omarchy/themes/omoney/` and re-run `omarchy theme set omoney`. The
`charset = "currency"` line is what turns the rain into `$ € £ ¥`.

Source, engine notes and all settings: https://github.com/mfaizey/omarchy-omoney

## Credits

Palette: original to omoney. Rain: a port of
[cmatrix](https://github.com/abishekvashok/cmatrix).