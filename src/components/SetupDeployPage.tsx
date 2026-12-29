import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, Download } from 'lucide-react';
import type { UiLang } from '../types';
import { KeyReadinessPanel } from './KeyReadinessPanel';
import { SeedPackConfigurator } from './SeedPackConfigurator';

interface DeployBundle {
  databaseName: string;
  databaseId: string;
  workerName?: string;
  workerVersion?: string;
  schemaVersion?: string;
  tableCount?: number;
  schemaTables?: string[];
  schemaSizeBytes?: number;
  workerSizeBytes?: number;
  wranglerToml: string;
  schemaSql: string;
  workerJs: string;
}

interface SetupDeployPageProps {
  lang: UiLang;
  onBack: () => void;
}

export function SetupDeployPage({ lang, onBack }: SetupDeployPageProps) {
  const [bundle, setBundle] = useState<DeployBundle | null>(null);
  const [bundleLoaded, setBundleLoaded] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/deploy-bundle', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('unavailable'))))
      .then((d: DeployBundle) => setBundle(d))
      .catch(() => setBundle(null))
      .finally(() => setBundleLoaded(true));
  }, []);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
    } catch {
      // ignore
    }
  };

  const downloadFile = (filename: string, content: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <main className="max-w-[1040px] mx-auto px-4 sm:px-5 py-6 sm:py-8 pb-16 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        {lang === 'en' ? 'Back to Diary' : 'Kembali ke Catatan'}
      </button>

      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
          {lang === 'en' ? 'Cloudflare D1 & Google OAuth Setup' : 'Panduan Deploy Cloudflare D1 & Login Google'}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 mt-1.5 max-w-2xl leading-relaxed">
          {lang === 'en'
            ? 'Pre-configured deployment files for logs.my.id connected directly to Cloudflare D1 database logsmyid-db.'
            : 'Berkas deploy siap pakai untuk logs.my.id yang terhubung langsung ke database Cloudflare D1 logsmyid-db.'}
        </p>
      </div>

      {/* Checklist */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-[14px] p-4">
          <p className="text-xs font-semibold text-emerald-700 mb-1">01. Cloudflare D1</p>
          <p className="text-sm font-bold text-slate-900">logsmyid-db</p>
          <p className="text-xs font-mono text-slate-500 mt-1 break-all">
            3d154727-2bfe-4f7a-b653-f0dd236d3dce
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-[14px] p-4">
          <p className="text-xs font-semibold text-emerald-700 mb-1">02. Google Account Login</p>
          <p className="text-sm font-bold text-slate-900">Google Identity Services</p>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            {lang === 'en'
              ? 'Add https://logs.my.id to Authorized JavaScript origins in Google Cloud Console.'
              : 'Tambahkan https://logs.my.id ke Authorized JavaScript origins di Google Cloud Console.'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-[14px] p-4">
          <p className="text-xs font-semibold text-emerald-700 mb-1">03. Anti-Spam Keys</p>
          <p className="text-sm font-bold text-slate-900">Turnstile + Rate Limit</p>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            {lang === 'en'
              ? 'Create a dedicated Turnstile widget for logs.my.id and set secrets below.'
              : 'Buat widget Turnstile khusus logs.my.id lalu pasang secret di Cloudflare Worker.'}
          </p>
        </div>
      </section>

      {/* Live Key Readiness Check per Workflow Stage */}
      <KeyReadinessPanel lang={lang} />

      {/* Secrets Table */}
      <section className="bg-white border border-slate-200 rounded-[14px] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-bold text-slate-900">
            {lang === 'en' ? 'Required Environment Secrets' : 'Daftar Secret yang Diperlukan'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Secret Name</th>
                <th className="py-2.5 px-4 font-semibold">{lang === 'en' ? 'Purpose' : 'Fungsi'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-2.5 px-4 font-mono text-slate-900 whitespace-nowrap">GOOGLE_CLIENT_ID</td>
                <td className="py-2.5 px-4 text-slate-600">
                  {lang === 'en'
                    ? 'Public OAuth client ID for Google Sign-In button and server-side token verification.'
                    : 'Client ID OAuth untuk tombol Login Google dan verifikasi token ID di server.'}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-mono text-slate-900 whitespace-nowrap">TURNSTILE_SITE_KEY</td>
                <td className="py-2.5 px-4 text-slate-600">
                  {lang === 'en'
                    ? 'Public Turnstile key dedicated to logs.my.id.'
                    : 'Site key Cloudflare Turnstile khusus domain logs.my.id.'}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-mono text-slate-900 whitespace-nowrap">TURNSTILE_SECRET_KEY</td>
                <td className="py-2.5 px-4 text-slate-600">
                  {lang === 'en'
                    ? 'Server-side Turnstile verification secret.'
                    : 'Secret verifikasi anti-spam Turnstile di sisi server.'}
                </td>
              </tr>
              <tr>
                <td className="py-2.5 px-4 font-mono text-slate-900 whitespace-nowrap">NETWORK_SALT</td>
                <td className="py-2.5 px-4 text-slate-600">
                  {lang === 'en'
                    ? 'Random string to HMAC-hash IP prefixes for rate limiting without storing raw IPs.'
                    : 'String acak untuk HMAC-hash prefix IP pada rate limit tanpa menyimpan IP mentah.'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Code Boxes */}
      {bundle ? (
        <div className="space-y-4">
          <div className="bg-emerald-50 border border-emerald-200 rounded-[14px] px-4 py-3 text-xs sm:text-sm text-emerald-950 leading-relaxed">
            <p className="font-bold">
              {lang === 'en'
                ? `Latest Worker Bundle: ${bundle.workerVersion || 'latest'} · Schema v${bundle.schemaVersion || '6'} (${bundle.tableCount ?? 0} tables)`
                : `Bundle Worker Terbaru: ${bundle.workerVersion || 'terbaru'} · Skema v${bundle.schemaVersion || '6'} (${bundle.tableCount ?? 0} tabel)`}
            </p>
            <p className="mt-1 text-emerald-900">
              {lang === 'en'
                ? 'Always synced directly from schema.sql, wrangler.toml, and server/logsWorker.ts — including automatic D1 bootstrap on first visit to logs.my.id, [assets] routing, POST /api/track-reader (interaction-gated human reader counter), and scheduled /gariswaktu filtering (created_at <= now).'
                : 'Selalu tersinkron langsung dari schema.sql, wrangler.toml, dan server/logsWorker.ts — mencakup auto-bootstrap D1 saat halaman logs.my.id pertama kali dibuka, routing [assets], POST /api/track-reader (penghitung pembaca manusia berbasis interaksi), serta filter jadwal tayang /gariswaktu (created_at <= sekarang).'}
            </p>
            {bundle.schemaTables && bundle.schemaTables.length > 0 ? (
              <p className="mt-1.5 font-mono text-[11px] text-emerald-800/90 break-words">
                {lang === 'en' ? 'Tables: ' : 'Tabel: '}
                {bundle.schemaTables.join(', ')}
              </p>
            ) : null}
          </div>
          {[
            {
              key: 'wrangler',
              label: 'wrangler.toml',
              meta: `name = ${bundle.workerName || 'logsmyid'} · [assets] + D1`,
              content: bundle.wranglerToml,
              ext: 'toml',
            },
            {
              key: 'schema',
              label: 'schema.sql',
              meta: [
                `v${bundle.schemaVersion || '6'}`,
                `${bundle.tableCount ?? 0} ${lang === 'en' ? 'tables' : 'tabel'}`,
                bundle.schemaSizeBytes
                  ? `${Math.max(1, Math.round(bundle.schemaSizeBytes / 1024))} KB`
                  : '',
              ]
                .filter(Boolean)
                .join(' · '),
              content: bundle.schemaSql,
              ext: 'sql',
            },
            {
              key: 'worker',
              label: 'worker.js',
              meta: [
                bundle.workerVersion || '',
                bundle.workerSizeBytes
                  ? `${Math.max(1, Math.round(bundle.workerSizeBytes / 1024))} KB`
                  : '',
              ]
                .filter(Boolean)
                .join(' · '),
              content: bundle.workerJs,
              ext: 'js',
            },
          ].map((file) => (
            <div key={file.key} className="bg-slate-900 text-slate-100 rounded-[14px] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0 flex-wrap">
                  <span className="font-mono text-xs text-slate-200 font-semibold">{file.label}</span>
                  {file.meta ? (
                    <span className="font-mono text-[11px] text-emerald-400">{file.meta}</span>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyText(file.key, file.content)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 text-slate-100 hover:bg-slate-700 cursor-pointer"
                  >
                    {copiedKey === file.key ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedKey === file.key
                      ? lang === 'en'
                        ? 'Copied'
                        : 'Disalin'
                      : lang === 'en'
                        ? 'Copy'
                        : 'Salin'}
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadFile(file.label, file.content)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {lang === 'en' ? 'Download' : 'Unduh'}
                  </button>
                </div>
              </div>
              <pre className="p-4 text-xs font-mono leading-relaxed overflow-x-auto max-h-72 overflow-y-auto">
                <code>{file.content}</code>
              </pre>
            </div>
          ))}
        </div>
      ) : bundleLoaded ? (
        <div className="bg-slate-50 border border-slate-200 rounded-[14px] px-4 py-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
          {lang === 'en'
            ? 'Deploy bundle download is served by the local development server (/api/deploy-bundle). In the repository, run npm run db:bootstrap to sync D1 schema v6 and generate worker.js from server/logsWorker.ts.'
            : 'Unduhan berkas deploy disajikan melalui server pengembangan lokal (/api/deploy-bundle). Dari repositori, jalankan npm run db:bootstrap untuk sinkronisasi skema D1 v6 dan hasilkan worker.js terbaru dari server/logsWorker.ts.'}
        </div>
      ) : null}

      {/* Optional Seeder & Planned Posts Configurator */}
      <SeedPackConfigurator lang={lang} databaseName={bundle?.databaseName || 'logsmyid-db'} />
    </main>
  );
}
