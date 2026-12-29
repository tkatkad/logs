# Panduan Environment Variables (`doku.key.md`) — logs.my.id

Dokumen ini berisi panduan lengkap cara mendapatkan, memformat, dan mengisi **13 environment variable** untuk aplikasi **logs.my.id**.

## 1. Ringkasan Keamanan & Cara Pengisian

> **Penting — Hanya Placeholder, Bukan Secret Asli**
> File ini **tidak berisi secret asli** dan hanya memuat panduan serta contoh nilai *dummy/placeholder*. Jangan pernah menuliskan API key, token, salt, atau password produksi ke dalam file repositori yang di-commit ke Git.

### Cara Mengisi di Berbagai Lingkungan

1. **Form `"Enter your environment variable to continue"`**
   - Masukkan nama variabel persis seperti tertera di tabel pada kolom **`Name`** (huruf kapital semua, tanpa spasi).
   - Tempel nilai asli pada kolom **`Value`** (tanpa tanda kutip tambahan dan tanpa spasi di awal/akhir).
   - Simpan melalui tombol pada kolom **`Actions`**, lalu mulai ulang/jalankan ulang preview bila diminta.
2. **Pengembangan Lokal (`.env`)**
   - Salin `.env.example` menjadi `.env` di root repositori (jangan rename `.env.example` dan pastikan `.env` tercatat di `.gitignore`).
   - Isi nilai rahasia hanya di `.env` lokal Anda.
3. **Express `server.ts` (Node.js / Server Self-Hosted)**
   - Pastikan variabel environment diekspor pada sistem/panel hosting (mis. systemd, Docker `--env-file .env`, Railway, Fly.io, atau Render).
   - `server.ts` membaca konfigurasi dari `process.env.*` saat server dijalankan.
4. **Cloudflare Worker / Pages (`wrangler`)**
   - Untuk nilai **rahasia**, unggah satu per satu sebagai encrypted secret (jangan ditaruh di `wrangler.toml`):
     ```bash
     wrangler secret put ADMIN_SECRET
     wrangler secret put GOOGLE_CLIENT_SECRET
     wrangler secret put NETWORK_SALT
     wrangler secret put RESEND_API_KEY
     wrangler secret put SESSION_SECRET
     wrangler secret put TELEGRAM_BOT_TOKEN
     wrangler secret put TURNSTILE_SECRET_KEY
     ```
   - Untuk nilai **non-rahasia / publik** (seperti `GOOGLE_CLIENT_ID`, `TURNSTILE_SITE_KEY`, `ADMIN_EMAILS`, `RESEND_FROM_EMAIL`, `TELEGRAM_CHAT_ID`, `DEMO_LOGIN_ENABLED`), Anda dapat mengisinya melalui Cloudflare Dashboard (**Workers & Pages → Settings → Variables and Secrets**) atau di bagian `[vars]` pada `wrangler.toml` (khusus nilai yang aman diketahui publik).

---

## 2. Tabel Ringkas (13 Environment Variable)

