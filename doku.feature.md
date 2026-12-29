# Dokumentasi Fitur & Pihak Terlibat (`doku.feature.md`) — logs.my.id

Dokumen ini mendokumentasikan seluruh fitur pada **logs.my.id**, pihak-pihak (aktor/peran) yang terlibat beserta pembagian tanggung jawab (**RACI**), matriks batas kewenangan & isolasi data, serta status implementasi secara jujur berdasarkan file aktual di repositori.

> **Referensi Terkait:**
> - Panduan 13 environment variable & cara pengisian: [`doku.key.md`](./doku.key.md)
> - Daftar tugas prioritas & gate kesiapan: [`doku.todos.md`](./doku.todos.md)
> - Skema database D1: [`schema.sql`](./schema.sql)
> - Konfigurasi Cloudflare Worker: [`wrangler.toml`](./wrangler.toml)

---

## 1. Ringkasan Produk & Arsitektur Singkat

**logs.my.id** adalah aplikasi catatan harian berbasis **kalender 31 hari + timeline `jam:menit`** yang menggabungkan log aktivitas hidup dan arus uang dalam satu tampilan ringan (*Life + Money Timeline*), dengan privasi *default* ketat, berbagi selektif, fondasi multi-tenant (`company` / `group` / `team`), dan *timeline* anonim `/gariswaktu`.

| Lapisan | File / Komponen Utama | Peran Arsitektur |
| --- | --- | --- |
| **Frontend (SPA)** | React + Vite + TypeScript + Tailwind CSS (`src/App.tsx`, `src/components/*`, `src/utils/*`) | Antarmuka dwibahasa (`id` / `en`), routing klien (`/`, `/gariswaktu`, `/grup`, `/grup/:slug`, `/admin`, `/@:identifier`, `/setupLogsMyId` (`noindex/nofollow`), halaman trust; `/tenant` → `/grup` otomatis). |
| **Backend Preview / Node.js** | Express `server.ts` + *in-memory store* (`server/gariswaktuRules.ts`, `server/envReadiness.ts`, `server/totp.ts`) | Server pengembangan & preview lokal (port `3000`) dengan data contoh (`nadiademo`, `rekandemo`, grup `tim-produk`), mesin TOTP RFC 6238, dan paritas aturan bisnis dengan D1. |
| **Skema Database** | `schema.sql` (`schema_version = '6'`) | Mendefinisikan tabel inti (`users` termasuk `admin_role`, `staff_permissions`, `allowed_tenant_ids`, `suspended_*`, `entries` termasuk `reader_count`, `entry_reader_hits`, `sessions`, `rate_limits`, `settings`), Bagian A grup (`tenants`, `tenant_members`, `tenant_invites`), Bagian B timeline/moderasi (`user_friends`, `gariswaktu_cards`, `gariswaktu_reports`, `timeline_comments`, `moderation_audit_logs`), dan Bagian C admin (`admin_accounts`, `admin_sessions`, `admin_audit_logs`). |
| **Cloudflare Worker & D1** | `server/logsWorker.ts` (`2026.12.28-logs-v13`) & `wrangler.toml` | Backend produksi untuk `logs.my.id` yang terhubung ke D1 `logsmyid-db` (*binding* `DB`), dilengkapi `ensureSchema()` idempoten, bundel deploy di `/setupLogsMyId` (`noindex, nofollow, noarchive`), serta bootstrap seeder langsung `/api/seed-apply`. |
| **CLI Operasional** | `server/checkEnvCli.ts` (`npm run check:env`) | Pemeriksaan kesiapan 13 environment variable & 6 tahapan interaksi dari terminal sebelum rilis (`--prod`). |

