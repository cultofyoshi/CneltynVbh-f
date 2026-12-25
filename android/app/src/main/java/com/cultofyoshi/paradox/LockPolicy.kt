package com.cultofyoshi.paradox

internal object LockPolicy {
    const val OFF = -1
    val choices = listOf(OFF, 0, 1, 5, 15)

    // elapsedRealtime is monotonic and includes sleep. Never restore an unlocked session.
    fun due(minutes: Int, lastInteraction: Long?, now: Long, returning: Boolean): Boolean {
        if (minutes == OFF) return false
        if (lastInteraction == null || now < lastInteraction) return true
        return if (minutes == 0) returning else now - lastInteraction >= minutes * 60_000L
    }

    private val join = Regex("paradoxai://join/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?/[a-f0-9]{64}")
    fun validInvitation(url: String) = url.length <= 146 && join.matches(url)
}
