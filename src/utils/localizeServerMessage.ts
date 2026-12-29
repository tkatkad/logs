import type { UiLang } from '../types';

const EXACT_SERVER_MSG_EN: Record<string, string> = {
  // Auth & session
  'Belum login.': 'Not signed in.',
  'Silakan login terlebih dahulu.': 'Please sign in first.',
  'Permintaan ditolak.': 'Request rejected.',
  'Permintaan lintas origin ditolak.': 'Cross-origin request rejected.',
  'Terlalu banyak percobaan login. Coba lagi dalam 5 menit.':
    'Too many sign-in attempts. Please try again in 5 minutes.',
  'Terlalu banyak percobaan. Coba lagi sebentar lagi.':
    'Too many attempts. Please try again shortly.',
  'Pasangan kunci Turnstile belum lengkap.': 'Turnstile keys are not fully configured.',
  'Pasangan kunci Turnstile belum lengkap di server. Cek konfigurasi server dan doku.key.md.':
    'Turnstile key pair is incomplete on the server. Check server configuration and doku.key.md.',
  'Verifikasi anti-spam gagal.': 'Anti-spam verification failed.',
  'Verifikasi anti-spam Turnstile gagal.': 'Turnstile anti-spam verification failed.',
  'OAuth belum dikonfigurasi.': 'Google OAuth is not configured.',
  'Token Google tidak valid atau kedaluwarsa.': 'Google token is invalid or expired.',
  'Akun demo tidak diaktifkan.': 'Demo account is disabled.',
  'Akun demo sedang disuspend oleh admin.': 'Demo account is currently suspended by an admin.',
  'Akun Anda sedang disuspend oleh admin.': 'Your account is currently suspended by an admin.',

  // Profile & Settings
  'Username harus 3–28 karakter (huruf kecil, angka, garis bawah) dan bukan kata terlarang.':
    'Username must be 3–28 characters (lowercase letters, digits, underscores) and not a reserved word.',
  'Username tersebut sudah dipakai.': 'That username is already taken.',
  'Username sudah dipakai user lain.': 'That username is already taken by another user.',
  'Format username tidak valid.': 'Invalid username format.',
  'Nomor telepon harus terdiri dari 8–16 digit.': 'Phone number must be 8–16 digits.',
  'Nomor telepon tersebut sudah digunakan akun lain.':
    'That phone number is already used by another account.',
  'Format avatar URL tidak valid.': 'Invalid avatar URL format.',
  'Avatar URL harus berupa tautan https:// yang aman (non-SVG).':
    'Avatar URL must be a safe https:// link (non-SVG).',
  'Pengguna tidak ditemukan.': 'User not found.',
  'User tidak ditemukan.': 'User not found.',

  // Diary Entries
  'Batas kecepatan tercapai. Tunggu sebentar sebelum menambah catatan.':
    'Rate limit reached. Wait a moment before adding another entry.',
  'Terlalu banyak aktivitas dari jaringan ini.': 'Too many requests from this network.',
  'Format tanggal tidak valid.': 'Invalid date format.',
  'Format jam tidak valid.': 'Invalid time format.',
  'Kategori tidak valid.': 'Invalid category.',
  'Catatan duplikat terdeteksi.': 'Duplicate entry detected.',
  'Catatan tidak ditemukan.': 'Entry not found.',

  // Garis Waktu & Moderation & Input Security
  'Teks tidak boleh kosong.': 'Text cannot be empty.',
  'Mengandung alamat email.': 'Contains an email address.',
  'Mengandung tautan, domain, atau penyebutan akun.':
    'Contains links, domains, or account mentions.',
  'Mengandung deretan angka 7 digit atau lebih.':
    'Contains a numeric sequence of 7 or more digits.',
  'Mengandung kata yang tidak diizinkan (promosi/judi/pinjol/kasar).':
    'Contains disallowed words (promotions, gambling, loans, or profanity).',
  'Terlalu banyak huruf kapital.': 'Too many uppercase letters.',
  'Mengandung karakter berulang berlebihan.': 'Contains excessive repeated characters.',
  'Kategori custom diblokir dari timeline.': 'Custom categories are blocked from the timeline.',
  'Kategori sensitif atau terkait uang diblokir.':
    'Sensitive or money-related categories are excluded.',
  'Mengandung karakter tag HTML (< atau >) yang tidak diizinkan.':
    'Contains disallowed HTML tag characters (< or >).',
  'Skema tautan tidak diizinkan (javascript:, data:, vbscript:, file:, atau blob:).':
    'Disallowed URI scheme (javascript:, data:, vbscript:, file:, or blob:).',
  'Tag HTML aktif (<script>, <img>, <a>, <svg>, atau tag HTML lain) tidak diizinkan.':
    'Active HTML tags (<script>, <img>, <a>, <svg>, or other tags) are not allowed.',
  'Atribut event handler skrip (seperti onerror=/onload=/onclick=) tidak diizinkan.':
    'Script event handler attributes (such as onerror=/onload=/onclick=) are not allowed.',
  'Pola injeksi skrip browser tidak diizinkan.': 'Browser script injection patterns are not allowed.',
  'Skema tautan tidak aman (javascript/data/vbscript/file/blob) tidak diizinkan.':
    'Unsafe URI schemes (javascript/data/vbscript/file/blob) are not allowed.',
  'Tautan URL tidak diizinkan pada kolom ini.': 'URLs are not allowed in this field.',
  'Hanya tautan http:// atau https:// yang diizinkan.':
    'Only http:// or https:// links are allowed.',
  'Tautan tidak boleh mengandung kredensial user:password.':
    'Links must not contain user:password credentials.',
  'Format URL pada catatan tidak valid.': 'Invalid URL format in note.',

  'Silakan login untuk melihat garis waktu teman.': 'Please sign in to view your friends timeline.',
  'Silakan login untuk melihat garis waktu grup.': 'Please sign in to view group timelines.',
  'Pilih grup terlebih dahulu.': 'Please select a group first.',
  'Grup tidak ditemukan.': 'Group not found.',
  'Akses ditolak: kamu bukan anggota aktif grup ini.':
    'Access denied: you are not an active member of this group.',
  'Kamu bukan anggota aktif grup ini.': 'You are not an active member of this group.',
  'Kamu bukan anggota aktif grup tersebut.': 'You are not an active member of that group.',
  'Terlalu banyak kiriman. Coba lagi nanti.': 'Too many submissions. Please try again later.',
  'Harap centang persetujuan terlebih dahulu.': 'Please check the consent box first.',
  'Cakupan visibilitas tidak valid.': 'Invalid visibility scope.',
  'Kartu tidak ditemukan.': 'Card not found.',
  'Kartu tidak dapat diakses.': 'Card is not accessible.',
  'Kartu tidak ditemukan atau tidak dapat diakses.': 'Card not found or not accessible.',
  'Terlalu banyak laporan. Coba lagi nanti.': 'Too many reports. Please try again later.',
  'Wajib login atau daftar untuk mengirim komentar.':
    'Please sign in or register to post a comment.',
  'Akses ditolak: entry di luar cakupan atau grup yang diizinkan.':
    'Access denied: entry is outside allowed scope or groups.',
  'Terlalu banyak komentar. Coba lagi nanti.': 'Too many comments. Please try again later.',
  'Komentar diterima. Komentar ditinjau admin lalu pemilik catatan sebelum tampil; identitas penulis catatan tetap disembunyikan.':
    'Comment received. It will be reviewed by an admin and the note owner before appearing; author identity remains hidden.',
  'Komentar tidak ditemukan.': 'Comment not found.',
  'Akses moderasi grup telah dicabut.': 'Group moderation access has been revoked.',
  'Aksi harus publish atau delete.': 'Action must be publish or delete.',
  'Tidak dapat menerbitkan komentar yang sudah ditolak atau disembunyikan admin.':
    'Cannot publish a comment that was rejected or hidden by an admin.',
  'Menunggu tinjauan admin (Tahap 1) sebelum pemilik entri dapat menerbitkan komentar.':
    'Waiting for admin review (Stage 1) before the note owner can publish this comment.',
  'Akses khusus Admin terverifikasi 2FA atau Owner/Admin Grup.':
    'Access restricted to 2FA-verified Admins or Group Owners/Admins.',
  'Akses khusus Founder Admin atau Owner/Admin Grup.':
    'Access restricted to Founder Admin or Group Owners/Admins.',
  'Hanya Founder Admin yang dapat memoderasi cakupan publik/teman.':
    'Only Founder Admins can moderate public/friends scopes.',
  'Tidak berwenang memoderasi grup ini.': 'Not authorized to moderate this group.',
  'Admin grup hanya dapat memoderasi grup miliknya.':
    'Group admins can only moderate their own groups.',
  'Admin grup tidak berwenang memoderasi komentar di luar grupnya.':
    'Group admins cannot moderate comments outside their group.',
  'Tidak berwenang memoderasi komentar di luar grup yang diizinkan.':
    'Not authorized to moderate comments outside allowed groups.',
  'Aksi moderasi harus approve, reject, atau hide.':
    'Moderation action must be approve, reject, or hide.',

  // Groups / Tenants
  'Terlalu banyak pembuatan grup. Coba lagi nanti.':
    'Too many groups created recently. Please try again later.',
  'Tautan tidak valid (3–48 karakter, huruf kecil/angka/strip, bukan kata cadangan).':
    'Invalid group slug (3–48 characters, lowercase letters/numbers/hyphens, not a reserved word).',
  'Tautan grup sudah digunakan.': 'Group URL slug is already in use.',
  'Slug grup tidak valid.': 'Invalid group URL slug.',
  'Slug grup sudah dipakai.': 'Group URL slug is already taken.',
  'Tipe grup harus tim, grup, kantor, komunitas, atau perusahaan.':
    'Group type must be team, group, office, community, or company.',
  'Tipe grup tidak valid.': 'Invalid group type.',
  'Visibilitas default tidak valid.': 'Invalid default visibility.',
  'Visibilitas tidak valid.': 'Invalid visibility.',
  'Hanya owner atau admin grup yang dapat mengubah info.':
    'Only group owners or admins can update group info.',
  'Hanya owner atau admin grup yang dapat menambah anggota.':
    'Only group owners or admins can add members.',
  'Masukkan email, username, atau user ID.': 'Enter an email, username, or user ID.',
  'Pengguna sudah menjadi anggota aktif.': 'User is already an active member.',
  'Hanya owner atau admin grup yang dapat mengubah anggota.':
    'Only group owners or admins can manage members.',
  'Anggota tidak ditemukan.': 'Member not found.',
  'Admin tidak dapat mengubah atau melepas owner.': 'Admins cannot edit or remove the owner.',
  'Tidak dapat melepas owner terakhir tanpa transfer kepemilikan.':
    'Cannot remove the last owner without transferring ownership.',
  'Anggota dilepas; akses grup langsung dicabut.': 'Member removed; group access revoked.',
  'Peran tidak valid.': 'Invalid role.',
  'Hanya owner yang dapat menunjuk owner baru.': 'Only the owner can assign a new owner.',
  'Tidak dapat menurunkan peran owner terakhir.': 'Cannot demote the last owner.',
  'Tidak ada perubahan yang dikirim.': 'No changes were submitted.',
  'Kamu adalah owner terakhir. Transfer kepemilikan terlebih dahulu sebelum keluar.':
    'You are the last owner. Transfer ownership before leaving the group.',
  'Kamu telah keluar dari grup.': 'You have left the group.',

  // Admin & 2FA
  'Akses khusus Founder Admin.': 'Access restricted to Founder Admin.',
  'Sesi admin diperlukan.': 'Admin session required.',
  'Sesi admin diperlukan. Silakan masuk melalui Panel Admin (/admin).':
    'Admin session required. Please sign in via the Admin Panel (/admin).',
  '2FA (TOTP) wajib diaktifkan terlebih dahulu sebelum mengakses fitur admin.':
    '2FA (TOTP) must be enabled before accessing admin features.',
  'Verifikasi kode 2FA (6 digit TOTP) diperlukan untuk melanjutkan sesi admin.':
    '6-digit 2FA (TOTP) verification is required to continue the admin session.',
  'Akses ditolak: tindakan ini khusus Founder / Super Admin.':
    'Access denied: this action is restricted to Founder / Super Admin.',
  'Kode 2FA (6 digit dari Google/Microsoft Authenticator) wajib diisi untuk aksi kritis ini.':
    'A 6-digit 2FA code (Google/Microsoft Authenticator) is required for this critical action.',
  'Konfigurasi secret 2FA tidak valid. Hubungi Founder.':
    'Invalid 2FA secret configuration. Contact the Founder.',
  'Kode 2FA 6 digit tidak valid atau sudah kedaluwarsa/terpakai.':
    '6-digit 2FA code is invalid, expired, or already used.',
  'Passcode awal Founder sudah ditetapkan. Gunakan form login Founder.':
    'Initial Founder passcode is already set. Use the Founder sign-in form.',
  'Passcode Founder minimal 10 karakter.': 'Founder passcode must be at least 10 characters.',
  'Format email Founder tidak valid.': 'Invalid Founder email format.',
  'Inisialisasi passcode Founder pertama kali': 'Initial Founder passcode setup',
  'Aktivasi wajib 2FA TOTP pertama kali': 'Initial mandatory 2FA TOTP activation',
  'Terlalu banyak percobaan login admin. Tunggu 5 menit.':
    'Too many admin sign-in attempts. Wait 5 minutes.',
  'Mode login admin harus founder atau staff.': 'Admin login mode must be founder or staff.',
  'Secret / passcode Founder tidak cocok.': 'Founder secret / passcode does not match.',
  'Masukkan ADMIN_SECRET / passcode Founder atau login Google dengan email Founder.':
    'Enter ADMIN_SECRET / Founder passcode or sign in via Google with the Founder email.',
  'Masukkan email/username dan passcode Admin Pegawai.':
    'Enter Staff Admin email/username and passcode.',
  'Akun Admin Pegawai tidak ditemukan atau belum diaktifkan.':
    'Staff Admin account not found or not yet enabled.',
  'Akun Admin Pegawai ini sedang disuspend.': 'This Staff Admin account is suspended.',
  'Email/username atau passcode Admin Pegawai salah.':
    'Incorrect Staff Admin email/username or passcode.',
  '2FA sudah aktif. Verifikasi kode 6 digit terlebih dahulu.':
    '2FA is already enabled. Verify the 6-digit code first.',
  'Silakan generate QR 2FA terlebih dahulu.': 'Please generate a 2FA QR code first.',
  'Setup 2FA kedaluwarsa. Generate QR baru.': '2FA setup expired. Generate a new QR code.',
  'Terlalu banyak percobaan 2FA. Tunggu 5 menit.': 'Too many 2FA attempts. Wait 5 minutes.',
  'Data 2FA rusak. Hubungi Founder.': 'Corrupted 2FA data. Contact the Founder.',
  'Kode TOTP 6 digit salah atau belum sinkron.':
    '6-digit TOTP code is incorrect or out of sync.',
  'Kode 2FA 6 digit tidak cocok atau sudah terpakai.':
    '6-digit 2FA code does not match or has already been used.',
  'Recovery code tidak valid atau sudah pernah digunakan.':
    'Recovery code is invalid or has already been used.',
  'Alasan reset 2FA wajib diisi minimal 5 karakter.':
    '2FA reset reason must be at least 5 characters.',
  'Recovery code yang valid wajib dimasukkan untuk menonaktifkan/reset 2FA sendiri.':
    'A valid recovery code is required to disable or reset your own 2FA.',
  'Untuk menonaktifkan 2FA sendiri, gunakan recovery code.':
    'To disable your own 2FA, use a recovery code.',
  '2FA direset. Anda wajib menautkan Authenticator baru sebelum mengakses panel admin.':
    '2FA has been reset. You must pair a new Authenticator before accessing the admin panel.',
  'Akun 2FA Admin Pegawai tidak ditemukan.': 'Staff Admin 2FA account not found.',
  'Email user tidak valid.': 'Invalid user email.',
  'Email sudah terdaftar.': 'Email is already registered.',
  'admin_role harus none atau staff.': 'admin_role must be none or staff.',
  'Passcode Admin Pegawai minimal 8 karakter.': 'Staff Admin passcode must be at least 8 characters.',
  'Tetapkan passcode minimal 8 karakter saat mengangkat Admin Pegawai.':
    'Set a passcode of at least 8 characters when promoting a Staff Admin.',
  'Passcode Admin Pegawai wajib diisi dengan benar.':
    'Staff Admin passcode must be filled properly.',
  'Peran Founder dari ADMIN_EMAILS tidak dapat diturunkan.':
    'Founder role from ADMIN_EMAILS cannot be demoted.',
  'Tidak dapat mensuspend akun Anda sendiri.': 'You cannot suspend your own account.',
  'Akun Founder tidak dapat disuspend.': 'Founder accounts cannot be suspended.',
  'Admin Pegawai tidak berwenang mensuspend sesama Admin Pegawai.':
    'Staff Admins cannot suspend other Staff Admins.',
  'Admin Pegawai hanya dapat memulihkan user reguler.':
    'Staff Admins can only restore regular users.',
  'Akun Founder tidak dapat dihapus permanen.': 'Founder accounts cannot be permanently deleted.',
  'User masih menjadi owner utama sebuah grup. Hapus atau pindahkan kepemilikan grup terlebih dahulu.':
    'User is still the primary owner of a group. Delete or transfer group ownership first.',
  'Owner user tidak ditemukan.': 'Owner user not found.',
  'Admin Pegawai hanya dapat mengakses grup yang menjadi keanggotaan aktifnya atau diberi izin khusus.':
    'Staff Admins can only access groups where they are active members or explicitly granted access.',
};

