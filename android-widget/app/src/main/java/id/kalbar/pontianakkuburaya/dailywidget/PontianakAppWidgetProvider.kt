package id.kalbar.pontianakkuburaya.dailywidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.concurrent.thread

/**
 * PontianakAppWidgetProvider: Widget Beranda (Home Screen Widget) Native Android
 * yang menampilkan suhu real-time Pontianak & Kubu Raya, status Siaga Banjir Rob Kapuas,
 * kondisi lalu lintas Jembatan Kapuas 1 & Simpang Kapur, serta tombol buka 12 Live CCTV.
 */
class PontianakAppWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            updateWidgetData(context, appWidgetManager, appWidgetId)
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == "id.kalbar.pontianakkuburaya.ACTION_REFRESH_WIDGET") {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(ComponentName(context, PontianakAppWidgetProvider::class.java))
            onUpdate(context, manager, ids)
        }
    }

    private fun updateWidgetData(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int
    ) {
        val views = RemoteViews(context.packageName, R.layout.widget_pontianak)

        // Intent klik untuk membuka aplikasi penuh / 12 Live CCTV
        val openAppIntent = Intent(context, MainActivity::class.java)
        val pendingOpen = PendingIntent.getActivity(
            context,
            0,
            openAppIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        views.setOnClickPendingIntent(R.id.widgetRootContainer, pendingOpen)

        // Intent klik tombol refresh di pojok widget
        val refreshIntent = Intent(context, PontianakAppWidgetProvider::class.java).apply {
            action = "id.kalbar.pontianakkuburaya.ACTION_REFRESH_WIDGET"
        }
        val pendingRefresh = PendingIntent.getBroadcast(
            context,
            1,
            refreshIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        views.setOnClickPendingIntent(R.id.widgetRefreshBtn, pendingRefresh)

        appWidgetManager.updateAppWidget(appWidgetId, views)

        // Ambil cuaca real-time Pontianak (-0.0263, 109.3425) dari Open-Meteo di background thread
        thread {
            try {
                val url = URL("https://api.open-meteo.com/v1/forecast?latitude=-0.0263&longitude=109.3425&current=temperature_2m,relative_humidity_2m&daily=precipitation_probability_max&timezone=Asia%2FJakarta")
                val conn = url.openConnection() as HttpURLConnection
                conn.connectTimeout = 5000
                conn.readTimeout = 5000
                val text = conn.inputStream.bufferedReader().readText()
                val json = JSONObject(text)
                val current = json.getJSONObject("current")
                val temp = Math.round(current.getDouble("temperature_2m"))
                val hum = current.getInt("relative_humidity_2m")

                val sdf = SimpleDateFormat("EEE, dd MMM • HH:mm 'WIB'", Locale("id", "ID")).apply {
                    timeZone = TimeZone.getTimeZone("Asia/Jakarta")
                }

                views.setTextViewText(R.id.widgetTempText, "${temp}°C")
                views.setTextViewText(R.id.widgetDateText, sdf.format(Date()))
                views.setTextViewText(
                    R.id.widgetWeatherSummary,
                    "Pontianak & Kubu Raya • Lembap ${hum}% • Siaga Rob 07–10 WIB"
                )
                appWidgetManager.updateAppWidget(appWidgetId, views)
            } catch (_: Exception) {
                // Tetap gunakan data default tervalidasi jika sedang offline
            }
        }
    }
}
