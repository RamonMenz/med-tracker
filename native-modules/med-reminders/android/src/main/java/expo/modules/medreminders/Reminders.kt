package expo.modules.medreminders

import android.content.Context
import expo.modules.notifications.notifications.model.NotificationRequest
import expo.modules.notifications.notifications.triggers.DateTrigger
import expo.modules.notifications.service.delegates.ExpoSchedulingDelegate
import java.util.Calendar

/** Dia ("2026-12-28", vazio no aviso repetido) e horário ("08:00") que o aviso leva nos dados. */
data class Slot(val day: String, val time: String)

object Reminders {
  const val SNOOZED = "snoozed-"
  private const val TAKEN = "taken"

  private fun preferences(context: Context) = context.getSharedPreferences("med-reminders", Context.MODE_PRIVATE)

  fun slotOf(request: NotificationRequest): Slot? {
    val data = request.content.body ?: return null
    val time = data.optString("slot").ifEmpty { return null }
    return Slot(data.optString("day"), time)
  }

  fun dayOf(millis: Long): String {
    val calendar = Calendar.getInstance().apply { timeInMillis = millis }
    return "%04d-%02d-%02d".format(
      calendar[Calendar.YEAR], calendar[Calendar.MONTH] + 1, calendar[Calendar.DAY_OF_MONTH],
    )
  }

  /** Dia e horário na hora local de agora. Um horário que não existe cai logo depois do salto. */
  fun localMillis(day: String, time: String): Long {
    val (year, month, date) = day.split("-").map(String::toInt)
    val (hour, minute) = time.split(":").map(String::toInt)
    return Calendar.getInstance().apply {
      clear()
      set(year, month - 1, date, hour, minute, 0)
    }.timeInMillis
  }

  fun setTaken(context: Context, keys: Set<String>) = preferences(context).edit().putStringSet(TAKEN, keys).commit()

  fun isTaken(context: Context, slot: Slot, now: Long): Boolean {
    val day = slot.day.ifEmpty { dayOf(now) }
    return "$day ${slot.time}" in (preferences(context).getStringSet(TAKEN, null) ?: emptySet())
  }

  /** Refaz a agenda na hora local de agora. O aviso com data guarda um instante: é recalculado pelo dia e horário. */
  fun rebuild(context: Context, reason: String) {
    val start = System.currentTimeMillis()
    val delegate = ExpoSchedulingDelegate(context)
    var moved = 0
    var missed = 0
    var others = 0
    for (request in delegate.getAllScheduledNotifications()) {
      val slot = slotOf(request)
      val trigger = request.trigger
      try {
        if (trigger is DateTrigger && slot != null && slot.day.isNotEmpty() && !request.identifier.startsWith(SNOOZED)) {
          val instant = localMillis(slot.day, slot.time)
          if (instant < start) {
            missed += 1
            Journal.log(context, "horário pulado", request.identifier, instant)
            delegate.removeScheduledNotifications(listOf(request.identifier))
          } else {
            moved += 1
            delegate.scheduleNotification(
              NotificationRequest(request.identifier, request.content, DateTrigger(trigger.channelId, instant)),
            )
          }
        } else {
          others += 1
          delegate.scheduleNotification(request)
        }
      } catch (error: Exception) {
        Journal.log(context, "falha ao refazer: ${error.javaClass.simpleName}", request.identifier)
      }
    }
    val elapsed = System.currentTimeMillis() - start
    Journal.log(context, "agenda refeita ($reason): $moved com data, $others outros, $missed pulados, em $elapsed ms")
  }
}