> **Catatan berkas legacy di repositori:** Beberapa berkas lama sisa template awal (`CommentSeederPanel.tsx`, `DomainsPanel.tsx`, `FooterConfigPanel.tsx`, `ModerationPanel.tsx`, `PaginationBar.tsx`, `TelemetryPanel.tsx`, `WidgetPreview.tsx`, `XmlImporterPanel.tsx`, `src/utils/seedComments.ts`, `server/workerTemplate.ts`, `server/workerPages.ts`) **tidak** dirutekan atau dipakai oleh aplikasi aktif `logs.my.id`.

---

## 2. Pihak-Pihak / Peran yang Terlibat (RACI / Hak & Batas)

### 2.1 Deskripsi Hak & Batas per Peran

| Peran / Aktor | Identifikasi | Hak & Kewenangan Utama | Batasan Tegas |
| --- | --- | --- | --- |
| **Pengunjung Anonim / Publik** | Belum login | Mengakses beranda, halaman trust (`/tentang`, `/kontak`, `/privasi`, `/ketentuan`, `/disclaimer`), profil publik `/@username` (sesuai izin pemilik), membaca kartu `/gariswaktu?scope=public`, serta melapor kartu (deduplikasi hash jaringan). | Tidak dapat menulis catatan, membuka *scope* `friends`/`tenant` (`401`), mengirim komentar `/gariswaktu` (`401`), mengakses `/api/tenants` (`401`), atau melihat detail 13 key admin (`403`). |
| **Anggota Terautentikasi** | Google OAuth (GIS ID token) atau demo opsional (`DEMO_LOGIN_ENABLED=true`) | Mengelola catatan pribadi (CRUD, ekspor CSV/JSON), mengatur profil/kategori/alias/privasi/mata uang, membuat *tenant* (`TenantModal.tsx`), membaca `/gariswaktu` sesuai hak (`public`/`friends`/`tenant`), membagikan 1 hari secara *opt-in*, mengirim komentar wajib-login pada kartu yang berhak diakses, dan keluar dari tenant. | Tidak dapat membaca atau mengomentari entri *tenant* lain (`403`). Tidak dapat mengubah info tenant atau memoderasi komentar milik orang lain. Login demo wajib `false` di produksi. |
| **Pemilik Entry / Author** | `user_id` pemilik catatan / kartu `/gariswaktu` | Menentukan apakah 1 hari dibagikan ke `/gariswaktu` (lolos *whitelist* & filter), menghapus kartunya sendiri, serta mengelola **Komentar Masuk Milik Saya** (`GET /api/gariswaktu/my-inbox` & `publish`/`delete`, dicatat sebagai `entry_owner`). | Tidak dapat menerbitkan ulang (`publish`) komentar yang sudah `rejected`/`hidden` oleh admin (`403`). Akses inbox tenant langsung dicabut bila status keanggotaannya menjadi `removed`. |
| **Tenant Owner & Tenant Admin** | `tenant_members.role IN ('owner','admin')` & `status = 'active'` (`TenantInfoPage.tsx`, `TenantModal.tsx`) | Mengubah nama/deskripsi/`visibility_default` tenant, menambah/mengundang anggota (email, username, user ID, atau token undangan ter-hash), mengubah peran & melepas anggota (status `removed`), serta memoderasi komentar (`approve`/`reject`/`hide`) khusus di dalam `tenant_id` miliknya (`tenant_admin`). | `admin` tidak dapat mengubah/melepas `owner`. `owner` terakhir tidak dapat dilepas, diturunkan perannya, atau keluar (`leave`) tanpa transfer kepemilikan (`409`). Tidak dapat memoderasi `public`, `friends`, atau tenant lain (`403`). |
| **Admin Pegawai** | `users.admin_role = 'staff'` + passcode staf + **Wajib 2FA TOTP (RFC 6238)** di `/admin` | Moderasi komentar `/gariswaktu` pada grup tempat ia menjadi anggota aktif atau tercantum di `allowed_tenant_ids`, *suspend/unsuspend* user reguler (dengan alasan & konfirmasi 6 digit TOTP), serta melihat daftar user & grup terotorisasi (*read-only*). | **Tidak boleh** menghapus user atau grup secara permanen (`403`), tidak dapat memodifikasi/mensuspend Founder maupun sesama Admin Pegawai, dan tidak dapat mengakses grup di luar keanggotaan aktif / `allowed_tenant_ids` (`403`). Wajib mengaktifkan 2FA sebelum membuka `/admin`. |
| **Founder / Super Admin** | `ADMIN_EMAILS` / `ADMIN_SECRET` / *bootstrap passcode* + **Wajib 2FA TOTP (RFC 6238)** di `/admin` | Akses penuh global lintas seluruh user & grup: buat/edit/suspend/pulihkan/hapus permanen user, angkat & atur izin Admin Pegawai (serta reset 2FA pegawai), buat/edit/arsipkan/hapus permanen semua grup lintas *tenant*, moderasi global `/gariswaktu` (`public`/`friends`/semua grup), audit log global, dan cek 13 key (`/api/admin/readiness`). | Wajib mengaktifkan 2FA TOTP, melewati CSRF + alasan wajib + verifikasi TOTP 6 digit pada setiap aksi kritis, dan tidak dapat menghapus dirinya sendiri atau *owner* terakhir grup tanpa transfer/hapus grup terlebih dahulu. |
| **Sistem / Otomasi** | Middleware `server.ts`, `server/logsWorker.ts`, `server/totp.ts`, `gariswaktuRules.ts`, `envReadiness.ts` | Penegakan CSRF *same-origin*, enkripsi secret TOTP (`AES-256-GCM`), verifikasi TOTP anti-*replay*, hash SHA-256 *recovery codes*, *rate-limit* HMAC-SHA256 prefix IP, pencabutan sesi instan saat user disuspend, *auto-hide* 2 laporan, dan sinkronisasi skema D1 (`ensureSchema`). | Tidak menyimpan IP mentah, tidak mengekspos secret TOTP setelah setup, dan tidak mempublikasikan catatan pribadi tanpa *opt-in*. |

