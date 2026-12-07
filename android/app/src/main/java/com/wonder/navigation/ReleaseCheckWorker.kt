package com.wonder.navigation

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL

object UpdateNotifications {
    const val CHANNEL_ID = "wonder_navigation_updates"

    fun createChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL_ID, "App updates", NotificationManager.IMPORTANCE_DEFAULT).apply {
                    description = "Notifies you when a new Wonder Navigation APK is available."
                },
            )
        }
    }
}

class ReleaseCheckWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        var connection: HttpURLConnection? = null
        return try {
            connection = (URL("https://api.github.com/repos/tuckerlowson-del/Wonder-Navigation/releases?per_page=10")
                .openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 12000
                readTimeout = 12000
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("User-Agent", "Wonder-Navigation-Android")
            }
            if (connection.responseCode !in 200..299) return Result.retry()
            val body = connection.inputStream.bufferedReader().use { it.readText() }
            val releases = JSONArray(body)
            var latestTag: String? = null
            var releaseUrl: String? = null
            for (i in 0 until releases.length()) {
                val release = releases.getJSONObject(i)
                val tag = release.optString("tag_name")
                val assets = release.optJSONArray("assets")
                val hasApk = assets != null && (0 until assets.length()).any { index ->
                    assets.getJSONObject(index).optString("name").endsWith(".apk", ignoreCase = true)
                }
                if (!release.optBoolean("draft", false) &&
                    release.optBoolean("prerelease", false) &&
                    Regex("^v\\d+\\.\\d+\\.\\d+$").matches(tag) && hasApk) {
                    latestTag = tag
                    releaseUrl = release.optString("html_url")
                    break
                }
            }
            if (latestTag.isNullOrBlank() || releaseUrl.isNullOrBlank()) return Result.success()
            val installed = applicationContext.packageManager.getPackageInfo(applicationContext.packageName, 0).versionName.orEmpty()
            val installedVersion = Regex("(\\d+)\\.(\\d+)\\.(\\d+)").find(installed)?.value ?: "0.0.0"
            val preferences = applicationContext.getSharedPreferences("wonder_navigation_updates", Context.MODE_PRIVATE)
            val alreadyNotified = preferences.getString("last_notified_release", null) == latestTag
            if (!alreadyNotified && compareVersions(latestTag.removePrefix("v"), installedVersion) > 0) {
                if (showUpdateNotification(latestTag, releaseUrl)) {
                    preferences.edit().putString("last_notified_release", latestTag).apply()
                }
            }
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        } finally {
            connection?.disconnect()
        }
    }

    private fun compareVersions(a: String, b: String): Int {
        val av = a.split(".").map { it.toIntOrNull() ?: 0 }
        val bv = b.split(".").map { it.toIntOrNull() ?: 0 }
        for (i in 0..2) {
            val diff = (av.getOrElse(i) { 0 } - bv.getOrElse(i) { 0 })
            if (diff != 0) return diff
        }
        return 0
    }

    private fun showUpdateNotification(tag: String, url: String): Boolean {
        UpdateNotifications.createChannel(applicationContext)
        val intent = Intent(applicationContext, MainActivity::class.java).setAction("com.wonder.navigation.OPEN_UPDATES")
        val pending = PendingIntent.getActivity(
            applicationContext, 4103, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val notification = NotificationCompat.Builder(applicationContext, UpdateNotifications.CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle("Wonder Navigation update available")
            .setContentText("DEV BUILD $tag is ready. Open Wonder Navigation to download it.")
            .setStyle(NotificationCompat.BigTextStyle().bigText("A newer Wonder Navigation APK ($tag) is available. Open the app to download and install it."))
            .setContentIntent(pending)
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .build()
        try {
            NotificationManagerCompat.from(applicationContext).notify(4104, notification)
            return true
        } catch (_: SecurityException) {
            // Notifications are disabled by the user or permission has not been granted.
            return false
        }
    }
}
