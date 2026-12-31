package expo.modules.medreminders

import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MedRemindersModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("MedReminders")

    /** Sem a permissão "Alarmes e lembretes", o Android 12+ pode atrasar os avisos para economizar bateria. */
    Function("canScheduleExactAlarms") {
      Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
        (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).canScheduleExactAlarms()
    }

    /** Só existe do Android 12 em diante; antes dele, a permissão não é pedida. */
    Function("openExactAlarmSettings") {
      val activity = appContext.currentActivity ?: throw Exceptions.MissingActivity()
      activity.startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${context.packageName}")))
    }

    AsyncFunction("setDoneSlots") { slots: List<String> -> Reminders.setDoneSlots(context, slots.toSet()) }

    AsyncFunction("rebuild") { Reminders.rebuild(context) }
  }
}