### 2.2 Matriks RACI Lintas Aktivitas Utama

*Keterangan: **R** = Responsible (pelaksana), **A** = Accountable (penanggung jawab akhir), **C** = Consulted / dilibatkan, **I** = Informed (diberi tahu / melihat hasil).*

| Aktivitas / Proses | Anonim | Anggota | Pemilik Entry | Tenant Owner/Admin | Founder Admin | Sistem / Otomasi |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| Mencatat & mencari log harian pribadi | — | **R/A** | **R/A** | — | — | **C** *(validasi & simpan)* |
| Menghitung *Money Insights Mini* | — | **I** | **I** | — | — | **R/A** |
| Mengatur privasi & alias `/@username` | **I** *(hasil publik)* | **R/A** | **R/A** | — | — | **C** *(filter visibilitas)* |
| Membuat tenant & mengelola anggota/peran | — | **R** *(buat tenant baru)* | — | **R/A** | **I** *(audit bila perlu)* | **C** *(guard owner terakhir & pencabutan akses)* |
| Membagikan hari ke `/gariswaktu` | **I** *(jika `public`)* | — | **R/A** | **I** *(jika `tenant`)* | **I** | **C** *(whitelist & filter teks)* |
| Mengirim komentar `/gariswaktu` | — *(401)* | **R** | **I** | **I** *(dalam tenant)* | **I** | **C/A** *(filter & paksa `pending`)* |
| Memoderasi komentar (*publish/delete* pemilik) | — | — | **R/A** | **I** | **I** | **C** *(blokir override admin & audit)* |
| Memoderasi komentar (*approve/reject/hide*) | — | — | **I** | **R/A** *(khusus tenant)* | **R/A** *(lintas cakupan)* | **C** *(catat `actor_scope`)* |
| *Auto-hide* 2 laporan & alert Telegram | **R** *(lapor)* | **R** *(lapor)* | **I** | **I** | **I** *(alert Telegram)* | **R/A** |
| Cek kesiapan 13 env key & deploy D1 | **I** *(status tahap)* | — | — | — | **R/A** *(detail key & deploy)* | **R** *(`/api/readiness`, CLI)* |

