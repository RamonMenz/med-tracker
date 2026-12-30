package expo.modules.medreminders

import android.content.Context
import android.content.Intent
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.notifications.model.NotificationRequest
import expo.modules.notifications.notifications.triggers.ChannelAwareTrigger
import expo.modules.notifications.notifications.triggers.DateTrigger
import expo.modules.notifications.service.NotificationsService

/** O que precisa funcionar com o app fechado, quando o JavaScript não roda. O resto segue como na biblioteca. */
class ReminderNotificationsService : NotificationsService() {
  /** A hora chegou. Se todas as doses do horário já têm registro, nada aparece. */
  override fun onReceiveNotification(context: Context, intent: Intent) {
    val slot = intent.getParcelableExtra<Notification>(NOTIFICATION_KEY)?.let(Reminders::slotOf)
    if (slot != null && Reminders.isDone(context, slot)) return
    super.onReceiveNotification(context, intent)
  }

  /** "Lembrar em 15 min". Há um adiado por horário, e ele guarda o dia da dose: pode voltar depois da meia-noite. */
  override fun onReceiveNotificationResponse(context: Context, intent: Intent) {
    val response = getNotificationResponseFromBroadcastIntent(intent)
    val slot = Reminders.slotOf(response.notification)
    if (response.actionIdentifier != SNOOZE_ACTION || slot == null) {
      super.onReceiveNotificationResponse(context, intent)
      return
    }
    val answered = response.notification.notificationRequest
    answered.content.body?.put(Reminders.DAY, slot.day)
    val channelId = (answered.trigger as? ChannelAwareTrigger)?.channelId
    val trigger = DateTrigger(channelId, System.currentTimeMillis() + SNOOZE_MS)
    val identifier = "${Reminders.SNOOZED}${slot.day}-${slot.time}"
    // Primeiro agenda: se falhar, o aviso continua na barra.
    getSchedulingDelegate(context).scheduleNotification(NotificationRequest(identifier, answered.content, trigger))
    getPresentationDelegate(context).dismissNotifications(listOf(answered.identifier))
  }

  /** Celular reiniciado ou app atualizado: o fuso pode ter mudado com o celular desligado. */
  override fun onSetupScheduledNotifications(context: Context, intent: Intent) = Reminders.rebuild(context)

  private companion object {
    // O mesmo valor de `src/features/reminders/med-reminders.native.ts`.
    const val SNOOZE_ACTION = "snooze"
    const val SNOOZE_MS = 15 * 60 * 1000L
  }
}
