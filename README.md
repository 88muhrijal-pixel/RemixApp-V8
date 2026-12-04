# InventaApp — Manajemen Inventaris & Audit Aset

Aplikasi manajemen inventaris barang berbasis React, TypeScript, Tailwind CSS, dan Firebase Firestore/Authentication dengan pemindai QR Code kamera, grafik tren, pelacakan riwayat audit pengguna, serta ekspor CSV/PDF.

---

## Prasyarat Sistem
- **Node.js versi `20.19+` atau `22+` (LTS)** — disarankan Node.js 22 LTS ([nodejs.org](https://nodejs.org)).
- **npm** (otomatis terpasang bersama Node.js).

---

## Cara Menjalankan di Windows, macOS, & Linux

### 1. Windows
- **Cara termudah**: Klik ganda file `Jalankan-Aplikasi.bat`. Script otomatis memeriksa Node.js, menginstal dependensi jika belum ada, menjalankan server di `http://localhost:3000`, dan membuka browser saat server sudah siap.
- **Via Terminal (CMD / PowerShell)**:
  ```cmd
  npm.cmd run launch
  ```
  *(Tips PowerShell: gunakan `npm.cmd` jika `npm.ps1` diblokir oleh ExecutionPolicy Windows).*
- **Mode Produksi Lokal**:
  ```cmd
  npm.cmd run launch:prod
  ```
  atau klik ganda `Jalankan-Aplikasi.bat` dari terminal dengan argumen `Jalankan-Aplikasi.bat --prod`.

### 2. macOS
- **Cara termudah (Finder)**: Klik ganda file `Jalankan-Aplikasi.command` (jika diblokir Gatekeeper saat pertama kali dibuka, klik kanan → **Open**).
- **Via Terminal**:
  ```bash
  chmod +x jalankan.sh Jalankan-Aplikasi.command
  ./jalankan.sh
  ```
  atau langsung menggunakan npm:
  ```bash
  npm run launch
  ```
- **Mode Produksi Lokal**:
  ```bash
  ./jalankan.sh --prod
  ```

### 3. Linux
- **Via Terminal**:
  ```bash
  chmod +x jalankan.sh
  ./jalankan.sh
  ```
  atau langsung menggunakan npm:
  ```bash
  npm run launch
  ```
- **Mode Produksi Lokal**:
  ```bash
  ./jalankan.sh --prod
  ```

### Perintah npm Lintas OS (Windows, macOS, Linux)
- `npm run launch` — Instal dependensi (bila perlu), jalankan server development di port `3000`, lalu buka browser otomatis.
- `npm run launch:prod` — Build aplikasi lalu jalankan server produksi (`tsx server.ts --prod`) dan buka browser otomatis.
- `npm run dev` — Menjalankan server development (`http://localhost:3000`).
- `npm run build` — Mem-build aplikasi ke folder `dist/`.
- `npm run start` — Menjalankan server produksi dari hasil build (`dist/`).
- `npm run lint` — Memeriksa tipe TypeScript (`tsc --noEmit`).
- `npm run clean` — Menghapus folder `dist` secara lintas platform.

---

## Cara Menjalankan & Deploy via GitHub

Repositori ini telah dilengkapi dengan dua workflow GitHub Actions di `.github/workflows/`:

1. **Cross-OS CI (`ci.yml`)**:
   Otomatis menguji sintaks launcher, TypeScript lint (`npm run lint`), build (`npm run build`), dan `npm run clean` pada **Windows (`windows-latest`)**, **Linux (`ubuntu-latest`)**, dan **macOS (`macos-latest`)** di setiap `push` atau `pull_request` ke branch `main`/`master`.

2. **Deploy Otomatis ke GitHub Pages (`deploy-pages.yml`)**:
   1. Buka repositori GitHub Anda → **Settings** → **Pages**.
   2. Pada bagian **Build and deployment → Source**, pilih **GitHub Actions**.
   3. Push ke branch `main` atau `master` (atau jalankan manual dari tab **Actions** → **Deploy ke GitHub Pages** → **Run workflow**).
   4. Workflow otomatis menyesuaikan `VITE_BASE_PATH` (baik untuk `<username>.github.io` maupun repositori proyek `/<nama-repo>/`) beserta jalur ikon PWA dan fallback SPA `404.html`.
   5. **Penting untuk Login Firebase**: Tambahkan domain GitHub Pages Anda (mis. `<username>.github.io`) ke **Firebase Console → Authentication → Settings → Authorized domains** agar proses login Google/Email berjalan normal di situs GitHub Pages.

---

## Cara Publikasi ke Google Cloud & Firebase Hosting

### 1. Google Cloud Run (Containerized Deployment)
1. Pastikan Google Cloud CLI (`gcloud`) sudah terpasang dan login (`gcloud auth login`).
2. Build dan deploy container image:
   ```bash
   gcloud run deploy inventa-app \
     --source . \
     --platform managed \
     --region asia-east1 \
     --allow-unauthenticated
   ```

### 2. Google App Engine (PaaS Deployment)
```bash
gcloud app deploy app.yaml
gcloud app browse
```

### 3. Firebase Hosting (Static + Firestore Rules)
```bash
npm install -g firebase-tools
firebase login
npm run build
firebase deploy
```
