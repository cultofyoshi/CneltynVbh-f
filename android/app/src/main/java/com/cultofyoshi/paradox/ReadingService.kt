package com.cultofyoshi.paradox

import android.app.Application
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import io.letary.lecodes.LecodesEngine
import io.letary.lecodes.services.Services

// Keep the entire utterance on the device. Never fall back to a network voice.
class ReadingService(private val app: Application, engine: LecodesEngine,
                     private val offerSetup: (String?) -> Unit) {
    private val main = Handler(Looper.getMainLooper())
    private var speaker: TextToSpeech? = null
    private var resolve: ((String) -> Unit)? = null
    private var serial = 0
    private var closed = false

    init {
        engine.registerService("paradox.read") { _, _ ->
            Services.Instance(onCall = { call ->
                main.post {
                    when {
                        closed -> call.resolve("missing")
                        call.method == "stop" -> { stop(); call.resolve("done") }
                        call.method == "speak" -> speak(call.args.optString(0)) { call.resolve(it) }
                        else -> call.reject("unknown")
                    }
                }
            })
        }
    }

    private fun finish(id: Int, result: String) {
        if (id != serial) return
        serial++
        val callback = resolve
        resolve = null
        val engineName = if (result == "missing") runCatching { speaker?.defaultEngine }.getOrNull() else null
        speaker?.shutdown()
        speaker = null
        callback?.invoke(result)
        if (!closed && result == "missing" && callback != null) offerSetup(engineName)
    }

    fun stop() {
        speaker?.stop()
        finish(serial, "done")
    }

    fun close() {
        closed = true
        stop()
    }

    private fun speak(text: String, reply: (String) -> Unit) {
        stop()
        val id = serial
        resolve = reply
        try {
            speaker = TextToSpeech(app) { status ->
                main.post {
                    if (id != serial) return@post
                    val tts = speaker ?: return@post finish(id, "missing")
                    try {
                        val voice = tts.voices?.firstOrNull {
                            it.locale.language == "ru" && !it.isNetworkConnectionRequired &&
                                !it.features.orEmpty().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)
                        }
                        if (status != TextToSpeech.SUCCESS || voice == null) return@post finish(id, "missing")
                        if (tts.setVoice(voice) != TextToSpeech.SUCCESS) return@post finish(id, "error")
                        tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                            override fun onStart(key: String) {}
                            override fun onDone(key: String) { main.post { finish(id, "done") } }
                            override fun onError(key: String) { main.post { finish(id, "error") } }
                            override fun onError(key: String, errorCode: Int) {
                                main.post { finish(id, if (errorCode == TextToSpeech.ERROR_NOT_INSTALLED_YET) "missing" else "error") }
                            }
                        })
                        if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id.toString()) == TextToSpeech.ERROR)
                            finish(id, "error")
                    } catch (_: Exception) { finish(id, "error") }
                }
            }
        } catch (_: Exception) { finish(id, "missing") }
    }
}