---

## 3. Katalog Fitur Utama

### A. Pencatatan Harian & Kalender 31 Hari
- **Modul:** `CalendarGrid.tsx`, `DayDetailPanel.tsx`, `CategoryPrefsEditor.tsx`, `SummaryStrip.tsx`, `ShareModal.tsx`, `src/utils/diaryHelpers.ts`.
- **Kemampuan:**
  - Kalender bulanan 31 hari dengan penanda kepadatan catatan dan *timeline* harian berformat `jam:menit` (`HH:mm`).
  - **18 kategori bawaan** (`makan`, `minum`, `belanja`, `uang_masuk`, `menstrual`, `pekerjaan`, `diary`, `olahraga`, `tidur`, `kesehatan`, `ibadah`, `mood`, `belajar`, `transport`, `tagihan`, `tabungan`, `hobi`, `keluarga`).
  - **Kategori kustom (*custom categories*):** hingga 30 kategori buatan pengguna dengan pilihan warna (12 warna) serta klasifikasi nominal (`expense` / pengeluaran, `income` / pemasukan, `none` / tanpa nominal).
  - Pengaturan mode kategori *default* (`last_used`, `most_used`, `fixed`), pemilihan **kode mata uang ISO 4217** (default `IDR`), serta ekspor cadangan **CSV** (aman dari *formula injection*) dan **JSON**.
- **Status:** `Aktif`

### B. Pencarian Lintas Bulan
- **Modul:** `SearchModal.tsx`, `src/utils/entrySearch.ts`.
- **Kemampuan:**
  - Pencarian lintas bulan berdasarkan teks bebas (mis. `"kopi"`), kategori (mis. `"Ibadah"`), nominal/rentang angka (mis. `"50.000"`), filter periode bulan, dan arah arus uang (pemasukan/pengeluaran/tanpa nominal).
- **Status:** `Aktif`

### C. Money Insights Mini
- **Modul:** `MoneyInsightsMini.tsx`, `src/utils/moneyInsights.ts`.
- **Kemampuan:**
  - Perbandingan otomatis **mingguan & bulanan** (persentase naik/turun pengeluaran dan pemasukan terhadap periode sebelumnya).
  - Identifikasi **hari paling boros** dan **kategori pengeluaran terbesar** beserta persentasenya.
  - Tombol **Bagikan** (`buildInsightShareText` + `ShareModal.tsx`) untuk menyalin atau membagikan ringkasan insight.
- **Status:** `Aktif`

### D. Profil, Alias & Privasi
- **Modul:** `SettingsModal.tsx`, `PublicProfileView.tsx`, `src/utils/diaryHelpers.ts`.
- **Kemampuan:**
  - Pengaturan profil publik di `/@:identifier` dengan dukungan alias selektif: `username`, alias email *opt-in* (`/@username_gmail.com`), dan **alias nomor HP *opt-in* kode negara tanpa `+`** (normalisasi kanonik mis. `62815...`, kompatibel pencarian legacy `0815...`).
  - Kontrol visibilitas granular: `calendar_public`, `timeline_public`, `hide_amounts_public`, `hidden_categories_public` (default menyembunyikan `menstrual`), serta *override* `is_public` per catatan.
  - Kontrol visibilitas cakupan sosial/kerja (`public`, `friends`, `tenant`) pada fitur `/gariswaktu` dan tenant.
  - **Pemisahan komentar halaman profil individu:** Halaman `/@username` (`PublicProfileView.tsx`) sepenuhnya terpisah dan **tidak** terhubung ke tabel `timeline_comments`, endpoint `/api/gariswaktu/*`, maupun panel moderasi `/gariswaktu` (saat ini di skema v2 `logs.my.id`, fitur komentar hanya aktif di `/gariswaktu`).
