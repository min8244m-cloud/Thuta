package com.thuta.library

import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import dev.amkyaw.nara.core.NaraEngine
import dev.amkyaw.nara.core.NaraRules
import dev.amkyaw.nara.core.Phonemizer
import dev.amkyaw.nara.core.VoiceStore
import dev.amkyaw.nara.core.WavWriter
import java.io.File
import java.util.Locale
import java.util.UUID
import java.util.concurrent.Executors

@CapacitorPlugin(name = "NaraTts")
class NaraTtsPlugin : Plugin(), TextToSpeech.OnInitListener {
    private val worker = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    private var voiceStore: VoiceStore? = null
    private var phonemizer: Phonemizer? = null
    private var engine: NaraEngine? = null
    private var mediaPlayer: MediaPlayer? = null
    private var systemTts: TextToSpeech? = null
    private var systemTtsReady = false
    private var isPaused = false
    private var currentSampleRate = 24000

    override fun load() {
        super.load()
        systemTts = TextToSpeech(context.applicationContext, this)
    }

    override fun onInit(status: Int) {
        systemTtsReady = (status == TextToSpeech.SUCCESS)
        if (systemTtsReady) {
            systemTts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) {}
                override fun onDone(utteranceId: String?) {
                    mainHandler.post {
                        val payload = JSObject().put("engine", "android-system")
                        notifyListeners("playbackComplete", payload)
                    }
                }
                @Deprecated("Deprecated in Java")
                override fun onError(utteranceId: String?) {
                    mainHandler.post {
                        notifyListeners("playbackError", JSObject().put("message", "Android System TTS error"))
                    }
                }
            })
        }
    }

    override fun handleOnDestroy() {
        stopPlaybackInternal()
        engine?.close()
        engine = null
        systemTts?.stop()
        systemTts?.shutdown()
        systemTts = null
        worker.shutdown()
        super.handleOnDestroy()
    }

    private fun store(): VoiceStore =
        voiceStore ?: VoiceStore(File(context.filesDir, "nara/voices")).also { voiceStore = it }

    private fun rules(): Phonemizer =
        phonemizer ?: NaraRules.load { name ->
            context.assets.open("nara/$name").use { it.readBytes() }
        }.also { phonemizer = it }

    @PluginMethod
    fun initialize(call: PluginCall) {
        val requestedVoice = call.getString("voiceId") ?: store().installed().firstOrNull() ?: "shoon"
        val threads = call.getInt("threads") ?: 4
        val normalizeNumbers = call.getBoolean("normalizeNumbers") ?: true

        worker.execute {
            try {
                if (!store().isReady(requestedVoice)) {
                    mainHandler.post {
                        val res = JSObject()
                            .put("initialized", false)
                            .put("voiceId", requestedVoice)
                            .put("sampleRate", currentSampleRate)
                        call.resolve(res)
                    }
                    return@execute
                }
                if (engine?.voiceId != requestedVoice) {
                    engine?.close()
                    engine = NaraEngine(
                        voiceDir = store().dir(requestedVoice),
                        modelDir = store().modelDir(requestedVoice),
                        voiceId = requestedVoice,
                        phonemizer = rules(),
                        threads = threads,
                        normalizeNumbers = normalizeNumbers,
                    )
                }
                currentSampleRate = engine?.sampleRate ?: 24000
                mainHandler.post {
                    call.resolve(
                        JSObject()
                            .put("initialized", true)
                            .put("voiceId", requestedVoice)
                            .put("sampleRate", currentSampleRate),
                    )
                }
            } catch (e: Exception) {
                mainHandler.post { call.reject(e.message ?: "Failed to initialize Nara engine", e) }
            }
        }
    }

    @PluginMethod
    fun getAvailableVoices(call: PluginCall) {
        val arr = JSArray()
        for (id in VoiceStore.VOICES) {
            val item = JSObject()
                .put("id", id)
                .put("label", VoiceStore.LABELS[id] ?: id)
                .put("installed", store().isReady(id))
                .put("sizeBytes", store().voiceSizeBytes(id))
                .put("light", store().isLight(id))
            arr.put(item)
        }
        call.resolve(JSObject().put("voices", arr))
    }

    @PluginMethod
    fun getInstalledVoices(call: PluginCall) {
        val arr = JSArray()
        for (id in store().installed()) {
            arr.put(id)
        }
        call.resolve(
            JSObject()
                .put("voices", arr)
                .put("storageUsedBytes", store().storageUsedBytes()),
        )
    }

    @PluginMethod
    fun downloadVoice(call: PluginCall) {
        val voiceId = call.getString("voiceId")
        if (voiceId.isNullOrBlank() || voiceId !in VoiceStore.VOICES) {
            call.reject("Invalid or missing voiceId")
            return
        }

        worker.execute {
            try {
                store().ensure(voiceId) { file, done, total, stage ->
                    mainHandler.post {
                        val evt = JSObject()
                            .put("voiceId", voiceId)
                            .put("file", file)
                            .put("done", done)
                            .put("total", total)
                            .put("stage", stage)
                        notifyListeners("downloadProgress", evt)
                    }
                }
                mainHandler.post {
                    notifyListeners(
                        "downloadProgress",
                        JSObject()
                            .put("voiceId", voiceId)
                            .put("file", "voice.json")
                            .put("done", 1)
                            .put("total", 1)
                            .put("stage", "ready"),
                    )
                    call.resolve(JSObject().put("voiceId", voiceId).put("installed", true))
                }
            } catch (e: Exception) {
                mainHandler.post {
                    notifyListeners(
                        "downloadProgress",
                        JSObject()
                            .put("voiceId", voiceId)
                            .put("file", "")
                            .put("done", 0)
                            .put("total", 1)
                            .put("stage", "error")
                            .put("message", e.message ?: "Download error"),
                    )
                    call.reject(e.message ?: "Voice download failed", e)
                }
            }
        }
    }

    @PluginMethod
    fun deleteVoice(call: PluginCall) {
        val voiceId = call.getString("voiceId")
        if (voiceId.isNullOrBlank()) {
            call.reject("voiceId is required")
            return
        }
        worker.execute {
            if (engine?.voiceId == voiceId) {
                engine?.close()
                engine = null
            }
            store().delete(voiceId)
            mainHandler.post { call.resolve(JSObject().put("deleted", true)) }
        }
    }

    @PluginMethod
    fun speak(call: PluginCall) {
        val text = call.getString("text").orEmpty().trim()
        if (text.isEmpty()) {
            call.reject("text must not be empty")
            return
        }
        val voiceId = call.getString("voiceId") ?: store().installed().firstOrNull() ?: "shoon"
        val speed = (call.getDouble("speed") ?: 1.0).toFloat().coerceIn(0.5f, 2.0f)
        val pitch = (call.getDouble("pitch") ?: 1.0).toFloat().coerceIn(0.5f, 2.0f)
        val language = call.getString("language") ?: "my-MM"
        val useSystemFallback = call.getBoolean("useSystemFallback") ?: !store().isReady(voiceId)

        if (useSystemFallback) {
            speakViaSystemTts(call, text, speed, pitch, language)
            return
        }

        worker.execute {
            try {
                if (!store().isReady(voiceId)) {
                    mainHandler.post { speakViaSystemTts(call, text, speed, pitch, language) }
                    return@execute
                }
                if (engine?.voiceId != voiceId) {
                    engine?.close()
                    engine = NaraEngine(
                        voiceDir = store().dir(voiceId),
                        modelDir = store().modelDir(voiceId),
                        voiceId = voiceId,
                        phonemizer = rules(),
                        threads = 4,
                    )
                }
                val active = engine ?: error("NaraEngine not initialized")
                val started = System.currentTimeMillis()
                val samples = active.synthesize(text, speed)
                val elapsedMs = System.currentTimeMillis() - started
                val sampleRate = active.sampleRate
                currentSampleRate = sampleRate
                val durationMs = samples.size * 1000L / sampleRate

                val outDir = File(context.cacheDir, "nara_playback").apply { mkdirs() }
                // Clean old cached clips
                outDir.listFiles()?.forEach { old ->
                    if (System.currentTimeMillis() - old.lastModified() > 60_000L) old.delete()
                }
                val wavFile = File(outDir, "clip_${System.currentTimeMillis()}.wav")
                WavWriter.write(samples, sampleRate, wavFile)

                val phonemesStr = active.phonemes(text)

                mainHandler.post {
                    try {
                        playWavFile(wavFile.absolutePath)
                        call.resolve(
                            JSObject()
                                .put("engine", "nara")
                                .put("sampleRate", sampleRate)
                                .put("channels", 1)
                                .put("encoding", "PCM_16BIT")
                                .put("durationMs", durationMs)
                                .put("elapsedMs", elapsedMs)
                                .put("phonemes", phonemesStr),
                        )
                    } catch (e: Exception) {
                        call.reject(e.message ?: "Playback error", e)
                    }
                }
            } catch (e: Exception) {
                mainHandler.post { call.reject(e.message ?: "Nara synthesis failed", e) }
            }
        }
    }

    private fun speakViaSystemTts(
        call: PluginCall,
        text: String,
        speed: Float,
        pitch: Float,
        language: String,
    ) {
        val tts = systemTts
        if (!systemTtsReady || tts == null) {
            call.reject("Neither a downloaded Nara voice pack nor Android System TTS is ready.")
            return
        }
        stopPlaybackInternal()
        val locale = Locale.forLanguageTag(language)
        tts.language = locale
        tts.setSpeechRate(speed)
        tts.setPitch(pitch)
        val utteranceId = UUID.randomUUID().toString()
        tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, utteranceId)
        val estDurationMs = (text.length * 75L / speed).toLong().coerceAtLeast(1500L)
        call.resolve(
            JSObject()
                .put("engine", "android-system")
                .put("sampleRate", 0)
                .put("channels", 1)
                .put("encoding", "SYSTEM_TTS")
                .put("durationMs", estDurationMs)
                .put("elapsedMs", 0)
                .put("phonemes", ""),
        )
    }

    private fun playWavFile(path: String) {
        stopPlaybackInternal()
        isPaused = false
        val player = MediaPlayer().apply {
            setAudioAttributes(
                AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .build(),
            )
            setDataSource(path)
            setOnCompletionListener {
                mainHandler.post {
                    notifyListeners("playbackComplete", JSObject().put("engine", "nara"))
                }
            }
            setOnErrorListener { _, what, extra ->
                mainHandler.post {
                    notifyListeners(
                        "playbackError",
                        JSObject().put("message", "MediaPlayer error $what/$extra"),
                    )
                }
                true
            }
            prepare()
            start()
        }
        mediaPlayer = player
    }

    @PluginMethod
    fun pause(call: PluginCall) {
        mediaPlayer?.let {
            if (it.isPlaying) {
                it.pause()
                isPaused = true
            }
        }
        systemTts?.stop()
        call.resolve(JSObject().put("paused", isPaused))
    }

    @PluginMethod
    fun resume(call: PluginCall) {
        mediaPlayer?.let {
            if (!it.isPlaying) {
                it.start()
                isPaused = false
            }
        }
        call.resolve(JSObject().put("resumed", !isPaused))
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        stopPlaybackInternal()
        call.resolve(JSObject().put("stopped", true))
    }

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val p = mediaPlayer
        val playing = try { p?.isPlaying == true } catch (_: IllegalStateException) { false }
        val positionMs = try { p?.currentPosition ?: 0 } catch (_: IllegalStateException) { 0 }
        val durationMs = try { p?.duration ?: 0 } catch (_: IllegalStateException) { 0 }
        val installedArr = JSArray()
        store().installed().forEach { installedArr.put(it) }

        call.resolve(
            JSObject()
                .put("nativeSupported", true)
                .put("initialized", engine != null)
                .put("activeVoiceId", engine?.voiceId)
                .put("playing", playing)
                .put("paused", isPaused)
                .put("positionMs", positionMs)
                .put("durationMs", durationMs)
                .put("sampleRate", currentSampleRate)
                .put("installedVoices", installedArr)
                .put("storageUsedBytes", store().storageUsedBytes())
                .put("systemTtsReady", systemTtsReady),
        )
    }

    private fun stopPlaybackInternal() {
        isPaused = false
        mediaPlayer?.let {
            try {
                if (it.isPlaying) it.stop()
            } catch (_: IllegalStateException) {
            }
            it.release()
        }
        mediaPlayer = null
        systemTts?.stop()
    }
}
