import Quickshell
import Quickshell.Io
import Quickshell.Wayland
import Quickshell.Hyprland
import Quickshell.Services.UPower
import QtQuick
import qs.Commons
import "settings.js" as Settings
import "cmatrix.js" as CMatrix

// omoney service plugin: puts a MoneyScreen on the Wayland `Bottom` layer of
// every monitor — above Omarchy's wallpaper, below every window — whenever
// the active theme ships an `omoney.toml`. Colours come from the theme's
// colors.toml through the same ANSI mapping the terminal uses, so the rain
// looks exactly like `cmatrix` run in that theme's terminal.
//
// The rain stops whenever nobody can see it: a fullscreen window on that
// monitor, the session lock, or another theme. On battery it slows down (or
// pauses) as configured.
Item {
  id: root

  // Injected by the Omarchy service-plugin host.
  property var shell: null
  property var manifest: null

  readonly property string home: Quickshell.env("HOME")
  readonly property string stateDir: home + "/.local/state/omarchy/current"
  readonly property string pluginId: manifest && manifest.id ? String(manifest.id) : "io.github.mfaizey.omoney"

  property bool runtimeEnabled: true
  property int wakeSerial: 0
  property string themeName: ""
  property bool themeOptsIn: false
  property var themeSettings: ({})
  property var themeColors: ({})

  // ------------------------------------------------------------- settings

  readonly property var userSettings: {
    var config = shell && shell.shellConfig ? shell.shellConfig : null
    var plugins = config && Array.isArray(config.plugins) ? config.plugins : []
    for (var i = 0; i < plugins.length; i++) {
      if (plugins[i] && String(plugins[i].id || "") === pluginId) return plugins[i]
    }
    return ({})
  }

  // shell.json entry > theme omoney.toml > defaults; see settings.js.
  readonly property var config: Settings.resolve(userSettings, themeSettings)

  readonly property string fontFamily: {
    if (config.fontFamily.length > 0) return config.fontFamily
    var resolved = String(Style.font.resolvedFamily || "").trim()
    return resolved.length > 0 && resolved !== "monospace" ? resolved : Style.font.family
  }
  readonly property int fontPixelSize: config.fontSize > 0 ? Math.max(6, config.fontSize) : Style.font.baseSize

  // -------------------------------------------------------------- palette

  readonly property var shellFallbacks: ({
    foreground: String(Color.foreground),
    background: String(Color.background),
    accent: String(Color.accent),
    urgent: String(Color.urgent)
  })
  readonly property var palette: Settings.palette(config, themeColors, shellFallbacks)

  // The layer is opaque in the theme's terminal background colour, so the
  // compositor blends nothing and the wallpaper beneath is fully occluded.
  readonly property color backgroundColor: Settings.ansi(themeColors, "black", shellFallbacks)

  // --------------------------------------------------------- pause logic

  readonly property var lockService: shell && shell.serviceFor ? shell.serviceFor("omarchy.lock") : null
  readonly property bool locked: config.pauseWhenLocked && !!(lockService && lockService.locked)
  readonly property bool onBattery: UPower.onBattery
  readonly property bool batteryPaused: onBattery && config.onBattery === "pause"
  readonly property int effectiveUpdateDelay: onBattery && config.onBattery === "slow"
    ? Math.max(config.updateDelay, config.batteryUpdateDelay)
    : config.updateDelay

  readonly property bool active: runtimeEnabled && !config.paused && !batteryPaused && !locked
    && (themeOptsIn || config.alwaysOn)

  // ---------------------------------------------------------- theme state

  function reloadThemeFiles() {
    optInFile.reload()
    colorsFile.reload()
  }

  // theme.name is rewritten in place by omarchy-theme-set after the theme
  // directory has been swapped, so it is the reliable trigger; the files
  // under current/theme/ live on a fresh inode after every switch.
  FileView {
    id: themeNameFile
    path: root.stateDir + "/theme.name"
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
    onLoaded: {
      root.themeName = String(text() || "").trim()
      root.reloadThemeFiles()
    }
    onLoadFailed: root.themeName = ""
  }

  FileView {
    id: optInFile
    path: root.stateDir + "/theme/omoney.toml"
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
    onLoaded: {
      root.themeSettings = CMatrix.parseFlatToml(text())
      root.themeOptsIn = true
    }
    onLoadFailed: {
      root.themeSettings = ({})
      root.themeOptsIn = false
    }
  }

  FileView {
    id: colorsFile
    path: root.stateDir + "/theme/colors.toml"
    watchChanges: true
    printErrors: false
    onFileChanged: reload()
    onLoaded: root.themeColors = CMatrix.parseFlatToml(text())
    onLoadFailed: root.themeColors = ({})
  }

  // ------------------------------------------------------------------ ipc
  //
  //   omarchy-shell omoney status | pause | resume | toggle | wake

  IpcHandler {
    target: "omoney"

    function status(): string {
      return JSON.stringify({
        active: root.active,
        theme: root.themeName,
        themeOptsIn: root.themeOptsIn,
        locked: root.locked,
        onBattery: root.onBattery,
        updateDelay: root.effectiveUpdateDelay,
        intervalMs: CMatrix.intervalMs(root.effectiveUpdateDelay),
        asynchronous: root.config.asynchronous,
        bold: root.config.boldLevel,
        charset: root.config.charset,
        start: root.config.start,
        fontFamily: root.fontFamily,
        fontPixelSize: root.fontPixelSize,
        background: String(root.backgroundColor),
        palette: root.palette,
        lockService: !!root.lockService,
        screens: screens.instances.map(function (w) {
          return { name: w.modelData.name, covered: w.covered, visible: w.visible }
        })
      })
    }

    function pause(): void { root.runtimeEnabled = false }
    function resume(): void { root.runtimeEnabled = true }
    function toggle(): void { root.runtimeEnabled = !root.runtimeEnabled }
    function wake(): void { root.wakeSerial++ }
  }

  // -------------------------------------------------------------- screens

  Variants {
    id: screens
    model: Quickshell.screens

    PanelWindow {
      id: window
      required property var modelData

      readonly property var hyprMonitor: Hyprland.monitorFor(modelData)
      readonly property bool covered: root.config.pauseWhenCovered
        && !!(hyprMonitor && hyprMonitor.activeWorkspace && hyprMonitor.activeWorkspace.hasFullscreen)

      screen: modelData
      visible: root.active && !covered
      anchors { top: true; bottom: true; left: true; right: true }
      color: root.backgroundColor

      // Bottom sits above the wallpaper (Background layer) and below windows.
      WlrLayershell.namespace: "omoney"
      WlrLayershell.layer: WlrLayer.Bottom
      WlrLayershell.keyboardFocus: WlrKeyboardFocus.None
      exclusionMode: ExclusionMode.Ignore

      // Click-through: double-clicking the desktop still reaches Omarchy's
      // background picker.
      mask: Region {}

      Rectangle {
        anchors.fill: parent
        color: "black"
        opacity: root.config.backdropOpacity
        visible: root.config.backdropOpacity > 0
      }

      MoneyScreen {
        anchors.fill: parent
        running: window.visible
        updateDelay: root.effectiveUpdateDelay
        asynchronous: root.config.asynchronous
        boldLevel: root.config.boldLevel
        charset: root.config.charset
        lambda: root.config.lambda
        changes: root.config.changes
        oldstyle: root.config.oldstyle
        rainbow: root.config.rainbow
        start: root.config.start
        wakeSerial: root.wakeSerial
        rainOpacity: root.config.opacity
        fontFamily: root.fontFamily
        fontPixelSize: root.fontPixelSize
        rainPalette: root.palette
      }
    }
  }
}