| Name | Tipe / Format | Wajib / Opsional | Sumber / Cara Dapat |
| --- | --- | --- | --- |
| `ADMIN_EMAILS` | String email dipisah koma (huruf kecil) | Opsional *(disarankan)* | Tentukan sendiri (email akun admin terverifikasi) |
| `ADMIN_SECRET` | String acak min. 32 byte hex/base64 (64 char hex) | Opsional *(disarankan)* | Generate lokal (`openssl rand -hex 32`) |
| `GOOGLE_CLIENT_ID` | String OAuth Client ID (`*.apps.googleusercontent.com`) | Wajib *(untuk login Google)* | Google Cloud Console → APIs & Services → Credentials |
| `GOOGLE_CLIENT_SECRET` | String OAuth Client Secret (`GOCSPX-...`) | Opsional *(wajib untuk alur server-side OAuth code)* | Google Cloud Console → APIs & Services → Credentials |
| `NETWORK_SALT` | String acak min. 32 byte hex (64 char hex) | Wajib di produksi *(anti-spam/privasi IP)* | Generate lokal (`openssl rand -hex 32`) |
| `RESEND_API_KEY` | String API key (`re_...`) | Opsional *(untuk email transaksional)* | Resend Dashboard → API Keys |
| `RESEND_FROM_EMAIL` | String alamat email terverifikasi | Opsional *(pasangan `RESEND_API_KEY`)* | Resend Dashboard → Domains (domain terverifikasi) |
| `SESSION_SECRET` | String acak min. 32 byte hex/base64 (64 char hex) | Opsional *(disarankan / siap pakai)* | Generate lokal (`openssl rand -hex 32`) |
| `TELEGRAM_BOT_TOKEN` | String token bot (`123456:ABC-...`) | Opsional *(alert auto-hide `/gariswaktu`)* | Telegram `@BotFather` (`/newbot`) |
| `TELEGRAM_CHAT_ID` | String angka / ID grup (mis. `123456789` atau `-100...`) | Opsional *(pasangan `TELEGRAM_BOT_TOKEN`)* | Telegram Bot API `getUpdates` atau bot helper |
| `TURNSTILE_SITE_KEY` | String public site key (`0x4AAA...`) | Wajib di produksi *(sisi klien)* | Cloudflare Dashboard → Turnstile → Add widget |
| `TURNSTILE_SECRET_KEY` | String secret key (`0x4AAA...`) | Wajib di produksi *(sisi server/Worker)* | Cloudflare Dashboard → Turnstile → Add widget |
| `DEMO_LOGIN_ENABLED` | Boolean string (`true` / `false`) | Opsional *(wajib `false` di produksi)* | Konfigurasi manual |

> **Catatan keselarasan kode saat ini:** `server.ts` dan `server/logsWorker.ts` langsung membaca `ADMIN_EMAILS`, `ADMIN_SECRET`, `GOOGLE_CLIENT_ID`, `NETWORK_SALT`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, dan (khusus `server.ts`) `DEMO_LOGIN_ENABLED`. Variabel `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, dan `SESSION_SECRET` tetap terdokumentasi di sini agar siap saat alur OAuth kode otorisasi, email transaksional, atau penandatanganan sesi lanjutan diaktifkan.

---

## 3. Generator Secret Kuat (Lokal)

Gunakan nilai **yang berbeda** untuk setiap secret (`ADMIN_SECRET`, `NETWORK_SALT`, dan `SESSION_SECRET`).

### Linux / macOS / Git Bash (OpenSSL)
```bash
openssl rand -hex 32
```

### Node.js
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### PowerShell (Windows 10/11)
```powershell
-join ((1..64) | ForEach-Object { '{0:x}' -f (Get-Random -Maximum 16) })
```

---

## 4. Panduan Langkah demi Langkah per Variabel

### 1) `ADMIN_EMAILS`
- **Fungsi:** Daftar email founder/global admin yang memperoleh hak `founder_admin` untuk memoderasi komentar `/gariswaktu` lintas semua cakupan (`public`, `friends`, dan seluruh `tenant`).
- **Format:** Dipisahkan koma, huruf kecil semua, tanpa spasi berlebih.
- **Contoh placeholder:** `founder@contoh.id,ops@contoh.id`
- **Langkah:**
  1. Tentukan akun email Google yang benar-benar Anda kuasai dan sudah aktifkan 2FA.
  2. Tulis semua dalam huruf kecil, pisahkan dengan koma jika lebih dari satu.
  3. Kosongkan jika Anda tidak ingin memberikan akses `founder_admin` berbasis email.

### 2) `ADMIN_SECRET`
- **Fungsi:** Token rahasia cadangan untuk mengakses endpoint moderasi `founder_admin` melalui header `Authorization: Bearer <ADMIN_SECRET>`.
- **Format:** String acak kuat minimal 32 byte (64 karakter hex atau base64).
- **Contoh placeholder:** `ganti_dengan_64_karakter_hex_acak_dari_openssl_rand_hex_32`
- **Langkah:**
  1. Jalankan `openssl rand -hex 32` di terminal lokal.
  2. Simpan hasilnya hanya di secret manager/env (jangan dibagikan di chat atau repositori).
  3. Gunakan nilai yang berbeda dari `SESSION_SECRET` dan `NETWORK_SALT`.

### 3) `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET`
- **Fungsi:** Autentikasi akun pengguna menggunakan Google OAuth 2.0 / Google Identity Services. `GOOGLE_CLIENT_ID` digunakan oleh tombol login klien dan verifikasi token ID di server; `GOOGLE_CLIENT_SECRET` dipakai jika Anda mengaktifkan pertukaran *authorization code* di sisi server.
- **Contoh placeholder:**
  - `GOOGLE_CLIENT_ID`: `123456789012-contohclientid.apps.googleusercontent.com`
  - `GOOGLE_CLIENT_SECRET`: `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it`
- **Langkah:**
  1. Buka **Google Cloud Console** → pilih atau buat project untuk `logs.my.id`.
  2. Masuk ke **APIs & Services → OAuth consent screen**, lengkapi nama aplikasi, email dukungan, dan domain yang diizinkan.
  3. Masuk ke **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
  4. Pilih tipe aplikasi **Web application**.
  5. Pada **Authorized JavaScript origins**, tambahkan:
     - `https://logs.my.id` (produksi)
     - URL preview/staging Anda (mis. `https://contoh-preview.run.app`)
     - `http://localhost:3000` (jika menguji lokal)
  6. Pada **Authorized redirect URIs**, tambahkan callback URL domain produksi dan preview sesuai rute OAuth yang Anda gunakan (mis. `https://logs.my.id/api/auth/google/callback` serta URL preview serupa jika memakai server-side code flow).
  7. Klik **Create**, lalu salin **Client ID** ke `GOOGLE_CLIENT_ID` dan **Client Secret** ke `GOOGLE_CLIENT_SECRET` (khusus server/Worker, jangan pernah diekspos ke bundle browser).

