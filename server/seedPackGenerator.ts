import {
  buildEarlyAdopterUsers,
  EARLY_ADOPTER_GROUPS,
  EARLY_ADOPTER_TIMELINE_CARDS,
  type EarlyAdopterUserSeed,
  type SeedCategory,
} from './earlyAdopters.ts';
import { checkSafeText, formatCoarseDateLabel, type GarisWaktuRole } from './gariswaktuRules.ts';

export type TimeBucketKey = 'subuh' | 'pagi' | 'siang' | 'malam';

export interface TimeSplitPercents {
  subuh: number;
  pagi: number;
  siang: number;
  malam: number;
}

export interface SeedPackOptions {
  includeBase?: boolean;
  extraUsersCount?: number;
  includePlannedPosts?: boolean;
  plannedMode?: 'per_100_users' | 'total';
  postsPer100Users?: number;
  totalPlannedPosts?: number;
  days?: number;
  authorsPerDay?: number;
  timeSplit?: Partial<TimeSplitPercents>;
  startDate?: string;
  seed?: number;
  dbName?: string;
}

export interface SeedPackStats {
  includeBase: boolean;
  baseUsers: number;
  extraUsers: number;
  totalUsersGenerated: number;
  userPoolForPlanned: number;
  entries: number;
  friendships: number;
  groups: number;
  baseTimelineCards: number;
  baseComments: number;
  includePlannedPosts: boolean;
  plannedMode: 'per_100_users' | 'total';
  postsPer100Users: number;
  plannedPosts: number;
  days: number;
  plannedStartDate: string;
  plannedEndDate: string;
  bucketPercents: TimeSplitPercents;
  bucketCounts: Record<TimeBucketKey, number>;
  uniqueAuthorsUsed: number;
  dailyAuthorsMin: number;
  dailyAuthorsMax: number;
  statementCount: number;
  sizeBytes: number;
}

export interface SeedPackResult {
  sql: string;
  statements: string[];
  filename: string;
  cliCommand: string;
  stats: SeedPackStats;
}

interface PlannedEntryTemplate {
  category: string;
  category_label: string;
  text: string;
}

interface TimeBucketSpec {
  key: TimeBucketKey;
  startMinute: number;
  endMinute: number;
  templates: PlannedEntryTemplate[];
}

export const DEFAULT_TIME_SPLIT: TimeSplitPercents = {
  subuh: 10,
  pagi: 20,
  siang: 40,
  malam: 30,
};

