package expo.modules.medreminders

import android.content.Context
import android.content.Intent
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.notifications.model.NotificationRequest
import expo.modules.notifications.notifications.triggers.ChannelAwareTrigger
import expo.modules.notifications.notifications.triggers.DateTrigger
import expo.modules.notifications.service.NotificationsService

class ReminderNotificationsService : NotificationsService() {
  /** O alarme tocou. Dose já registrada não vira aviso. */
  override fun onReceiveNotification(context: Context, intent: Intent) {
    val request = intent.getParcelableExtra<Notification>(NOTIFICATION_KEY)?.notificationRequest
    val slot = request?.let(Reminders::slotOf)
    if (request != null && slot != null) {
      val now = System.currentTimeMillis()
      val expected = (request.trigger as? DateTrigger)?.timestamp ?: Reminders.localMillis(Reminders.dayOf(now), slot.time)
      if (Reminders.isTaken(context, slot, now)) {
        Journal.log(context, "filtrado", request.identifier, expected)
        return
      }
      Journal.log(context, "tocou", request.identifier, expected)
    }
    super.onReceiveNotification(context, intent)
  }

  /** "Lembrar em X min": um adiado por horário, sem abrir o app. */
  override fun onReceiveNotificationResponse(context: Context, intent: Intent) {
    val response = getNotificationResponseFromBroadcastIntent(intent)
    val answered = response.notification.notificationRequest
    val slot = Reminders.slotOf(answered)
    if (response.actionIdentifier != "snooze" || slot == null) {
      super.onReceiveNotificationResponse(context, intent)
      return
    }
    val now = System.currentTimeMillis()
    val identifier = if (answered.identifier.startsWith(Reminders.SNOOZED)) {
      answered.identifier
    } else {
      "${Reminders.SNOOZED}${slot.day.ifEmpty { Reminders.dayOf(now) }}-${slot.time}"
    }
    val minutes = answered.content.body?.optLong("snoozeMinutes", 15) ?: 15
    val channel = (answered.trigger as? ChannelAwareTrigger)?.channelId
    val trigger = DateTrigger(channel, now + minutes * 60_000)
    // Primeiro agenda: se falhar, o aviso continua na barra.
    getSchedulingDelegate(context).scheduleNotification(NotificationRequest(identifier, answered.content, trigger))
    getPresentationDelegate(context).dismissNotifications(listOf(answered.identifier))
    Journal.log(context, "adiado $minutes min", identifier)
  }

  /** Celular reiniciado ou app atualizado: o fuso pode ter mudado com ele desligado. */
  override fun onSetupScheduledNotifications(context: Context, intent: Intent) =
    Reminders.rebuild(context, intent.action?.substringAfterLast('.') ?: "")
}
