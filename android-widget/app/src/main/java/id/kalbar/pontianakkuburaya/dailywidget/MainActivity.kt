package id.kalbar.pontianakkuburaya.dailywidget

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.Toast

/**
 * MainActivity: Menampilkan halaman Briefing Harian Pontianak - Kubu Raya
 * dari assets/index.html dan menyediakan tombol untuk menyalakan Floating Overlay
 * di atas layar Android (SYSTEM_ALERT_WINDOW).
 */
class MainActivity : Activity() {

    private lateinit var webView: WebView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(0xFF0B0F17.toInt())
        }

        val overlayBtn = Button(this).apply {
            text = "📌 Aktifkan Floating Overlay di Layar Android"
            setBackgroundColor(0xFF1A2436.toInt())
            setTextColor(0xFF38BDF8.toInt())
            textSize = 12f
            setOnClickListener {
                checkAndStartFloatingOverlay()
            }
        }

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val url = request?.url?.toString() ?: return false
                    // Biarkan YouTube embed tetap di dalam iframe modal, buka link luar di browser/aplikasi YouTube
                    if (url.contains("youtube.com/embed/")) return false
                    if (url.startsWith("http://") || url.startsWith("https://")) {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                        return true
                    }
                    return false
                }
            }
            // Muat file index.html yang ditempatkan di app/src/main/assets/index.html
            loadUrl("file:///android_asset/index.html")
        }

        root.addView(
            overlayBtn,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )
        root.addView(
            webView,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        )

        setContentView(root)
    }

    private fun checkAndStartFloatingOverlay() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
            Toast.makeText(
                this,
                "Izinkan 'Tampilkan di atas aplikasi lain' untuk mengaktifkan Floating Overlay",
                Toast.LENGTH_LONG
            ).show()
            val intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:$packageName")
            )
            startActivityForResult(intent, 1001)
        } else {
            startService(Intent(this, OverlayWidgetService::class.java))
            Toast.makeText(this, "Floating Overlay Pontianak–Kubu Raya aktif!", Toast.LENGTH_SHORT).show()
            moveTaskToBack(true)
        }
    }
}
