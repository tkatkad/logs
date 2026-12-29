# Panduan Instalasi Lengkap (`doku.install.md`) — logs.my.id

Dokumen ini menjelaskan langkah pemasangan **logs.my.id** dari nol (kode sumber di **GitHub repository**, domain & DNS di **Cloudflare**, database di **Cloudflare D1**, dan runtime di **Cloudflare Workers + Static Assets**).

---

## Ringkasan Arsitektur Produksi (Cloudflare)

```text
Browser / Pengguna
   │  HTTPS (Cloudflare DNS + SSL Otomatis)
   ▼
Cloudflare Workers (logs-my-id / worker.js)
   ├── Static Assets (./dist hasil `npm run build` — React SPA + /images/*)
   ├── API Routes (/api/*, /robots.txt, /sitemap.xml)
   └── Binding `DB` ──► Cloudflare D1 (`logsmyid-db`, SQLite edge database)
```

> **Catatan Runtime:**
> - Repositori ini memiliki dua mode runtime:
>   1. **Cloudflare Worker (`worker.js` + `dist/` + Cloudflare D1):** Untuk hosting produksi *serverless* penuh di Cloudflare.
>   2. **Node.js / Express (`server.ts`):** Untuk pengembangan lokal (`npm run dev`) atau self-hosted VPS/Docker.
> - Fitur inti di **Cloudflare Worker** mencakup catatan kalender 31 hari, Money Insights Mini, login Google + Turnstile, `/grup`, `/gariswaktu` dengan moderasi komentar dua lapis, ekspor JSON/CSV, serta `/setupLogsMyId` (`readiness`, `noindex/nofollow`). Fitur manajemen global `/admin` dengan wajib TOTP 2FA saat ini tersedia lengkap di runtime `server.ts` (dan tabelnya sudah disiapkan di `schema.sql` v6 untuk sinkronisasi).

---

## Prasyarat

Siapkan terlebih dahulu:
1. **Repositori GitHub** berisi source code aplikasi ini.
2. **Akun Cloudflare** dengan **domain aktif** yang DNS-nya dikelola oleh Cloudflare (*nameserver* sudah mengarah ke Cloudflare).
3. **Node.js v20+** dan **npm** (untuk build frontend dan menjalankan Wrangler CLI).
4. **Akun Google Cloud Console** (untuk membuat `GOOGLE_CLIENT_ID` login Google).
5. *(Opsional)* Bot Telegram (`@BotFather`) untuk alert auto-hide `/gariswaktu` dan akun **Resend** untuk email transaksional.

---

## Langkah 1 — Clone Repo & Build Lokal

Clone repositori dari GitHub ke komputer lokal Anda lalu install dependensi:

```bash
git clone https://github.com/<username-github>/<nama-repo>.git
cd <nama-repo>
npm ci
```

Uji build frontend (`dist/`) untuk memastikan aset statis (React bundle, CSS, dan `/public/images/*`) terkompilasi tanpa error:

```bash
npm run build
```

Hasil build akan tersimpan di folder `dist/`.

---

## Langkah 2 — Siapkan Domain & DNS di Cloudflare

1. Masuk ke **Cloudflare Dashboard** → pilih akun Anda.
2. Jika domain belum ada di Cloudflare:
   - Klik **Add a site / Onboard a domain**, masukkan domain Anda (mis. `logs.my.id`), pilih paket **Free**.
   - Pindahkan *nameserver* di registrar domain ke *nameserver* Cloudflare yang ditampilkan, lalu tunggu status menjadi **Active**.
3. Pastikan pengaturan **SSL/TLS → Overview** berada pada mode **Full** atau **Full (strict)**.
4. **Catatan DNS Record untuk Custom Domain Worker:**
   - Saat menggunakan konfigurasi `custom_domain = true` di `wrangler.toml`, Cloudflare akan otomatis membuat record DNS khusus Worker untuk hostname tersebut saat `wrangler deploy` dijalankan.
   - Pastikan **tidak ada** record `A`, `AAAA`, atau `CNAME` lama yang bentrok untuk hostname root/subdomain yang akan dipakai Worker (hapus record placeholder lama jika sebelumnya mengarah ke IP parkir).

---

## Langkah 3 — Buat & Inisialisasi Database Cloudflare D1

Login ke Wrangler CLI melalui browser:

```bash
npx wrangler login
```

Buat database D1 baru (misalnya bernama `logsmyid-db`):