const FIELD_PREFIX_EN: Array<[string, string]> = [
  ['Komentar: ', 'Comment: '],
  ['Catatan: ', 'Note: '],
  ['Nama grup: ', 'Group name: '],
  ['Deskripsi: ', 'Description: '],
  ['Identitas anggota: ', 'Member identifier: '],
  ['Nama tampilan: ', 'Display name: '],
  ['Bio: ', 'Bio: '],
];

export function localizeServerMessage(raw: string | null | undefined, lang: UiLang = 'id'): string {
  const msg = String(raw || '').trim();
  if (!msg || lang !== 'en') return msg;

  if (EXACT_SERVER_MSG_EN[msg]) return EXACT_SERVER_MSG_EN[msg];

  for (const [idPrefix, enPrefix] of FIELD_PREFIX_EN) {
    if (msg.startsWith(idPrefix)) {
      const rest = msg.slice(idPrefix.length);
      return `${enPrefix}${localizeServerMessage(rest, 'en')}`;
    }
  }

  let m: RegExpMatchArray | null;

  m = msg.match(/^Akun demo sedang disuspend:\s*(.+)$/);
  if (m) return `Demo account is suspended: ${m[1]}`;

  m = msg.match(/^Akun Anda disuspend:\s*(.+)$/);
  if (m) return `Your account is suspended: ${m[1]}`;

  m = msg.match(/^Admin Pegawai tidak memiliki izin "(.+)"\.$/);
  if (m) return `Staff Admin does not have the "${m[1]}" permission.`;

  m = msg.match(/^Alasan tindakan kritis wajib diisi minimal (\d+) karakter\.$/);
  if (m) return `Reason for critical action must be at least ${m[1]} characters.`;

  m = msg.match(/^Melebihi batas (\d+) karakter\.$/);
  if (m) return `Exceeds the ${m[1]}-character limit.`;

  m = msg.match(/^Minimal (\d+) catatan aman diperlukan\.$/);
  if (m) return `At least ${m[1]} safe log ${Number(m[1]) === 1 ? 'entry is' : 'entries are'} required.`;

  m = msg.match(/^Batas maksimal (\d+) entri per kartu\.$/);
  if (m) return `Maximum of ${m[1]} entries per card.`;

  m = msg.match(/^Maksimal (\d+) tautan http\/https aman per catatan\.$/);
  if (m) return `Maximum of ${m[1]} safe http/https links per note.`;

  m = msg.match(/^Catatan wajib diisi \(maks (\d+) karakter\)\.$/);
  if (m) return `Note is required (max ${m[1]} characters).`;

  m = msg.match(/^Anggota @([a-z0-9_]+) berhasil ditambahkan\.$/i);
  if (m) return `Member @${m[1]} added successfully.`;

  m = msg.match(/^Pengguna belum terdaftar; undangan dibuat untuk (.+)\.$/);
  if (m) return `User is not registered yet; invite created for ${m[1]}.`;

  m = msg.match(/^Peran diperbarui menjadi ([a-z]+)\.$/i);
  if (m) return `Role updated to ${m[1]}.`;

  m = msg.match(/^Moderasi komentar ([a-z_]+) → ([a-z_]+)$/);
  if (m) return `Comment moderation ${m[1]} → ${m[2]}`;

  m = msg.match(/^(.+) tidak boleh kosong\.$/);
  if (m) return `${m[1]} cannot be empty.`;

  return msg;
}