- **Status:** `Aktif`

### E. Grup (`/grup`: `tim` / `grup` / `kantor` / `komunitas` / `perusahaan`)
- **Modul:** `TenantModal.tsx`, `TenantInfoPage.tsx`, `src/utils/gariswaktu.ts`, `schema.sql` (`tenants` + `group_type`, `tenant_members`, `tenant_invites`).
- **Kemampuan:**
  - Pembuatan grup baru dengan tautan unik `/grup/:slug`, validasi kata cadangan (`POST /api/tenants`), dan 5 pilihan label konteks `group_type` (`Tim`, `Grup / Tongkrongan`, `Kantor`, `Komunitas`, `Perusahaan`) tanpa memecah route.
  - Direktori `/grup` & halaman kelola `/grup/:slug` (edit nama, tipe grup, deskripsi, `visibility_default` oleh `owner`/`admin`), serta redirect otomatis `301` dari `/tenant` & `/tenant/:slug` ke `/grup` & `/grup/:slug`.
  - Penambahan anggota terdaftar (email/username/user ID) atau pembuatan undangan *token-hashed* (`POST /api/tenants/:slug/members`), perubahan peran & pelepasan anggota (`PATCH /api/tenants/:slug/members/:userId`), serta keluar grup (`POST /api/tenants/:slug/leave`).
  - Perlindungan *owner* terakhir (`409`) dan pencabutan akses baca/tulis/inbox grup seketika saat `status = 'removed'` tanpa menghapus catatan pribadi pengguna.
- **Status:** `Perlu Verifikasi / D1` *(berjalan & teruji di Express preview serta tersinkron di `server/logsWorker.ts` `v7` dan `schema.sql` `v4`; penerapan migrasi D1 produksi masih perlu diverifikasi)*

### F. Timeline `/gariswaktu` & Komentar Moderasi Dua Lapis
- **Modul:** `GarisWaktuPage.tsx`, `GarisWaktuShareModal.tsx`, `server/gariswaktuRules.ts`, `src/utils/gariswaktu.ts`, `schema.sql` (`user_friends`, `gariswaktu_cards`, `gariswaktu_reports`, `timeline_comments`, `moderation_audit_logs`).
- **Kemampuan:**
  - Pengalihan permanen `/jejak-harian` → `/gariswaktu` (HTTP `301` + SPA `replaceState`).
  - Cakupan `public`, `friends`, dan `tenant`, diurutkan dari pembaruan terbaru (`updated_at DESC`, *fallback* `created_at DESC`). Maksimal 30 kartu terbaru per *scope*.
  - **Anonimitas pemilik entry:** `user_id`, email, username, `entry_date`, dan nominal disembunyikan di API & UI; diganti `[Peran] · #[nomor 2–3 digit]` dan label tanggal kasar.
  - **Whitelist kategori ketat:** hanya `makan`, `minum`, `pekerjaan`, `olahraga`, `belajar`, `ibadah`, `diary`, `hobi`; kategori uang, `menstrual`/`kesehatan`, `keluarga`, dan `custom_*` diblokir otomatis.
  - **Komentar wajib login & moderasi dua lapis:** anonim `401`, luar cakupan `403`, wajib lolos filter anti-link/email/angka ≥7 digit/kata terlarang/maks. 300 karakter, selalu disimpan `pending`, menampilkan `Pengguna #<author_user_id>`, dan mendukung aksi admin (`approve`/`reject`/`hide`) vs pemilik entry (`publish`/`delete`) dengan audit `actor_scope`.
  - **Tanpa distraksi sosial:** tidak ada *like*, tidak ada *view count*, dan tidak ada profil pemilik yang bisa diklik.
