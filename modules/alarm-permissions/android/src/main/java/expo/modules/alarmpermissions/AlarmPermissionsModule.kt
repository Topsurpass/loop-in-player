package expo.modules.alarmpermissions

import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Reports whether Android will let a scheduled track actually fire on time, and
 * opens the settings pages that fix it when it will not.
 *
 * Neither permission can be requested from a dialog. Both are "special access"
 * settings, so the only thing an app can do is send the user to the right page,
 * which is what the two open functions are for.
 *
 * The scheduling itself is expo-notifications' job and is not reimplemented
 * here: it already stores schedules, re-arms them after a reboot, and calls
 * `setExactAndAllowWhileIdle` when it is allowed to. The problem is what it does
 * when it is not allowed to, which is fall back to an inexact alarm without
 * telling anyone. That silence is what this module exists to end.
 */
class AlarmPermissionsModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is unavailable" }

  override fun definition() = ModuleDefinition {
    Name("AlarmPermissions")

    Function("canScheduleExactAlarms") {
      // Before Android 12 exact alarms need no permission at all.
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
        true
      } else {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        alarmManager.canScheduleExactAlarms()
      }
    }

    Function("canUseFullScreenIntent") {
      // Granted on install below Android 14.
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        true
      } else {
        val notificationManager =
          context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        notificationManager.canUseFullScreenIntent()
      }
    }

    Function("openExactAlarmSettings") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        openSettings(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM)
      }
    }

    Function("openFullScreenIntentSettings") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        openSettings(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT)
      }
    }
  }

  private fun openSettings(action: String) {
    val activity = appContext.currentActivity
    val intent = Intent(action, Uri.fromParts("package", context.packageName, null))

    // Launching from the application context needs its own task. Preferring the
    // current activity keeps the settings page on top of the app so back
    // returns here, which matters because the caller re-checks on resume.
    if (activity == null) {
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }

    try {
      (activity ?: context).startActivity(intent)
    } catch (error: Exception) {
      // Some OEM builds ship without these settings activities. Nothing useful
      // to offer the user in that case, and it must not take the app down.
      android.util.Log.w("LoopWave", "no settings activity for $action", error)
    }
  }
}
