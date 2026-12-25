# Auto Build APK Android (GitHub Actions)

Repositori ini sudah dilengkapi script otomatis di `.github/workflows/build-apk.yml` untuk membuat file **APK Android TheBookReader** langsung di GitHub menggunakan Capacitor 7.

## Cara Pakai

1. Push/sync project ini ke repository GitHub Anda (branch `main`).
2. Buka tab **Actions** di GitHub.
3. Workflow **Build Android APK** akan berjalan otomatis setiap ada perubahan baru di `main` (atau bisa dijalankan manual lewat tombol **Run workflow**).
4. Setelah selesai (tanda centang hijau), buka hasil run tersebut lalu unduh file di bagian **Artifacts**:
   - `TheBookReader-debug` (default, bisa langsung dipasang di HP Android).
   - `TheBookReader-release` (jika menggunakan build `release` atau tag versi `v1.0.0`).

## Opsi Tambahan

### 1. Agar Fitur AI & Cari Buku Gratis Ikut Aktif di APK
Secara default APK membungkus aplikasi web + aset PDF.js (`cmaps`, `standard_fonts`, `wasm`) sehingga **baca PDF lokal, mode gelap, ukuran huruf, penanda halaman, dan suara perangkat** berjalan offline di HP.

Jika Anda sudah men-deploy server TheBookReader ke URL HTTPS publik (agar fitur terjemahan, ringkasan, suara AI, dan pencarian buku gratis lewat `/api/*` ikut aktif), isi salah satu:
- Input **`app_server_url`** saat menjalankan **Run workflow** secara manual, atau
- Repository Variable **`APP_SERVER_URL`** di *Settings → Secrets and variables → Actions → Variables*.

### 2. Menandatangani Release APK (Opsional)
Untuk menghasilkan `TheBookReader-release.apk` yang sudah ditandatangani (siap distribusi), tambahkan secrets berikut di *Settings → Secrets and variables → Actions → Secrets*:
- `ANDROID_KEYSTORE_BASE64`: isi file `.jks` / `.keystore` yang sudah di-encode base64.
- `ANDROID_KEYSTORE_PASSWORD`: password keystore.
- `ANDROID_KEY_ALIAS`: alias kunci.
- `ANDROID_KEY_PASSWORD`: password alias kunci.

## Mode Lokal di APK & Login Google Drive
Di dalam APK Android standalone, aplikasi langsung terbuka ke **Mode Lokal** (baca PDF lokal, mode gelap, ukuran huruf, penanda halaman, dan suara perangkat langsung aktif offline tanpa perlu login). Login pop-up web Firebase tidak dapat berjalan di dalam Android WebView (menyebabkan pesan *The requested action is invalid* di Chrome), sehingga sinkronisasi Google Drive disarankan melalui versi web di Chrome kecuali Anda menambahkan plugin login native Android dan mendaftarkan SHA-1 keystore di Firebase Console.

## Catatan Build Lokal
Jika ingin menyiapkan aset PDF.js untuk Android di komputer sendiri:
```bash
npm run build
node scripts/prepare-android-assets.mjs
```