- **Status:** `Eksperimen / v1.1`

### G. Hero Copywriting Acak & Keamanan / Operasional
- **Modul:** `FrontpageHero.tsx`, `SetupDeployPage.tsx`, `KeyReadinessPanel.tsx`, `server/envReadiness.ts`, `server/checkEnvCli.ts`, `server/logsWorker.ts`, `doku.key.md`, `doku.todos.md`.
- **Kemampuan:**
  - **Hero copywriting (default + rotasi):** 6 variasi teks (`default`, `freelance`, `ibu-rumah-tangga`, `mahasiswa`, `mobile-short`, `emotional`) dengan `default` sebagai tampilan awal dan 9 tema warna.
  - **Keamanan inti:** CSRF *same-origin*, *rate-limit* HMAC-SHA256 prefix IP, *honeypot*, *timing-safe* `ADMIN_SECRET`, hash SHA-256 untuk sesi & token undangan, filter anti-spam/anti-link, dan *auto-hide* 2 laporan.
  - **Pengecekan kesiapan 13 key per tahapan:** panel live di `/setupLogsMyId` (`KeyReadinessPanel.tsx`), `GET /api/readiness` (ringkasan tahap publik), `GET /api/admin/readiness` (detail 13 key khusus `founder_admin`), log startup, pre-flight guard `503` (Turnstile tidak berpasangan / `GOOGLE_CLIENT_ID` kosong), serta CLI `npm run check:env -- --prod`.
  - **Integrasi eksternal:**
    - **Cloudflare Turnstile:** terpasang di `server.ts` & `server/logsWorker.ts` (aktif bila `TURNSTILE_SITE_KEY` & `TURNSTILE_SECRET_KEY` diisi berpasangan).
    - **Alert Telegram:** terpasang di `server/gariswaktuRules.ts` & `server/logsWorker.ts` untuk notifikasi *auto-hide* (aktif bila `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` diisi).
    - **Resend Email:** variabel `RESEND_API_KEY` & `RESEND_FROM_EMAIL` sudah terdokumentasi (`doku.key.md`) dan divalidasi oleh `envReadiness.ts`, namun alur pengiriman email keluar pada `server.ts`/`server/logsWorker.ts` belum disambungkan.
- **Status:**
  - Hero Copywriting & Keamanan Inti & Kesiapan Key: `Aktif`
  - Turnstile Produksi, Alert Telegram & Pengiriman Email Resend: `Perlu Verifikasi / D1`

### H. Hierarki Admin (`Founder` vs `Admin Pegawai`) & Wajib 2FA TOTP (`/admin`)
- **Modul:** `AdminPanelPage.tsx`, `server/totp.ts`, `server.ts` (`/api/admin/auth/*`, `/api/admin/2fa/*`, `/api/admin/users/*`, `/api/admin/tenants/*`, `/api/admin/audit-logs`), `schema.sql` (`v5`).
- **Kemampuan:**
  - **Rute terpisah `/admin`:** Terpisah total dari pengaturan akun pribadi (`SettingsModal.tsx`), menampilkan *role badge* (`Founder / Super Admin` vs `Admin Pegawai`) dan tab sesuai izin.
  - **Wajib 2FA TOTP (RFC 6238):** Mendukung Google Authenticator & Microsoft Authenticator (Android/iOS), Authy, dan Aegis (`SHA1`, 6 digit, periode 30 detik, toleransi `±1` langkah, proteksi *replay*). Secret TOTP dienkripsi AES-256-GCM.
  - **Recovery Codes satu kali pakai:** Menghasilkan 8 kode (`XXXX-XXXX`, disimpan sebagai hash SHA-256) saat aktivasi pertama dan bisa dibuat ulang dengan verifikasi TOTP 6 digit.
  - **Reset 2FA ketat:** Menunggu *recovery code* + alasan wajib untuk reset mandiri, atau otorisasi Founder (disertai TOTP Founder + alasan) untuk mereset 2FA Admin Pegawai.
  - **Aksi kritis & Audit:** Hapus permanen user/grup (khusus Founder), suspend/unsuspend, arsip grup, pengangkatan staf, dan reset 2FA wajib melewati pengecekan CSRF, alasan minimal 5 karakter, verifikasi 6 digit TOTP (*step-up*), serta tercatat di `admin_audit_logs`.
