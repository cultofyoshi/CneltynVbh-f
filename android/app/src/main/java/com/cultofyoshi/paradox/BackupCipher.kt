package com.cultofyoshi.paradox

import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

internal object BackupCipher {
    const val limit = 8 * 1024 * 1024
    const val overhead = 36 + 16
    private val marker = "PARADOX1".toByteArray()
    fun transform(data: ByteArray, password: CharArray, writing: Boolean): ByteArray {
        require(if (writing) data.size <= limit else data.size in overhead..(limit + overhead))
        val header = if (writing) marker + ByteArray(28).also { SecureRandom().nextBytes(it) }
            else data.copyOfRange(0, 36)
        require(header.take(8) == marker.toList())
        val spec = PBEKeySpec(password, header.copyOfRange(8,24), 600000, 256)
        val key = try {
            SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
        } finally { spec.clearPassword() }
        val aes = Cipher.getInstance("AES/GCM/NoPadding")
        try {
            aes.init(if (writing) Cipher.ENCRYPT_MODE else Cipher.DECRYPT_MODE,
                SecretKeySpec(key, "AES"), GCMParameterSpec(128,header,24,12))
            aes.updateAAD(header)
            return if (writing) header + aes.doFinal(data) else aes.doFinal(data,36,data.size-36)
        } finally { key.fill(0) }
    }
}
