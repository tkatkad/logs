import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  Loader2,
  Lock,
  RefreshCw,
  Zap,
} from 'lucide-react';
import type { UiLang } from '../types';

interface TimeSplit {
  subuh: number;
  pagi: number;
  siang: number;
  malam: number;
}

interface LiveSeedCounts {
  target: 'd1_live' | 'preview_memory';
  users: number;
  public_users: number;
  entries: number;
  tenants: number;
  total_cards: number;
  live_public_cards: number;
  scheduled_future_cards: number;
  comments: number;
}

interface ApplyResultResponse {
  ok: boolean;
  target: 'd1_live' | 'preview_memory';
  applied: {
    usersAttempted: number;
    entriesAttempted: number;
    groupsAttempted: number;
    plannedAttempted: number;
    bucketCounts: TimeSplit;
    bucketPercents: TimeSplit;
    startDate: string;
    endDate: string;
  };
  counts: LiveSeedCounts;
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

  const [adminSecret, setAdminSecret] = useState('');
  const [requiresAuth, setRequiresAuth] = useState(false);
  const [statusLoading, setStatusLoading] = useState(true);
  const [liveCounts, setLiveCounts] = useState<LiveSeedCounts | null>(null);
  const [statusError, setStatusError] = useState('');

  const [applying, setApplying] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [applyResult, setApplyResult] = useState<ApplyResultResponse | null>(null);

  const effectiveExtraUsers = enableExtraUsers ? Math.max(0, Math.min(500, extraUsersCount)) : 0;
  const splitSum = timeSplit.subuh + timeSplit.pagi + timeSplit.siang + timeSplit.malam;

  const buildAuthHeaders = useCallback(
    (includeJson = false): Record<string, string> => {
      const h: Record<string, string> = {};
      if (includeJson) h['Content-Type'] = 'application/json';
      if (adminSecret.trim()) h['X-Admin-Secret'] = adminSecret.trim();
      return h;
    },
    [adminSecret],
  );

