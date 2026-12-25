package com.example.kanshi.kernel

import com.example.kanshi.core.PlatformClock
import com.example.kanshi.core.PlatformClockException
import com.example.kanshi.core.PlatformHttpRequest
import com.example.kanshi.core.PlatformHttpResponse
import com.example.kanshi.core.PlatformResponseHeader
import com.example.kanshi.core.PlatformTransport
import com.example.kanshi.core.PlatformTransportException
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI

private const val REQUEST_TIMEOUT_MILLISECONDS = 30_000
private const val JSON_CONTENT_TYPE = "application/json"

/** Sends the core's AniList requests. */
class HttpTransport : PlatformTransport {
    override fun send(request: PlatformHttpRequest): PlatformHttpResponse = try {
        val connection = URI.create(request.url).toURL().openConnection() as HttpURLConnection
        try {
            exchange(connection, request)
        } finally {
            connection.disconnect()
        }
    } catch (failure: IOException) {
        throw PlatformTransportException.Unreachable(failure.toString()).apply { initCause(failure) }
    }

    private fun exchange(connection: HttpURLConnection, request: PlatformHttpRequest): PlatformHttpResponse {
        connection.requestMethod = "POST"
        connection.connectTimeout = REQUEST_TIMEOUT_MILLISECONDS
        connection.readTimeout = REQUEST_TIMEOUT_MILLISECONDS
        // A redirect would carry the access token to another address.
        connection.instanceFollowRedirects = false
        connection.doOutput = true
        connection.setRequestProperty("Content-Type", JSON_CONTENT_TYPE)
        connection.setRequestProperty("Accept", JSON_CONTENT_TYPE)
        request.accessToken?.let { connection.setRequestProperty("Authorization", "Bearer $it") }
        connection.outputStream.use { it.write(request.bodyText.toByteArray()) }
        val status = connection.responseCode
        val stream = if (status < HttpURLConnection.HTTP_BAD_REQUEST) connection.inputStream else connection.errorStream
        val headers = connection.headerFields.flatMap { (name, values) ->
            // The status line has no name.
            if (name == null) emptyList() else values.map { PlatformResponseHeader(name, it) }
        }
        val body_text = stream?.use { it.readBytes().decodeToString() }.orEmpty()
        return PlatformHttpResponse(status.toUShort(), headers, body_text)
    }
}

/** The system time, and waits that end when their thread is interrupted. */
class SystemClock : PlatformClock {
    override fun nowMilliseconds(): ULong = System.currentTimeMillis().toULong()

    override fun sleepMilliseconds(durationMilliseconds: ULong) {
        try {
            Thread.sleep(durationMilliseconds.toLong())
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
            throw PlatformClockException.Cancelled()
        }
    }
}
