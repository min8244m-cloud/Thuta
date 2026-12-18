package dev.amkyaw.nara.core

import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/** Downloads and SHA-256 validates voice packs from Hugging Face repositories. */
class VoiceStore(
    private val root: File,
    private val repo: String = DEFAULT_REPO,
    private val token: String? = null,
) {
    fun dir(voice: String): File = File(root, voice)

    fun isLight(voice: String): Boolean = voice in LIGHT_VOICES

    /** Directory holding encoder/decoder for [voice]: light voices share Shoon's engine. */
    fun modelDir(voice: String): File = if (isLight(voice)) dir(BASE_VOICE) else dir(voice)

    fun isReady(voice: String): Boolean =
        if (isLight(voice)) {
            File(dir(BASE_VOICE), "encoder.onnx").length() > 0 &&
                File(dir(BASE_VOICE), "decoder.onnx").length() > 0 &&
                File(dir(voice), "voice.json").length() > 0
        } else {
            FILES.all { File(dir(voice), it).isFile && File(dir(voice), it).length() > 0 }
        }

    fun installed(): List<String> = VOICES.filter { isReady(it) }

    fun storageUsedBytes(): Long {
        if (!root.exists()) return 0L
        return root.walkTopDown().filter { it.isFile }.sumOf { it.length() }
    }

    fun voiceSizeBytes(voice: String): Long =
        if (isLight(voice)) LIGHT_SIZES[voice] ?: 46_000L
        else EXPECTED_SIZES[voice] ?: (78_268_090L + 111_686_677L + 46_000L)

    fun ensure(
        voice: String,
        onProgress: (file: String, done: Long, total: Long, stage: String) -> Unit = { _, _, _, _ -> },
    ) {
        require(voice in VOICES) { "unknown voice '$voice'" }
        if (isLight(voice) && !isReady(BASE_VOICE)) {
            throw IOException("Download the Shoon voice pack first — $voice is a light voice that runs on the Shoon engine.")
        }
        val folder = dir(voice)
        folder.mkdirs()

        for (name in if (isLight(voice)) listOf("voice.json") else FILES) {
            val target = File(folder, name)
            val expectedSha = EXPECTED_SHA256["$voice/$name"]
                ?: throw IOException("Missing expected SHA-256 checksum for $voice/$name")

            if (target.isFile && target.length() > 0) {
                if (sha256Hex(target) == expectedSha) {
                    continue
                } else {
                    target.delete()
                }
            }

            try {
                downloadAndVerify("$base/onnx/$voice/$name", target, expectedSha, onProgress)
            } catch (primaryErr: IOException) {
                if (repo != UPSTREAM_REPO) {
                    downloadAndVerify("$upstreamBase/onnx/$voice/$name", target, expectedSha, onProgress)
                } else {
                    throw primaryErr
                }
            }
        }
    }

    fun delete(voice: String) {
        dir(voice).deleteRecursively()
    }

    private fun downloadAndVerify(
        url: String,
        target: File,
        expectedSha256: String,
        onProgress: (String, Long, Long, String) -> Unit,
    ) {
        val tmp = File(target.parentFile, target.name + ".part")
        var lastError: IOException? = null
        for (attempt in 0 until 3) {
            try {
                val connection = (URL(url).openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = true
                    connectTimeout = 20_000
                    readTimeout = 60_000
                    setRequestProperty("User-Agent", "thuta-library-nara/1.0")
                    if (!token.isNullOrBlank()) setRequestProperty("Authorization", "Bearer $token")
                }
                if (connection.responseCode !in 200..299) {
                    throw IOException("HTTP ${connection.responseCode} for ${target.name}")
                }
                val total = connection.contentLengthLong
                connection.inputStream.use { input ->
                    tmp.outputStream().buffered().use { output ->
                        val buffer = ByteArray(1 shl 16)
                        var done = 0L
                        while (true) {
                            val read = input.read(buffer)
                            if (read < 0) break
                            output.write(buffer, 0, read)
                            done += read
                            onProgress(target.name, done, total, "downloading")
                        }
                    }
                }
                if (total > 0 && tmp.length() != total) {
                    throw IOException("incomplete ${target.name}: expected $total bytes, got ${tmp.length()}")
                }

                onProgress(target.name, total.coerceAtLeast(1L), total.coerceAtLeast(1L), "verifying")
                val actualSha = sha256Hex(tmp)
                if (!actualSha.equals(expectedSha256, ignoreCase = true)) {
                    throw IOException("SHA-256 mismatch for ${target.name}: expected $expectedSha256, got $actualSha")
                }

                if (target.exists()) target.delete()
                if (!tmp.renameTo(target)) throw IOException("cannot move ${target.name}")
                return
            } catch (e: IOException) {
                lastError = e
                tmp.delete()
            }
        }
        throw lastError ?: IOException("download failed")
    }

    private fun sha256Hex(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().buffered().use { input ->
            val buf = ByteArray(1 shl 16)
            while (true) {
                val read = input.read(buf)
                if (read <= 0) break
                digest.update(buf, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    companion object {
        const val DEFAULT_REPO = "amkyawdev/nara-mini-v1-voices"
        const val UPSTREAM_REPO = "YeeNyunn/nara-mini-v1"
        val VOICES = listOf("shoon", "thazin", "ko-banyar", "htet-myat")
        val LABELS = mapOf(
            "shoon" to "Shoon",
            "thazin" to "Thazin",
            "ko-banyar" to "Ko Banyar",
            "htet-myat" to "Htet Myat",
        )
        val FILES = listOf("encoder.onnx", "decoder.onnx", "voice.json")
        /** Light voices download only voice.json (46 KB) and run on Shoon's encoder/decoder. */
        const val BASE_VOICE = "shoon"
        val LIGHT_VOICES = setOf("thazin", "htet-myat")
        val LIGHT_SIZES = mapOf("thazin" to 46_149L, "htet-myat" to 46_300L)

        val EXPECTED_SIZES = mapOf(
            "shoon" to (78_268_090L + 111_686_677L + 40_669L),
            "thazin" to (78_268_090L + 111_686_677L + 46_149L),
            "ko-banyar" to (78_268_090L + 111_686_677L + 46_161L),
            "htet-myat" to (78_268_090L + 111_686_677L + 46_300L),
        )

        val EXPECTED_SHA256 = mapOf(
            "htet-myat/decoder.onnx" to "408df3eb84f516d27a2a09d416572ca58712412148c5fd2fd403df225c727f48",
            "htet-myat/encoder.onnx" to "c9ddd2726904c91a56f3dc9bb43bbf3e75a6f472a820e4e61db4e25af617b5bd",
            "htet-myat/voice.json" to "4f9d724b894d9ad17f055361b465addf4a2b6f20c0b63ae9592a6665015c5c2f",
            "ko-banyar/decoder.onnx" to "021077f87009fd406c0b83645c94401f03c4f69cd767a5fb8197d3ba659d250c",
            "ko-banyar/encoder.onnx" to "272ea5129a268995d17e7c551380fa021300d275f6d1d8c4c4b267bf389f6c77",
            "ko-banyar/voice.json" to "4d08270607b233aef90d819ef37ed34411c28ac68ae5015343b81e506cb6a694",
            "shoon/decoder.onnx" to "317c6248bbee3091152333e0d9976c3005bbf30e131552d4fb2585e879291814",
            "shoon/encoder.onnx" to "96d01ea2e861cfc38b0423b56f56896404a786382b2af1f4a8299464df6b06ae",
            "shoon/voice.json" to "e98214f5c1f9710bb4e0ae3e40e6baa3ef3a8667400c0f2bdae8980020717d1a",
            "thazin/decoder.onnx" to "2fea887904a2e7098757e4a1a111b6c59ceae8f1ce76f78f8600cb0e66e58824",
            "thazin/encoder.onnx" to "61f4e9c34624540d8e9ab8163f741b785bc2f17f7db8a98694aa87720d1fa7cd",
            "thazin/voice.json" to "56aabb3af53b530e522155ea78edca6547f3eed35da47ff39522d18c4b3a83be",
        )
    }

    private val base: String get() = "https://huggingface.co/$repo/resolve/main"
    private val upstreamBase: String get() = "https://huggingface.co/$UPSTREAM_REPO/resolve/main"
}
