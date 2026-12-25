package com.cultofyoshi.paradox

import android.app.Activity
import android.app.Dialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.graphics.Color
import android.os.PersistableBundle
import android.view.WindowManager
import android.webkit.WebView
import android.widget.Button
import android.widget.LinearLayout
import com.google.zxing.BarcodeFormat
import com.google.zxing.qrcode.QRCodeWriter

private fun qrSvg(code: String): String {
    val matrix = QRCodeWriter().encode(code, BarcodeFormat.QR_CODE, 1, 1)
    return buildString {
        append("<svg viewBox='0 0 ${matrix.width} ${matrix.height}' shape-rendering='crispEdges' aria-label='QR-код для второго телефона'><path d='")
        for (y in 0 until matrix.height) for (x in 0 until matrix.width) {
            if (matrix[x,y]) append("M$x ${y}h1v1h-1z")
        }
        append("'/></svg>")
    }
}

internal fun showConnectionPage(activity: Activity, code: String, invite: Boolean, short: Boolean, mode: String, size: Double) {
    if (short) require(Regex("[0-9]{8}").matches(code))
    else if (invite) require(Regex("""https://[a-z0-9-]{1,63}\.trycloudflare\.com/join#[a-f0-9]{64}""").matches(code))
    else require(code.isEmpty() || Regex("px1-[a-z0-9][a-z0-9-]{0,62}\\.[a-f0-9]{48}").matches(code))
    val dialog = Dialog(activity)
    dialog.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE)
    val config = activity.resources.configuration
    val dark = mode == "night" || (mode == "system" && (config.uiMode and 48) == 32)
    val scale = maxOf(size, config.fontScale.toDouble()).coerceIn(1.0,2.0)
    val paperHex = if (dark) "#141C1A" else "#F8F7F1"
    val ink = if (dark) "#FAF6EB" else "#192D27"
    val color = Color.parseColor(if (dark) "#A3DBC2" else "#174F42")
    val paper = Color.parseColor(paperHex)
    val page = WebView(activity).apply {
        settings.apply {
            textZoom = (scale * 100).toInt()
            javaScriptEnabled = false
            allowFileAccess = false
            allowContentAccess = false
            blockNetworkLoads = true
            cacheMode = android.webkit.WebSettings.LOAD_NO_CACHE
        }
        setBackgroundColor(paper)
        isSaveEnabled = false
        if (android.os.Build.VERSION.SDK_INT >= 26) importantForAutofill = android.view.View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
        isLongClickable = false
        setOnLongClickListener { true }
    }
    val content = LinearLayout(activity).apply {
        orientation = LinearLayout.VERTICAL
        setBackgroundColor(paper)
        addView(page, LinearLayout.LayoutParams(-1,0,1f))
    }
    fun button(label: String, primary: Boolean, action: (Button) -> Unit) {
        content.addView(Button(activity).apply {
            text = label
            isAllCaps = false
            minHeight = (48 * activity.resources.displayMetrics.density).toInt()
            setTextSize(android.util.TypedValue.COMPLEX_UNIT_DIP, (17 * scale).toFloat())
            setTextColor(if (primary) paper else color)
            setBackgroundColor(if (primary) color else paper)
            setOnClickListener { action(this) }
        }, LinearLayout.LayoutParams(-1,-2))
    }
    val body = if (code.isEmpty()) {
        """<h1>Первое подключение</h1>
        <p>Вернись к подключению и нажми «Запросить доступ». Получи 6 цифр и введи их на компьютере в окне PARADOX Online. Там же доступен второй QR-код.</p>
        <p>Считай его камерой, скопируй текст целиком и вставь в поле «Личный код» на предыдущем экране.</p>
        <p>Если другой телефон уже подключён, открой на нём «Настройки» → «Подключение ИИ» → «Страница с кодом».</p>"""
    } else {
        if (invite) button("Поделиться ссылкой", true) {
            val send = android.content.Intent(android.content.Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(android.content.Intent.EXTRA_TEXT, code)
            }
            activity.startActivity(android.content.Intent.createChooser(send, "Приглашение PARADOX"))
        }
        button(if (invite) "Скопировать ссылку" else "Скопировать код", !invite) { b ->
            val clip = ClipData.newPlainText("PARADOX", code)
            if (android.os.Build.VERSION.SDK_INT >= 24) {
                clip.description.extras = PersistableBundle().apply { putBoolean("android.content.extra.IS_SENSITIVE", true) }
            }
            (activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(clip)
            b.text = if (invite) "Ссылка скопирована" else "Код скопирован"
        }
        if (invite) """<h1>Второй телефон</h1><p>Сканируй QR на втором устройстве или отправь ссылку себе. В браузере нажми «Открыть PARADOX».</p>
        ${qrSvg(code)}<p class='note'>Одно подключение за 10 минут. Отправляй ссылку только на своё устройство.</p>"""
        else if (short) """<h1>Код подключения ИИ</h1>
        <div style="font:bold 10vw monospace;letter-spacing:.04em;margin:24px 0">$code</div>
        <p>Скопируй код, вернись к подключению и вставь его в поле для восьми цифр.</p>
        <p class="note">Код действует 5 минут и только один раз. Новый код заменяет предыдущий. Не передавай его другим людям.</p>"""
        else """<h1>Личный код</h1>
        <p>Считай QR камерой второго телефона и скопируй текст в «Подключение ИИ».</p>
        ${qrSvg(code)}
        <code>$code</code><p class='note'>Код даёт доступ к твоему ИИ. После перезапуска туннеля обнови его с компьютера.</p>"""
    }
    button("Назад к подключению", false) { dialog.dismiss() }
    dialog.setContentView(content)
    dialog.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    dialog.setOnDismissListener { content.removeView(page); page.destroy() }
    dialog.show()
    if (short) page.postDelayed({ if (dialog.isShowing) dialog.dismiss() }, 300000L)
    dialog.window?.setLayout((activity.resources.displayMetrics.widthPixels * 0.94).toInt(),
        (activity.resources.displayMetrics.heightPixels * 0.82).toInt())
    page.loadDataWithBaseURL(null, """<!doctype html><html lang="ru"><head>
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'">
      <style>body{background:$paperHex;color:$ink;overflow-wrap:anywhere;margin:18px;font:16px/1.4 sans-serif}
      h1{font-size:25px;margin:6px 0}p{margin:8px 0}small{font-weight:bold;letter-spacing:2px}
      svg{display:block;width:100%;max-width:290px;margin:auto;background:white;border-radius:12px}
      code{display:block;padding:10px;color:#192d27;background:#dcece6;word-break:break-all;margin:10px 0;font:14px monospace}
      .note{font-size:16px;color:$ink}</style></head>
      <body><small>PARADOX</small>$body</body></html>""","text/html","UTF-8",null)
}