### 4) `NETWORK_SALT`
- **Fungsi:** *Salt* rahasia untuk menghitung HMAC-SHA256 atas prefix IP (`/24` IPv4, `/64` IPv6) guna kebutuhan *rate limit* dan deduplikasi laporan tanpa menyimpan alamat IP mentah pengguna.
- **Format:** String acak kuat minimal 32 byte hex (64 karakter hex).
- **Contoh placeholder:** `ganti_dengan_64_karakter_hex_acak_terpisah_untuk_network_salt`
- **Langkah:**
  1. Jalankan `openssl rand -hex 32` di terminal lokal.
  2. Masukkan ke `.env` / secret manager server & Cloudflare Worker.
  3. **Peringatan:** Jangan mengganti `NETWORK_SALT` sembarangan setelah aplikasi berjalan, karena hash jaringan/reporter lama tidak akan cocok dengan hash baru (menyebabkan reset hitungan deduplikasi/anti-abuse).

### 5) `RESEND_API_KEY` & `RESEND_FROM_EMAIL`
- **Fungsi:** Pengiriman email transaksional (notifikasi, undangan, atau pembaruan moderasi).
- **Contoh placeholder:**
  - `RESEND_API_KEY`: `re_contohApiKeyPlaceholder_1234567890`
  - `RESEND_FROM_EMAIL`: `noreply@logs.my.id`
- **Langkah:**
  1. Daftar atau masuk ke **Resend Dashboard**.
  2. Buka menu **Domains → Add Domain**, masukkan domain Anda (mis. `logs.my.id`), lalu tambahkan DNS record SPF/DKIM/DMARC yang diminta di registrar/Cloudflare hingga status menjadi **Verified**.
  3. Gunakan alamat pada domain terverifikasi tersebut untuk `RESEND_FROM_EMAIL` (mis. `noreply@logs.my.id`).
  4. Buka menu **API Keys → Create API Key**, pilih permission pengiriman email (*Sending access*) dan batasi ke domain terkait jika tersedia.
  5. Salin API key **saat pertama kali ditampilkan** ke `RESEND_API_KEY`.

