import ExpoModulesCore
import MediaPlayer

/**
 Registers next / previous track handlers on the shared remote command center.

 Nothing here has to coordinate with expo-audio. `MPRemoteCommandCenter.shared()`
 is a process-wide singleton, targets from different owners coexist, and
 expo-audio only ever touches play, pause, toggle, changePlaybackPosition and the
 two skip-interval commands. The two track commands are free.

 That also means expo-audio's `disableRemoteCommands()` cannot switch these off
 by accident: it disables the six commands it registered and leaves these alone.

 Everything runs on the main thread. `MPRemoteCommandCenter` is UIKit-adjacent
 and mutating it off the main thread is undefined.
 */
public class RemoteCommandsModule: Module {
  /// Opaque tokens from `addTarget`. Holding them is the only way to remove the
  /// handlers again, and leaving handlers attached after teardown would send
  /// events into a dead JS runtime.
  private var nextToken: Any?
  private var previousToken: Any?

  public func definition() -> ModuleDefinition {
    Name("RemoteCommands")

    Events("onRemoteCommand")

    Function("setEnabled") { (enabled: Bool) in
      self.onMain {
        if enabled {
          self.attach()
        } else {
          self.detach()
        }
      }
    }

    OnDestroy {
      self.onMain {
        self.detach()
      }
    }
  }

  private func attach() {
    let center = MPRemoteCommandCenter.shared()

    // Re-enabling an already attached module must not add a second target, or
    // one button press would step two tracks.
    if nextToken == nil {
      nextToken = center.nextTrackCommand.addTarget { [weak self] _ in
        guard let self else { return .commandFailed }
        self.sendEvent("onRemoteCommand", ["command": "next"])
        return .success
      }
    }

    if previousToken == nil {
      previousToken = center.previousTrackCommand.addTarget { [weak self] _ in
        guard let self else { return .commandFailed }
        self.sendEvent("onRemoteCommand", ["command": "previous"])
        return .success
      }
    }

    // A command with a target but `isEnabled == false` is hidden by the system,
    // so both halves are needed for the buttons to appear.
    center.nextTrackCommand.isEnabled = true
    center.previousTrackCommand.isEnabled = true
  }

  private func detach() {
    let center = MPRemoteCommandCenter.shared()

    if let nextToken {
      center.nextTrackCommand.removeTarget(nextToken)
      self.nextToken = nil
    }
    if let previousToken {
      center.previousTrackCommand.removeTarget(previousToken)
      self.previousToken = nil
    }

    center.nextTrackCommand.isEnabled = false
    center.previousTrackCommand.isEnabled = false
  }

  private func onMain(_ operation: @escaping () -> Void) {
    if Thread.isMainThread {
      operation()
    } else {
      DispatchQueue.main.async(execute: operation)
    }
  }
}
