import QtQuick

// Turns a press on an up or down control, a key or a button alike, into a
// Nudge or a Hold. A press let go before the threshold was a tap: one
// nudge(). A press kept past it is a Hold: hold() at the threshold and again
// every holdRepeatMs, which is the heartbeat the helper needs to keep the
// Desk moving, then release() when the Hold ends.
//
// A Hold must never outlive its press. Only one press counts at a time, the
// latest. Besides being let go, it ends when the Desk can no longer be
// moved, when this is destroyed, and with cancel(): the owner calls that for
// whatever takes a press away without a release, such as the keyboard focus
// leaving, the panel closing or a pointer press being cancelled.
Item {
  id: gesture

  property bool canMove: false
  property int holdThresholdMs: 250
  property int holdRepeatMs: 200

  // "" or the direction of the press under way, "up" or "down".
  property string direction: ""
  property bool holding: false
  property var source: null

  signal nudge(string direction)
  signal hold(string direction)
  signal release()

  // The source tells presses apart: a key, or a control.
  function press(direction, source) {
    // The same press again, as from a key that repeats.
    if (direction === gesture.direction && source === gesture.source) return
    cancel()
    if (!canMove) return
    gesture.direction = direction
    gesture.source = source
    threshold.restart()
  }

  // Let go. Only the press under way can be.
  function lift(source) {
    if (direction === "" || source !== gesture.source) return
    var tapped = holding ? "" : direction
    cancel()
    if (tapped !== "") nudge(tapped)
  }

  // Ends the press without a Nudge.
  function cancel() {
    var wasHolding = holding
    threshold.stop()
    holding = false
    direction = ""
    source = null
    if (wasHolding) release()
  }

  onCanMoveChanged: if (!canMove) cancel()
  Component.onDestruction: cancel()

  Timer {
    id: threshold
    interval: gesture.holdThresholdMs
    onTriggered: {
      gesture.holding = true
      gesture.hold(gesture.direction)
    }
  }

  Timer {
    interval: gesture.holdRepeatMs
    repeat: true
    running: gesture.holding
    onTriggered: gesture.hold(gesture.direction)
  }
}