### 6) `SESSION_SECRET`
- **Fungsi:** Kunci rahasia untuk penandatanganan sesi/cookie ketika mekanisme session signing diaktifkan.
- **Format:** String acak kuat minimal 32 byte hex/base64.
- **Contoh placeholder:** `ganti_dengan_64_karakter_hex_acak_terpisah_untuk_session_secret`
- **Langkah:**
  1. Jalankan `openssl rand -hex 32` secara terpisah dari `ADMIN_SECRET` dan `NETWORK_SALT`.
  2. Simpan hanya di sisi server/Worker.
  3. Bila melakukan rotasi di lingkungan yang menandatangani cookie dengan secret ini, lakukan secara bertahap (atau jadwalkan saat traffic rendah karena mengganti secret langsung akan membatalkan sesi pengguna aktif).

### 7) `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID`
- **Fungsi:** Mengirim peringatan otomatis ke Telegram saat kartu di `/gariswaktu` disembunyikan otomatis karena mencapai batas laporan.
- **Contoh placeholder:**
  - `TELEGRAM_BOT_TOKEN`: `1234567890:AAContohTokenBotPlaceholderJanganDipakai`
  - `TELEGRAM_CHAT_ID`: `-1001234567890` (untuk grup/supergrup) atau `123456789` (chat pribadi)
- **Langkah mendapatkan `TELEGRAM_BOT_TOKEN`:**
  1. Buka Telegram, cari akun resmi **`@BotFather`**.
  2. Kirim perintah `/newbot`, ikuti instruksi nama tampilan dan username bot (harus berakhiran `bot`).
  3. Salin token HTTP API yang diberikan ke `TELEGRAM_BOT_TOKEN`.
- **Langkah mendapatkan `TELEGRAM_CHAT_ID`:**
  1. Kirim minimal satu pesan ke bot Anda (atau masukkan bot ke grup notifikasi lalu kirim pesan di grup tersebut).
  2. Jalankan perintah berikut di terminal (ganti `<TELEGRAM_BOT_TOKEN>` dengan token asli Anda):
     ```bash
     curl -s "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/getUpdates"
     ```
  3. Cari field `"chat":{"id":...}` pada output JSON. Untuk chat pribadi biasanya angka positif; untuk grup/supergrup biasanya diawali `-100`.
  4. Alternatif cepat: gunakan bot helper seperti `@userinfobot` untuk mengetahui ID akun pribadi Anda.

### 8) `TURNSTILE_SITE_KEY` & `TURNSTILE_SECRET_KEY`
- **Fungsi:** Proteksi anti-bot/anti-spam Cloudflare Turnstile. `TURNSTILE_SITE_KEY` tampil di frontend (aman untuk publik), sedangkan `TURNSTILE_SECRET_KEY` **hanya** digunakan di server/Worker untuk memverifikasi token.
- **Contoh placeholder:**
  - `TURNSTILE_SITE_KEY`: `0x4AAAAAAAcontohSiteKeyPlaceholder`
  - `TURNSTILE_SECRET_KEY`: `0x4AAAAAAAcontohSecretKeyPlaceholder`
- **Langkah:**
  1. Buka **Cloudflare Dashboard → Turnstile → Add widget**.
  2. Beri nama widget (mis. `logs-my-id`).
  3. Tambahkan hostname produksi (`logs.my.id`) dan hostname staging/preview jika perlu.
  4. Pilih mode widget (disarankan **Managed** atau **Interaction Only**).
  5. Klik **Create**, lalu salin **Site Key** ke `TURNSTILE_SITE_KEY` dan **Secret Key** ke `TURNSTILE_SECRET_KEY`.
  6. Untuk pengujian lokal tanpa hostname produksi, Cloudflare menyediakan *dummy test key* resmi di dokumentasi Turnstile (jangan gunakan test key di produksi).

