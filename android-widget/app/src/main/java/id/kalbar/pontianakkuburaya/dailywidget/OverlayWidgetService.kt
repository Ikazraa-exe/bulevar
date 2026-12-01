package id.kalbar.pontianakkuburaya.dailywidget

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.graphics.PixelFormat
import android.os.Build
import android.os.IBinder
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.max
import kotlin.math.min

/**
 * OverlayWidgetService: Membuat Floating Overlay Window (TYPE_APPLICATION_OVERLAY)
 * di Android dengan kepekatan default 95% (0xF2131A26), mendukung geser posisi (drag)
 * serta resize horizontal & vertikal melalui handle pojok kanan bawah.
 */
class OverlayWidgetService : Service() {

    private lateinit var windowManager: WindowManager
    private lateinit var containerView: LinearLayout
    private lateinit var webView: WebView
    private lateinit var resizeGrip: TextView
    private var isExpanded = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        startForegroundNotification()

        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = 24
            y = 140
        }

        // Default opacity 95% (0xF2 = 242/255 ≈ 95%)
        containerView = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(0xF2131A26.toInt())
            setPadding(20, 16, 20, 16)
        }

        val headerBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        val pillTitle = TextView(this).apply {
            text = "⛈️ KALBAR OVERLAY • 30°C"
            setTextColor(0xFFF8FAFC.toInt())
            textSize = 12.5f
            setPadding(0, 0, 16, 0)
        }

        val toggleBtn = Button(this).apply {
            text = "Buka"
            textSize = 11f
            setOnClickListener {
                isExpanded = !isExpanded
                val dm = resources.displayMetrics
                if (isExpanded) {
                    webView.visibility = View.VISIBLE
                    resizeGrip.visibility = View.VISIBLE
                    text = "Mini"
                    params.width = (dm.widthPixels * 0.92).toInt()
                    params.height = (dm.heightPixels * 0.72).toInt()
                } else {
                    webView.visibility = View.GONE
                    resizeGrip.visibility = View.GONE
                    text = "Buka"
                    params.width = WindowManager.LayoutParams.WRAP_CONTENT
                    params.height = WindowManager.LayoutParams.WRAP_CONTENT
                }
                windowManager.updateViewLayout(containerView, params)
            }
        }

        val closeBtn = Button(this).apply {
            text = "✕"
            textSize = 11f
            setOnClickListener {
                stopSelf()
            }
        }

        headerBar.addView(pillTitle)
        headerBar.addView(toggleBtn)
        headerBar.addView(closeBtn)

        webView = WebView(this).apply {
            visibility = View.GONE
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            webViewClient = WebViewClient()
            loadUrl("file:///android_asset/index.html")
        }

        // Handle Resize Horizontal & Vertikal di Pojok Kanan Bawah untuk Android Overlay
        resizeGrip = TextView(this).apply {
            visibility = View.GONE
            text = "⤡ Tarik untuk ubah ukuran (Horizontal / Vertikal)"
            textSize = 10f
            setTextColor(0xFF38BDF8.toInt())
            gravity = Gravity.END
            setPadding(8, 8, 8, 4)
        }

        var startW = 0
        var startH = 0
        var startResizeX = 0f
        var startResizeY = 0f

        resizeGrip.setOnTouchListener { _, event ->
            val dm = resources.displayMetrics
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    startW = params.width
                    startH = params.height
                    startResizeX = event.rawX
                    startResizeY = event.rawY
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - startResizeX).toInt()
                    val dy = (event.rawY - startResizeY).toInt()
                    params.width = max((dm.widthPixels * 0.55).toInt(), min(dm.widthPixels, startW + dx))
                    params.height = max((dm.heightPixels * 0.30).toInt(), min((dm.heightPixels * 0.92).toInt(), startH + dy))
                    windowManager.updateViewLayout(containerView, params)
                    true
                }
                else -> false
            }
        }

        // Dukungan geser (drag) floating pill di layar Android
        var initialX = 0
        var initialY = 0
        var initialTouchX = 0f
        var initialTouchY = 0f

        headerBar.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = params.x
                    initialY = params.y
                    initialTouchX = event.rawX
                    initialTouchY = event.rawY
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    params.x = initialX + (event.rawX - initialTouchX).toInt()
                    params.y = initialY + (event.rawY - initialTouchY).toInt()
                    windowManager.updateViewLayout(containerView, params)
                    true
                }
                else -> false
            }
        }

        containerView.addView(headerBar)
        containerView.addView(
            webView,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        )
        containerView.addView(
            resizeGrip,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        windowManager.addView(containerView, params)
    }

    private fun startForegroundNotification() {
        val channelId = "kalbar_overlay_channel"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId,
                "Kalbar Overlay — Pontianak & Kubu Raya",
                NotificationManager.IMPORTANCE_LOW
            )
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(channel)
            val notification = Notification.Builder(this, channelId)
                .setContentTitle("Kalbar Overlay Aktif")
                .setContentText("Ketuk floating pill untuk melihat cuaca, rob & 12 CCTV.")
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .build()
            startForeground(1, notification)
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        if (::containerView.isInitialized) {
            windowManager.removeView(containerView)
        }
    }
}
