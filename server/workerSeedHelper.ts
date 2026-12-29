/**
 * Self-contained JavaScript helper embedded into server/logsWorker.ts (worker.js)
 * so /setupLogsMyId can directly bootstrap & append seed data and scheduled
 * /gariswaktu planned posts straight into Cloudflare D1 (env.DB) with zero CLI.
 */
export function getWorkerSeedHelperJs(): string {
  return String.raw`
const SEED_BASE_FIRST = [
  "Rizky","Siti","Bagus","Dina","Hendra","Fajar","Nadia","Putri","Dimas","Ayu",
  "Arif","Dewi","Budi","Ratna","Bayu","Indah","Yusuf","Mega","Agus","Fitri",
  "Raka","Lestari","Ilham","Kartika","Taufik","Wulan","Yoga","Sari","Dani","Eka",
  "Reza","Tari","Hadi","Mila","Gita","Joko","Farid","Nita","Galih","Rina",
  "Hendra","Kiki","Teguh","Vina","Wahyu","Yanti","Zaki","Alif","Bella","Candra"
];
const SEED_BASE_LAST = [
  "Ramadhan","Putri","Prakoso","Larasati","Wijaya","Nugroho","Kusuma","Santoso","Pratama","Hidayat",
  "Budiman","Setiawan","Wibowo","Puspita","Saputra","Permata","Susilo","Amalia","Utomo","Lestari",
  "Maulana","Rahmawati","Gunawan","Anggraini","Kurniawan","Purnama","Fadillah","Syahputra","Handayani","Hakim"
];
const SEED_CITIES = [
  "Jakarta Selatan","Bandung","Surabaya","Yogyakarta","Semarang","Medan","Makassar","Denpasar",
  "Balikpapan","Malang","Palembang","Solo","Bogor","Bekasi","Tangerang","Depok",
  "Padang","Manado","Pontianak","Banjarmasin","Samarinda","Mataram","Pekanbaru","Batam"
];
const SEED_ROLES = [
  { role: "Karyawan", bio: "Mencatat rutinitas kerja, jam makan siang, dan pengeluaran harian.", cats: ["makan","minum","belanja","transport","pekerjaan","diary"], custom: null },
  { role: "Pekerja Lepas", bio: "Pekerja lepas yang menjaga ritme kerja fleksibel dan arus kas proyek.", cats: ["makan","minum","uang_masuk","pekerjaan","olahraga","diary"], custom: { id: "custom_proyek", label: "Proyek", color: "sky", amount_type: "income" } },
  { role: "Pedagang / Usaha Kecil", bio: "Pelaku usaha kecil yang memisahkan belanja bahan dan makan harian.", cats: ["makan","belanja","uang_masuk","pekerjaan","diary"], custom: { id: "custom_stok", label: "Restok", color: "amber", amount_type: "expense" } },
  { role: "Mahasiswa", bio: "Mahasiswa rantau pencatat jadwal kuliah, hemat makan, dan belajar.", cats: ["makan","minum","belanja","belajar","transport","diary"], custom: null },
  { role: "Ibu Rumah Tangga", bio: "Mengatur menu keluarga, belanja dapur, dan aktivitas rumah setiap hari.", cats: ["makan","belanja","minum","diary"], custom: { id: "custom_dapur", label: "Dapur", color: "emerald", amount_type: "expense" } },
  { role: "Karyawan", bio: "Pendidik dan staf yang gemar mencatat persiapan kerja dan refleksi sore.", cats: ["makan","minum","belajar","pekerjaan","diary"], custom: null },
  { role: "Karyawan", bio: "Mencatat pergantian jam tidur, makan, dan shift operasional.", cats: ["makan","minum","transport","pekerjaan","olahraga","diary"], custom: null },
  { role: "Lainnya", bio: "Pemilik usaha mandiri pencatat log operasional dan evaluasi mingguan.", cats: ["makan","belanja","uang_masuk","pekerjaan","diary"], custom: null }
];
const SEED_GROUPS = [
  { slug: "komunitas-lari-pagi-jkt", name: "Komunitas Lari Pagi Senayan", kind: "group", group_type: "komunitas", desc: "Catatan konsistensi olahraga pagi, minum air cukup, dan jadwal tidur anggota komunitas.", ownerIdx: 3, adminIdx: [0, 6], memberIdx: [0,1,3,6,13,17,40,69,80,94] },
  { slug: "keluarga-cemara-bintaro", name: "Catatan Dapur & Belanja Keluarga", kind: "group", group_type: "grup", desc: "Koordinasi belanja dapur harian, kebutuhan anak, dan catatan makan keluarga.", ownerIdx: 35, adminIdx: [36], memberIdx: [35,36,37,39,41,44] },
  { slug: "paguyuban-umkm-jogja", name: "Paguyuban Kedai & UMKM Jogja", kind: "group", group_type: "komunitas", desc: "Berbagi ritme harian pemilik kedai kopi, penjahit, dan usaha rumahan.", ownerIdx: 20, adminIdx: [21, 24], memberIdx: [20,21,22,23,24,27,29,34,93] },
  { slug: "studio-kreatif-dago", name: "Studio Kreatif Dago Bandung", kind: "team", group_type: "tim", desc: "Sinkronisasi progres desain, penulisan naskah, dan jam kerja sehat tim kreatif.", ownerIdx: 64, adminIdx: [66], memberIdx: [3,52,64,66,67,73,78,90] },
  { slug: "kantor-akuntan-nusantara", name: "Tim Audit & Pajak Nusantara", kind: "company", group_type: "kantor", desc: "Log aktivitas harian konsultan pajak, auditor internal, dan staf kantor.", ownerIdx: 2, adminIdx: [14], memberIdx: [2,8,14,68,92,96] },
  { slug: "pt-surya-logistik-ops", name: "Operasional Shift Surya Logistik", kind: "company", group_type: "perusahaan", desc: "Catatan serah terima shift operasional lapangan, armada, dan keselamatan kerja.", ownerIdx: 10, adminIdx: [4], memberIdx: [0,4,9,10,16,84,85,95] }
];
const SEED_ENTRY_SAMPLES = [
  ["06:30", "minum", 0, "Segelas air putih hangat dan persiapan jadwal hari ini."],
  ["07:45", "makan", 18000, "Sarapan roti telur dan teh hangat di rumah."],
  ["08:20", "transport", 15000, "Perjalanan pagi lancar menuju tempat aktivitas."],
  ["09:30", "pekerjaan", 0, "Fokus menyelesaikan tugas prioritas pertama tanpa distraksi."],
  ["12:15", "makan", 25000, "Makan siang nasi rames lauk ayam panggang dan sayur."],
  ["14:10", "minum", 12000, "Kopi susu dingin porsi kecil untuk menemani kerja siang."],
  ["15:40", "belanja", 48000, "Beli buah segar, susu UHT, dan kebutuhan rumah harian."],
  ["16:50", "belajar", 0, "Menyelesaikan satu modul catatan pendek selama tiga puluh menit."],
  ["17:30", "olahraga", 0, "Jalan kaki santai sore selama dua puluh lima menit."],
  ["19:20", "makan", 22000, "Makan malam sup bening hangat dan tempe goreng di rumah."],
  ["20:45", "diary", 0, "Merapikan catatan harian dan menyiapkan prioritas esok pagi."],
  ["11:45", "uang_masuk", 185000, "Pembayaran pesanan pelanggan selesai dicatat rapi."]
];
const SEED_PLANNED_BUCKETS = [
  {
    key: "subuh", startMin: 210, endMin: 359,
    items: [
      ["minum","Minum","Segelas air hangat setelah bangun subuh biar tenggorokan nyaman."],
      ["olahraga","Olahraga","Peregangan ringan di teras rumah sebelum langit mulai terang."],
      ["diary","Diary","Suasana subuh tenang sekali, cocok untuk merapikan rencana hari ini."],
      ["minum","Minum","Air putih dulu sebelum menyeduh teh hangat di dapur."],
      ["olahraga","Olahraga","Jalan santai mengelilingi kompleks saat udara masih sejuk."],
      ["pekerjaan","Pekerjaan","Mulai menyiapkan bahan dagangan lebih awal selagi jalanan sepi."],
      ["belajar","Belajar","Membaca ulang catatan singkat selama dua puluh menit di meja belajar."],
      ["diary","Diary","Bangun tanpa terburu-buru membuat pikiran terasa jauh lebih ringan."],
      ["makan","Makan","Roti panggang sederhana dan air hangat untuk mengawali pagi buta."],
      ["minum","Minum","Menyiapkan botol minum penuh sebelum berangkat shift paling pagi."]
    ]
  },
  {
    key: "pagi", startMin: 360, endMin: 659,
    items: [
      ["makan","Makan","Sarapan nasi uduk hangat bersama keluarga sebelum berangkat aktivitas."],
      ["minum","Minum","Secangkir kopi hitam tanpa gula sambil membuka jadwal pagi."],
      ["pekerjaan","Pekerjaan","Menyelesaikan rapat singkat tim untuk menyelaraskan target harian."],
      ["transport","Transport","Berangkat lebih pagi sehingga perjalanan ke kantor berjalan lancar."],
      ["makan","Makan","Bubur ayam polos dan teh hangat di dekat halte sebelum masuk kerja."],
      ["olahraga","Olahraga","Bersepeda santai mengitari taman kota sebelum matahari tinggi."],
      ["belajar","Belajar","Mengikuti kelas daring pagi dan merangkum poin penting di buku catatan."],
      ["pekerjaan","Pekerjaan","Membuka kedai tepat waktu dan merapikan meja untuk pelanggan pertama."],
      ["minum","Minum","Menghabiskan satu gelas besar air mineral di sela persiapan pagi."],
      ["diary","Diary","Pagi ini terasa produktif setelah berhasil merapikan meja kerja."],
      ["transport","Transport","Mengantar anak ke sekolah lalu lanjut belanja kebutuhan dapur."],
      ["makan","Makan","Telur rebus dan potongan buah pepaya segar untuk sarapan ringan."]
    ]
  },
  {
    key: "siang", startMin: 660, endMin: 1019,
    items: [
      ["makan","Makan","Makan siang nasi rames sayur bening dan tahu goreng di kantin."],
      ["pekerjaan","Pekerjaan","Menyelesaikan revisi dokumen utama sebelum tenggat sore tiba."],
      ["minum","Minum","Isi ulang botol minum agar tidak lupa minum saat fokus kerja."],
      ["makan","Makan","Soto ayam hangat dan sedikit sambal menemani jam istirahat siang."],
      ["pekerjaan","Pekerjaan","Koordinasi singkat lintas divisi untuk memastikan pengiriman aman."],
      ["diary","Diary","Beristirahat sepuluh menit tanpa layar membantu fokus kembali segar."],
      ["minum","Minum","Es teh tawar segar di sela cuaca siang yang cukup terik."],
      ["makan","Makan","Gado-gado lontong buatan warung belakang kampus siang ini."],
      ["pekerjaan","Pekerjaan","Melayani antrean pelanggan siang dengan ritme yang tetap tenang."],
      ["belajar","Belajar","Diskusi kelompok di perpustakaan untuk merampungkan tugas mingguan."],
      ["transport","Transport","Perjalanan mengunjungi dua lokasi proyek berjalan lebih cepat dari dugaan."],
      ["makan","Makan","Bekal nasi, ayam panggang, dan tumis buncis dari rumah."],
      ["pekerjaan","Pekerjaan","Merapikan arsip mingguan dan menyusun daftar tindak lanjut esok hari."],
      ["minum","Minum","Segelas air kelapa muda dingin pas sekali setelah keluar ruangan."],
      ["diary","Diary","Obrolan santai saat makan siang bikin suasana hari kerja lebih ringan."],
      ["makan","Makan","Pecel sayur hangat dan tempe goreng renyah di dekat kantor."],
      ["pekerjaan","Pekerjaan","Serah terima tugas antar shift berjalan lancar tanpa catatan tertinggal."]
    ]
  },
  {
    key: "malam", startMin: 1080, endMin: 1410,
    items: [
      ["makan","Makan","Makan malam sup sayur hangat dan ikan goreng bersama keluarga."],
      ["diary","Diary","Menutup hari dengan mencatat tiga hal kecil yang berjalan baik."],
      ["olahraga","Olahraga","Jalan kaki santai sore menuju malam untuk melepas penat kerja."],
      ["belajar","Belajar","Membaca satu bab buku nonfiksi sebelum bersiap istirahat malam."],
      ["minum","Minum","Teh jahe hangat tanpa gula setelah perjalanan pulang diguyur gerimis."],
      ["diary","Diary","Mencoba mengurangi layar ponsel satu jam sebelum tidur malam ini."],
      ["makan","Makan","Nasi hangat, omelet sayur, dan sambal tomat sederhana di rumah."],
      ["pekerjaan","Pekerjaan","Membereskan meja kerja dan menulis daftar tugas untuk besok pagi."],
      ["diary","Diary","Suasana malam terasa damai setelah semua urusan rumah selesai."],
      ["minum","Minum","Segelas air putih sebelum tidur supaya badan terasa segar besok."],
      ["olahraga","Olahraga","Peregangan punggung dan leher selama sepuluh menit setelah kerja duduk."],
      ["makan","Makan","Bubur kacang hijau hangat bersama keluarga di ruang tengah."],
      ["diary","Diary","Hari ini tidak sempurna, tetapi cukup banyak langkah kecil yang selesai."],
      ["minum","Minum","Teh chamomile hangat membantu pikiran lebih tenang menjelang tidur."]
    ]
  }
];

function seedPrng(seed) {
  let s = (Number(seed) || 20261228) >>> 0;
  return function() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function seedShuffle(arr, rand) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
  }
  return arr;
}
function seedTodayWib() {
  const d = new Date(Date.now() + 7 * 3600 * 1000);
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
}
function seedAddDays(dateKey, delta) {
  const p = String(dateKey).split("-").map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + delta));
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
}
function seedWibEpoch(dateKey, hour, minute, second) {
  const p = String(dateKey).split("-").map(Number);
  return Math.floor(Date.UTC(p[0], p[1] - 1, p[2], hour - 7, minute, second || 0) / 1000);
}
function seedNormSplit(raw) {
  const s = Math.max(0, Number(raw && raw.subuh !== undefined ? raw.subuh : 10) || 0);
  const p = Math.max(0, Number(raw && raw.pagi !== undefined ? raw.pagi : 20) || 0);
  const sg = Math.max(0, Number(raw && raw.siang !== undefined ? raw.siang : 40) || 0);
  const m = Math.max(0, Number(raw && raw.malam !== undefined ? raw.malam : 30) || 0);
  const sum = s + p + sg + m;
  if (sum <= 0) return { subuh: 10, pagi: 20, siang: 40, malam: 30 };
  const arr = [
    { k: "subuh", ex: (s / sum) * 100 },
    { k: "pagi", ex: (p / sum) * 100 },
    { k: "siang", ex: (sg / sum) * 100 },
    { k: "malam", ex: (m / sum) * 100 }
  ].map(x => ({ k: x.k, fl: Math.floor(x.ex), rem: x.ex - Math.floor(x.ex) }));
  let tot = arr.reduce((a, b) => a + b.fl, 0);
  const sorted = [...arr].sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < 100 - tot; i++) sorted[i % sorted.length].fl += 1;
  return { subuh: arr[0].fl, pagi: arr[1].fl, siang: arr[2].fl, malam: arr[3].fl };
}
function seedSplitByPct(total, pcts) {
  const keys = ["subuh","pagi","siang","malam"];
  const items = keys.map(k => ({ k, fl: Math.floor((total * pcts[k]) / 100), rem: ((total * pcts[k]) / 100) - Math.floor((total * pcts[k]) / 100) }));
  let sum = items.reduce((a, b) => a + b.fl, 0);
  const sorted = [...items].sort((a, b) => b.rem - a.rem);
  let i = 0;
  while (sum < total) { sorted[i % sorted.length].fl += 1; sum++; i++; }
  return { subuh: items[0].fl, pagi: items[1].fl, siang: items[2].fl, malam: items[3].fl };
}
function seedMakeUsers(prefix, count, startIdx, seedVal) {
  const rand = seedPrng(seedVal);
  const out = [];
  for (let i = 0; i < count; i++) {
    const seq = i + 1;
    const num = String(seq).padStart(3, "0");
    const first = SEED_BASE_FIRST[(i * 7 + Math.floor(rand() * 5)) % SEED_BASE_FIRST.length];
    const last = SEED_BASE_LAST[(i * 11 + Math.floor(rand() * 7)) % SEED_BASE_LAST.length];
    const city = SEED_CITIES[(i * 5 + Math.floor(rand() * 4)) % SEED_CITIES.length];
    const spec = SEED_ROLES[(i + Math.floor(rand() * 3)) % SEED_ROLES.length];
    const slug = (first + last).toLowerCase().replace(/[^a-z]/g, "");
    const username = prefix === "base" ? slug + num : slug + "_x" + num;
    const googleSub = prefix === "base" ? "__early_adopter_" + num + "__" : "__extra_seeder_" + num + "__";
    const isPub = seq % 10 === 1;
    const eCount = prefix === "base" ? 4 : (4 + (seq % 3));
    const samples = seedShuffle([...SEED_ENTRY_SAMPLES], rand).slice(0, eCount).map((s, si) => ({
      offsetDays: si % 6,
      time: s[0],
      category: s[1],
      amount: s[2],
      note: si === 0 ? s[3] + " (" + city + ")" : s[3],
      is_public: isPub && s[1] !== "menstrual" && s[1] !== "uang_masuk" && si < 2 ? 1 : 0
    }));
    out.push({
      index: startIdx + i,
      google_sub: googleSub,
      email: username + "@example.id",
      username,
      display_name: first + " " + last,
      bio: spec.bio + " Domisili " + city + ".",
      currency_code: seq % 25 === 0 ? "SGD" : (seq % 40 === 0 ? "USD" : "IDR"),
      is_public: isPub ? 1 : 0,
      cats: spec.cats,
      custom: spec.custom ? [spec.custom] : [],
      role: spec.role,
      createdOffset: 5 + (i % 50),
      entries: samples
    });
  }
  return out;
}
async function seedExecBatches(env, stmts) {
  const BATCH = 40;
  for (let i = 0; i < stmts.length; i += BATCH) {
    await env.DB.batch(stmts.slice(i, i + BATCH));
  }
}
async function seedReadStatus(env) {
  const ts = nowSec();
  const row = await env.DB.prepare(
    "SELECT " +
    "(SELECT COUNT(*) FROM users) AS users, " +
    "(SELECT COUNT(*) FROM users WHERE calendar_public = 1 OR timeline_public = 1) AS public_users, " +
    "(SELECT COUNT(*) FROM entries) AS entries, " +
    "(SELECT COUNT(*) FROM tenants) AS tenants, " +
    "(SELECT COUNT(*) FROM gariswaktu_cards) AS total_cards, " +
    "(SELECT COUNT(*) FROM gariswaktu_cards WHERE status = 'active' AND visibility_scope = 'public' AND created_at <= ?) AS live_public_cards, " +
    "(SELECT COUNT(*) FROM gariswaktu_cards WHERE status = 'active' AND created_at > ?) AS scheduled_future_cards, " +
    "(SELECT COUNT(*) FROM timeline_comments) AS comments"
  ).bind(ts, ts).first();
  return {
    target: "d1_live",
    users: Number(row && row.users || 0),
    public_users: Number(row && row.public_users || 0),
    entries: Number(row && row.entries || 0),
    tenants: Number(row && row.tenants || 0),
    total_cards: Number(row && row.total_cards || 0),
    live_public_cards: Number(row && row.live_public_cards || 0),
    scheduled_future_cards: Number(row && row.scheduled_future_cards || 0),
    comments: Number(row && row.comments || 0)
  };
}
async function seedApplyToD1(env, body) {
  const includeBase = body.includeBase !== false;
  const extraCount = Math.max(0, Math.min(500, Math.floor(Number(body.extraUsersCount || 0) || 0)));
  const includePlanned = body.includePlannedPosts !== false;
  if (!includeBase && extraCount === 0 && !includePlanned) {
    return { error: "Pilih minimal satu opsi seeder atau planned posts." };
  }
  const plannedMode = body.plannedMode === "total" ? "total" : "per_100_users";
  const postsPer100 = Math.max(30, Math.min(3000, Math.floor(Number(body.postsPer100Users || 900) || 900)));
  const days = Math.max(1, Math.min(90, Math.floor(Number(body.days || 30) || 30)));
  const seedVal = Number.isFinite(Number(body.seed)) ? Math.floor(Number(body.seed)) : 20261228;
  const startDate = (typeof body.startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.startDate.trim())) ? body.startDate.trim() : seedTodayWib();
  const pcts = seedNormSplit(body.timeSplit);

  const ts = nowSec();
  const baseUsers = seedMakeUsers("base", 100, 0, 20261228);
  const extraUsers = extraCount > 0 ? seedMakeUsers("extra", extraCount, 100, seedVal ^ 0x9e3779b9) : [];
  const toInsert = [...(includeBase ? baseUsers : []), ...extraUsers];
  const pool = toInsert.length > 0 ? toInsert : baseUsers;

  const stmts = [];
  let entriesAttempted = 0;

  for (const u of toInsert) {
    const cAt = ts - u.createdOffset * 86400;
    const uAt = ts - (u.index % 6) * 3600;
    stmts.push(
      env.DB.prepare(
        "INSERT OR IGNORE INTO users (google_sub, email, username, phone, alias_email_public, alias_phone_public, display_name, bio, avatar_url, lang, currency_code, calendar_public, timeline_public, hide_amounts_public, hide_menstrual_public, hidden_categories_public, enabled_categories, custom_categories, default_category_mode, default_category, last_used_category, admin_role, staff_permissions, allowed_tenant_ids, created_at, updated_at) VALUES (?, ?, ?, '', 0, 0, ?, ?, '', 'id', ?, ?, ?, 1, 1, '[\"menstrual\"]', ?, ?, 'last_used', ?, ?, 'none', '[]', '[]', ?, ?)"
      ).bind(
        u.google_sub, u.email, u.username, u.display_name, u.bio, u.currency_code,
        u.is_public, u.is_public, JSON.stringify(u.cats), JSON.stringify(u.custom),
        u.cats[0] || "diary", u.entries[0] ? u.entries[0].category : "diary", cAt, uAt
      )
    );
  }
  await seedExecBatches(env, stmts);
  stmts.length = 0;

  for (const u of toInsert) {
    for (const e of u.entries) {
      const eDate = seedAddDays(startDate, -e.offsetDays);
      const eTs = ts - e.offsetDays * 86400 - (u.index % 5) * 1800;
      stmts.push(
        env.DB.prepare(
          "INSERT INTO entries (user_id, entry_date, entry_time, category, amount, note, is_public, reader_count, created_at, updated_at) " +
          "SELECT u.id, ?, ?, ?, ?, ?, ?, 0, ?, ? FROM users u WHERE u.google_sub = ? " +
          "AND NOT EXISTS (SELECT 1 FROM entries ex WHERE ex.user_id = u.id AND ex.entry_date = ? AND ex.entry_time = ? AND ex.note = ?)"
        ).bind(eDate, e.time, e.category, e.amount, e.note, e.is_public, eTs, eTs, u.google_sub, eDate, e.time, e.note)
      );
      entriesAttempted++;
    }
  }
  if (includeBase) {
    for (const g of SEED_GROUPS) {
      const ownerSub = baseUsers[g.ownerIdx].google_sub;
      stmts.push(
        env.DB.prepare(
          "INSERT OR IGNORE INTO tenants (slug, name, kind, group_type, description, visibility_default, owner_user_id, created_at, updated_at) " +
          "SELECT ?, ?, ?, ?, ?, 'tenant', u.id, ?, ? FROM users u WHERE u.google_sub = ?"
        ).bind(g.slug, g.name, g.kind, g.group_type, g.desc, ts - 18 * 86400, ts - 1800, ownerSub)
      );
      const adminSet = new Set(g.adminIdx);
      const memSet = new Set([g.ownerIdx, ...g.adminIdx, ...g.memberIdx]);
      for (const mi of memSet) {
        const mSub = baseUsers[mi].google_sub;
        const role = mi === g.ownerIdx ? "owner" : (adminSet.has(mi) ? "admin" : "member");
        stmts.push(
          env.DB.prepare(
            "INSERT OR IGNORE INTO tenant_members (tenant_id, user_id, role, status, invited_by, joined_at, updated_at) " +
            "SELECT t.id, m.id, ?, 'active', NULL, ?, ? FROM tenants t JOIN users m ON m.google_sub = ? WHERE t.slug = ?"
          ).bind(role, ts - 14 * 86400, ts - 14 * 86400, mSub, g.slug)
        );
      }
    }
    const basePairs = [[0,1],[0,3],[0,6],[1,7],[2,8],[3,64],[4,10],[6,17],[20,21],[20,24],[35,36],[35,37],[36,39],[50,51],[50,52],[64,66],[65,67],[80,81],[82,83],[84,85]];
    for (const [ai, bi] of basePairs) {
      const aSub = baseUsers[ai].google_sub;
      const bSub = baseUsers[bi].google_sub;
      stmts.push(
        env.DB.prepare(
          "INSERT OR IGNORE INTO user_friends (user_id, friend_user_id, status, created_at) " +
          "SELECT a.id, b.id, 'active', ? FROM users a JOIN users b ON b.google_sub = ? WHERE a.google_sub = ?"
        ).bind(ts, bSub, aSub)
      );
      stmts.push(
        env.DB.prepare(
          "INSERT OR IGNORE INTO user_friends (user_id, friend_user_id, status, created_at) " +
          "SELECT b.id, a.id, 'active', ? FROM users a JOIN users b ON b.google_sub = ? WHERE a.google_sub = ?"
        ).bind(ts, bSub, aSub)
      );
    }
    // 20 initial public /gariswaktu cards so timeline looks alive immediately
    for (let i = 0; i < 20; i++) {
      const u = baseUsers[i];
      const bucket = SEED_PLANNED_BUCKETS[i % SEED_PLANNED_BUCKETS.length];
      const item = bucket.items[i % bucket.items.length];
      const eDate = seedAddDays(startDate, -(i % 3));
      const cTs = ts - (i + 1) * 1800;
      const timeStr = String(7 + (i % 14)).padStart(2, "0") + ":" + String((i * 13) % 60).padStart(2, "0");
      const alias = item[1] + " · " + timeStr;
      const entriesJson = JSON.stringify([{ time: timeStr, category: item[0], category_label: item[1], text: item[2] }]);
      stmts.push(
        env.DB.prepare(
          "INSERT INTO gariswaktu_cards (user_id, tenant_id, visibility_scope, entry_date, role, alias, date_label, entries_json, status, report_count, hidden_reason, created_at, updated_at) " +
          "SELECT u.id, NULL, 'public', ?, ?, ?, ?, ?, 'active', 0, '', ?, ? FROM users u WHERE u.google_sub = ? " +
          "AND NOT EXISTS (SELECT 1 FROM gariswaktu_cards gc WHERE gc.user_id = u.id AND gc.entry_date = ? AND gc.alias = ? AND gc.visibility_scope = 'public')"
        ).bind(eDate, u.role, alias, formatCoarseDateLabel(eDate), entriesJson, cTs, cTs, u.google_sub, eDate, alias)
      );
    }
  }
  await seedExecBatches(env, stmts);
  stmts.length = 0;

  let plannedAttempted = 0;
  const bucketCounts = { subuh: 0, pagi: 0, siang: 0, malam: 0 };
  if (includePlanned) {
    const rand = seedPrng(seedVal);
    const totalPlanned = plannedMode === "per_100_users"
      ? Math.max(1, Math.min(5000, Math.round((pool.length / 100) * postsPer100)))
      : Math.max(1, Math.min(5000, Math.floor(Number(body.totalPlannedPosts || 900) || 900)));
    const authorsPerDay = Math.max(1, Math.min(pool.length, Math.floor(Number(body.authorsPerDay || 20) || 20)));
    const basePerDay = Math.floor(totalPlanned / days);
    const remPerDay = totalPlanned - basePerDay * days;

    for (let dOff = 0; dOff < days; dOff++) {
      const dayTotal = basePerDay + (dOff < remPerDay ? 1 : 0);
      if (dayTotal <= 0) continue;
      const eDate = seedAddDays(startDate, dOff);
      const dateLabel = formatCoarseDateLabel(eDate);
      const chosenPool = seedShuffle([...pool], rand).slice(0, Math.min(authorsPerDay, dayTotal, pool.length));
      const assigns = [...chosenPool];
      while (assigns.length < dayTotal) {
        const extraPick = seedShuffle([...chosenPool], rand);
        for (const u of extraPick) {
          if (assigns.length >= dayTotal) break;
          assigns.push(u);
        }
      }
      seedShuffle(assigns, rand);
      const daySplit = seedSplitByPct(dayTotal, pcts);
      const slots = [];
      for (const bucket of SEED_PLANNED_BUCKETS) {
        const cnt = daySplit[bucket.key];
        const shuffledItems = seedShuffle([...bucket.items], rand);
        for (let k = 0; k < cnt; k++) {
          const min = bucket.startMin + Math.floor(rand() * (bucket.endMin - bucket.startMin + 1));
          const hr = Math.floor(min / 60);
          const mn = min % 60;
          const sc = Math.floor(rand() * 60);
          const timeStr = String(hr).padStart(2, "0") + ":" + String(mn).padStart(2, "0");
          const it = shuffledItems[k % shuffledItems.length];
          slots.push({ hr, mn, sc, timeStr, it });
          bucketCounts[bucket.key]++;
        }
      }
      slots.sort((a, b) => (a.hr * 60 + a.mn) - (b.hr * 60 + b.mn));
      for (let si = 0; si < slots.length; si++) {
        const sl = slots[si];
        const u = assigns[si];
        const pubTs = seedWibEpoch(eDate, sl.hr, sl.mn, sl.sc);
        const alias = sl.it[1] + " · " + sl.timeStr;
        const entriesJson = JSON.stringify([{ time: sl.timeStr, category: sl.it[0], category_label: sl.it[1], text: sl.it[2] }]);
        stmts.push(
          env.DB.prepare(
            "INSERT INTO gariswaktu_cards (user_id, tenant_id, visibility_scope, entry_date, role, alias, date_label, entries_json, status, report_count, hidden_reason, created_at, updated_at) " +
            "SELECT u.id, NULL, 'public', ?, ?, ?, ?, ?, 'active', 0, '', ?, ? FROM users u WHERE u.google_sub = ? " +
            "AND NOT EXISTS (SELECT 1 FROM gariswaktu_cards gc WHERE gc.user_id = u.id AND gc.entry_date = ? AND gc.alias = ? AND gc.visibility_scope = 'public' AND gc.created_at = ?)"
          ).bind(eDate, u.role, alias, dateLabel, entriesJson, pubTs, pubTs, u.google_sub, eDate, alias, pubTs)
        );
        plannedAttempted++;
      }
    }
    await seedExecBatches(env, stmts);
  }

  const after = await seedReadStatus(env);
  return {
    ok: true,
    target: "d1_live",
    applied: {
      usersAttempted: toInsert.length,
      entriesAttempted,
      groupsAttempted: includeBase ? SEED_GROUPS.length : 0,
      plannedAttempted,
      bucketCounts,
      bucketPercents: pcts,
      startDate,
      endDate: seedAddDays(startDate, days - 1)
    },
    counts: after
  };
}
`;
}
