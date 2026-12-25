package com.cultofyoshi.paradox

import android.os.Handler
import android.os.Looper
import io.letary.lecodes.LecodesEngine
import io.letary.lecodes.services.Services
import okhttp3.*
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.MediaType.Companion.toMediaType
import org.json.JSONObject
import java.io.IOException
import java.io.ByteArrayOutputStream
import java.util.zip.GZIPOutputStream
import java.util.concurrent.TimeUnit

/** Only the authenticated PARADOX route, no redirects and no ambient credentials. */
internal fun registerParadoxNetwork(engine: LecodesEngine, context: android.content.Context, cloud: CloudAccess) {
    // A pairing code can be copied to another phone. Scope model jobs to this runtime.
    val sessionId = java.util.UUID.randomUUID().toString()
    val handler = Handler(Looper.getMainLooper())
    val client = OkHttpClient.Builder()
        .protocols(listOf(Protocol.HTTP_1_1))
        .retryOnConnectionFailure(false)
        .followRedirects(false)
        .followSslRedirects(false)
        .callTimeout(15, TimeUnit.SECONDS)
        .build()
    val cloudClient = client.newBuilder().retryOnConnectionFailure(false)
        .readTimeout(55,TimeUnit.SECONDS).callTimeout(58,TimeUnit.SECONDS).build()
    // Use a fresh mobile connection for each story turn, independent of status polls.
    val storyClient = cloudClient.newBuilder()
        .connectionPool(ConnectionPool(0, 1, TimeUnit.SECONDS)).build()
    val pending = java.util.concurrent.ConcurrentHashMap<String,Call>()
    val address = Regex("https://[a-z0-9][a-z0-9-]{0,62}\\.trycloudflare\\.com/v2/argument-review(/status|/[a-f0-9-]{36}(/cancel)?)?")
    val generation = Regex("https://[a-z0-9][a-z0-9-]{0,62}\\.trycloudflare\\.com/v2/(dilemma-generation|stories)(/[a-f0-9-]{36}(/cancel)?)?")
    val pairing = Regex("https://[a-z0-9][a-z0-9-]{0,62}\\.trycloudflare\\.com/pair/(start|claim|invite|redeem|code)")
    engine.registerService("paradox.online") { _, _ ->
        Services.Instance(onCall = { call ->
            val args = call.args
            val url = args.optString(0)
            val supplied = args.optString(1)
            val auth = if (call.method == "send" && supplied.startsWith("Bearer px2-")) {
                try { "Bearer " + cloud.openComputer(supplied.removePrefix("Bearer "), url).substringAfter('.') }
                catch (_: Exception) { call.reject("unavailable"); return@Instance }
            } else supplied
            val payload = args.optString(2, "")
            val isPair = pairing.matches(url) && payload == "{}" &&
                when {
                    url.endsWith("/start") -> auth.isEmpty()
                    url.endsWith("/redeem") -> Regex("Bearer [0-9]{8}").matches(auth)
                    url.endsWith("/invite") || url.endsWith("/code") -> Regex("Bearer [a-f0-9]{48}").matches(auth)
                    else -> Regex("Bearer [a-f0-9]{64}").matches(auth)
                }
            val isPost = url.endsWith("/cancel") || url.endsWith("/argument-review") || url.endsWith("/dilemma-generation") || url.endsWith("/stories")
            if (call.method == "cloud") {
                val path = url
                val requestId = args.optString(3, "")
                val activate = path == "/v2/activate"
                val get = path.endsWith("/status") || path.endsWith("/limits")
                try {
                    require(payload.length <= 65536 && get == payload.isEmpty())
                    val req = Request.Builder().url(cloud.url(path)).header("X-Paradox-Version","3")
                    if (activate) {
                        require(Regex("[a-f0-9]{32}").matches(auth))
                        req.header("Authorization","Invite " + auth)
                    } else {
                        require(auth.isEmpty())
                        req.header("Authorization","Bearer " + cloud.read())
                    }
                    if (requestId.isNotEmpty()) {
                        require(Regex("[a-f0-9-]{36}").matches(requestId))
                        req.header("X-Request-Id",requestId)
                    }
                    if (path.endsWith("/cancel")) pending.remove(path.split("/")[3])?.cancel()
                    if (!get) {
                        val bytes = payload.toByteArray(Charsets.UTF_8)
                        require(bytes.size <= 65536)
                        if ((path == "/v2/stories" || path == "/v2/argument-review") && bytes.size > 1024) {
                            // Keep the entire scene and dialogue while reducing mobile upload size.
                            val buffer = ByteArrayOutputStream()
                            GZIPOutputStream(buffer).use { it.write(bytes) }
                            req.header("X-Paradox-Body", "gzip")
                            req.post(buffer.toByteArray().toRequestBody("application/octet-stream".toMediaType()))
                        } else {
                            req.post(bytes.toRequestBody("application/json; charset=utf-8".toMediaType()))
                        }
                    }
                    val task = (if (path == "/v2/stories" || path == "/v2/argument-review") storyClient else cloudClient).newCall(req.build())
                    if (requestId.isNotEmpty()) pending[requestId]=task
                    task.enqueue(object : Callback {
                        override fun onFailure(c: Call, e: IOException) {
                            pending.remove(requestId,c)
                            val offline=context.getSystemService(android.net.ConnectivityManager::class.java)?.activeNetwork==null
                            val code=if (offline) 599 else if (e is java.io.InterruptedIOException) 504 else 0
                            handler.post { call.resolve(JSONObject().put("status",code).put("data","{}").toString()) }
                        }
                        override fun onResponse(c: Call, response: Response) {
                            pending.remove(requestId,c)
                            try {
                                val result=response.use {
                                    var data=it.peekBody(16384L).string()
                                    if (activate) {
                                        if (it.isSuccessful) cloud.save(JSONObject(data).getString("token"))
                                        data="{}"
                                    }
                                    if (path=="/v2/revoke" && (it.isSuccessful || it.code==401)) cloud.forget()
                                    JSONObject().put("status",it.code).put("data",data).toString()
                                }
                                handler.post { call.resolve(result) }
                            } catch (_: Exception) { handler.post { call.reject("unavailable") } }
                        }
                    })
                } catch (_: Exception) { call.reject("unavailable") }
            } else if (call.method != "send" || (!isPair && ((!address.matches(url) && !generation.matches(url)) ||
                !Regex("Bearer [a-f0-9]{48}").matches(auth) ||
                isPost != payload.isNotEmpty() ||
                payload.length > 65536 || payload.toByteArray().size > 65536))) {
                call.reject("invalid")
            } else {
                val req = Request.Builder().url(url)
                if (!isPair) req.header("X-Paradox-Session", sessionId)
                if (auth.isNotEmpty()) req.header("Authorization", auth)
                if (payload.isNotEmpty()) {
                    if (address.matches(url)) req.header("X-Paradox-Reply-Format", "text")
                    req.post(payload.toRequestBody("application/json; charset=utf-8".toMediaType()))
                }
                client.newCall(req.build()).enqueue(object : Callback {
                    override fun onFailure(c: Call, e: IOException) {
                        handler.post { call.reject(e.javaClass.simpleName) }
                    }
                    override fun onResponse(c: Call, response: Response) {
                        try {
                            val result = response.use {
                                val data = if (it.isSuccessful) it.peekBody(16384L).string() else ""
                                JSONObject().put("status", it.code).put("data", data).toString()
                            }
                            handler.post { call.resolve(result) }
                        } catch (e: IOException) {
                            onFailure(c, e)
                        }
                    }
                })
            }
        })
    }
}
