# THUTA'S LIBRARY

**THUTA'S LIBRARY** is an offline-first EPUB ebook reader and Myanmar/English audiobook studio built with React, TypeScript, Vite, EPUB.js, IndexedDB, PWA support, and Capacitor for Android with the open-source **Nara Voice Engine** (`Nara Mini v1` via ONNX Runtime Android).

---

## Architecture & Directory Layout

```text
├── .github/workflows/
│   ├── deploy-pages.yml         # Static PWA build & official GitHub Pages deploy
│   └── android-apk.yml          # Capacitor sync + Gradle Debug / Signed Release APK build
├── android/
│   ├── app/build.gradle         # Kotlin, Java 21, ABI filters, ONNX Runtime Android 1.31.1
│   └── app/src/main/
│       ├── assets/nara/         # lexicon_exceptions.tsv, mined_rules.tsv, en_dict.tsv.gz, LICENSE, NOTICE
│       └── java/
│           ├── com/thuta/library/
│           │   ├── MainActivity.kt     # Registers NaraTtsPlugin
│           │   └── NaraTtsPlugin.kt    # Capacitor plugin + Android System TTS fallback
│           └── dev/amkyaw/nara/core/   # Ported Nara Kotlin phonemizer & ONNX inference core
├── public/                      # SVG & PNG PWA icons (192, 512, maskable 512, apple-touch 180)
├── src/
│   ├── components/              # EpubReaderView, PersistentPlayer, BookDetailsModal, PWAInstallButton
│   ├── context/                 # AppContext (IndexedDB state, theme, i18n) & AudioContext (TTS + Sleep Timer)
│   ├── db/libraryDb.ts          # IndexedDB stores, quota diagnostics, JSON backup & restore
│   ├── i18n/translations.ts     # Complete English & Myanmar Unicode dictionary
│   ├── pages/                   # Home, Library, Audio/Voice Manager, Bookmarks, Settings
│   └── services/
│       ├── epubService.ts       # EPUB ZIP/OPF validation, cover/metadata extraction, starter EPUB
│       ├── fontService.ts       # Custom TTF/OTF/WOFF2 font loader
│       └── tts/                 # Nara catalog (SHA-256), Capacitor bridge, Web Speech fallback
├── capacitor.config.json        # App ID: com.thuta.library
├── LICENSE                      # Apache-2.0
└── NOTICE                       # Upstream attributions (Nara Mini v1, Kokoro-82M, VoxCPM2, CMUDict)
```

---

## Features & Platform Boundaries

- **EPUB Reader (`EPUB.js`)**: Device `.epub` file import with ZIP/container/OPF validation, cover & metadata extraction, Table of Contents, chapter/page navigation, persistent CFI reading position, bookmarks, text-selection highlights & notes, full-book search, fullscreen mode, custom `.ttf/.otf/.woff2` font import, and Light / Dark / AMOLED themes.
- **Bilingual Interface**: Full English and Myanmar Unicode (`Noto Sans Myanmar` / `Padauk`) UI switching.
- **Offline Storage & Hosting Reality**: GitHub Pages hosts only the static PWA shell and provides no backend database. All imported books, covers, highlights, bookmarks, custom fonts, and reading stats live locally in your browser's IndexedDB (or Android WebView storage). Always export a **JSON Backup** from Settings before clearing browser site data.
- **TTS & Nara Voice Engine Boundary**:
  - **Web / PWA**: Uses the browser's **Web Speech API** (`window.speechSynthesis`). Android Kotlin/ONNX binaries cannot execute inside a web browser.
  - **Android APK (Capacitor)**: Embeds the real **Nara Voice Engine** Kotlin core + `com.microsoft.onnxruntime:onnxruntime-android:1.31.1` via `NaraTtsPlugin`. Voice packs (`shoon`, `thazin`, `ko-banyar`, `htet-myat`, ~181 MB each) are downloaded on demand from `huggingface.co/amkyawdev/nara-mini-v1-voices`, verified against exact **SHA-256** checksums before activation, and stored in app-private storage (`filesDir/nara/voices`). If no Nara voice pack is downloaded yet, **Android System `TextToSpeech`** acts as an immediate fallback.

---

## Beginner GitHub Upload Instructions

