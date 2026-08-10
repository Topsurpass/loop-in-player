package expo.modules.remotecommands

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Receives next / previous presses from the patched expo-audio media session.
 *
 * Android allows one media notification per app, and expo-audio's
 * `AudioControlsService` owns it. Standing up a second `MediaSession` here would
 * put a second notification in the shade with the system choosing between them,
 * so instead expo-audio is patched to broadcast when its next / previous buttons
 * are pressed and this module listens.
 *
 * A broadcast rather than a direct call because it needs no compile-time
 * dependency in either direction: the patch does not know this module exists and
 * this module does not link against expo-audio. Only the action string is
 * shared, and if the patch is ever dropped the app keeps working with the
 * buttons simply absent.
 *
 * The intent is package-restricted at the sender and the receiver is registered
 * `RECEIVER_NOT_EXPORTED`, so no other app can drive playback with it.
 */
class RemoteCommandsModule : Module() {
  private var receiver: BroadcastReceiver? = null

  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is unavailable" }

  override fun definition() = ModuleDefinition {
    Name("RemoteCommands")

    Events(EVENT_NAME)

    Function("setEnabled") { enabled: Boolean ->
      if (enabled) register() else unregister()
    }

    OnDestroy {
      unregister()
    }
  }

  private fun register() {
    // Registering twice would deliver every press twice, stepping two tracks.
    if (receiver != null) return

    val created = object : BroadcastReceiver() {
      override fun onReceive(context: Context?, intent: Intent?) {
        val command = intent?.getStringExtra(EXTRA_COMMAND) ?: return
        // The event contract is a closed set. Anything else is a version skew
        // between this module and the patch, and is dropped rather than passed
        // to JS as an unhandled string.
        if (command != COMMAND_NEXT && command != COMMAND_PREVIOUS) return
        sendEvent(EVENT_NAME, mapOf("command" to command))
      }
    }

    ContextCompat.registerReceiver(
      context,
      created,
      IntentFilter(ACTION_REMOTE_COMMAND),
      ContextCompat.RECEIVER_NOT_EXPORTED
    )
    receiver = created
  }

  private fun unregister() {
    val current = receiver ?: return
    receiver = null
    // Throws if it was never registered, which can happen if the context died
    // first during teardown. Nothing useful to do about it either way.
    runCatching { context.unregisterReceiver(current) }
  }

  companion object {
    /**
     * Must stay in step with `patches/expo-audio+57.0.3.patch`. Changing it
     * without changing the patch silently removes the buttons' effect.
     */
    const val ACTION_REMOTE_COMMAND = "expo.modules.audio.REMOTE_COMMAND"
    const val EXTRA_COMMAND = "command"
    const val COMMAND_NEXT = "next"
    const val COMMAND_PREVIOUS = "previous"
    const val EVENT_NAME = "onRemoteCommand"
  }
}
