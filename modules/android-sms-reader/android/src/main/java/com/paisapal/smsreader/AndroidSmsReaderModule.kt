package com.paisapal.smsreader

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Telephony
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AndroidSmsReaderModule : Module() {
  private var smsReceiver: BroadcastReceiver? = null

  private val reactContext: Context?
    get() = appContext.reactContext

  override fun definition() = ModuleDefinition {
    Name("AndroidSmsReader")

    Events("onSmsReceived")

    Function("hasSmsPermissions") {
      val ctx = reactContext ?: return@Function false
      val canRead = ContextCompat.checkSelfPermission(
        ctx,
        Manifest.permission.READ_SMS
      ) == PackageManager.PERMISSION_GRANTED
      val canReceive = ContextCompat.checkSelfPermission(
        ctx,
        Manifest.permission.RECEIVE_SMS
      ) == PackageManager.PERMISSION_GRANTED
      canRead && canReceive
    }

    AsyncFunction("readInboxMessagesAsync") { sinceTimestampMs: Double, limit: Int, offset: Int ->
      val ctx = reactContext ?: return@AsyncFunction emptyList<Map<String, Any>>()
      val hasRead = ContextCompat.checkSelfPermission(
        ctx,
        Manifest.permission.READ_SMS
      ) == PackageManager.PERMISSION_GRANTED

      if (!hasRead) {
        return@AsyncFunction emptyList<Map<String, Any>>()
      }

      val results = mutableListOf<Map<String, Any>>()
      val safeLimit = limit.coerceIn(1, 2000)
      val safeOffset = offset.coerceAtLeast(0)
      val projection = arrayOf(
        Telephony.Sms._ID,
        Telephony.Sms.ADDRESS,
        Telephony.Sms.BODY,
        Telephony.Sms.DATE
      )

      val selection = if (sinceTimestampMs > 0) "${Telephony.Sms.DATE} >= ?" else null
      val selectionArgs = if (sinceTimestampMs > 0) {
        arrayOf(sinceTimestampMs.toLong().toString())
      } else {
        null
      }

      val sortOrder = "${Telephony.Sms.DATE} DESC"

      ctx.contentResolver.query(
        Telephony.Sms.Inbox.CONTENT_URI,
        projection,
        selection,
        selectionArgs,
        sortOrder
      )?.use { cursor ->
        if (!cursor.moveToPosition(safeOffset)) {
          return@use
        }

        val idIdx = cursor.getColumnIndexOrThrow(Telephony.Sms._ID)
        val addrIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.ADDRESS)
        val bodyIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.BODY)
        val dateIdx = cursor.getColumnIndexOrThrow(Telephony.Sms.DATE)

        var collected = 0
        do {
          val id = cursor.getString(idIdx) ?: continue
          val sender = cursor.getString(addrIdx) ?: ""
          val body = cursor.getString(bodyIdx) ?: ""
          val dateMs = cursor.getLong(dateIdx)

          results.add(
            mapOf(
              "id" to "sms_$id",
              "sender" to sender,
              "body" to body,
              "receivedAt" to dateMs.toDouble()
            )
          )
          collected++
        } while (collected < safeLimit && cursor.moveToNext())
      }

      results
    }

    Function("startListening") {
      val ctx = reactContext ?: return@Function false
      if (smsReceiver != null) return@Function true

      val hasReceive = ContextCompat.checkSelfPermission(
        ctx,
        Manifest.permission.RECEIVE_SMS
      ) == PackageManager.PERMISSION_GRANTED
      if (!hasReceive) return@Function false

      val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
          if (intent?.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
          val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
          if (messages.isNullOrEmpty()) return

          // Combine multi-part SMS segments by originating sender
          val grouped = linkedMapOf<String, Pair<StringBuilder, Long>>()
          for (msg in messages) {
            val sender = msg.displayOriginatingAddress ?: msg.originatingAddress ?: ""
            val bodyPart = msg.displayMessageBody ?: msg.messageBody ?: ""
            val ts = msg.timestampMillis.takeIf { it > 0 } ?: System.currentTimeMillis()
            val entry = grouped.getOrPut(sender) { Pair(StringBuilder(), ts) }
            entry.first.append(bodyPart)
          }

          for ((sender, pair) in grouped) {
            val fullBody = pair.first.toString()
            val timestamp = pair.second
            sendEvent(
              "onSmsReceived",
              mapOf(
                "id" to "sms_live_${timestamp}_${sender.hashCode()}",
                "sender" to sender,
                "body" to fullBody,
                "receivedAt" to timestamp.toDouble()
              )
            )
          }
        }
      }

      val filter = IntentFilter(Telephony.Sms.Intents.SMS_RECEIVED_ACTION)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        ctx.registerReceiver(receiver, filter, Context.RECEIVER_EXPORTED)
      } else {
        @Suppress("DEPRECATION")
        ctx.registerReceiver(receiver, filter)
      }

      smsReceiver = receiver
      true
    }

    Function("stopListening") {
      unregisterReceiverSafely()
    }

    OnDestroy {
      unregisterReceiverSafely()
    }
  }

  private fun unregisterReceiverSafely() {
    val ctx = reactContext ?: return
    smsReceiver?.let {
      try {
        ctx.unregisterReceiver(it)
      } catch (_: IllegalArgumentException) {
        // Already unregistered
      }
      smsReceiver = null
    }
  }
}
