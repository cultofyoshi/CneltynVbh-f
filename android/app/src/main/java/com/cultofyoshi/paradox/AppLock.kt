package com.cultofyoshi.paradox

import android.app.Dialog
import android.app.KeyguardManager
import android.content.Intent
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.view.View
import android.view.WindowManager.LayoutParams.FLAG_SECURE
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog

/** Optional UI gate. Credentials stay in the Android system prompt. */
internal class AppLock(private val activity: MainActivity) {
    companion object { const val CREDENTIAL = 1640 }
    private val prefs = activity.getSharedPreferences("paradox_lock", 0)
    private val keyguard = activity.getSystemService(KeyguardManager::class.java)
    private val main = Handler(Looper.getMainLooper())
    private var minutes = prefs.getInt("minutes", LockPolicy.OFF)
    private var hideRecents = prefs.getBoolean("hide", false)
    private var last: Long? = null
    private var foreground = false
    private var authenticatedOnReturn = false
    private var protectedScreen = false
    private var cover: Dialog? = null
    private var options: Dialog? = null
    private var pendingUrl: String? = null
    private var onSuccess: (() -> Unit)? = null
    private var cancellation: CancellationSignal? = null
    private var confirmingCode = false
    private val timeout = Runnable { if (available()) lock() }

    init {
        if (minutes != LockPolicy.OFF) obscure(true)
        updateWindow()
    }

    fun available() = foreground && cover == null && !activity.isFinishing && !activity.isDestroyed

    fun invitation(intent: Intent) {
        val url = intent.dataString ?: return
        if (intent.action != Intent.ACTION_VIEW || !LockPolicy.validInvitation(url)) return
        pendingUrl = url
        intent.data = null
        deliver()
    }

    private fun deliver() {
        val url = pendingUrl ?: return
        if (!available()) return
        pendingUrl = null
        activity.viewModel.engine.emitUrl(url)
    }

    private fun updateWindow() {
        val hide = hideRecents || minutes != LockPolicy.OFF
        if (Build.VERSION.SDK_INT >= 33) activity.setRecentsScreenshotEnabled(!hide)
        if (protectedScreen || cover != null || (hide && Build.VERSION.SDK_INT < 33))
            activity.window.addFlags(FLAG_SECURE)
        else activity.window.clearFlags(FLAG_SECURE)
    }

    fun sensitive(value: Boolean) {
        protectedScreen = value
        updateWindow()
    }

    fun touch() {
        if (!available()) return
        last = SystemClock.elapsedRealtime()
        main.removeCallbacks(timeout)
        if (minutes > 0) main.postDelayed(timeout, minutes * 60_000L)
    }

    fun resume() {
        foreground = true
        val returning = !authenticatedOnReturn
        authenticatedOnReturn = false
        if (LockPolicy.due(minutes, last, SystemClock.elapsedRealtime(), returning)) lock()
        else if (cover == null) {
            obscure(false)
            touch()
            deliver()
        }
    }

    fun pause() {
        foreground = false
        main.removeCallbacks(timeout)
        if (minutes != LockPolicy.OFF) obscure(true)
    }

    fun close() {
        foreground = false
        main.removeCallbacks(timeout)
        onSuccess = null
        cancellation?.cancel()
        options?.dismiss()
        cover?.dismiss()
    }

    private fun obscure(hide: Boolean) {
        val content = activity.findViewById<View>(android.R.id.content)
        if (hide) {
            activity.getSystemService(android.view.inputmethod.InputMethodManager::class.java)
                ?.hideSoftInputFromWindow(content.windowToken, 0)
            activity.viewModel.reading.stop()
        }
        content.visibility = if (hide) View.INVISIBLE else View.VISIBLE
    }

