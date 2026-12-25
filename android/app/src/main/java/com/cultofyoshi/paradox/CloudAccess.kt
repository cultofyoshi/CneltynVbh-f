package com.cultofyoshi.paradox

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

internal class CloudAccess(context: Context) {
    private val prefs = context.getSharedPreferences("paradox_cloud", Context.MODE_PRIVATE)
    private val alias = "paradox.cloud.v1"
    private val host = "paradox-api.yarullindanya2009.workers.dev"

    private fun key(alias: String = this.alias): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(alias, null) as? SecretKey)?.let { return it }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(KeyGenParameterSpec.Builder(alias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        return gen.generateKey()
    }

    @Synchronized fun save(token: String) {
        require(token.matches(Regex("[a-f0-9]{64}")))
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key())
        cipher.updateAAD(host.toByteArray())
        val bytes = cipher.iv + cipher.doFinal(token.toByteArray())
        check(prefs.edit().putString("access", Base64.encodeToString(bytes, Base64.NO_WRAP)).commit())
    }

    @Synchronized fun read(): String {
        val bytes = Base64.decode(requireNotNull(prefs.getString("access", null)), Base64.NO_WRAP)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128,bytes,0,12))
        cipher.updateAAD(host.toByteArray())
        return String(cipher.doFinal(bytes,12,bytes.size-12))
    }

    @Synchronized fun forget() { check(prefs.edit().remove("access").commit()) }

    // Independent key and authenticated origin for optional computer pairing.
    private val computerKey = "paradox.pc.v1"
    private val pairPattern = Regex("px1-([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)[.]([a-f0-9]{48})")
    private val sealedPattern = Regex("px2-([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)[.]([a-zA-Z0-9+/]{102}==)")

    @Synchronized fun sealComputer(code: String): String {
        val (_, slug, token) = requireNotNull(pairPattern.matchEntire(code)).groupValues
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key(computerKey))
        cipher.updateAAD(slug.toByteArray())
        val result = "px2-" + slug + "." + Base64.encodeToString(cipher.iv + cipher.doFinal(token.toByteArray()), Base64.NO_WRAP)
        check(openComputer(result) == code)
        return result
    }

    @Synchronized fun openComputer(sealedCode: String, destination: String? = null): String {
        val (_, slug, text) = requireNotNull(sealedPattern.matchEntire(sealedCode)).groupValues
        if (destination != null) require(destination.startsWith("https://" + slug + ".trycloudflare.com/"))
        val bytes = Base64.decode(text, Base64.NO_WRAP)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, key(computerKey), GCMParameterSpec(128, bytes, 0, 12))
        cipher.updateAAD(slug.toByteArray())
        val result = "px1-" + slug + "." + String(cipher.doFinal(bytes, 12, bytes.size - 12))
        check(pairPattern.matches(result))
        return result
    }

    fun url(path: String): String {
        require(Regex("/v2/(activate|revoke|limits|argument-review/status|(argument-review|dilemma-generation|stories)(/[a-f0-9-]{36}/cancel)?)").matches(path))
        return "https://$host$path"
    }
}
