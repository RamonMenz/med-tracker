package expo.modules.medreminders

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import kotlin.concurrent.thread

/** O Android guarda cada aviso como um instante: sem isto, o das 08:00 tocaria na hora do fuso antigo. */
class TimeZoneReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_TIMEZONE_CHANGED) return
    // Fora da thread principal: refazer centenas de avisos leva tempo.
    val pending = goAsync()
    thread {
      try {
        Reminders.rebuild(context, "fuso")
      } finally {
        pending.finish()
      }
    }
  }
}