```bash
npx wrangler d1 create logsmyid-db
```

Terminal akan menampilkan output berisi `database_id` baru Anda, contoh:

```toml
[[d1_databases]]
binding = "DB"
database_name = "logsmyid-db"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

Salin **`database_id`** tersebut (jangan gunakan ID contoh lama di repo jika itu milik akun lain).

### Jalankan Skema Awal (`schema.sql`) ke D1 Remote

Saat database D1 baru dibuat (`logsmyid-db`) dan dikaitkan ke Worker, membuka halaman website `https://logs.my.id` untuk pertama kalinya **otomatis mem-bootstrap** seluruh 16 tabel & index melalui `ensureSchema(env)` (dan hanya perlu cek cepat 1 query pada request berikutnya).

Jika Anda juga ingin melakukan bootstrap atau migrasi lebih dulu lewat terminal/CI sebelum traffic masuk, jalankan:

```bash
# Cek rencana eksekusi tanpa mengubah database (dry-run)
npm run db:bootstrap -- --dry-run

# Bootstrap & migrasi D1 remote (otomatis memakai Cloudflare API jika CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID diset, atau Wrangler CLI)
npm run db:bootstrap

# Opsional: buat database otomatis jika belum ada dan perbarui wrangler.toml
npm run db:bootstrap -- --create --update-wrangler

# Bootstrap D1 lokal untuk pengujian Wrangler dev
npm run db:bootstrap:local
```

Jika ingin menjalankan manual langsung lewat Wrangler CLI:

```bash
npx wrangler d1 execute logsmyid-db --remote --file=./schema.sql
npx wrangler d1 execute logsmyid-db --remote --command="SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;"
npx wrangler d1 execute logsmyid-db --remote --command="SELECT * FROM settings;"
```

---

## Langkah 4 — Generate `worker.js` & Sesuaikan `wrangler.toml`

Source code Cloudflare Worker tersimpan terpusat di `server/logsWorker.ts` (`getLogsWorkerSource()`). Untuk mengekspor file `worker.js` siap-deploy ke root proyek, jalankan:

```bash
npx tsx -e "import fs from 'node:fs'; import { getLogsWorkerSource } from './server/logsWorker.ts'; fs.writeFileSync('worker.js', getLogsWorkerSource(), 'utf8'); console.log('worker.js generated:', fs.statSync('worker.js').size, 'bytes');"
```

*(Alternatif: saat menjalankan `npm run dev`, Anda juga bisa mengunduh `worker.js` dari menu `/setupLogsMyId` atau endpoint `GET /api/deploy-bundle`.)*

### Sesuaikan `wrangler.toml`

Perbarui `wrangler.toml` di root repositori agar menyertakan:
- `database_id` D1 milik akun Cloudflare Anda sendiri
- `[assets]` menunjuk ke `./dist` supaya satu Worker melayani sekaligus API (`/api/*`), auto-bootstrap D1 saat halaman website pertama kali diakses, injeksi SEO HTML, dan seluruh halaman React SPA + gambar (`/images/*`)
- Domain Anda pada `routes` dan `APP_ORIGIN`

Contoh `wrangler.toml` lengkap:

```toml
name = "logs-my-id"
main = "worker.js"
compatibility_date = "2026-12-01"
compatibility_flags = ["nodejs_compat"]

routes = [
  { pattern = "logs.my.id", custom_domain = true }
]

[assets]
directory = "./dist"
binding = "ASSETS"
not_found_handling = "single-page-application"
run_worker_first = [
  "/",
  "/api/*",
  "/robots.txt",
  "/sitemap.xml",
  "/@*",
  "/gariswaktu*",
  "/grup*",
  "/panduan",
  "/faq",
  "/tentang",
  "/kontak",
  "/privasi",
  "/ketentuan",
  "/disclaimer",
  "/setupLogsMyId",
  "/admin*"
]

[[d1_databases]]
binding = "DB"
database_name = "logsmyid-db"
database_id = "<GANTI_DENGAN_DATABASE_ID_MILIK_ANDA>"

[vars]
APP_ORIGIN = "https://logs.my.id"
DEMO_LOGIN_ENABLED = "false"
```

> **Penting:** Jika Anda memakai domain lain (bukan `logs.my.id`), ganti `logs.my.id` di `routes` dan `APP_ORIGIN` dengan domain Anda sendiri. Jangan menaruh secret (`ADMIN_SECRET`, `NETWORK_SALT`, dll.) di file `wrangler.toml` jika repo GitHub bersifat publik.