- **Status:** `Aktif` *(berjalan penuh di server Node/Express & UI `/admin`; sinkronisasi DDL D1 tersedia di `schema.sql` `v5` dan `server/logsWorker.ts`)*

---

## 4. Matriks Batas Kewenangan & Isolasi Data

### 4.1 Pemisahan Profil Individu (`/@username`) vs Timeline `/gariswaktu`

| Aspek | Halaman Profil Individu (`/@username`) | Timeline `/gariswaktu` |
| --- | --- | --- |
| **Tujuan** | Berbagi kalender/timeline pribadi secara *opt-in* oleh pemilik akun | Social proof publik, berbagi lingkup teman, atau sinkronisasi ringan *tenant* |
| **Identitas Pemilik** | Terlihat (`username`, alias email/HP bila diaktifkan) | Kosong / tanpa identitas di UI & API publik (hanya label konteks kategori, jam, tanggal) |
| **Kategori** | Mengikuti `hidden_categories_public` pilihan pengguna | *Whitelist* tetap 8 kategori (uang, `menstrual`, `kesehatan`, `keluarga`, `custom_*` diblokir total) |
| **Nominal Uang** | Bisa ditampilkan bila `hide_amounts_public = false` | Selalu disembunyikan total |
| **Komentar & Moderasi** | Terpisah total (tidak menggunakan `timeline_comments` maupun API `/api/gariswaktu/*`) | Wajib login, moderasi dua lapis (`timeline_comments` + `moderation_audit_logs`) |

### 4.2 Isolasi Lintas-Tenant
- Setiap permintaan baca (`GET /api/gariswaktu?scope=tenant&tenant=:slug`), pratinjau/kirim kartu, komentar (`GET`/`POST /api/gariswaktu/:id/comments`), inbox pemilik (`GET /api/gariswaktu/my-inbox`), maupun moderasi `tenant_admin` wajib memeriksa keanggotaan **`status = 'active'`** pada `tenant_id` yang sesuai di sisi server.
- Anggota berstatus `removed` langsung menerima penolakan `403` pada seluruh akses tenant, termasuk untuk memoderasi komentar lama miliknya di dalam tenant tersebut, sementara catatan harian pribadinya di tabel `entries` tetap utuh.
- `tenant_admin` yang mengelola tenant A **tidak** dapat melihat atau memoderasi komentar di tenant B, `friends`, maupun `public` (`403`).

### 4.3 Preseden Status Moderasi Komentar Dua Lapis (Berurutan `AND`)

Komentar pada `/gariswaktu` **tampil ke publik** jika dan hanya jika:
```text
kartu aktif & pembaca lolos akses scope/tenant
AND c.tenant_id IS kartu.tenant_id
AND admin_status = 'approved'
AND owner_status = 'published'
AND admin_status NOT IN ('rejected', 'hidden')
```

| `admin_status` (Tahap 1) | `owner_status` (Tahap 2) | Tampil Publik? | Keterangan Preseden |
| --- | --- | :---: | --- |
| `pending` | `pending` | Tidak | Status awal wajib setiap komentar baru |
| `pending` | *(publish diblokir `409`)* | Tidak | Pemilik entri baru boleh menerbitkan setelah admin menyetujui |
| `approved` | `pending` | Tidak | Lolos Tahap 1, menunggu pemilik entri menerbitkan (Tahap 2) |
| **`approved`** | **`published`** | **Ya** | **Satu-satunya kondisi tampil publik (keduanya setuju)** |
| `approved` | `deleted` | Tidak | Pemilik entri menghapus dari tampilan |
| **`rejected`** | apa pun | **Tidak** | Keputusan admin selalu menang; pemilik diblokir dari `publish` (`403`) |
| **`hidden`** | apa pun | **Tidak** | Keputusan admin selalu menang; pemilik diblokir dari `publish` (`403`) |

