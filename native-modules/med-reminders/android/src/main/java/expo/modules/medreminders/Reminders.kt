package expo.modules.medreminders

import android.content.Context
import android.util.Log
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.notifications.model.NotificationRequest
import expo.modules.notifications.notifications.triggers.DateTrigger
import expo.modules.notifications.service.delegates.ExpoSchedulingDelegate
import java.text.SimpleDateFormat
import java.util.Date
import java.util.GregorianCalendar
import java.util.Locale
import org.json.JSONObject

/** Dia ("2026-12-28") e horário ("08:00") das doses de um aviso. */
data class Slot(val day: String, val time: String)

object Reminders {
  // Os mesmos valores de `src/features/reminders/med-reminders.native.ts`.
  const val DAY = "day"
  private const val SLOT_TIME = "slotTime"
  const val SNOOZED = "snoozed-"

  private const val DONE_SLOTS = "done-slots"

  private fun preferences(context: Context) = context.getSharedPreferences("med-reminders", Context.MODE_PRIVATE)

  /** Grava na hora: o app pode ser fechado logo depois de registrar a dose. */
  fun setDoneSlots(context: Context, slots: Set<String>) {
    check(preferences(context).edit().putStringSet(DONE_SLOTS, slots).commit()) { "Não foi possível gravar" }
  }

  fun isDone(context: Context, slot: Slot): Boolean =
    "${slot.day}T${slot.time}" in preferences(context).getStringSet(DONE_SLOTS, null).orEmpty()

  /** `null` se o aviso não é um lembrete de dose. */
  fun slotOf(notification: Notification): Slot? {
    val data = notification.notificationRequest.content.body ?: return null
    val time = data.optString(SLOT_TIME).ifEmpty { return null }
    return Slot(data.optString(DAY).ifEmpty { lastDayOf(time, notification.originDate) }, time)
  }

  /** O aviso repetido não sabe o dia: vale a última vez que o relógio marcou o horário. O das 23:50 pode chegar às 00:02. */
  private fun lastDayOf(time: String, delivered: Date): String {
    val day = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT)
    if (time <= SimpleDateFormat("HH:mm", Locale.ROOT).format(delivered)) return day.format(delivered)
    val previous = GregorianCalendar().apply {
      this.time = delivered
      add(GregorianCalendar.DAY_OF_MONTH, -1)
    }
    return day.format(previous.time)
  }

  /** O instante do dia e horário no fuso de agora. Um horário que não existe cai logo depois do salto. */
  private fun instantOf(day: String, time: String): Long {
    val (year, month, date) = day.split("-").map(String::toInt)
    val (hour, minute) = time.split(":").map(String::toInt)
    return GregorianCalendar(year, month - 1, date, hour, minute).timeInMillis
  }

  /**
   * Refaz a agenda no fuso de agora. O repetido e o adiado só voltam ao Android. O aviso com data guarda um
   * instante, que a biblioteca manteria: aqui ele é recalculado pelo dia e horário. O que já passou sai.
   */
  fun rebuild(context: Context) {
    val delegate = ExpoSchedulingDelegate(context)
    for (request in delegate.getAllScheduledNotifications()) {
      try {
        delegate.scheduleNotification(inCurrentZone(request))
      } catch (error: Exception) {
        // Um aviso recusado não impede os outros. Ao abrir, o app confere a agenda.
        Log.w("med-reminders", "Aviso não refeito: ${error.javaClass.simpleName}")
      }
    }
  }

  private fun inCurrentZone(request: NotificationRequest): NotificationRequest {
    val trigger = request.trigger as? DateTrigger ?: return request
    val data: JSONObject = request.content.body ?: return request
    val day = data.optString(DAY)
    val time = data.optString(SLOT_TIME)
    if (day.isEmpty() || time.isEmpty() || request.identifier.startsWith(SNOOZED)) return request
    return NotificationRequest(request.identifier, request.content, DateTrigger(trigger.channelId, instantOf(day, time)))
  }
}
