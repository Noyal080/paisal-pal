package com.paisapal.notificationlistener

import android.app.Notification
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

data class CapturedNotification(
  val id: String,
  val packageName: String,
  val title: String,
  val body: String,
  val receivedAt: Long
) {
  fun toMap(): Map<String, Any> = mapOf(
    "id" to id,
    "packageName" to packageName,
    "title" to title,
    "body" to body,
    "receivedAt" to receivedAt.toDouble()
  )

  fun toJson(): JSONObject = JSONObject().apply {
    put("id", id)
    put("packageName", packageName)
    put("title", title)
    put("body", body)
    put("receivedAt", receivedAt)
  }

  companion object {
    fun fromJson(obj: JSONObject): CapturedNotification = CapturedNotification(
      id = obj.optString("id"),
      packageName = obj.optString("packageName"),
      title = obj.optString("title"),
      body = obj.optString("body"),
      receivedAt = obj.optLong("receivedAt")
    )
  }
}

class PaisaPalNotificationListenerService : NotificationListenerService() {
  companion object {
    private const val PREFS_NAME = "paisapal_notification_prefs"
    private const val KEY_ALLOWED_PACKAGES = "allowed_packages"
    private const val KEY_PENDING_QUEUE = "pending_notifications"
    private const val MAX_BUFFER_SIZE = 200

    private val DEFAULT_PACKAGES = setOf(
      "com.f1soft.esewa",
      "com.khalti",
      "com.swifttechnology.imepay",
      "com.prabhupay.app",
      "com.nchl.connectips",
      "com.f1soft.nabilbank",
      "com.nabilbank.nbank",
      "com.f1soft.nicasia",
      "com.nicasia.mobank",
      "com.f1soft.globalime",
      "com.globalimebank.globalsmartplus",
      "com.f1soft.hbl",
      "com.f1soft.nibl",
      "com.f1soft.siddharthabank",
      "com.f1soft.sanimabank",
      "com.f1soft.everestbank",
      "com.f1soft.prabhubank",
      "com.f1soft.mbl",
      "com.f1soft.kumaribank",
      "com.f1soft.laxmibank",
      "com.f1soft.nmbbank",
      "com.f1soft.rbb",
      "com.f1soft.nepalbank",
      "com.f1soft.adbl"
    )

    private val NATIVE_OTP_REGEX = Regex(
      "\\b(?:your\\s+otp|otp\\s*(?:is|:)|verification\\s+code|one[\\s-]*time[\\s-]*password|mpin\\s+reset)\\b",
      RegexOption.IGNORE_CASE
    )

    @Volatile
    var liveListener: ((CapturedNotification) -> Unit)? = null

    fun setAllowedPackages(context: Context, packages: List<String>) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      prefs.edit().putStringSet(KEY_ALLOWED_PACKAGES, packages.toSet()).apply()
    }

    fun getAllowedPackages(context: Context): Set<String> {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      return prefs.getStringSet(KEY_ALLOWED_PACKAGES, null) ?: DEFAULT_PACKAGES
    }

    @Synchronized
    fun enqueuePending(context: Context, item: CapturedNotification) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val raw = prefs.getString(KEY_PENDING_QUEUE, "[]") ?: "[]"
      val arr = try {
        JSONArray(raw)
      } catch (_: Exception) {
        JSONArray()
      }
      arr.put(item.toJson())

      val trimmed = JSONArray()
      val startIdx = (arr.length() - MAX_BUFFER_SIZE).coerceAtLeast(0)
      for (i in startIdx until arr.length()) {
        trimmed.put(arr.get(i))
      }

      prefs.edit().putString(KEY_PENDING_QUEUE, trimmed.toString()).apply()
    }

    @Synchronized
    fun readPending(context: Context): List<CapturedNotification> {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val raw = prefs.getString(KEY_PENDING_QUEUE, "[]") ?: "[]"
      val arr = try {
        JSONArray(raw)
      } catch (_: Exception) {
        return emptyList()
      }
      val list = mutableListOf<CapturedNotification>()
      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        list.add(CapturedNotification.fromJson(obj))
      }
      return list
    }

    @Synchronized
    fun clearPending(context: Context) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      prefs.edit().putString(KEY_PENDING_QUEUE, "[]").apply()
    }
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    val pkg = sbn.packageName ?: return
    val allowed = getAllowedPackages(applicationContext)
    if (!allowed.contains(pkg)) return

    val notification = sbn.notification ?: return
    if ((notification.flags and Notification.FLAG_ONGOING_EVENT) != 0) return

    val extras = notification.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
    val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
    val body = if (bigText.isNotEmpty()) bigText else text

    if (body.isEmpty()) return

    // Native privacy gate: never buffer or forward OTP notifications
    if (NATIVE_OTP_REGEX.containsMatchIn("$title $body")) return

    val item = CapturedNotification(
      id = "notif_${sbn.postTime}_${pkg.hashCode()}",
      packageName = pkg,
      title = title,
      body = body,
      receivedAt = sbn.postTime
    )

    val listener = liveListener
    if (listener != null) {
      listener(item)
    } else {
      enqueuePending(applicationContext, item)
    }
  }
}
