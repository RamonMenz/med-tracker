package expo.modules.medreminders

import android.app.AlarmManager
import android.content.Context
import android.os.Build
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

    AsyncFunction("setDoneSlots") { slots: List<String> -> Reminders.setDoneSlots(context, slots.toSet()) }

    AsyncFunction("rebuild") { Reminders.rebuild(context) }
  }
}