Semua perubahan dicatat di `moderation_audit_logs` dengan `actor_scope` eksplisit: `'founder_admin'`, `'tenant_admin'`, atau `'entry_owner'`.

---

## 5. Penanda Status Fitur

| Fitur / Modul | Status | Catatan Jujur Berdasarkan Repo |
| --- | --- | --- |
| Pencatatan Harian & Kalender 31 Hari (+ Custom Categories, ISO Currency, CSV/JSON) | `Aktif` | Berjalan penuh di `src/`, `server.ts`, dan `server/logsWorker.ts`. |
| Pencarian Lintas Bulan | `Aktif` | `SearchModal.tsx` & `src/utils/entrySearch.ts` aktif. |
| Money Insights Mini + Bagikan | `Aktif` | `MoneyInsightsMini.tsx` & `src/utils/moneyInsights.ts` aktif; tampil hanya bila ada minimal 1 entri bernominal pada periode tersebut. |
| Profil, Alias Selektif (termasuk HP CC tanpa `+`) & Privasi Granular | `Aktif` | `SettingsModal.tsx` & `PublicProfileView.tsx` aktif; default entri baru privat, terpisah dari `/gariswaktu`. |
| Hero Copywriting (6 variasi) & Halaman Trust | `Aktif` | `FrontpageHero.tsx` (default Versi Utama + 5 variasi segmen/gaya, 9 tema warna) & `TrustPageView.tsx` aktif. |
| Pengecekan Kesiapan 13 Environment Variable | `Aktif` | `envReadiness.ts`, `KeyReadinessPanel.tsx`, `/api/readiness`, `/api/admin/readiness`, dan `npm run check:env` aktif. |
| Grup (`/grup` — `tim` / `grup` / `kantor` / `komunitas` / `perusahaan`) | `Perlu Verifikasi / D1` | API, UI (`TenantModal.tsx`, `TenantInfoPage.tsx`), redirect `301` `/tenant` → `/grup`, `schema.sql` v4 (`group_type`), dan Worker `v7` siap; migrasi D1 produksi belum diuji live. |
| Timeline `/gariswaktu` & Komentar Moderasi Dua Lapis | `Eksperimen / v1.1` | Aktif & teruji di preview Express + tersinkron ke Worker `v7` (1 entri = 1 kartu = 1 target komentar, tata letak 1 kolom + sub-tab Ringkasan Hari, tanpa identitas penulis, gerbang `AND` berurutan admin → pemilik catatan); perlu uji migrasi D1 & konfigurasi `ADMIN_EMAILS`/`ADMIN_SECRET` di produksi. |
| Redirect `/jejak-harian` → `/gariswaktu` & `/tenant` → `/grup` (`301`) | `Aktif` | Terpasang di `server.ts`, `server/logsWorker.ts`, dan SPA `src/App.tsx`. |
| Panel Admin `/admin` (Hierarki Founder/Pegawai & Wajib 2FA TOTP) | `Aktif` | Berjalan penuh di `AdminPanelPage.tsx`, `server/totp.ts`, dan `server.ts`; skema `v5` tersinkron ke `schema.sql` dan `server/logsWorker.ts`. |
| Cloudflare Turnstile, Alert Telegram & Resend Email | `Perlu Verifikasi / D1` | Turnstile & Telegram terpasang di kode (menunggu secret produksi); Resend baru tersedia di dokumentasi & validasi key (`doku.key.md`, `envReadiness.ts`), belum disambungkan ke alur kirim email aktif. |