---

## Langkah 5 — Buat & Pasang Secret / Keys

Sebelum deploy, siapkan key eksternal dan secret acak (panduan detail setiap key tersedia di [`doku.key.md`](./doku.key.md)).

### 1. Google OAuth (`GOOGLE_CLIENT_ID`)
1. Buka **Google Cloud Console → APIs & Services → OAuth consent screen** (isi nama aplikasi & email support).
2. Buka **Credentials → Create Credentials → OAuth client ID** tipe **Web application**.
3. Pada **Authorized JavaScript origins**, tambahkan:
   - `https://logs.my.id` *(ganti dengan domain produksi Anda)*
   - `http://localhost:3000` *(jika ingin tes lokal)*
4. Salin **Client ID** (akhiran `.apps.googleusercontent.com`).

### 2. Cloudflare Turnstile (`TURNSTILE_SITE_KEY` & `TURNSTILE_SECRET_KEY`)
1. Buka **Cloudflare Dashboard → Turnstile → Add widget**.
2. Masukkan hostname domain Anda (mis. `logs.my.id`), pilih mode **Managed**.
3. Salin **Site Key** dan **Secret Key**.

### 3. Generate Secret Acak Lokal (3 nilai BERBEDA)
Jalankan 3 kali di terminal dan simpan sementara di password manager:

```bash
openssl rand -hex 32   # untuk NETWORK_SALT
openssl rand -hex 32   # untuk ADMIN_SECRET
openssl rand -hex 32   # untuk SESSION_SECRET
```

### 4. Unggah Secret ke Cloudflare Worker via `wrangler secret put`

Jalankan perintah berikut satu per satu lalu tempel nilainya saat diminta:

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put TURNSTILE_SITE_KEY
npx wrangler secret put TURNSTILE_SECRET_KEY
npx wrangler secret put NETWORK_SALT
npx wrangler secret put ADMIN_EMAILS
npx wrangler secret put ADMIN_SECRET
npx wrangler secret put SESSION_SECRET
```

*(Opsional jika dipakai:)*

```bash
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_CHAT_ID
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put RESEND_FROM_EMAIL
```

> **Catatan `ADMIN_EMAILS`:** Masukkan alamat email Google founder dalam huruf kecil semua dipisah koma tanpa spasi, contoh: `founder@domainanda.id`.

---

## Langkah 6 — Deploy ke Cloudflare

### Opsi A — Deploy Manual dari Terminal Lokal

Setiap kali ingin merilis versi terbaru dari repo:

```bash
npm run build
npx tsx -e "import fs from 'node:fs'; import { getLogsWorkerSource } from './server/logsWorker.ts'; fs.writeFileSync('worker.js', getLogsWorkerSource(), 'utf8');"
npx wrangler deploy
```

Wrangler akan:
1. Mengunggah aset statis di `./dist` ke Cloudflare Workers Assets.
2. Mengunggah `worker.js` dan mengaitkan binding `DB` (`logsmyid-db`) serta seluruh secrets.
3. Mengaktifkan custom domain + sertifikat SSL di `https://<domain-anda>`.

---

### Opsi B — Deploy Otomatis dari GitHub Repo (GitHub Actions)

Jika Anda ingin setiap `git push` ke branch `main` otomatis me-build, migrasi D1, dan deploy ke Cloudflare:

1. Buat API Token di **Cloudflare Dashboard → My Profile → API Tokens → Create Token** menggunakan template **Edit Cloudflare Workers** + tambahkan izin **D1:Edit** untuk akun Anda.
2. Catat **Account ID** Cloudflare Anda (terlihat di URL/sidebar Dashboard Cloudflare).
3. Di **GitHub Repo → Settings → Secrets and variables → Actions**, tambahkan:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
4. Buat file `.github/workflows/deploy.yml` di repo Anda:

```yaml
name: Deploy logs.my.id to Cloudflare

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Build frontend SPA
        run: npm run build

      - name: Generate worker.js bundle
        run: npx tsx -e "import fs from 'node:fs'; import { getLogsWorkerSource } from './server/logsWorker.ts'; fs.writeFileSync('worker.js', getLogsWorkerSource(), 'utf8');"

      - name: Apply D1 schema
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
        run: npx wrangler d1 execute logsmyid-db --remote --file=./schema.sql

      - name: Deploy Cloudflare Worker + Assets
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
        run: npx wrangler deploy
```

