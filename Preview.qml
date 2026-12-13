import Quickshell
import QtQuick

// Development preview:  quickshell -p Preview.qml
// Runs the renderer in a plain window with the omoney gold palette
// and shows live per-tick timings.
ShellRoot {
  FloatingWindow {
    visible: true
    implicitWidth: 1280
    implicitHeight: 720
    color: "#100D08"

    MoneyScreen {
      id: screen
      anchors.fill: parent
      fontFamily: "JetBrainsMono Nerd Font"
      fontPixelSize: 12
      charset: "currency"
      boldLevel: 1
      profile: true
    }

    Rectangle {
      anchors { left: parent.left; bottom: parent.bottom; margins: 8 }
      width: stats.implicitWidth + 16
      height: stats.implicitHeight + 8
      color: "#cc070604"
      border.color: "#D9A441"
      visible: screen.profiler.summary.length > 0

      Text {
        id: stats
        anchors.centerIn: parent
        color: "#F4E8C8"
        font.family: "JetBrainsMono Nerd Font"
        font.pixelSize: 11
        text: screen.profiler.summary
      }
    }
  }
}
