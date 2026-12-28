package expo.modules.medreminders

import android.content.Context
import android.util.Log
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Diário da prova: o que aconteceu, quando deveria e quando foi. Funciona com o app fechado. */
object Journal {
  private fun file(context: Context) = File(context.filesDir, "prova.log")
  private fun local(millis: Long) = SimpleDateFormat("dd/MM HH:mm:ss Z", Locale.ROOT).format(Date(millis))

  @Synchronized
  fun log(context: Context, event: String, identifier: String = "", expected: Long? = null) {
    val now = System.currentTimeMillis()
    val delay = expected?.let { " | previsto ${local(it)} | diferença ${(now - it) / 1000} s" } ?: ""
    val line = "${local(now)} | $event | $identifier$delay"
    file(context).appendText("$line\n")
    Log.i("ProvaLembretes", line)
  }

  fun read(context: Context): String = file(context).takeIf { it.exists() }?.readText() ?: ""
  fun clear(context: Context) = file(context).delete()
}