  const fetchStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError('');
    try {
      const res = await fetch('/api/seed-status', {
        cache: 'no-store',
        headers: buildAuthHeaders(false),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        setRequiresAuth(true);
        setLiveCounts(null);
        return;
      }
      if (!res.ok) {
        setStatusError(
          String(
            json?.error ||
              (isEn ? 'Unable to read database status.' : 'Gagal membaca status database.'),
          ),
        );
        return;
      }
      setRequiresAuth(false);
      setLiveCounts(json.counts as LiveSeedCounts);
    } catch {
      setStatusError(
        isEn
          ? 'Could not reach database status endpoint.'
          : 'Tidak dapat menghubungi endpoint status database.',
      );
    } finally {
      setStatusLoading(false);
    }
  }, [buildAuthHeaders, isEn]);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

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

  const payload = useMemo(
    () => ({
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
    [
      includeBase,
      effectiveExtraUsers,
      includePlannedPosts,
      plannedMode,
      postsPer100Users,
      totalPlannedPosts,
      days,
      authorsPerDay,
      startDate,
      seed,
      timeSplit,
    ],
  );

  const handleApplyDirectly = async () => {
    if (nothingSelected) return;
    setApplying(true);
    setErrorMsg('');
    setApplyResult(null);
    try {
      const res = await fetch('/api/seed-apply', {
        method: 'POST',
        headers: buildAuthHeaders(true),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        setRequiresAuth(true);
        setErrorMsg(
          isEn
            ? 'Admin verification required. Sign in with an admin Google account or enter ADMIN_SECRET above.'
            : 'Verifikasi admin diperlukan. Masuk dengan akun Google admin atau masukkan ADMIN_SECRET di atas.',
        );
        return;
      }
      if (!res.ok) {
        setErrorMsg(
          String(
            data?.error ||
              (isEn ? 'Failed to bootstrap seed data.' : 'Gagal melakukan bootstrap data seeder.'),
          ),
        );
        return;
      }
      const typed = data as ApplyResultResponse;
      setRequiresAuth(false);
      setApplyResult(typed);
      setLiveCounts(typed.counts);
    } catch {
      setErrorMsg(
        isEn
          ? 'Network error while bootstrapping data into the database.'
          : 'Terjadi kesalahan jaringan saat melakukan bootstrap ke database.',
      );
    } finally {
      setApplying(false);
    }
  };

  const handleOptionalSqlDownload = async () => {
    if (nothingSelected) return;
    setDownloading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/seed-bundle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.sql) {
        setErrorMsg(
          String(
            data?.error ||
              (isEn
                ? 'Optional SQL export is available on the local development server.'
                : 'Ekspor cadangan .sql hanya tersedia pada server pengembangan lokal.'),
          ),
        );
        return;
      }
      const blob = new Blob([String(data.sql)], { type: 'application/sql;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = String(data.filename || 'seed-d1.sql');
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setErrorMsg(
        isEn
          ? 'Optional SQL backup is served from the local server. Use direct bootstrap button above on live D1.'
          : 'Ekspor cadangan .sql tersedia dari server lokal. Pada D1 live, cukup gunakan tombol bootstrap langsung di atas.',
      );
    } finally {
      setDownloading(false);
    }
  };

  const updateSplit = (key: keyof TimeSplit, value: number) => {
    setTimeSplit((prev) => ({
      ...prev,
      [key]: Math.max(0, Math.min(100, Number.isFinite(value) ? Math.floor(value) : 0)),
    }));
  };

  const formatNum = (n: number) => n.toLocaleString(isEn ? 'en-US' : 'id-ID');
  const isLiveD1 = liveCounts?.target === 'd1_live';

  return (
    <section className="bg-white border border-slate-200 rounded-[14px] overflow-hidden">
      <div className="px-4 sm:px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 mb-1">
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            {isEn ? 'Direct D1 Bootstrap (No CLI Needed)' : 'Bootstrap Langsung ke D1 (Tanpa CLI)'}
          </div>
          <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900">
            {isEn
              ? 'Initial Seeder Pack & Random Planned Posts'
              : 'Paket Seeder Awal & Random Planned Posts'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl leading-relaxed">
            {isEn
              ? `Select your options and click bootstrap to write directly into ${databaseName} — no shell or command line required.`
              : `Pilih opsi lalu klik bootstrap untuk langsung mengisi ${databaseName} secara otomatis — tanpa perlu shell maupun command line.`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchStatus()}
          disabled={statusLoading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
          {isEn ? 'Refresh Status' : 'Cek Status'}
        </button>
      </div>

      <div className="p-4 sm:p-5 space-y-5">
        {/* Live Database Status or Admin Verification */}
        {requiresAuth ? (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
            <div className="flex items-start gap-2 text-xs text-amber-950">
              <Lock className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-bold">
                  {isEn ? 'Admin Verification Required' : 'Verifikasi Admin Diperlukan'}
                </p>
                <p className="text-amber-900 mt-0.5 leading-relaxed">
                  {isEn
                    ? 'Direct D1 bootstrap is protected. Sign in with an admin Google account or enter ADMIN_SECRET below (kept in memory only).'
                    : 'Bootstrap langsung ke D1 dilindungi. Masuk menggunakan akun Google admin atau masukkan ADMIN_SECRET di bawah (tidak disimpan di browser).'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <input
                type="password"
                value={adminSecret}
                onChange={(e) => setAdminSecret(e.target.value)}
                placeholder={isEn ? 'Enter ADMIN_SECRET...' : 'Masukkan ADMIN_SECRET...'}
                className="flex-1 min-w-[200px] px-3 py-1.5 text-xs font-mono bg-white border border-amber-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="button"
                onClick={() => void fetchStatus()}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
              >
                {isEn ? 'Verify & Load Status' : 'Verifikasi & Muat Status'}
              </button>
            </div>
          </div>
        ) : liveCounts ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
              <span className="font-bold text-slate-900">
                {isLiveD1
                  ? isEn
                    ? `Target: Cloudflare D1 Live (${databaseName})`
                    : `Target: Cloudflare D1 Live (${databaseName})`
                  : isEn
                    ? 'Target: Local Preview Store (set CLOUDFLARE_API_TOKEN for live D1)'
                    : 'Target: Preview Lokal (isi CLOUDFLARE_API_TOKEN di server untuk D1 live)'}
              </span>
              <span
                className={`font-mono text-[11px] font-semibold ${
                  isLiveD1 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {isLiveD1 ? (isEn ? 'Connected to D1' : 'Terhubung D1') : isEn ? 'Preview Mode' : 'Mode Preview'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
              <div>
                <p className="text-slate-500">{isEn ? 'Users' : 'User'}</p>
                <p className="font-extrabold text-slate-900 tabular-nums">
                  {formatNum(liveCounts.users)}{' '}
                  <span className="font-normal text-[11px] text-slate-500">
                    ({formatNum(liveCounts.public_users)} {isEn ? 'pub' : 'pub'})
                  </span>
                </p>
              </div>
              <div>
                <p className="text-slate-500">{isEn ? 'Entries' : 'Entri'}</p>
                <p className="font-extrabold text-slate-900 tabular-nums">
                  {formatNum(liveCounts.entries)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">{isEn ? 'Groups' : 'Grup'}</p>
                <p className="font-extrabold text-slate-900 tabular-nums">
                  {formatNum(liveCounts.tenants)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">{isEn ? 'Live /gariswaktu' : 'Tayang /gariswaktu'}</p>
                <p className="font-extrabold text-emerald-700 tabular-nums">
                  {formatNum(liveCounts.live_public_cards)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">{isEn ? 'Scheduled Queue' : 'Antrean Terjadwal'}</p>
                <p className="font-extrabold text-slate-900 tabular-nums">
                  {formatNum(liveCounts.scheduled_future_cards)}
                </p>
              </div>
            </div>
          </div>
        ) : statusError ? (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
            {statusError}
          </div>
        ) : null}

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
                ? 'Inserts the 100 base personas (10 public, 90 private), 400 personal entries, 6 groups, and initial public /gariswaktu cards. Safe and idempotent to re-run.'
                : 'Memasukkan 100 persona awal (10 publik, 90 privat), 400 entri pribadi, 6 grup, dan kartu awal /gariswaktu. Idempoten dan aman dijalankan ulang.'}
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
                  ? 'Generates additional unique Indonesian personas across cities, roles, custom categories, currencies, and 4–6 varied entries per user (~10% public opt-in).'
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
                  ? '3. Schedule Random Planned Public Entries (/gariswaktu)'
                  : '3. Pola Random Planned Entry ke /gariswaktu Publik'}
              </p>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                {isEn
                  ? 'Schedules safe anonymous public cards directly in D1. Future cards automatically stay hidden until their scheduled WIB timestamp arrives (zero cron needed).'
                  : 'Langsung menjadwalkan kartu publik anonim ke D1. Entri masa depan otomatis tersembunyi sampai jam tayangnya tiba di WIB (tanpa perlu cron).'}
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
                  {(plannedMode === 'per_100_users'
                    ? [300, 600, 900]
                    : [300, 600, 900, 1500, 1800]
                  ).map((val) => {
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
                        {plannedMode === 'per_100_users' ? ' / 100u' : isEn ? ' posts' : ' post'}
                      </button>
                    );
                  })}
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
                    Total: {splitSum}%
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

        {/* Primary Zero-CLI Bootstrap Actions */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            disabled={downloading || nothingSelected}
            onClick={() => void handleOptionalSqlDownload()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            {downloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            {isEn ? 'Optional .sql Backup' : 'Cadangan .sql (Opsional)'}
          </button>

          <button
            type="button"
            disabled={applying || nothingSelected}
            onClick={() => void handleApplyDirectly()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {applying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
            {applying
              ? isEn
                ? 'Bootstrapping into D1...'
                : 'Memasukkan ke D1...'
              : isEn
                ? 'Bootstrap Directly to D1'
                : 'Bootstrap Langsung ke D1'}
          </button>
        </div>

        {errorMsg ? (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 leading-relaxed">
            {errorMsg}
          </div>
        ) : null}

        {applyResult ? (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-xs sm:text-sm text-emerald-950 space-y-2">
            <div className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>
                {applyResult.target === 'd1_live'
                  ? isEn
                    ? `Bootstrapped directly into Cloudflare D1 (${databaseName})`
                    : `Berhasil di-bootstrap langsung ke Cloudflare D1 (${databaseName})`
                  : isEn
                    ? 'Applied directly to local preview store'
                    : 'Berhasil diterapkan langsung ke preview lokal'}
              </span>
            </div>
            <p className="text-xs text-emerald-900 leading-relaxed">
              {isEn
                ? `Processed ${formatNum(applyResult.applied.usersAttempted)} users, ${formatNum(applyResult.applied.entriesAttempted)} entries, ${formatNum(applyResult.applied.groupsAttempted)} groups, and ${formatNum(applyResult.applied.plannedAttempted)} planned posts (${applyResult.applied.startDate} .. ${applyResult.applied.endDate}, WIB).`
                : `Memproses ${formatNum(applyResult.applied.usersAttempted)} user, ${formatNum(applyResult.applied.entriesAttempted)} entri, ${formatNum(applyResult.applied.groupsAttempted)} grup, dan ${formatNum(applyResult.applied.plannedAttempted)} planned post (${applyResult.applied.startDate} .. ${applyResult.applied.endDate}, WIB).`}
            </p>
            {applyResult.applied.plannedAttempted > 0 ? (
              <p className="font-mono text-[11px] text-emerald-800">
                {isEn
                  ? `Split: ${applyResult.applied.bucketCounts.subuh} dawn (${applyResult.applied.bucketPercents.subuh}%) · ${applyResult.applied.bucketCounts.pagi} morning (${applyResult.applied.bucketPercents.pagi}%) · ${applyResult.applied.bucketCounts.siang} day (${applyResult.applied.bucketPercents.siang}%) · ${applyResult.applied.bucketCounts.malam} night (${applyResult.applied.bucketPercents.malam}%)`
                  : `Distribusi: ${applyResult.applied.bucketCounts.subuh} subuh (${applyResult.applied.bucketPercents.subuh}%) · ${applyResult.applied.bucketCounts.pagi} pagi (${applyResult.applied.bucketPercents.pagi}%) · ${applyResult.applied.bucketCounts.siang} siang (${applyResult.applied.bucketPercents.siang}%) · ${applyResult.applied.bucketCounts.malam} malam (${applyResult.applied.bucketPercents.malam}%)`}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