> **Alternatif tanpa file workflow:** Anda juga dapat memakai **Cloudflare Dashboard → Workers & Pages → Create → Import a repository** lalu menghubungkan repo GitHub Anda dengan build command `npm run build && npx tsx -e "import fs from 'node:fs'; import { getLogsWorkerSource } from './server/logsWorker.ts'; fs.writeFileSync('worker.js', getLogsWorkerSource(), 'utf8');"` dan deploy command `npx wrangler deploy`.

---

## Langkah 7 — Pengembangan Lokal (Opsional)

Jika ingin menjalankan dan menguji di komputer lokal sebelum push ke GitHub:

```bash
cp .env.example .env
# Isi .env (lihat doku.key.md; untuk lokal Anda boleh set DEMO_LOGIN_ENABLED=true)
npm run check:env
npm run dev
```

Buka `http://localhost:3000`. Sebelum push atau rilis produksi, uji kesiapan env produksi:

```bash
npm run check:env -- --prod
```

---

## Langkah 8 — Verifikasi Pasca-Install (Smoke Test)

Setelah `wrangler deploy` selesai, periksa endpoint & fitur berikut pada domain Anda (ganti `logs.my.id` bila memakai domain lain):

1. **Cek API & Public Config:**
   ```bash
   curl -s https://logs.my.id/api/public-config
   ```
   Pastikan muncul JSON valid dengan `googleClientId`, `turnstileSiteKey`, dan status `antiSpam.turnstile: true`, tanpa ada nilai secret yang bocor.
2. **Cek Kesiapan Environment:**
   ```bash
   curl -s https://logs.my.id/api/readiness
   ```
   Atau buka `https://logs.my.id/setupLogsMyId` di browser untuk melihat status setiap tahapan (`Siap` / `Perlu dilengkapi`).
3. **Cek Halaman Depan & Aset Gambar:**
   - Buka `https://logs.my.id/` → pastikan hero tampil normal dan gambar termuat tanpa error 404.
4. **Cek Login Google + Turnstile + D1 Write:**
   - Klik **Mulai dengan Google** → login → buat 1 catatan privat pada tanggal hari ini → refresh halaman dan pastikan catatan tetap tersimpan di Cloudflare D1.
5. **Cek `/grup` & `/gariswaktu`:**
   - Buat 1 grup uji coba di `/grup`, kirim catatan opt-in ke `/gariswaktu`, lalu cek tab `Publik`, `Teman`, `Grup`.

---

## Troubleshooting Umum

| Gejala | Penyebab Umum | Solusi |
| --- | --- | --- |
| `wrangler deploy` gagal soal DNS / route | Sudah ada record `A`/`CNAME` lama pada domain yang sama | Hapus record DNS lama yang bentrok di Cloudflare DNS, lalu jalankan ulang `npx wrangler deploy` dengan `custom_domain = true`. |
| Login Google muncul error `origin_mismatch` | Domain belum terdaftar di Google Cloud Console | Tambahkan URL persis (termasuk `https://` tanpa garis miring di akhir) pada **Authorized JavaScript origins** di Google OAuth Client. |
| Verifikasi Turnstile selalu gagal (`403`) | `TURNSTILE_SITE_KEY` / `SECRET_KEY` berbeda widget atau hostname belum masuk | Pastikan kedua key berasal dari widget Turnstile yang sama dan hostname domain Anda terdaftar di widget tersebut. |
| Error `no such table` di D1 | `database_id` di `wrangler.toml` salah atau `schema.sql` belum dijalankan | Pastikan `database_id` cocok dengan hasil `wrangler d1 list`, lalu jalankan `npx wrangler d1 execute logsmyid-db --remote --file=./schema.sql`. |
| Halaman `/grup` atau `/gariswaktu` 404 saat di-refresh | `[assets]` belum memakai `not_found_handling = "single-page-application"` | Pastikan blok `[assets]` di `wrangler.toml` lengkap seperti contoh pada Langkah 4 dan `dist/` sudah dibuild (`npm run build`). |
| Mengganti `NETWORK_SALT` setelah live | Hash rate-limit & deduplikasi laporan berubah | Jangan ganti `NETWORK_SALT` secara rutin di produksi kecuali terjadi kebocoran secret. |


ok