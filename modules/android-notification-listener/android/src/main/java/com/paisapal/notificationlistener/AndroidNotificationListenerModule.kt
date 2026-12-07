package com.paisapal.notificationlistener

import android.content.Context
import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AndroidNotificationListenerModule : Module() {
  private val reactContext: Context?
    get() = appContext.reactContext

  override fun definition() = ModuleDefinition {
    Name("AndroidNotificationListener")

    Events("onNotificationReceived")

    OnCreate {
      PaisaPalNotificationListenerService.liveListener = { item ->
        sendEvent("onNotificationReceived", item.toMap())
      }
    }

    OnDestroy {
      PaisaPalNotificationListenerService.liveListener = null
    }

    Function("isNotificationAccessEnabled") {
      val ctx = reactContext ?: return@Function false
      val enabled = Settings.Secure.getString(
        ctx.contentResolver,
        "enabled_notification_listeners"
      ) ?: return@Function false
      enabled.contains(ctx.packageName)
    }

    Function("openNotificationAccessSettings") {
      val ctx = reactContext ?: return@Function false
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      ctx.startActivity(intent)
      true
    }

    Function("setAllowedPackages") { packages: List<String> ->
      val ctx = reactContext ?: return@Function false
      PaisaPalNotificationListenerService.setAllowedPackages(ctx, packages)
      true
    }

    Function("getPendingNotifications") {
      val ctx = reactContext ?: return@Function emptyList<Map<String, Any>>()
      PaisaPalNotificationListenerService.readPending(ctx).map { it.toMap() }
    }

    Function("clearPendingNotifications") {
      val ctx = reactContext ?: return@Function false
      PaisaPalNotificationListenerService.clearPending(ctx)
      true
    }
  }
}