### 9) `DEMO_LOGIN_ENABLED`
- **Fungsi:** Mengaktifkan atau menonaktifkan tombol masuk akun demo pada server Express (`server.ts`).
- **Format:** `true` atau `false`.
- **Contoh nilai:**
  - Produksi: `false` *(sangat disarankan)*
  - Lokal / preview uji coba terbatas: `true`
- **Catatan:** Pada `server.ts`, jika variabel ini tidak disetel, nilai default saat ini adalah `true`. Karena itu, pastikan selalu menyetel `DEMO_LOGIN_ENABLED=false` secara eksplisit sebelum rilis publik.

---

## 5. Smoke Check & Rotasi

### Checklist Verifikasi Setelah Mengisi
1. **Pengecekan otomatis (CLI):**
   - Jalankan `npm run check:env` untuk melihat status 6 tahapan interaksi & 13 key (hanya status, tanpa nilai secret).
   - Sebelum deploy produksi, jalankan `npm run check:env -- --prod` (akan keluar dengan *exit code* non-nol jika ada key wajib produksi yang belum valid atau `DEMO_LOGIN_ENABLED` masih aktif).
2. **Pengecekan otomatis (Web & API):**
   - Buka halaman **`/setupLogsMyId`** untuk melihat status kesiapan per tahapan (`Siap` / `Perlu dilengkapi` / `Terblokir`) dan tombol **Periksa Ulang**.
   - `GET /api/readiness` mengembalikan ringkasan status per tahap (aman tanpa membocorkan nilai atau detail secret).
   - `GET /api/admin/readiness` (khusus `founder_admin` via login `ADMIN_EMAILS` atau `Authorization: Bearer <ADMIN_SECRET>`) memeriksa ke-13 key satu per satu termasuk deteksi nilai *placeholder*, pasangan kunci yang tidak lengkap (Turnstile/Telegram/Resend), serta deteksi secret yang sama/terpakai ulang.
3. **Format bersih:** Pastikan tidak ada spasi di awal/akhir, tanda kutip berlebih, atau baris baru tersembunyi (khususnya pada `ADMIN_EMAILS`, token Telegram, dan API key).
4. **Saklar demo produksi:** Cek `DEMO_LOGIN_ENABLED=false` di environment produksi.
5. **Health & public config:** Panggil `GET /api/public-config` dan pastikan `googleClientId`, `turnstileSiteKey`, `antiSpam.turnstile`, serta `readiness` bernilai sesuai harapan — pastikan tidak ada secret yang ikut tampil di respons tersebut.
6. **Google OAuth & Turnstile:** Uji alur login Google di domain produksi/preview dan pastikan widget Turnstile lolos verifikasi saat mengirim form.
7. **Wewenang `founder_admin`:** Uji endpoint `GET /api/admin/gariswaktu/comments?status=pending` menggunakan akun yang tercantum di `ADMIN_EMAILS` atau header `Authorization: Bearer <ADMIN_SECRET>` dan pastikan akun non-admin tetap ditolak (`403`).
8. **Notifikasi Telegram (opsional):** Pastikan tidak ada error pengiriman saat uji alert, dan token belum pernah dipublikasikan.

### Kebijakan Rotasi Singkat
- **`ADMIN_SECRET`, `RESEND_API_KEY`, `TELEGRAM_BOT_TOKEN`, `GOOGLE_CLIENT_SECRET`, `TURNSTILE_SECRET_KEY`:** Segera buat ulang/rotasi di dashboard masing-masing bila pernah terekspos, perbarui di secret manager/Cloudflare (`wrangler secret put ...`), lalu cabut kunci lama.
- **`SESSION_SECRET`:** Rotasi berkala (mis. setiap 6–12 bulan) atau saat insiden keamanan; informasikan bahwa pengguna perlu login ulang jika sesi lama tidak lagi valid.
- **`NETWORK_SALT`:** Pertahankan agar stabil demi konsistensi hash anti-abuse/deduplikasi; hanya rotasi bila diduga bocor atau sesuai jadwal retensi privasi tahunan.