    private fun lock() {
        if (cover != null || activity.isFinishing || activity.isDestroyed) return
        last = null
        options?.dismiss()
        obscure(true)
        val message = if (keyguard?.isDeviceSecure == true) {
            "Подтверди личность на этом устройстве."
        } else "Настрой код блокировки Android, затем вернись сюда и нажми «Открыть»."
        val dialog = AlertDialog.Builder(activity)
            .setTitle("PARADOX заблокирован").setMessage(message)
            .setPositiveButton("Открыть", null)
            .setNegativeButton("Свернуть", null)
            .setCancelable(false).create()
        cover = dialog
        updateWindow()
        dialog.window?.addFlags(FLAG_SECURE)
        dialog.show()
        dialog.getButton(AlertDialog.BUTTON_NEGATIVE).setOnClickListener { activity.moveTaskToBack(true) }
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            if (keyguard?.isDeviceSecure != true) {
                try { activity.startActivity(Intent(Settings.ACTION_SECURITY_SETTINGS)) }
                catch (_: Exception) { notify("Открой настройки безопасности Android.") }
            } else authenticate { unlock() }
        }
    }

    private fun unlock() {
        authenticatedOnReturn = !foreground
        last = SystemClock.elapsedRealtime()
        cover?.dismiss()
        cover = null
        updateWindow()
        if (foreground) {
            obscure(false)
            touch()
            deliver()
        }
    }

    private fun notify(text: String) = Toast.makeText(activity, text, Toast.LENGTH_LONG).show()

    fun open(): Boolean {
        if (!available() || options?.isShowing == true) return false
        val content = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (20 * resources.displayMetrics.density).toInt()
            setPadding(pad, pad / 2, pad, pad / 2)
        }
        fun info(textValue: String) = content.addView(TextView(activity).apply { text = textValue })
        info("Выбери время блокировки при бездействии. «Сразу» блокирует приложение при выходе в фон. Защита экрана не шифрует историю.")
        val group = RadioGroup(activity)
        listOf("Отключено", "Сразу", "Через минуту", "Через 5 минут", "Через 15 минут").forEachIndexed { index, label ->
            group.addView(RadioButton(activity).apply {
                id = View.generateViewId()
                text = label
                tag = LockPolicy.choices[index]
                isChecked = tag == minutes
            })
        }
        content.addView(group)
        val hide = CheckBox(activity).apply {
            text = "Скрывать в недавних приложениях"
            isChecked = hideRecents
        }
        content.addView(hide)
        info("При блокировке скрытие действует автоматически." +
            if (Build.VERSION.SDK_INT < 33) " На этой версии Android скрытие отключает и снимки экрана." else "")
        val dialog = AlertDialog.Builder(activity).setTitle("Блокировка приложения")
            .setView(ScrollView(activity).apply { addView(content) })
            .setPositiveButton("Применить", null).setNegativeButton("Отмена", null).create()
        options = dialog
        dialog.setOnDismissListener { options = null }
        dialog.show()
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
            val choice = group.findViewById<RadioButton>(group.checkedRadioButtonId)?.tag as? Int ?: return@setOnClickListener
            val hidden = hide.isChecked
            fun save() {
                if (!prefs.edit().putInt("minutes", choice).putBoolean("hide", hidden).commit()) {
                    notify("Не удалось сохранить параметры защиты.")
                    return
                }
                minutes = choice
                hideRecents = hidden
                dialog.dismiss()
                unlock()
            }
            if (choice == minutes) save()
            else if (keyguard?.isDeviceSecure != true) notify("Сначала настрой системный код блокировки Android.")
            else authenticate { save() }
        }
        return true
    }

    private fun authenticate(done: () -> Unit) {
        if (onSuccess != null || !foreground) return
        onSuccess = done
        if (Build.VERSION.SDK_INT < 28) return code()
        try {
            val prompt = BiometricPrompt.Builder(activity).setTitle("Открыть PARADOX")
            if (Build.VERSION.SDK_INT >= 30) {
                prompt.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG or
                    BiometricManager.Authenticators.DEVICE_CREDENTIAL)
            } else prompt.setNegativeButton("Код устройства", activity.mainExecutor) { _, _ -> code() }
            val signal = CancellationSignal()
            cancellation = signal
            prompt.build().authenticate(signal, activity.mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    if (!signal.isCanceled && foreground) complete(true) else complete(false)
                }
                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    if (signal.isCanceled || errorCode == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED ||
                        errorCode == BiometricPrompt.BIOMETRIC_ERROR_CANCELED) complete(false)
                    else code()
                }
            })
        } catch (_: Exception) { code() }
    }

    @Suppress("DEPRECATION")
    private fun code() {
        if (onSuccess == null || confirmingCode) return
        try {
            val intent = keyguard?.createConfirmDeviceCredentialIntent("PARADOX", "Введи код блокировки устройства")
            if (intent != null) {
                confirmingCode = true
                activity.startActivityForResult(intent, CREDENTIAL)
                return
            }
        } catch (_: Exception) { /* device credential UI is unavailable */ }
        complete(false)
        notify("Проверь системный код блокировки в настройках Android.")
    }

    fun credentialResult(success: Boolean) {
        if (confirmingCode) complete(success)
    }

    private fun complete(success: Boolean) {
        val done = onSuccess
        confirmingCode = false
        cancellation = null
        onSuccess = null
        if (success) done?.invoke()
    }
}