const TIME_BUCKETS: TimeBucketSpec[] = [
  {
    key: 'subuh',
    startMinute: 3 * 60 + 30, // 03:30 WIB
    endMinute: 5 * 60 + 59, // 05:59 WIB
    templates: [
      { category: 'minum', category_label: 'Minum', text: 'Segelas air hangat setelah bangun subuh biar tenggorokan nyaman.' },
      { category: 'olahraga', category_label: 'Olahraga', text: 'Peregangan ringan di teras rumah sebelum langit mulai terang.' },
      { category: 'diary', category_label: 'Diary', text: 'Suasana subuh tenang sekali, cocok untuk merapikan rencana hari ini.' },
      { category: 'minum', category_label: 'Minum', text: 'Air putih dulu sebelum menyeduh teh hangat di dapur.' },
      { category: 'olahraga', category_label: 'Olahraga', text: 'Jalan santai mengelilingi kompleks saat udara masih sejuk.' },
      { category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Mulai menyiapkan bahan dagangan lebih awal selagi jalanan sepi.' },
      { category: 'belajar', category_label: 'Belajar', text: 'Membaca ulang catatan singkat selama dua puluh menit di meja belajar.' },
      { category: 'diary', category_label: 'Diary', text: 'Bangun tanpa terburu-buru membuat pikiran terasa jauh lebih ringan.' },
      { category: 'makan', category_label: 'Makan', text: 'Roti panggang sederhana dan air hangat untuk mengawali pagi buta.' },
      { category: 'minum', category_label: 'Minum', text: 'Menyiapkan botol minum penuh sebelum berangkat shift paling pagi.' },
      { category: 'diary', category_label: 'Diary', text: 'Menulis tiga prioritas kecil supaya aktivitas hari ini tetap fokus.' },
      { category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Mengecek daftar barang yang harus dikirim di gelombang pertama.' },
      { category: 'olahraga', category_label: 'Olahraga', text: 'Lari pelan dua puluh menit sebelum lalu lintas mulai ramai.' },
      { category: 'diary', category_label: 'Diary', text: 'Bersyukur udara subuh hari ini terasa bersih dan sejuk.' },
      { category: 'minum', category_label: 'Minum', text: 'Teh tawar hangat menemani waktu hening sebelum rumah mulai sibuk.' },
    ],
  },
  {
    key: 'pagi',
    startMinute: 6 * 60, // 06:00 WIB
    endMinute: 10 * 60 + 59, // 10:59 WIB
    templates: [
      { category: 'makan', category_label: 'Makan', text: 'Sarapan nasi uduk hangat bersama keluarga sebelum berangkat aktivitas.' },
      { category: 'minum', category_label: 'Minum', text: 'Secangkir kopi hitam tanpa gula sambil membuka jadwal pagi.' },
      { category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Menyelesaikan rapat singkat tim untuk menyelaraskan target harian.' },
      { category: 'transport', category_label: 'Transport', text: 'Berangkat lebih pagi sehingga perjalanan ke kantor berjalan lancar.' },
      { category: 'makan', category_label: 'Makan', text: 'Bubur ayam polos dan teh hangat di dekat halte sebelum masuk kerja.' },
      { category: 'olahraga', category_label: 'Olahraga', text: 'Bersepeda santai mengitari taman kota sebelum matahari tinggi.' },
      { category: 'belajar', category_label: 'Belajar', text: 'Mengikuti kelas daring pagi dan merangkum poin penting di buku catatan.' },
      { category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Membuka kedai tepat waktu dan merapikan meja untuk pelanggan pertama.' },
      { category: 'minum', category_label: 'Minum', text: 'Menghabiskan satu gelas besar air mineral di sela persiapan pagi.' },
      { category: 'makan', category_label: 'Makan', text: 'Oatmeal pisang dan segelas air putih biar tenaga awet sampai siang.' },
      { category: 'diary', category_label: 'Diary', text: 'Pagi ini terasa produktif setelah berhasil merapikan meja kerja.' },
      { category: 'transport', category_label: 'Transport', text: 'Mengantar anak ke sekolah lalu lanjut belanja kebutuhan dapur.' },
      { category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Membalas pesan masuk penting sebelum fokus ke pekerjaan utama.' },
      { category: 'minum', category_label: 'Minum', text: 'Teh melati hangat sambil menunggu berkas pagi selesai dicetak.' },
      { category: 'makan', category_label: 'Makan', text: 'Telur rebus dan potongan buah pepaya segar untuk sarapan ringan.' },
      { category: 'belajar', category_label: 'Belajar', text: 'Mengerjakan latihan soal pagi selama setengah jam tanpa distraksi.' },
      { category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Memeriksa kondisi peralatan lapangan sebelum tim mulai bergerak.' },
      { category: 'diary', category_label: 'Diary', text: 'Sinar matahari pagi di jendela membuat suasana kerja lebih hangat.' },
      { category: 'olahraga', category_label: 'Olahraga', text: 'Berjalan kaki dari stasiun ke kantor sekitar lima belas menit.' },
      { category: 'makan', category_label: 'Makan', text: 'Lontong sayur hangat di warung langganan sebelum memulai shift.' },
    ],
  },
  {
    key: 'siang',
    startMinute: 11 * 60, // 11:00 WIB
    endMinute: 16 * 60 + 59, // 16:59 WIB
    templates: [
      { category: 'makan', category_label: 'Makan', text: 'Makan siang nasi rames sayur bening dan tahu goreng di kantin.' },
      { category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Menyelesaikan revisi dokumen utama sebelum tenggat sore tiba.' },
      { category: 'minum', category_label: 'Minum', text: 'Isi ulang botol minum agar tidak lupa minum saat fokus kerja.' },
      { category: 'makan', category_label: 'Makan', text: 'Soto ayam hangat dan sedikit sambal menemani jam istirahat siang.' },
      { category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Koordinasi singkat lintas divisi untuk memastikan pengiriman aman.' },
      { category: 'diary', category_label: 'Diary', text: 'Beristirahat sepuluh menit tanpa layar membantu fokus kembali segar.' },
      { category: 'minum', category_label: 'Minum', text: 'Es teh tawar segar di sela cuaca siang yang cukup terik.' },
      { category: 'makan', category_label: 'Makan', text: 'Gado-gado lontong buatan warung belakang kampus siang ini.' },
      { category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Melayani antrean pelanggan siang dengan ritme yang tetap tenang.' },
      { category: 'belajar', category_label: 'Belajar', text: 'Diskusi kelompok di perpustakaan untuk merampungkan tugas mingguan.' },
      { category: 'transport', category_label: 'Transport', text: 'Perjalanan mengunjungi dua lokasi proyek berjalan lebih cepat dari dugaan.' },
      { category: 'makan', category_label: 'Makan', text: 'Bekal nasi, ayam panggang, dan tumis buncis dari rumah.' },
      { category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Merapikan arsip mingguan dan menyusun daftar tindak lanjut esok hari.' },
      { category: 'minum', category_label: 'Minum', text: 'Segelas air kelapa muda dingin pas sekali setelah keluar ruangan.' },
      { category: 'diary', category_label: 'Diary', text: 'Obrolan santai saat makan siang bikin suasana hari kerja lebih ringan.' },
      { category: 'makan', category_label: 'Makan', text: 'Nasi goreng kampung porsi sedang setelah jadwal siang cukup padat.' },
      { category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Meninjau laporan progres mingguan dan mencatat bagian yang perlu dirapikan.' },
      { category: 'belajar', category_label: 'Belajar', text: 'Menonton materi pelatihan singkat saat jam istirahat siang.' },
      { category: 'minum', category_label: 'Minum', text: 'Kopi susu dingin porsi kecil untuk menemani sesi kerja sore.' },
      { category: 'makan', category_label: 'Makan', text: 'Pecel sayur hangat dan tempe goreng renyah di dekat kantor.' },
      { category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Serah terima tugas antar shift berjalan lancar tanpa catatan tertinggal.' },
      { category: 'diary', category_label: 'Diary', text: 'Cuaca mulai teduh menjelang sore, enak untuk tarik napas sebentar.' },
      { category: 'olahraga', category_label: 'Olahraga', text: 'Naik tangga beberapa lantai dan peregangan bahu di sela jam kerja.' },
      { category: 'makan', category_label: 'Makan', text: 'Mie kuah hangat dengan tambahan sayur sawi dan telur.' },
      { category: 'transport', category_label: 'Transport', text: 'Menjemput anak pulang sekolah lalu singgah sebentar membeli buah.' },
      { category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Menutup satu pekerjaan penting yang tertunda sejak awal pekan.' },
      { category: 'minum', category_label: 'Minum', text: 'Infused water lemon buatan sendiri di meja kerja sepanjang siang.' },
      { category: 'diary', category_label: 'Diary', text: 'Belajar menolak gangguan kecil membuat jam siang jauh lebih tenang.' },
    ],
  },
  {
    key: 'malam',
    startMinute: 18 * 60, // 18:00 WIB
    endMinute: 23 * 60 + 30, // 23:30 WIB
    templates: [
      { category: 'makan', category_label: 'Makan', text: 'Makan malam sup sayur hangat dan ikan goreng bersama keluarga.' },
      { category: 'diary', category_label: 'Diary', text: 'Menutup hari dengan mencatat tiga hal kecil yang berjalan baik.' },
      { category: 'olahraga', category_label: 'Olahraga', text: 'Jalan kaki santai sore menuju malam untuk melepas penat kerja.' },
      { category: 'belajar', category_label: 'Belajar', text: 'Membaca satu bab buku nonfiksi sebelum bersiap istirahat malam.' },
      { category: 'minum', category_label: 'Minum', text: 'Teh jahe hangat tanpa gula setelah perjalanan pulang diguyur gerimis.' },
      { category: 'diary', category_label: 'Diary', text: 'Mencoba mengurangi layar ponsel satu jam sebelum tidur malam ini.' },
      { category: 'makan', category_label: 'Makan', text: 'Nasi hangat, omelet sayur, dan sambal tomat sederhana di rumah.' },
      { category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Membereskan meja kerja dan menulis daftar tugas untuk besok pagi.' },
      { category: 'diary', category_label: 'Diary', text: 'Suasana malam terasa damai setelah semua urusan rumah selesai.' },
      { category: 'minum', category_label: 'Minum', text: 'Segelas air putih sebelum tidur supaya badan terasa segar besok.' },
      { category: 'olahraga', category_label: 'Olahraga', text: 'Peregangan punggung dan leher selama sepuluh menit setelah kerja duduk.' },
      { category: 'makan', category_label: 'Makan', text: 'Bubur kacang hijau hangat bersama keluarga di ruang tengah.' },
      { category: 'belajar', category_label: 'Belajar', text: 'Merapikan catatan kuliah dan menyiapkan berkas untuk sesi esok.' },
      { category: 'diary', category_label: 'Diary', text: 'Hari ini tidak sempurna, tetapi sudah cukup banyak langkah kecil yang selesai.' },
      { category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Mengecek stok bahan untuk operasional esok pagi sebelum toko tutup.' },
      { category: 'minum', category_label: 'Minum', text: 'Susu hangat sebelum istirahat setelah hari yang lumayan panjang.' },
      { category: 'makan', category_label: 'Makan', text: 'Capcay kuah hangat dan nasi putih porsi secukupnya malam ini.' },
      { category: 'diary', category_label: 'Diary', text: 'Mengobrol santai dengan keluarga membuat lelah hari ini terasa hilang.' },
      { category: 'transport', category_label: 'Transport', text: 'Sampai rumah dengan selamat setelah lalu lintas malam mulai lengang.' },
      { category: 'belajar', category_label: 'Belajar', text: 'Berlatih menulis ringkasan singkat untuk melatih kebiasaan mencatat.' },
      { category: 'diary', category_label: 'Diary', text: 'Menyiapkan pakaian dan tas untuk esok agar pagi terasa lebih santai.' },
      { category: 'minum', category_label: 'Minum', text: 'Teh chamomile hangat membantu pikiran lebih tenang menjelang tidur.' },
    ],
  },
];

const FRIEND_PAIRS: Array<[number, number]> = [
  [0, 1], [0, 3], [0, 6], [1, 7], [2, 8], [3, 64], [4, 10], [6, 17],
  [20, 21], [20, 24], [35, 36], [35, 37], [36, 39], [50, 51], [50, 52],
  [64, 66], [65, 67], [80, 81], [82, 83], [84, 85],
];

// Pools for generating additional varied Indonesian users (+100 / +200 / +300...)
const EXTRA_FIRST_NAMES = [
  'Aditya', 'Bima', 'Citra', 'Dewi', 'Eka', 'Farhan', 'Gita', 'Hafiz', 'Intan', 'Jefri',
  'Kartika', 'Lutfi', 'Maya', 'Naufal', 'Olivia', 'Putra', 'Qori', 'Rendra', 'Salsa', 'Tegar',
  'Utami', 'Vina', 'Wahyu', 'Yogi', 'Zahra', 'Angga', 'Bella', 'Daffa', 'Elsa', 'Fikri',
  'Galih', 'Hana', 'Irwan', 'Juli', 'Kevin', 'Laila', 'Mira', 'Nanda', 'Oky', 'Priska',
];
const EXTRA_LAST_NAMES = [
  'Pratama', 'Saputra', 'Wijaya', 'Kusuma', 'Nugraha', 'Hidayat', 'Setiawan', 'Purnama', 'Lestari', 'Ramadhani',
  'Santoso', 'Maulana', 'Permata', 'Utomo', 'Gunawan', 'Syahputra', 'Anggraini', 'Puspita', 'Kurniawan', 'Rahmawati',
  'Fadillah', 'Wibowo', 'Sari', 'Siregar', 'Nasution', 'Hakim', 'Handayani', 'Susanto', 'Prasetyo', 'Maharani',
];
const EXTRA_CITIES = [
  'Jakarta Selatan', 'Bandung', 'Surabaya', 'Yogyakarta', 'Semarang', 'Medan', 'Makassar', 'Denpasar',
  'Balikpapan', 'Malang', 'Palembang', 'Solo', 'Bogor', 'Bekasi', 'Tangerang', 'Depok',
  'Padang', 'Manado', 'Pontianak', 'Banjarmasin', 'Samarinda', 'Mataram', 'Pekanbaru', 'Batam',
];
const EXTRA_ROLES: Array<{
  role: GarisWaktuRole;
  bio: string;
  cats: SeedCategory[];
  custom?: {
    id: string;
    label: string;
    color: 'emerald' | 'sky' | 'indigo' | 'violet' | 'amber' | 'teal';
    amount_type: 'expense' | 'income' | 'none';
  };
}> = [
  { role: 'Karyawan', bio: 'Mencatat rutinitas kerja, jam makan siang, dan pengeluaran harian.', cats: ['makan', 'minum', 'belanja', 'transport', 'pekerjaan', 'diary'] },
  { role: 'Pekerja Lepas', bio: 'Pekerja lepas yang menjaga ritme kerja fleksibel dan arus kas proyek.', cats: ['makan', 'minum', 'uang_masuk', 'pekerjaan', 'olahraga', 'diary'], custom: { id: 'custom_proyek', label: 'Proyek', color: 'sky', amount_type: 'income' } },
  { role: 'Pedagang / Usaha Kecil', bio: 'Pelaku usaha kecil yang memisahkan catatan belanja bahan dan makan harian.', cats: ['makan', 'belanja', 'uang_masuk', 'pekerjaan', 'diary'], custom: { id: 'custom_stok', label: 'Restok', color: 'amber', amount_type: 'expense' } },
  { role: 'Mahasiswa', bio: 'Mahasiswa rantau pencatat jadwal kuliah, hemat makan, dan belajar.', cats: ['makan', 'minum', 'belanja', 'belajar', 'transport', 'diary'] },
  { role: 'Ibu Rumah Tangga', bio: 'Mengatur menu keluarga, belanja dapur, dan aktivitas rumah setiap hari.', cats: ['makan', 'belanja', 'minum', 'diary'], custom: { id: 'custom_dapur', label: 'Dapur', color: 'emerald', amount_type: 'expense' } },
  { role: 'Karyawan', bio: 'Pendidik yang gemar mencatat persiapan kelas dan refleksi sore.', cats: ['makan', 'minum', 'belajar', 'pekerjaan', 'diary'] },
  { role: 'Karyawan', bio: 'Mencatat pergantian jam tidur, makan, dan shift operasional.', cats: ['makan', 'minum', 'transport', 'pekerjaan', 'olahraga', 'diary'] },
  { role: 'Lainnya', bio: 'Pemilik usaha mandiri pencatat log operasional dan evaluasi mingguan.', cats: ['makan', 'belanja', 'uang_masuk', 'pekerjaan', 'diary'] },
];

const EXTRA_ENTRY_SAMPLES: Array<{ time: string; category: string; amount: number; note: string }> = [
  { time: '06:30', category: 'minum', amount: 0, note: 'Segelas air putih hangat dan persiapan jadwal hari ini.' },
  { time: '07:45', category: 'makan', amount: 18000, note: 'Sarapan roti telur dan teh hangat di rumah.' },
  { time: '08:20', category: 'transport', amount: 15000, note: 'Perjalanan pagi lancar menuju tempat aktivitas.' },
  { time: '09:30', category: 'pekerjaan', amount: 0, note: 'Fokus menyelesaikan tugas prioritas pertama tanpa distraksi.' },
  { time: '12:15', category: 'makan', amount: 25000, note: 'Makan siang nasi rames lauk ayam panggang dan sayur.' },
  { time: '14:10', category: 'minum', amount: 12000, note: 'Kopi susu dingin porsi kecil untuk menemani kerja siang.' },
  { time: '15:40', category: 'belanja', amount: 48000, note: 'Beli buah segar, susu UHT, dan kebutuhan rumah harian.' },
  { time: '16:50', category: 'belajar', amount: 0, note: 'Menyelesaikan satu modul catatan pendek selama tiga puluh menit.' },
  { time: '17:30', category: 'olahraga', amount: 0, note: 'Jalan kaki santai sore selama dua puluh lima menit.' },
  { time: '19:20', category: 'makan', amount: 22000, note: 'Makan malam sup bening hangat dan tempe goreng di rumah.' },
  { time: '20:45', category: 'diary', amount: 0, note: 'Merapikan catatan harian dan menyiapkan prioritas esok pagi.' },
  { time: '11:45', category: 'uang_masuk', amount: 185000, note: 'Pembayaran pesanan pelanggan selesai dicatat rapi.' },
];

function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace<T>(arr: T[], rand: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function sqlStr(value: string): string {
  const cleaned = String(value ?? '').replace(/\0/g, '');
  return `'${cleaned.replace(/'/g, "''")}'`;
}

export function getTodayWibDateKey(): string {
  const wibNow = new Date(Date.now() + 7 * 3600 * 1000);
  const y = wibNow.getUTCFullYear();
  const m = String(wibNow.getUTCMonth() + 1).padStart(2, '0');
  const d = String(wibNow.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function wibDateTimeToEpochSec(dateKey: string, hour: number, minute: number, second = 0): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utcMs = Date.UTC(y, m - 1, d, hour - 7, minute, second);
  return Math.floor(utcMs / 1000);
}

function formatHm(totalMinutes: number): { hour: number; minute: number; label: string } {
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  return {
    hour,
    minute,
    label: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}

function normalizeTimeSplit(raw?: Partial<TimeSplitPercents>): TimeSplitPercents {
  const s = Math.max(0, Number(raw?.subuh ?? DEFAULT_TIME_SPLIT.subuh) || 0);
  const p = Math.max(0, Number(raw?.pagi ?? DEFAULT_TIME_SPLIT.pagi) || 0);
  const sg = Math.max(0, Number(raw?.siang ?? DEFAULT_TIME_SPLIT.siang) || 0);
  const m = Math.max(0, Number(raw?.malam ?? DEFAULT_TIME_SPLIT.malam) || 0);
  const sum = s + p + sg + m;
  if (sum <= 0) return { ...DEFAULT_TIME_SPLIT };
  // Scale to exact 100% using largest-remainder integer rounding
  const entries: Array<{ key: TimeBucketKey; exact: number; floor: number; rem: number }> = [
    { key: 'subuh', exact: (s / sum) * 100, floor: 0, rem: 0 },
    { key: 'pagi', exact: (p / sum) * 100, floor: 0, rem: 0 },
    { key: 'siang', exact: (sg / sum) * 100, floor: 0, rem: 0 },
    { key: 'malam', exact: (m / sum) * 100, floor: 0, rem: 0 },
  ];
  let totalFloor = 0;
  for (const e of entries) {
    e.floor = Math.floor(e.exact);
    e.rem = e.exact - e.floor;
    totalFloor += e.floor;
  }
  const byRem = [...entries].sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < 100 - totalFloor; i++) {
    byRem[i % byRem.length].floor += 1;
  }
  const out: TimeSplitPercents = { subuh: 0, pagi: 0, siang: 0, malam: 0 };
  for (const e of entries) out[e.key] = e.floor;
  return out;
}

function splitCountByPercents(total: number, pcts: TimeSplitPercents): Record<TimeBucketKey, number> {
  const keys: TimeBucketKey[] = ['subuh', 'pagi', 'siang', 'malam'];
  const items = keys.map((key) => {
    const exact = (total * pcts[key]) / 100;
    const floor = Math.floor(exact);
    return { key, floor, rem: exact - floor };
  });
  let sum = items.reduce((acc, it) => acc + it.floor, 0);
  const byRem = [...items].sort((a, b) => b.rem - a.rem);
  let idx = 0;
  while (sum < total) {
    byRem[idx % byRem.length].floor += 1;
    sum += 1;
    idx += 1;
  }
  const out: Record<TimeBucketKey, number> = { subuh: 0, pagi: 0, siang: 0, malam: 0 };
  for (const it of items) out[it.key] = it.floor;
  return out;
}

function splitTotalAcrossDays(total: number, days: number): number[] {
  const base = Math.floor(total / days);
  const rem = total - base * days;
  return Array.from({ length: days }, (_, i) => base + (i < rem ? 1 : 0));
}

function generateExtraUsers(count: number, startIndex: number, seed: number): EarlyAdopterUserSeed[] {
  const rand = createPrng(seed ^ 0x9e3779b9);
  const users: EarlyAdopterUserSeed[] = [];
  for (let i = 0; i < count; i++) {
    const seq = i + 1;
    const num = String(seq).padStart(3, '0');
    const first = EXTRA_FIRST_NAMES[(i * 7 + Math.floor(rand() * 5)) % EXTRA_FIRST_NAMES.length];
    const last = EXTRA_LAST_NAMES[(i * 11 + Math.floor(rand() * 7)) % EXTRA_LAST_NAMES.length];
    const city = EXTRA_CITIES[(i * 5 + Math.floor(rand() * 4)) % EXTRA_CITIES.length];
    const profileSpec = EXTRA_ROLES[(i + Math.floor(rand() * 3)) % EXTRA_ROLES.length];
    const slugFirst = first.toLowerCase().replace(/[^a-z]/g, '');
    const slugLast = last.toLowerCase().replace(/[^a-z]/g, '');
    const username = `${slugFirst}${slugLast}_${num}`;
    const isPublic = seq % 10 === 1; // ~10% public opt-in, 90% private by default
    const entryCount = 4 + (seq % 3); // 4, 5, or 6 varied entries per user
    const shuffledSamples = shuffleInPlace([...EXTRA_ENTRY_SAMPLES], rand);
    const entries = shuffledSamples.slice(0, entryCount).map((s, sIdx) => ({
      offsetDays: sIdx % 7,
      time: s.time,
      category: s.category,
      amount: s.amount,
      note: sIdx === 0 ? `${s.note} (${city})` : s.note,
      is_public: Boolean(isPublic && s.category !== 'menstrual' && s.category !== 'uang_masuk' && sIdx < 2),
    }));

    users.push({
      index: startIndex + i,
      google_sub: `__extra_seeder_${num}__`,
      email: `${username}@example.id`,
      username,
      display_name: `${first} ${last}`,
      bio: `${profileSpec.bio} Domisili ${city}.`,
      currency_code: seq % 25 === 0 ? 'SGD' : seq % 40 === 0 ? 'USD' : 'IDR',
      calendar_public: isPublic,
      timeline_public: isPublic,
      hide_amounts_public: true,
      hide_menstrual_public: true,
      enabled_categories: [...profileSpec.cats],
      custom_categories: profileSpec.custom ? [{ ...profileSpec.custom }] : [],
      default_category: profileSpec.cats[0] || 'diary',
      role: profileSpec.role,
      createdOffsetDays: 3 + (i % 60),
      entries,
    });
  }
  return users;
}

export function buildSeedPack(rawOpts: SeedPackOptions = {}): SeedPackResult {
  const includeBase = rawOpts.includeBase !== false;
  const extraUsersCount = Math.max(0, Math.min(500, Math.floor(Number(rawOpts.extraUsersCount ?? 0) || 0)));
  const includePlannedPosts = rawOpts.includePlannedPosts !== false;
  const plannedMode: 'per_100_users' | 'total' =
    rawOpts.plannedMode === 'total' ? 'total' : 'per_100_users';
  const postsPer100Users = Math.max(30, Math.min(3000, Math.floor(Number(rawOpts.postsPer100Users ?? 900) || 900)));
  const days = Math.max(1, Math.min(90, Math.floor(Number(rawOpts.days ?? 30) || 30)));
  const seed = Number.isFinite(Number(rawOpts.seed)) ? Math.floor(Number(rawOpts.seed)) : 20261228;
  const startDate =
    rawOpts.startDate && /^\d{4}-\d{2}-\d{2}$/.test(rawOpts.startDate)
      ? rawOpts.startDate
      : getTodayWibDateKey();
  const dbName = (rawOpts.dbName || 'logsmyid-db').trim() || 'logsmyid-db';
  const bucketPercents = normalizeTimeSplit(rawOpts.timeSplit);

  const nowSec = Math.floor(Date.now() / 1000);
  const rand = createPrng(seed);
  const baseUsers = buildEarlyAdopterUsers(nowSec);
  const extraUsers = extraUsersCount > 0 ? generateExtraUsers(extraUsersCount, baseUsers.length, seed) : [];

  const usersToInsert: EarlyAdopterUserSeed[] = [
    ...(includeBase ? baseUsers : []),
    ...extraUsers,
  ];
  // Pool for planned posts: if user skipped base & extra, assume base 100 users already exist in D1
  const authorPool: EarlyAdopterUserSeed[] =
    usersToInsert.length > 0 ? usersToInsert : baseUsers;

  const computedTotalPlanned = includePlannedPosts
    ? plannedMode === 'per_100_users'
      ? Math.max(1, Math.min(5000, Math.round((authorPool.length / 100) * postsPer100Users)))
      : Math.max(1, Math.min(5000, Math.floor(Number(rawOpts.totalPlannedPosts ?? 900) || 900)))
    : 0;

  const requestedAuthorsPerDay = Math.floor(Number(rawOpts.authorsPerDay ?? 20) || 20);
  const effectiveAuthorsPerDay = Math.max(1, Math.min(authorPool.length, requestedAuthorsPerDay));

  const statements: string[] = [];
  const subByIndex = new Map<number, string>();
  for (const u of baseUsers) subByIndex.set(u.index, u.google_sub);

  let entriesInserted = 0;
  let friendshipsInserted = 0;
  let baseCommentsInserted = 0;

  // 1. Insert users (base 100 + optional extra pack)
  for (const u of usersToInsert) {
    const createdAt = nowSec - u.createdOffsetDays * 86400;
    const updatedAt = nowSec - (u.index % 6) * 3600;
    statements.push(
      `INSERT OR IGNORE INTO users (google_sub, email, username, phone, alias_email_public, alias_phone_public, display_name, bio, avatar_url, lang, currency_code, calendar_public, timeline_public, hide_amounts_public, hide_menstrual_public, hidden_categories_public, enabled_categories, custom_categories, default_category_mode, default_category, last_used_category, admin_role, staff_permissions, allowed_tenant_ids, created_at, updated_at) VALUES (${sqlStr(u.google_sub)}, ${sqlStr(u.email)}, ${sqlStr(u.username)}, '', 0, 0, ${sqlStr(u.display_name)}, ${sqlStr(u.bio)}, '', 'id', ${sqlStr(u.currency_code)}, ${u.calendar_public ? 1 : 0}, ${u.timeline_public ? 1 : 0}, ${u.hide_amounts_public ? 1 : 0}, ${u.hide_menstrual_public ? 1 : 0}, '["menstrual"]', ${sqlStr(JSON.stringify(u.enabled_categories))}, ${sqlStr(JSON.stringify(u.custom_categories))}, 'last_used', ${sqlStr(u.default_category)}, ${sqlStr(u.entries[0]?.category || u.default_category)}, 'none', '[]', '[]', ${createdAt}, ${updatedAt});`,
    );
  }

  // 2. Insert personal entries for inserted users
  for (const u of usersToInsert) {
    for (const e of u.entries) {
      const entryDate = addDaysToDateKey(startDate, -e.offsetDays);
      const createdAt = nowSec - e.offsetDays * 86400 - (u.index % 5) * 1800;
      statements.push(
        `INSERT INTO entries (user_id, entry_date, entry_time, category, amount, note, is_public, reader_count, created_at, updated_at) SELECT u.id, ${sqlStr(entryDate)}, ${sqlStr(e.time)}, ${sqlStr(e.category)}, ${Number(e.amount) || 0}, ${sqlStr(e.note)}, ${e.is_public ? 1 : 0}, 0, ${createdAt}, ${createdAt} FROM users u WHERE u.google_sub = ${sqlStr(u.google_sub)} AND NOT EXISTS (SELECT 1 FROM entries ex WHERE ex.user_id = u.id AND ex.entry_date = ${sqlStr(entryDate)} AND ex.entry_time = ${sqlStr(e.time)} AND ex.note = ${sqlStr(e.note)});`,
      );
      entriesInserted++;
    }
  }

  // 3. Base friendships, 6 groups, 26 initial /gariswaktu cards, 7 comments
  if (includeBase) {
    for (const [aIdx, bIdx] of FRIEND_PAIRS) {
      const aSub = subByIndex.get(aIdx);
      const bSub = subByIndex.get(bIdx);
      if (!aSub || !bSub || aSub === bSub) continue;
      statements.push(
        `INSERT OR IGNORE INTO user_friends (user_id, friend_user_id, status, created_at) SELECT a.id, b.id, 'active', ${nowSec} FROM users a JOIN users b ON b.google_sub = ${sqlStr(bSub)} WHERE a.google_sub = ${sqlStr(aSub)};`,
      );
      statements.push(
        `INSERT OR IGNORE INTO user_friends (user_id, friend_user_id, status, created_at) SELECT b.id, a.id, 'active', ${nowSec} FROM users a JOIN users b ON b.google_sub = ${sqlStr(bSub)} WHERE a.google_sub = ${sqlStr(aSub)};`,
      );
      friendshipsInserted += 2;
    }

    for (const g of EARLY_ADOPTER_GROUPS) {
      const ownerSub = subByIndex.get(g.ownerIndex);
      if (!ownerSub) continue;
      const gCreated = nowSec - 18 * 86400;
      const gUpdated = nowSec - 1800;
      statements.push(
        `INSERT OR IGNORE INTO tenants (slug, name, kind, group_type, description, visibility_default, owner_user_id, created_at, updated_at) SELECT ${sqlStr(g.slug)}, ${sqlStr(g.name)}, ${sqlStr(g.kind)}, ${sqlStr(g.group_type)}, ${sqlStr(g.description)}, ${sqlStr(g.visibility_default)}, u.id, ${gCreated}, ${gUpdated} FROM users u WHERE u.google_sub = ${sqlStr(ownerSub)};`,
      );

      const adminSet = new Set(g.adminIndices);
      const memberSet = new Set<number>([g.ownerIndex, ...g.adminIndices, ...g.memberIndices]);
      for (const mIdx of memberSet) {
        const memSub = subByIndex.get(mIdx);
        if (!memSub) continue;
        const role = mIdx === g.ownerIndex ? 'owner' : adminSet.has(mIdx) ? 'admin' : 'member';
        const joinedAt = nowSec - 14 * 86400;
        statements.push(
          `INSERT OR IGNORE INTO tenant_members (tenant_id, user_id, role, status, invited_by, joined_at, updated_at) SELECT t.id, m.id, ${sqlStr(role)}, 'active', ${mIdx === g.ownerIndex ? 'NULL' : `(SELECT id FROM users WHERE google_sub = ${sqlStr(ownerSub)} LIMIT 1)`}, ${joinedAt}, ${joinedAt} FROM tenants t JOIN users m ON m.google_sub = ${sqlStr(memSub)} WHERE t.slug = ${sqlStr(g.slug)};`,
        );
      }
    }

    for (let i = 0; i < EARLY_ADOPTER_TIMELINE_CARDS.length; i++) {
      const c = EARLY_ADOPTER_TIMELINE_CARDS[i];
      const ownerSub = subByIndex.get(c.ownerIndex);
      if (!ownerSub) continue;
      const entryDate = addDaysToDateKey(startDate, -c.offsetDays);
      const createdAt = nowSec - c.offsetDays * 86400 - (i + 1) * 1400;
      const alias = `${c.category_label} · ${c.time}`;
      const dateLabel = formatCoarseDateLabel(entryDate);
      const entriesJson = JSON.stringify([
        {
          time: c.time,
          category: c.category,
          category_label: c.category_label,
          text: c.text,
        },
      ]);
      const tenantExpr = c.groupSlug
        ? `(SELECT id FROM tenants WHERE slug = ${sqlStr(c.groupSlug)} LIMIT 1)`
        : 'NULL';

      statements.push(
        `INSERT INTO gariswaktu_cards (user_id, tenant_id, visibility_scope, entry_date, role, alias, date_label, entries_json, status, report_count, hidden_reason, created_at, updated_at) SELECT u.id, ${tenantExpr}, ${sqlStr(c.visibility_scope)}, ${sqlStr(entryDate)}, ${sqlStr(c.role)}, ${sqlStr(alias)}, ${sqlStr(dateLabel)}, ${sqlStr(entriesJson)}, 'active', 0, '', ${createdAt}, ${createdAt} FROM users u WHERE u.google_sub = ${sqlStr(ownerSub)} AND NOT EXISTS (SELECT 1 FROM gariswaktu_cards gc WHERE gc.user_id = u.id AND gc.entry_date = ${sqlStr(entryDate)} AND gc.alias = ${sqlStr(alias)} AND gc.visibility_scope = ${sqlStr(c.visibility_scope)});`,
      );

      for (const cm of c.comments) {
        const authorSub = subByIndex.get(cm.authorIndex);
        if (!authorSub) continue;
        const cTs = createdAt + 900;
        statements.push(
          `INSERT INTO timeline_comments (tenant_id, card_id, owner_user_id, author_user_id, body_text, admin_status, owner_status, created_at, updated_at, moderated_at, moderated_by, published_at) SELECT gc.tenant_id, gc.id, gc.user_id, au.id, ${sqlStr(cm.body_text)}, ${sqlStr(cm.admin_status)}, ${sqlStr(cm.owner_status)}, ${cTs}, ${cTs}, ${cm.admin_status === 'approved' ? cTs + 120 : 'NULL'}, ${cm.admin_status === 'approved' ? "'system-review'" : "''"}, ${cm.owner_status === 'published' ? cTs + 240 : 'NULL'} FROM gariswaktu_cards gc JOIN users ou ON ou.id = gc.user_id AND ou.google_sub = ${sqlStr(ownerSub)} JOIN users au ON au.google_sub = ${sqlStr(authorSub)} WHERE gc.entry_date = ${sqlStr(entryDate)} AND gc.alias = ${sqlStr(alias)} AND gc.visibility_scope = ${sqlStr(c.visibility_scope)} AND NOT EXISTS (SELECT 1 FROM timeline_comments tc WHERE tc.card_id = gc.id AND tc.author_user_id = au.id AND tc.body_text = ${sqlStr(cm.body_text)});`,
        );
        baseCommentsInserted++;
      }
    }
  }

  // 4. Optional Scheduled Planned Public /gariswaktu Cards
  const bucketCounts: Record<TimeBucketKey, number> = {
    subuh: 0,
    pagi: 0,
    siang: 0,
    malam: 0,
  };
  const allAuthorsUsed = new Set<string>();
  let dailyAuthorsMin = Infinity;
  let dailyAuthorsMax = 0;
  let plannedPostsInserted = 0;

  if (includePlannedPosts && computedTotalPlanned > 0) {
    const perDayTotals = splitTotalAcrossDays(computedTotalPlanned, days);

    for (let dayOffset = 0; dayOffset < days; dayOffset++) {
      const dayTotal = perDayTotals[dayOffset];
      if (dayTotal <= 0) continue;

      const entryDate = addDaysToDateKey(startDate, dayOffset);
      const dateLabel = formatCoarseDateLabel(entryDate);

      // Select up to effectiveAuthorsPerDay unique random users, then fill remaining slots round-robin
      const poolCopy = shuffleInPlace([...authorPool], rand);
      const targetAuthorsCount = Math.min(effectiveAuthorsPerDay, dayTotal, poolCopy.length);
      const selectedAuthors = poolCopy.slice(0, targetAuthorsCount);
      const authorAssignments: EarlyAdopterUserSeed[] = [...selectedAuthors];
      while (authorAssignments.length < dayTotal) {
        const extraPick = shuffleInPlace([...selectedAuthors], rand);
        for (const u of extraPick) {
          if (authorAssignments.length >= dayTotal) break;
          authorAssignments.push(u);
        }
      }
      shuffleInPlace(authorAssignments, rand);

      const dayAuthorSubs = new Set(authorAssignments.map((u) => u.google_sub));
      dailyAuthorsMin = Math.min(dailyAuthorsMin, dayAuthorSubs.size);
      dailyAuthorsMax = Math.max(dailyAuthorsMax, dayAuthorSubs.size);
      for (const s of dayAuthorSubs) allAuthorsUsed.add(s);

      const dayBucketSplit = splitCountByPercents(dayTotal, bucketPercents);
      const daySlots: Array<{
        hour: number;
        minute: number;
        second: number;
        timeLabel: string;
        template: PlannedEntryTemplate;
      }> = [];

      for (const bucket of TIME_BUCKETS) {
        const countForBucket = dayBucketSplit[bucket.key];
        if (countForBucket <= 0) continue;
        const shuffledTemplates = shuffleInPlace([...bucket.templates], rand);
        const chosenMinutes = new Set<number>();

        for (let k = 0; k < countForBucket; k++) {
          let m = bucket.startMinute + Math.floor(rand() * (bucket.endMinute - bucket.startMinute + 1));
          let tries = 0;
          while (chosenMinutes.has(m) && tries < 40) {
            m = bucket.startMinute + Math.floor(rand() * (bucket.endMinute - bucket.startMinute + 1));
            tries++;
          }
          chosenMinutes.add(m);
          const hm = formatHm(m);
          const template = shuffledTemplates[k % shuffledTemplates.length];
          const safety = checkSafeText(template.text, 500);
          if (!safety.ok) {
            throw new Error(`Planned post template failed safety filter (${safety.reason}): ${template.text}`);
          }
          daySlots.push({
            hour: hm.hour,
            minute: hm.minute,
            second: Math.floor(rand() * 60),
            timeLabel: hm.label,
            template,
          });
          bucketCounts[bucket.key]++;
        }
      }

      daySlots.sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));

      for (let sIdx = 0; sIdx < daySlots.length; sIdx++) {
        const slot = daySlots[sIdx];
        const userSeed = authorAssignments[sIdx];
        const publishTs = wibDateTimeToEpochSec(entryDate, slot.hour, slot.minute, slot.second);
        const alias = `${slot.template.category_label} · ${slot.timeLabel}`;
        const entriesJson = JSON.stringify([
          {
            time: slot.timeLabel,
            category: slot.template.category,
            category_label: slot.template.category_label,
            text: slot.template.text,
          },
        ]);

        statements.push(
          `INSERT INTO gariswaktu_cards (user_id, tenant_id, visibility_scope, entry_date, role, alias, date_label, entries_json, status, report_count, hidden_reason, created_at, updated_at) SELECT u.id, NULL, 'public', ${sqlStr(entryDate)}, ${sqlStr(userSeed.role)}, ${sqlStr(alias)}, ${sqlStr(dateLabel)}, ${sqlStr(entriesJson)}, 'active', 0, '', ${publishTs}, ${publishTs} FROM users u WHERE u.google_sub = ${sqlStr(userSeed.google_sub)} AND NOT EXISTS (SELECT 1 FROM gariswaktu_cards gc WHERE gc.user_id = u.id AND gc.entry_date = ${sqlStr(entryDate)} AND gc.alias = ${sqlStr(alias)} AND gc.visibility_scope = 'public' AND gc.created_at = ${publishTs});`,
        );
        plannedPostsInserted++;
      }
    }
  }

  const endDate = addDaysToDateKey(startDate, days - 1);
  const filename =
    !includeBase && extraUsersCount === 0 && includePlannedPosts
      ? `seed-d1-planned-${plannedPostsInserted}.sql`
      : includeBase && extraUsersCount === 0 && plannedPostsInserted === 900 && days === 30
        ? 'seed-d1-live.sql'
        : `seed-d1-${usersToInsert.length}u-${plannedPostsInserted}p.sql`;

  const header = [
    '-- logs.my.id — Configurable Idempotent Cloudflare D1 Seed Pack',
    `-- Generated with seed=${seed}, start=${startDate}, days=${days} (${startDate} .. ${endDate}, WIB / UTC+7)`,
    `-- Options: includeBase=${includeBase}, extraUsers=${extraUsersCount}, includePlannedPosts=${includePlannedPosts}, plannedMode=${plannedMode}`,
    `-- Summary: ${usersToInsert.length} users inserted, ${entriesInserted} entries, ${friendshipsInserted} friendship edges, ${includeBase ? EARLY_ADOPTER_GROUPS.length : 0} groups, ${includeBase ? EARLY_ADOPTER_TIMELINE_CARDS.length : 0} initial cards, ${baseCommentsInserted} comments`,
    `-- Planned /gariswaktu public: ${plannedPostsInserted} cards (${dailyAuthorsMin === Infinity ? 0 : dailyAuthorsMin}-${dailyAuthorsMax} unique authors/day, ${allAuthorsUsed.size}/${authorPool.length} pool users used)`,
    `-- Time split (WIB): subuh=${bucketCounts.subuh} (${bucketPercents.subuh}%), pagi=${bucketCounts.pagi} (${bucketPercents.pagi}%), siang=${bucketCounts.siang} (${bucketPercents.siang}%), malam=${bucketCounts.malam} (${bucketPercents.malam}%)`,
    '-- Safe to re-run (uses INSERT OR IGNORE / WHERE NOT EXISTS). Future cards auto-unlock when created_at <= nowSec().',
    '',
  ].join('\n');

  const sql = `${header}${statements.join('\n')}\n`;
  const sizeBytes = Buffer.byteLength(sql, 'utf8');
  const cliCommand = `npx wrangler d1 execute ${dbName} --remote --file=./${filename}`;

  return {
    sql,
    statements,
    filename,
    cliCommand,
    stats: {
      includeBase,
      baseUsers: includeBase ? baseUsers.length : 0,
      extraUsers: extraUsers.length,
      totalUsersGenerated: usersToInsert.length,
      userPoolForPlanned: authorPool.length,
      entries: entriesInserted,
      friendships: friendshipsInserted,
      groups: includeBase ? EARLY_ADOPTER_GROUPS.length : 0,
      baseTimelineCards: includeBase ? EARLY_ADOPTER_TIMELINE_CARDS.length : 0,
      baseComments: baseCommentsInserted,
      includePlannedPosts,
      plannedMode,
      postsPer100Users,
      plannedPosts: plannedPostsInserted,
      days,
      plannedStartDate: startDate,
      plannedEndDate: endDate,
      bucketPercents,
      bucketCounts,
      uniqueAuthorsUsed: allAuthorsUsed.size,
      dailyAuthorsMin: dailyAuthorsMin === Infinity ? 0 : dailyAuthorsMin,
      dailyAuthorsMax,
      statementCount: statements.length,
      sizeBytes,
    },
  };
}
