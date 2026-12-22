package com.wonder.navigation

import android.Manifest
import android.app.Activity
import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.Settings
import android.speech.tts.TextToSpeech
import android.speech.tts.Voice
import android.view.View
import android.view.ViewGroup
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.ProgressBar
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Locale
import java.util.concurrent.TimeUnit

class MainActivity : ComponentActivity() {
    private lateinit var webView: WebView
    private lateinit var progress: ProgressBar
    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null
    private var locationPermissionRequestInFlight = false
    private var locationPermissionDeniedThisSession = false
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var activeDownloadId = -1L
    private var receiverRegistered = false
    private var pendingInstallAfterPermission = false
    private var pendingBackupJson: String? = null
    @Volatile private var trustedLocalPage = false

    private val backupPicker = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) { pendingBackupJson = null; return@registerForActivityResult }
        val payload = pendingBackupJson
        pendingBackupJson = null
        try {
            if (payload != null) {
                contentResolver.openOutputStream(uri)?.use { it.write(payload.toByteArray(Charsets.UTF_8)) }
                    ?: throw IllegalStateException("Could not create backup file")
                if (this::webView.isInitialized) webView.evaluateJavascript("window.onBackupSaved && window.onBackupSaved()", null)
            } else {
                val restored = contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
                    ?: throw IllegalStateException("Could not read backup file")
                if (this::webView.isInitialized) webView.evaluateJavascript("window.importBackupFromNative && window.importBackupFromNative(${JSONObject.quote(restored)})", null)
            }
        } catch (error: Exception) {
            if (this::webView.isInitialized) webView.evaluateJavascript("window.onBackupError && window.onBackupError(${JSONObject.quote(error.message ?: "Backup operation failed")})", null)
        }
    }

    private val locationPermission = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { results ->
        locationPermissionRequestInFlight = false
        val granted = hasLocationPermission()
        locationPermissionDeniedThisSession = !granted
        val origin = pendingGeoOrigin
        val callback = pendingGeoCallback
        pendingGeoCallback = null
        pendingGeoOrigin = null
        if (origin != null && callback != null) callback.invoke(origin, granted, false)
        if (this@MainActivity::webView.isInitialized) {
            webView.evaluateJavascript(
                "window.onNativeLocationPermissionResult && window.onNativeLocationPermissionResult($granted)",
                null,
            )
        }
    }

    private val downloadReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) return
            val completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
            if (completedId != activeDownloadId) return
            val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
            val query = DownloadManager.Query().setFilterById(completedId)
            manager.query(query)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val statusIndex = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS)
                    val status = if (statusIndex >= 0) cursor.getInt(statusIndex) else -1
                    if (status == DownloadManager.STATUS_SUCCESSFUL) {
                        val prefs = getSharedPreferences("wonder_navigation_updates", MODE_PRIVATE)
                        runOnUiThread {
                            if (this@MainActivity::webView.isInitialized) {
                                webView.evaluateJavascript("window.onNativeUpdateDownloaded && window.onNativeUpdateDownloaded()", null)
                            }
                        }
                    } else {
                        runOnUiThread {
                            if (this@MainActivity::webView.isInitialized) {
                                webView.evaluateJavascript("window.onNativeUpdateFailed && window.onNativeUpdateFailed()", null)
                            }
                        }
                    }
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        UpdateNotifications.createChannel(this)
        WorkManager.getInstance(this).enqueueUniqueWork(
            "wonder-navigation-release-check-now",
            ExistingWorkPolicy.KEEP,
            OneTimeWorkRequestBuilder<ReleaseCheckWorker>().build(),
        )
        WorkManager.getInstance(this).enqueueUniquePeriodicWork(
            "wonder-navigation-release-check",
            ExistingPeriodicWorkPolicy.KEEP,
            PeriodicWorkRequestBuilder<ReleaseCheckWorker>(6, TimeUnit.HOURS).build(),
        )
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 4102)
        }
        tts = TextToSpeech(this) { result ->
            if (result == TextToSpeech.SUCCESS) {
                ttsReady = true
                val za = tts?.setLanguage(Locale("en", "ZA")) ?: TextToSpeech.LANG_NOT_SUPPORTED
                if (za < TextToSpeech.LANG_AVAILABLE) tts?.setLanguage(Locale.UK)
                chooseFemaleVoice()
            }
        }
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val root = FrameLayout(this).apply { setBackgroundColor(android.graphics.Color.parseColor("#05070a")) }
        progress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            isIndeterminate = true
            visibility = View.VISIBLE
            layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 8)
        }
        webView = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            setBackgroundColor(android.graphics.Color.parseColor("#05070a"))
        }
        root.addView(webView)
        root.addView(progress)
        setContentView(root)

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.userAgentString = settings.userAgentString + " NovaNavAndroid/" + packageManager.getPackageInfo(packageName, 0).versionName
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        settings.setGeolocationEnabled(true)
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true
        settings.allowFileAccess = false
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null)
        webView.setBackgroundColor(android.graphics.Color.parseColor("#05070a"))
        webView.addJavascriptInterface(WonderBridge(), "WonderNative")

        webView.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(origin: String?, callback: GeolocationPermissions.Callback?) {
                if (hasLocationPermission()) {
                    callback?.invoke(origin, true, false)
                } else if (locationPermissionDeniedThisSession) {
                    callback?.invoke(origin, false, false)
                } else {
                    pendingGeoOrigin = origin
                    pendingGeoCallback = callback
                    ensureLocationPermission()
                }
            }
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                progress.visibility = if (newProgress in 1..99) View.VISIBLE else View.GONE
            }
        }
        webView.webViewClient = object : WebViewClientCompat() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                trustedLocalPage = url?.startsWith("https://appassets.androidplatform.net/") == true
            }
            override fun onPageFinished(view: WebView?, url: String?) {
                trustedLocalPage = url?.startsWith("https://appassets.androidplatform.net/") == true
                // Permission may be granted/denied before the WebView finishes loading.
                // Reconcile the current native state after the page has registered its JS callback.
                if (trustedLocalPage && !locationPermissionRequestInFlight) {
                    view?.evaluateJavascript(
                        "window.onNativeLocationPermissionResult && window.onNativeLocationPermissionResult(${hasLocationPermission()})",
                        null,
                    )
                }
                if (intent?.action == "com.wonder.navigation.OPEN_UPDATES" && trustedLocalPage) {
                    view?.postDelayed({ view.evaluateJavascript("window.openUpdateSheet && window.openUpdateSheet()", null) }, 500)
                }
            }
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assetLoader.shouldInterceptRequest(request.url)
        }
        val filter = IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE)
        ContextCompat.registerReceiver(this, downloadReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
        receiverRegistered = true

        // Ask for foreground location access as the navigation app opens, rather than
        // waiting for the WebView map to finish initializing before showing Android's prompt.
        if (!hasLocationPermission()) ensureLocationPermission()

        val remote = BuildConfig.SERVER_URL.trim()
        val useRemote = remote.startsWith("https://") && !remote.contains("example.invalid") && remote != "https://"
        if (useRemote) webView.loadUrl(remote) else webView.loadUrl("https://appassets.androidplatform.net/www/index.html")
    }

    private fun isTrustedLocalPage(): Boolean = trustedLocalPage

    private fun chooseFemaleVoice() {
        val engine = tts ?: return
        val voices = engine.voices.orEmpty().filter { it.locale.language == "en" }
        val female = voices.firstOrNull { voice ->
            voice.name.contains("female", true) || voice.features.any { it.contains("female", true) }
        }
        if (female != null) engine.voice = female
    }

    private fun hasLocationPermission(): Boolean =
        ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    private fun ensureLocationPermission(userInitiated: Boolean = false) {
        if (hasLocationPermission() || locationPermissionRequestInFlight) return
        if (userInitiated) locationPermissionDeniedThisSession = false
        if (locationPermissionDeniedThisSession && !userInitiated) return

        val need = arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
            .filter { ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED }
        if (need.isEmpty()) return

        locationPermissionRequestInFlight = true
        try {
            locationPermission.launch(need.toTypedArray())
        } catch (error: Exception) {
            locationPermissionRequestInFlight = false
            android.util.Log.e("NovaNav", "Could not request location permission", error)
        }
    }

    private inner class WonderBridge {
        @JavascriptInterface fun appVersion(): String = BuildConfig.VERSION_NAME
        @JavascriptInterface fun openStreetView(latitude: Double, longitude: Double): Boolean {
            if (!isTrustedLocalPage() || !latitude.isFinite() || latitude !in -90.0..90.0 ||
                !longitude.isFinite() || longitude !in -180.0..180.0) return false
            runOnUiThread {
                val lat = String.format(Locale.US, "%.6f", latitude)
                val lng = String.format(Locale.US, "%.6f", longitude)
                val appIntent = Intent(Intent.ACTION_VIEW, Uri.parse("google.streetview:cbll=$lat,$lng"))
                    .setPackage("com.google.android.apps.maps")
                val launchedInMaps = try {
                    startActivity(appIntent)
                    true
                } catch (error: Exception) {
                    android.util.Log.i("NovaNav", "Google Maps app unavailable; trying universal Maps URL", error)
                    false
                }
                if (!launchedInMaps) {
                    val universalUrl = "https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=$lat%2C$lng"
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(universalUrl)))
                    } catch (error: Exception) {
                        android.util.Log.e("NovaNav", "Could not open Street View", error)
                        webView.evaluateJavascript("window.onStreetViewUnavailable && window.onStreetViewUnavailable()", null)
                    }
                }
            }
            return true
        }
        @JavascriptInterface fun requestLocationPermission() {
            if (!isTrustedLocalPage()) return
            runOnUiThread { ensureLocationPermission(userInitiated = true) }
        }
        @JavascriptInterface fun getTtsVoices(): String {
            if (!isTrustedLocalPage()) return "[]"
            val voices = tts?.voices.orEmpty().filter { it.locale.language == "en" }
                .sortedWith(compareByDescending<Voice> { it.name.contains("female", true) || it.features.any { f -> f.contains("female", true) } }.thenBy { it.name })
            return JSONArray().apply {
                voices.forEach { voice ->
                    put(JSONObject().put("name", voice.name).put("locale", voice.locale.toLanguageTag())
                        .put("female", voice.name.contains("female", true) || voice.features.any { it.contains("female", true) }))
                }
            }.toString()
        }
        @JavascriptInterface fun speak(text: String, voiceName: String, rate: Float) {
            if (!isTrustedLocalPage() || !ttsReady) return
            runOnUiThread {
                val engine = tts ?: return@runOnUiThread
                val available = engine.voices.orEmpty()
                val chosen = available.firstOrNull { it.name == voiceName } ?: available.firstOrNull {
                    it.locale.language == "en" && (it.name.contains("female", true) || it.features.any { f -> f.contains("female", true) })
                }
                if (chosen != null) engine.voice = chosen
                engine.setSpeechRate(rate.coerceIn(0.7f, 1.3f))
                engine.speak(text.take(350), TextToSpeech.QUEUE_FLUSH, null, "wonder-nav-${System.currentTimeMillis()}")
            }
        }
        @JavascriptInterface fun stopSpeech() { runOnUiThread { tts?.stop() } }
        @JavascriptInterface fun installTtsVoiceData() {
            if (!isTrustedLocalPage()) return
            runOnUiThread { runCatching { startActivity(Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA)) } }
        }
        @JavascriptInterface fun openTtsSettings() {
            if (!isTrustedLocalPage()) return
            runOnUiThread {
                val opened = runCatching { startActivity(Intent("com.android.settings.TTS_SETTINGS")) }.isSuccess
                if (!opened) runCatching { startActivity(Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA)) }
            }
        }
        @JavascriptInterface fun saveBackup(json: String) {
            if (!isTrustedLocalPage() || json.length > 2_000_000) return
            runOnUiThread {
                pendingBackupJson = json
                val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "application/json"
                    putExtra(Intent.EXTRA_TITLE, "Wonder-Navigation-Backup.json")
                }
                backupPicker.launch(intent)
            }
        }
        @JavascriptInterface fun restoreBackup() {
            if (!isTrustedLocalPage()) return
            runOnUiThread {
                pendingBackupJson = null
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "application/json"
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                backupPicker.launch(intent)
            }
        }
        @JavascriptInterface fun shareText(text: String) {
            if (!isTrustedLocalPage()) return
            runOnUiThread {
                val send = Intent(Intent.ACTION_SEND).apply { type = "text/plain"; putExtra(Intent.EXTRA_TEXT, text.take(1200)) }
                startActivity(Intent.createChooser(send, "Share your location"))
            }
        }
        @JavascriptInterface fun hasDownloadedUpdate(): Boolean {
            if (!isTrustedLocalPage()) return false
            val name = getSharedPreferences("wonder_navigation_updates", MODE_PRIVATE).getString("downloaded_apk", null) ?: return false
            return File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), name).exists()
        }
        @JavascriptInterface fun downloadApk(url: String, fileName: String): Boolean {
            if (!isTrustedLocalPage()) return false
            val uri = runCatching { Uri.parse(url) }.getOrNull() ?: return false
            if (uri.scheme != "https" || uri.host != "github.com" || !uri.path.orEmpty().contains("/releases/download/")) return false
            val safeName = fileName.replace(Regex("[^A-Za-z0-9._-]"), "_").take(120).ifBlank { "Wonder-Navigation-update.apk" }
            runOnUiThread {
                try {
                    val request = DownloadManager.Request(uri)
                        .setTitle("NovaNav update")
                        .setDescription("Downloading $safeName")
                        .setMimeType("application/vnd.android.package-archive")
                        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                        .setDestinationInExternalFilesDir(this@MainActivity, Environment.DIRECTORY_DOWNLOADS, safeName)
                    activeDownloadId = (getSystemService(DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
                    getSharedPreferences("wonder_navigation_updates", MODE_PRIVATE).edit().putString("downloaded_apk", safeName).apply()
                } catch (_: Exception) {
                    if (this@MainActivity::webView.isInitialized) webView.evaluateJavascript("window.onNativeUpdateFailed && window.onNativeUpdateFailed()", null)
                }
            }
            return true
        }
        @JavascriptInterface fun installDownloadedUpdate(): Boolean {
            if (!isTrustedLocalPage()) return false
            runOnUiThread { installDownloadedApk() }
            return true
        }
    }

    private fun installDownloadedApk() {
        val name = getSharedPreferences("wonder_navigation_updates", MODE_PRIVATE).getString("downloaded_apk", null)
        val file = name?.let { File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), it) }
        if (file == null || !file.exists()) {
            webView.evaluateJavascript("window.onNativeUpdateFailed && window.onNativeUpdateFailed()", null)
            return
        }
        if (!hasMatchingSigningCertificate(file)) {
            webView.evaluateJavascript("window.onNativeUpdateIncompatible && window.onNativeUpdateIncompatible()", null)
            return
        }
        if (Build.VERSION.SDK_INT >= 26 && !packageManager.canRequestPackageInstalls()) {
            pendingInstallAfterPermission = true
            startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
            return
        }
        try {
            val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", file)
            val intent = Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            startActivity(intent)
        } catch (_: Exception) {
            webView.evaluateJavascript("window.onNativeUpdateFailed && window.onNativeUpdateFailed()", null)
        }
    }

    @Suppress("DEPRECATION")
    private fun hasMatchingSigningCertificate(apk: File): Boolean {
        return try {
            val currentFlags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
            val current = packageManager.getPackageInfo(packageName, currentFlags)
            val incoming = packageManager.getPackageArchiveInfo(apk.absolutePath, currentFlags) ?: return false
            val currentSignatures = if (Build.VERSION.SDK_INT >= 28) current.signingInfo?.apkContentsSigners else current.signatures
            val incomingSignatures = if (Build.VERSION.SDK_INT >= 28) incoming.signingInfo?.apkContentsSigners else incoming.signatures
            val currentSet = currentSignatures.orEmpty().map { it.toCharsString() }.toSet()
            val incomingSet = incomingSignatures.orEmpty().map { it.toCharsString() }.toSet()
            currentSet.isNotEmpty() && currentSet == incomingSet
        } catch (_: Exception) {
            false
        }
    }

    override fun onResume() {
        super.onResume()
        if (pendingInstallAfterPermission && Build.VERSION.SDK_INT >= 26 && packageManager.canRequestPackageInstalls()) {
            pendingInstallAfterPermission = false
            installDownloadedApk()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.action == "com.wonder.navigation.OPEN_UPDATES" && this::webView.isInitialized) {
            webView.postDelayed({ webView.evaluateJavascript("window.openUpdateSheet && window.openUpdateSheet()", null) }, 450)
        }
    }

    override fun onBackPressed() {
        if (this::webView.isInitialized && webView.canGoBack()) webView.goBack() else {
            @Suppress("DEPRECATION") super.onBackPressed()
        }
    }

    override fun onDestroy() {
        if (receiverRegistered) runCatching { unregisterReceiver(downloadReceiver) }
        tts?.stop()
        tts?.shutdown()
        if (this::webView.isInitialized) webView.destroy()
        super.onDestroy()
    }
}
