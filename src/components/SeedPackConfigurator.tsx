import { useMemo, useState } from 'react';
import { Check, Copy, Database, Download, Loader2, Sparkles } from 'lucide-react';
import type { UiLang } from '../types';

interface TimeSplit {
  subuh: number;
  pagi: number;
  siang: number;
  malam: number;
}

interface GeneratedPackStats {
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
  bucketPercents: TimeSplit;
  bucketCounts: TimeSplit;
  uniqueAuthorsUsed: number;
  dailyAuthorsMin: number;
  dailyAuthorsMax: number;
  statementCount: number;
  sizeBytes: number;
}

interface GeneratedPackResponse {
  filename: string;
  cliCommand: string;
  sql: string;
  stats: GeneratedPackStats;
}

interface SeedPackConfiguratorProps {
  lang: UiLang;
  databaseName?: string;
}

function getTodayWib(): string {
  const wib = new Date(Date.now() + 7 * 3600 * 1000);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const d = String(wib.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function SeedPackConfigurator({
  lang,
  databaseName = 'logsmyid-db',
}: SeedPackConfiguratorProps) {
  const isEn = lang === 'en';

  const [includeBase, setIncludeBase] = useState(true);
  const [enableExtraUsers, setEnableExtraUsers] = useState(false);
  const [extraUsersCount, setExtraUsersCount] = useState(100);
  const [includePlannedPosts, setIncludePlannedPosts] = useState(true);
  const [plannedMode, setPlannedMode] = useState<'per_100_users' | 'total'>('per_100_users');
  const [postsPer100Users, setPostsPer100Users] = useState(900);
  const [totalPlannedPosts, setTotalPlannedPosts] = useState(900);
  const [days, setDays] = useState(30);
  const [authorsPerDay, setAuthorsPerDay] = useState(20);
  const [startDate, setStartDate] = useState(getTodayWib);
  const [seed, setSeed] = useState(20261228);
  const [timeSplit, setTimeSplit] = useState<TimeSplit>({
    subuh: 10,
    pagi: 20,
    siang: 40,
    malam: 30,
  });

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [pack, setPack] = useState<GeneratedPackResponse | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const effectiveExtraUsers = enableExtraUsers ? Math.max(0, Math.min(500, extraUsersCount)) : 0;
  const splitSum = timeSplit.subuh + timeSplit.pagi + timeSplit.siang + timeSplit.malam;

  const estimate = useMemo(() => {
    const baseCount = includeBase ? 100 : 0;
    const usersToInsert = baseCount + effectiveExtraUsers;
    const pool = usersToInsert > 0 ? usersToInsert : 100;
    const plannedTotal = includePlannedPosts
      ? plannedMode === 'per_100_users'
        ? Math.min(5000, Math.round((pool / 100) * postsPer100Users))
        : Math.min(5000, Math.max(1, totalPlannedPosts))
      : 0;
    const avgPerDay = days > 0 ? Math.round((plannedTotal / days) * 10) / 10 : 0;
    const estEntries = (includeBase ? 400 : 0) + effectiveExtraUsers * 5;
    return {
      usersToInsert,
      pool,
      plannedTotal,
      avgPerDay,
      estEntries,
      effAuthors: Math.min(pool, Math.max(1, authorsPerDay)),
    };
  }, [
    includeBase,
    effectiveExtraUsers,
    includePlannedPosts,
    plannedMode,
    postsPer100Users,
    totalPlannedPosts,
    days,
    authorsPerDay,
  ]);

  const nothingSelected = !includeBase && effectiveExtraUsers === 0 && !includePlannedPosts;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const downloadSql = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'application/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleGenerate = async () => {
    if (nothingSelected) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/seed-bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          includeBase,
          extraUsersCount: effectiveExtraUsers,
          includePlannedPosts,
          plannedMode,
          postsPer100Users,
          totalPlannedPosts,
          days,
          authorsPerDay,
          startDate,
          seed,
          timeSplit,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(
          String(
            data?.error ||
              (isEn ? 'Failed to generate seed SQL pack.' : 'Gagal membuat paket SQL seeder.'),
          ),
        );
        return;
      }
      setPack(data as GeneratedPackResponse);
    } catch {
      setErrorMsg(
        isEn
          ? 'Seed generator endpoint (/api/seed-bundle) is available on the local development server. You can also run npm run db:seed:generate from the repository.'
          : 'Endpoint pembuat paket seed (/api/seed-bundle) tersedia di server pengembangan lokal. Dari repositori, Anda juga dapat menjalankan npm run db:seed:generate.',
      );
    } finally {
      setLoading(false);
    }
  };

  const updateSplit = (key: keyof TimeSplit, value: number) => {
    setTimeSplit((prev) => ({
      ...prev,
      [key]: Math.max(0, Math.min(100, Number.isFinite(value) ? Math.floor(value) : 0)),
    }));
  };

  const formatNum = (n: number) => n.toLocaleString(isEn ? 'en-US' : 'id-ID');

  return (
    <section className="bg-white border border-slate-200 rounded-[14px] overflow-hidden">
      <div className="px-4 sm:px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 mb-1">
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            {isEn ? 'Optional D1 Seeder & Content Schedule' : 'Opsi Bootstrap Seeder & Jadwal Konten D1'}
          </div>
          <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900">
            {isEn
              ? 'Initial Seeder Pack & Random Planned Posts'
              : 'Paket Seeder Awal & Random Planned Posts'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl leading-relaxed">
            {isEn
              ? 'Choose whether to seed D1 on first bootstrap, add extra synthetic users with varied logs, and schedule random public /gariswaktu entries that auto-unlock at their target time.'
              : 'Tentukan apakah Anda ingin memasukkan data seeder pertama kali ke D1, menambah paket user baru dengan variasi entri, serta menyusun jadwal random entri publik /gariswaktu yang otomatis tayang sesuai jamnya.'}
          </p>
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-5">
        {/* Option 1: Initial Base Seeder */}
        <label className="flex items-start justify-between gap-4 p-3.5 rounded-xl border border-slate-200 hover:border-slate-300 transition-colors cursor-pointer">
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900">
              {isEn
                ? '1. Bootstrap Initial Seeder Data (100 Users)'
                : '1. Bootstrap Seeder Data Pertama Kali (100 User)'}
            </p>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              {isEn
                ? 'Inserts the 100 base personas (10 public, 90 private), 400 personal entries, 6 groups, 26 initial /gariswaktu cards, and 7 moderated comments. Idempotent and safe to re-run.'
                : 'Memasukkan 100 persona awal (10 publik, 90 privat), 400 entri pribadi, 6 grup, 26 kartu awal /gariswaktu, dan 7 komentar moderasi. Idempoten dan aman dijalankan ulang.'}
            </p>
          </div>
          <input
            type="checkbox"
            checked={includeBase}
            onChange={(e) => setIncludeBase(e.target.checked)}
            className="mt-1 h-4 w-4 accent-emerald-600 shrink-0 cursor-pointer"
          />
        </label>

        {/* Option 2: Extra Generated User Pack */}
        <div className="p-3.5 rounded-xl border border-slate-200 space-y-3">
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900">
                {isEn
                  ? '2. Add Extra User Pack with Varied Entries'
                  : '2. Tambahan Paket Data Seeder User Baru & Variasi Entri'}
              </p>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                {isEn
                  ? 'Generates additional unique Indonesian personas with varied cities, roles, custom categories, currencies, and 4–6 entries per user (~10% public opt-in).'
                  : 'Membuat user tambahan unik lintas kota, profesi, kategori kustom, mata uang, dan 4–6 variasi entri per user (~10% profil publik opt-in, 90% privat).'}
              </p>
            </div>
            <input
              type="checkbox"
              checked={enableExtraUsers}
              onChange={(e) => setEnableExtraUsers(e.target.checked)}
              className="mt-1 h-4 w-4 accent-emerald-600 shrink-0 cursor-pointer"
            />
          </label>

          {enableExtraUsers ? (
            <div className="pt-2 border-t border-slate-100 flex items-center gap-2 flex-wrap">
              {[100, 200, 300].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setExtraUsersCount(preset)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    extraUsersCount === preset
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  +{formatNum(preset)} {isEn ? 'users' : 'user'}
                </button>
              ))}
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 ml-auto">
                <span>{isEn ? 'Custom (0–500):' : 'Kustom (0–500):'}</span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  step={10}
                  value={extraUsersCount}
                  onChange={(e) =>
                    setExtraUsersCount(Math.max(0, Math.min(500, Number(e.target.value) || 0)))
                  }
                  className="w-20 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </label>
            </div>
          ) : null}
        </div>

        {/* Option 3: Random Planned Entries */}
        <div className="p-3.5 rounded-xl border border-slate-200 space-y-4">
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900">
                {isEn
                  ? '3. Generate Random Planned Public Entries (/gariswaktu)'
                  : '3. Pola Random Planned Entry ke /gariswaktu Publik'}
              </p>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                {isEn
                  ? 'Schedules safe, anonymous public cards distributed across the next N days. Future entries remain hidden until their scheduled WIB timestamp arrives (no cron required).'
                  : 'Menjadwalkan kartu publik anonim yang aman selama N hari ke depan. Entri masa depan tetap tersembunyi sampai jam tayangnya tiba di WIB (tanpa perlu cron).'}
              </p>
            </div>
            <input
              type="checkbox"
              checked={includePlannedPosts}
              onChange={(e) => setIncludePlannedPosts(e.target.checked)}
              className="mt-1 h-4 w-4 accent-emerald-600 shrink-0 cursor-pointer"
            />
          </label>

          {includePlannedPosts ? (
            <div className="pt-3 border-t border-slate-100 space-y-4">
              {/* Scaling Mode */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-slate-700">
                  {isEn ? 'Volume Mode' : 'Skala Jumlah Planned Post'}
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPlannedMode('per_100_users')}
                    className={`px-3 py-2 text-left rounded-lg border text-xs transition-colors cursor-pointer ${
                      plannedMode === 'per_100_users'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <p>{isEn ? 'Scale per 100 users' : 'Otomatis per 100 user'}</p>
                    <p className="text-[11px] font-normal opacity-80 mt-0.5">
                      {isEn
                        ? 'Scales automatically with base + extra user pool.'
                        : 'Mengikuti total pool user aktif secara proporsional.'}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlannedMode('total')}
                    className={`px-3 py-2 text-left rounded-lg border text-xs transition-colors cursor-pointer ${
                      plannedMode === 'total'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <p>{isEn ? 'Fixed total target' : 'Target total kustom'}</p>
                    <p className="text-[11px] font-normal opacity-80 mt-0.5">
                      {isEn
                        ? 'Pick an exact total (e.g., 300, 600, 900, 1,500).'
                        : 'Tentukan angka pasti (misal 300, 600, 900, 1.500).'}
                    </p>
                  </button>
                </div>

                <div className="flex items-center gap-2 flex-wrap pt-1">
                  {(plannedMode === 'per_100_users' ? [300, 600, 900] : [300, 600, 900, 1500, 1800]).map(
                    (val) => {
                      const active =
                        plannedMode === 'per_100_users'
                          ? postsPer100Users === val
                          : totalPlannedPosts === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() =>
                            plannedMode === 'per_100_users'
                              ? setPostsPer100Users(val)
                              : setTotalPlannedPosts(val)
                          }
                          className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {formatNum(val)}
                          {plannedMode === 'per_100_users'
                            ? isEn
                              ? ' / 100u'
                              : ' / 100u'
                            : isEn
                              ? ' posts'
                              : ' post'}
                        </button>
                      );
                    },
                  )}
                  <input
                    type="number"
                    min={plannedMode === 'per_100_users' ? 30 : 1}
                    max={plannedMode === 'per_100_users' ? 3000 : 5000}
                    value={plannedMode === 'per_100_users' ? postsPer100Users : totalPlannedPosts}
                    onChange={(e) => {
                      const n = Number(e.target.value) || 0;
                      if (plannedMode === 'per_100_users') {
                        setPostsPer100Users(Math.max(30, Math.min(3000, n)));
                      } else {
                        setTotalPlannedPosts(Math.max(1, Math.min(5000, n)));
                      }
                    }}
                    aria-label={isEn ? 'Custom planned posts count' : 'Jumlah planned post kustom'}
                    className="w-24 px-2.5 py-1 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500 ml-auto"
                  />
                </div>
              </div>

              {/* Schedule Parameters */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="text-xs space-y-1">
                  <span className="font-semibold text-slate-700">{isEn ? 'Days' : 'Durasi (hari)'}</span>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={days}
                    onChange={(e) => setDays(Math.max(1, Math.min(90, Number(e.target.value) || 1)))}
                    className="w-full px-2.5 py-1.5 font-mono text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </label>
                <label className="text-xs space-y-1">
                  <span className="font-semibold text-slate-700">
                    {isEn ? 'Authors / day' : 'User unik / hari'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={authorsPerDay}
                    onChange={(e) =>
                      setAuthorsPerDay(Math.max(1, Math.min(200, Number(e.target.value) || 1)))
                    }
                    className="w-full px-2.5 py-1.5 font-mono text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </label>
                <label className="text-xs space-y-1">
                  <span className="font-semibold text-slate-700">
                    {isEn ? 'Start Date (WIB)' : 'Mulai (WIB)'}
                  </span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </label>
                <label className="text-xs space-y-1">
                  <span className="font-semibold text-slate-700">Seed PRNG</span>
                  <input
                    type="number"
                    value={seed}
                    onChange={(e) => setSeed(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-1.5 font-mono text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </label>
              </div>

              {/* Time Distribution */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-700">
                    {isEn ? 'Daily Time Split (WIB / UTC+7)' : 'Distribusi Jam Harian (WIB / UTC+7)'}
                  </span>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      splitSum === 100 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {isEn ? `Total: ${splitSum}%` : `Total: ${splitSum}%`}
                    {splitSum !== 100
                      ? isEn
                        ? ' (auto-normalized)'
                        : ' (otomatis dinormalisasi)'
                      : ''}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { key: 'subuh' as const, label: isEn ? 'Dawn (03:30–05:59)' : 'Subuh (03:30–05:59)' },
                    { key: 'pagi' as const, label: isEn ? 'Morning (06:00–10:59)' : 'Pagi (06:00–10:59)' },
                    { key: 'siang' as const, label: isEn ? 'Day (11:00–16:59)' : 'Siang (11:00–16:59)' },
                    { key: 'malam' as const, label: isEn ? 'Night (18:00–23:30)' : 'Malam (18:00–23:30)' },
                  ].map((item) => (
                    <label key={item.key} className="text-[11px] text-slate-600 space-y-1">
                      <span className="block truncate">{item.label}</span>
                      <div className="relative">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={timeSplit[item.key]}
                          onChange={(e) => updateSplit(item.key, Number(e.target.value))}
                          className="w-full pr-6 pl-2.5 py-1.5 font-mono text-xs text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-[11px]">
                          %
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Live Estimate Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
          <div>
            <p className="text-slate-500">{isEn ? 'Users in pack' : 'User dalam paket'}</p>
            <p className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">
              {formatNum(estimate.usersToInsert)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">{isEn ? 'Est. personal logs' : 'Est. entri pribadi'}</p>
            <p className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">
              ~{formatNum(estimate.estEntries)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">{isEn ? 'Planned public posts' : 'Planned post publik'}</p>
            <p className="text-base font-extrabold text-emerald-700 tabular-nums mt-0.5">
              {formatNum(estimate.plannedTotal)}
            </p>
          </div>
          <div>
            <p className="text-slate-500">{isEn ? 'Avg. / day' : 'Rata-rata / hari'}</p>
            <p className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">
              {includePlannedPosts ? `${estimate.avgPerDay} (${estimate.effAuthors}u)` : '0'}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-xs text-slate-500 leading-relaxed max-w-xl">
            {isEn
              ? 'Safe by design: seed data is never forced into Worker startup. Generate only what you need, inspect the SQL, then apply via Wrangler.'
              : 'Aman secara default: data seeder tidak pernah dipaksakan saat Worker pertama kali berjalan. Buat paket sesuai kebutuhan, tinjau file SQL, lalu terapkan via Wrangler.'}
          </p>
          <button
            type="button"
            disabled={loading || nothingSelected}
            onClick={handleGenerate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {loading
              ? isEn
                ? 'Generating...'
                : 'Menyusun SQL...'
              : isEn
                ? 'Generate SQL Pack'
                : 'Buat Paket SQL'}
          </button>
        </div>

        {errorMsg ? (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 leading-relaxed">
            {errorMsg}
          </div>
        ) : null}

        {pack ? (
          <div className="rounded-xl bg-slate-900 text-slate-100 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <p className="font-mono text-xs font-semibold text-white">{pack.filename}</p>
                <p className="font-mono text-[11px] text-emerald-400 mt-0.5">
                  {formatNum(pack.stats.statementCount)} SQL ·{' '}
                  {Math.max(1, Math.round(pack.stats.sizeBytes / 1024))} KB ·{' '}
                  {isEn
                    ? `${pack.stats.bucketCounts.subuh} dawn / ${pack.stats.bucketCounts.pagi} morning / ${pack.stats.bucketCounts.siang} day / ${pack.stats.bucketCounts.malam} night`
                    : `${pack.stats.bucketCounts.subuh} subuh / ${pack.stats.bucketCounts.pagi} pagi / ${pack.stats.bucketCounts.siang} siang / ${pack.stats.bucketCounts.malam} malam`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText('seed-cmd', pack.cliCommand)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 text-slate-100 hover:bg-slate-700 cursor-pointer"
                >
                  {copiedKey === 'seed-cmd' ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedKey === 'seed-cmd'
                    ? isEn
                      ? 'Command Copied'
                      : 'Perintah Disalin'
                    : isEn
                      ? 'Copy Command'
                      : 'Salin Perintah'}
                </button>
                <button
                  type="button"
                  onClick={() => downloadSql(pack.filename, pack.sql)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  {isEn ? 'Download .sql' : 'Unduh .sql'}
                </button>
              </div>
            </div>
            <div className="px-4 py-2.5 bg-slate-950/60 border-b border-slate-800 flex items-center gap-2 text-[11px] font-mono text-slate-300 overflow-x-auto">
              <span className="text-slate-500 shrink-0">$</span>
              <code className="whitespace-nowrap">
                {pack.cliCommand.replace('logsmyid-db', databaseName)}
              </code>
            </div>
            <pre className="p-4 text-[11px] font-mono leading-relaxed overflow-x-auto max-h-56 overflow-y-auto text-slate-300">
              <code>{pack.sql.slice(0, 6000)}{pack.sql.length > 6000 ? `\n\n-- ... (${formatNum(pack.stats.statementCount)} statements total — download .sql for full file)` : ''}</code>
            </pre>
          </div>
        ) : null}
      </div>
    </section>
  );
}
