# Bulevar

**Bulevar** adalah aplikasi *daily briefing* dan *floating overlay widget* untuk memantau kondisi harian wilayah **Kota Pontianak & Kabupaten Kubu Raya** dalam satu tampilan ringkas.

Mulai dari cuaca dua zona, potensi banjir rob Sungai Kapuas, kualitas udara (AQI), kondisi lalu lintas koridor utama, hingga 12 *live* CCTV Dishub dan berita lokal terbaru.

- 🌐 **Web Live:** [bulevar.vercel.app](https://bulevar.vercel.app/)
- 💻 **Download Widget Windows (`.exe`):** [GitHub Releases](https://github.com/Ikazraa-exe/bulevar/releases/latest)

---

## ✨ Fitur Utama

- **Cuaca Dual-Zona & AQI** — Pantau suhu, *feels-like*, kelembapan, peluang hujan, dan indeks kualitas udara (US AQI / PM2.5) secara *real-time* untuk **Kota Pontianak** & **Kab. Kubu Raya**.
- **Monitor Pasang Surut & Banjir Rob** — Informasi jam rawan pasang Sungai Kapuas serta titik rawan genangan (*compound flooding*).
- **Lalu Lintas & 12 Live CCTV** — Estimasi kepadatan koridor utama (Jembatan Kapuas 1, Simpang Kapur, Adisucipto, Arteri Supadio, dll.), lengkap dengan *player* Live CCTV langsung di dalam widget dan tautan cepat ke portal ATCS.
- **Berita Lokal Terkini** — Penarik berita *live* seputar Pontianak & Kubu Raya dari Google News RSS.
- **Kontak Darurat & Layanan Publik** — Akses cepat nomor penting wilayah Pontianak – Kubu Raya (112/110, Damkar, Basarnas, PLN, PDAM, RSUD).
- **Mode Overlay & Mini Pill** — Bisa dijalankan sebagai jendela melayang (*Always-on-Top*) di desktop dengan pengaturan transparansi dan pintasan `Ctrl + Shift + P`.

---

## 🛠️ Tech Stack

Project ini dibuat ringan tanpa *framework* frontend yang berat:

- **Frontend:** HTML5, Vanilla JavaScript, [Tailwind CSS](https://tailwindcss.com/) (via CDN), serta dukungan **PWA** (`manifest.webmanifest` & Service Worker).
- **Backend / API Proxy:** **Node.js** (`http`, `zlib`, `fetch` bawaan — *zero external runtime dependencies*) dengan *in-memory TTL cache*, serta alternatif **PHP** (`api.php`) untuk environment seperti Laragon/Apache.
- **Desktop Overlay:** **Electron** (`main.js`) untuk mode jendela *frameless*, *Always-on-Top*, *System Tray*, dan *global shortcut*.
- **Sumber Data Publik:** Open-Meteo (Cuaca & AQI), Google Maps Traffic Layer, YouTube Live CCTV Dishub Pontianak & ATCS Kalbar, serta Google News RSS.

---

## 🚀 Cara Menjalankan

### 1. Mode Web / PWA Server (Node.js)
```bash
npm run serve
```
Akses melalui browser di `http://localhost:4789` (atau IP lokal yang tampil di terminal untuk dibuka dari HP).

### 2. Mode Desktop Floating Overlay (Electron)
```bash
npm install
npm start
```
- Tekan `Ctrl + Shift + P` untuk menampilkan/menyembunyikan overlay kapan saja.
- Di Windows, kamu juga bisa langsung klik 2x file `start-desktop-widget.bat`.

---

## 📱 Roadmap

- [x] Web App & PWA
- [x] Desktop Floating Overlay (Electron)
- [x] Server-side caching untuk data traffic, CCTV, dan RSS
- [ ] **Soon: Mobile Widget** — Versi widget beranda & *floating overlay* native untuk Android (fondasi awal Kotlin mulai disiapkan di folder `android-widget/`).

---

## 📄 Lisensi

[MIT](LICENSE) — Dibuat untuk kebutuhan informasi harian wilayah Pontianak & Kubu Raya.