1. Create a new repository on GitHub (for example, `thutas-library`).
2. In your project folder on your computer, run:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: THUTA'S LIBRARY"
   git branch -M main
   git remote add origin https://github.com/<YOUR_USERNAME>/thutas-library.git
   git push -u origin main
   ```

---

## How to Enable GitHub Pages

1. Open your GitHub repository and go to **Settings → Pages**.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Push any commit to `main` (or open **Actions → Deploy PWA to GitHub Pages → Run workflow**).
4. Once green, your live PWA URL appears at `https://<YOUR_USERNAME>.github.io/<REPO_NAME>/` (the workflow automatically configures `VITE_BASE_PATH` from your repository name).

---

## How to Build & Download the Android APK

1. Open the **Actions** tab on GitHub and click **Build Android APK** (runs automatically on every push to `main`, or manually via **Run workflow**).
2. After completion, scroll to **Artifacts** and download **`thutas-library-debug-apk`**.
3. Unzip the downloaded archive to extract `app-debug.apk`.
4. To attach APKs automatically to a GitHub Release, push a tag:
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```

### Optional: Creating a Signed Release APK with GitHub Secrets

Never commit `.keystore` / `.jks` files or passwords to Git. Instead:

1. Generate an Android upload keystore locally:
   ```bash
   keytool -genkey -v -keystore release.keystore -alias thuta-key -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Base64-encode the keystore:
   ```bash
   base64 -w 0 release.keystore
   ```
3. In GitHub **Settings → Secrets and variables → Actions**, add:
   - `ANDROID_KEYSTORE_BASE64`: Base64 output from step 2
   - `ANDROID_KEYSTORE_PASSWORD`: Your keystore password
   - `ANDROID_KEY_ALIAS`: `thuta-key`
   - `ANDROID_KEY_PASSWORD`: Your key password
4. Re-run **Build Android APK**; `thutas-library-release-apk` will appear in Artifacts.

---

## Installing & Testing on Android

1. Transfer `app-debug.apk` to your Android phone (Android 7.0+ / API 24+).
2. Tap the APK file and enable **Install unknown apps** when prompted.
3. Open **THUTA'S LIBRARY**, navigate to **Audio → Nara Mini v1 Voice Packs**, and tap **Download Pack** on `Shoon` (~181 MB) over Wi-Fi.
4. Once downloaded & SHA-256 verified, open any EPUB and tap **Listen** in the reader toolbar.
5. (For ADB developers):
   ```bash
   adb install -r app-debug.apk
   adb logcat | grep -i NaraTts
   ```

---

## Testing Checklist

- [ ] **EPUB Import & Validation**: Import a valid `.epub` (cover & metadata extracted) and test rejecting a non-EPUB/corrupted file.
- [ ] **Offline Reading**: Turn on Airplane Mode after installing PWA or APK; confirm books, covers, and reader open cleanly.
- [ ] **TTS & Highlight Sync**: Play chapter narration in Web Speech API (browser) and Nara ONNX / System TTS (Android); confirm sentence highlighting and Previous/Next controls.
- [ ] **Sleep Timer**: Set 5 min / Custom / End of Chapter timer and verify countdown stops playback automatically while remembering the last sentence index.
- [ ] **Themes & Bilingual UI**: Switch Light / Dark / AMOLED themes and English / Myanmar UI; verify contrast and Myanmar font rendering.
- [ ] **Bookmarks, Highlights & Notes**: Create bookmarks and colored highlights with notes, then jump back from the Bookmarks tab.
- [ ] **Progress Persistence**: Refresh the browser or reopen the Android app and confirm the last EPUB CFI position, reading time, and streak persist.
- [ ] **Android Back Navigation**: Inside the APK, press the hardware/gesture Back button to close the expanded audio player, then the EPUB reader, then return to Home.

---

## Open-Source Attributions & Licenses

- **THUTA'S LIBRARY** source code and Nara integration are licensed under **Apache-2.0** (see `LICENSE` and `NOTICE`).
- **Nara Mini v1** by Nara contributors (<https://naraaudio.app>, <https://huggingface.co/YeeNyunn/nara-mini-v1>) — Apache-2.0.
- **Kokoro-82M** by hexgrad — Apache-2.0.
- **VoxCPM2** by OpenBMB — Apache-2.0.
- **CMU Pronouncing Dictionary** (`en_dict.tsv.gz`) — BSD-2-Clause (`android/app/src/main/assets/nara/CMUDICT-LICENSE.txt`).
