import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildSeedPack,
  DEFAULT_TIME_SPLIT,
  getTodayWibDateKey,
  type SeedPackOptions,
  type TimeSplitPercents,
} from './seedPackGenerator.ts';

interface CliOptions extends SeedPackOptions {
  execute: boolean;
  target: 'remote' | 'local';
  mode: 'auto' | 'api' | 'wrangler';
  dbName: string;
  databaseId: string;
  outFile: string;
  help: boolean;
}

function loadDotEnvIfPresent(rootDir: string): void {
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    if (!key || process.env[key] !== undefined) continue;
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    process.env[key] = val;
  }
}

function readWranglerConfig(rootDir: string): { databaseName: string; databaseId: string } {
  const tomlPath = path.join(rootDir, 'wrangler.toml');
  if (!fs.existsSync(tomlPath)) {
    return { databaseName: 'logsmyid-db', databaseId: '' };
  }
  const content = fs.readFileSync(tomlPath, 'utf8');
  const nameMatch = content.match(/^\s*database_name\s*=\s*"([^"]+)"/m);
  const idMatch = content.match(/^\s*database_id\s*=\s*"([^"]+)"/m);
  return {
    databaseName: nameMatch?.[1]?.trim() || 'logsmyid-db',
    databaseId: idMatch?.[1]?.trim() || '',
  };
}

function printHelp(): void {
  console.log(`
logs.my.id — Seeder Pack Configurable ke Cloudflare D1

Pemakaian:
  npm run db:seed:generate             Buat file ./seed-d1-live.sql saja (aman, tidak menyentuh D1)
  npm run db:seed:live                 Buat & jalankan ./seed-d1-live.sql ke D1 produksi (remote)
  npm run db:seed:local                Buat & jalankan ./seed-d1-live.sql ke D1 lokal Wrangler

Opsi:
  --execute                            Eksekusi SQL ke D1 setelah file dibuat
  --remote / --local                   Target D1 (default: --remote)
  --api / --wrangler                   Paksa transport Cloudflare API atau Wrangler CLI
  --db=<nama>                          Override database_name (default dari wrangler.toml)
  --database-id=<uuid>                 Override database_id (default dari wrangler.toml)
  --out=<path>                         File output SQL (default: ./seed-d1-live.sql)
  --skip-base / --no-base              Jangan masukkan base 100 early adopter users
  --extra-users=<n>                    Tambahan user sintetis baru (0..500, default: 0)
  --no-planned                         Nonaktifkan planned public /gariswaktu posts
  --posts-per-100=<n>                  Target planned post per 100 user (default: 900)
  --total-posts=<n>                    Target total planned post kustom (mengaktifkan mode total)
  --authors-per-day=<n>                Penulis unik per hari (default: 20)
  --time-split=S,P,Sg,M                Persen Subuh,Pagi,Siang,Malam (default: 10,20,40,30)
  --start-date=YYYY-MM-DD              Tanggal mulai jadwal WIB (default: hari ini WIB)
  --days=<n>                           Jumlah hari jadwal (1..90, default: 30)
  --seed=<angka>                       Seed PRNG deterministik (default: 20261228)
  -h, --help                           Tampilkan bantuan ini
`.trim());
}

function parseTimeSplit(raw: string): TimeSplitPercents {
  const parts = raw.split(',').map((s) => Number(s.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n) || n < 0)) {
    throw new Error(`Format --time-split harus 4 angka dipisah koma (S,P,Sg,M), diterima: ${raw}`);
  }
  return {
    subuh: parts[0],
    pagi: parts[1],
    siang: parts[2],
    malam: parts[3],
  };
}

function parseCliArgs(argv: string[], rootDir: string): CliOptions {
  const wranglerCfg = readWranglerConfig(rootDir);
  const opts: CliOptions = {
    execute: false,
    target: 'remote',
    mode: 'auto',
    dbName: (process.env.CLOUDFLARE_D1_DATABASE_NAME || wranglerCfg.databaseName || 'logsmyid-db').trim(),
    databaseId: (process.env.CLOUDFLARE_D1_DATABASE_ID || wranglerCfg.databaseId || '').trim(),
    outFile: path.join(rootDir, 'seed-d1-live.sql'),
    includeBase: true,
    extraUsersCount: 0,
    includePlannedPosts: true,
    plannedMode: 'per_100_users',
    postsPer100Users: 900,
    totalPlannedPosts: 900,
    days: 30,
    authorsPerDay: 20,
    timeSplit: { ...DEFAULT_TIME_SPLIT },
    startDate: getTodayWibDateKey(),
    seed: 20261228,
    help: false,
  };

  for (const arg of argv) {
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '--execute') {
      opts.execute = true;
    } else if (arg === '--remote') {
      opts.target = 'remote';
    } else if (arg === '--local') {
      opts.target = 'local';
    } else if (arg === '--api') {
      opts.mode = 'api';
    } else if (arg === '--wrangler') {
      opts.mode = 'wrangler';
    } else if (arg === '--skip-base' || arg === '--no-base') {
      opts.includeBase = false;
    } else if (arg === '--no-planned') {
      opts.includePlannedPosts = false;
    } else if (arg.startsWith('--extra-users=')) {
      opts.extraUsersCount = Math.max(0, Math.min(500, Number(arg.slice('--extra-users='.length)) || 0));
    } else if (arg.startsWith('--posts-per-100=')) {
      opts.plannedMode = 'per_100_users';
      opts.postsPer100Users = Number(arg.slice('--posts-per-100='.length)) || 900;
    } else if (arg.startsWith('--total-posts=')) {
      opts.plannedMode = 'total';
      opts.totalPlannedPosts = Number(arg.slice('--total-posts='.length)) || 900;
    } else if (arg.startsWith('--authors-per-day=')) {
      opts.authorsPerDay = Number(arg.slice('--authors-per-day='.length)) || 20;
    } else if (arg.startsWith('--time-split=')) {
      opts.timeSplit = parseTimeSplit(arg.slice('--time-split='.length));
    } else if (arg.startsWith('--db=')) {
      opts.dbName = arg.slice('--db='.length).trim();
    } else if (arg.startsWith('--database-id=')) {
      opts.databaseId = arg.slice('--database-id='.length).trim();
    } else if (arg.startsWith('--out=')) {
      const p = arg.slice('--out='.length).trim();
      opts.outFile = path.isAbsolute(p) ? p : path.resolve(rootDir, p);
    } else if (arg.startsWith('--start-date=')) {
      const v = arg.slice('--start-date='.length).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) {
        throw new Error(`Format --start-date harus YYYY-MM-DD, diterima: ${v}`);
      }
      opts.startDate = v;
    } else if (arg.startsWith('--days=')) {
      const n = Number(arg.slice('--days='.length));
      if (!Number.isInteger(n) || n < 1 || n > 90) {
        throw new Error(`Nilai --days harus antara 1 dan 90, diterima: ${n}`);
      }
      opts.days = n;
    } else if (arg.startsWith('--seed=')) {
      const n = Number(arg.slice('--seed='.length));
      if (!Number.isFinite(n)) {
        throw new Error(`Nilai --seed harus angka valid, diterima: ${n}`);
      }
      opts.seed = Math.floor(n);
    } else {
      throw new Error(`Argumen tidak dikenal: ${arg}. Jalankan dengan --help untuk bantuan.`);
    }
  }
  return opts;
}

async function queryD1ViaApi(
  accountId: string,
  apiToken: string,
  databaseId: string,
  sql: string,
): Promise<{ ok: boolean; error?: string; results?: Array<Record<string, unknown>> }> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/d1/database/${encodeURIComponent(databaseId)}/query`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ sql }),
  });
  const json = (await res.json()) as {
    success?: boolean;
    errors?: Array<{ message?: string }>;
    result?: Array<{ results?: Array<Record<string, unknown>> }>;
  };
  if (!res.ok || !json.success) {
    return {
      ok: false,
      error:
        json.errors?.map((e) => e.message).filter(Boolean).join('; ') ||
        `HTTP ${res.status} ${res.statusText}`,
    };
  }
  return { ok: true, results: json.result?.[0]?.results || [] };
}

function runWrangler(args: string[], rootDir: string): { ok: boolean; stdout: string; stderr: string } {
  const res = spawnSync('npx', ['--no-install', 'wrangler', ...args], {
    cwd: rootDir,
    encoding: 'utf8',
    stdio: ['inherit', 'pipe', 'pipe'],
  });
  if (res.error) {
    const fallback = spawnSync('npx', ['wrangler', ...args], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['inherit', 'pipe', 'pipe'],
    });
    return {
      ok: fallback.status === 0,
      stdout: fallback.stdout || '',
      stderr: fallback.stderr || (fallback.error ? fallback.error.message : ''),
    };
  }
  return {
    ok: res.status === 0,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
  };
}

async function executeViaApi(opts: CliOptions, statements: string[]): Promise<void> {
  const apiToken = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
  const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  if (!apiToken || !accountId) {
    throw new Error('Mode --api memerlukan CLOUDFLARE_API_TOKEN dan CLOUDFLARE_ACCOUNT_ID.');
  }
  if (!opts.databaseId) {
    throw new Error('CLOUDFLARE_D1_DATABASE_ID atau database_id di wrangler.toml belum terisi.');
  }

  const BATCH_SIZE = 25;
  let done = 0;
  for (let i = 0; i < statements.length; i += BATCH_SIZE) {
    const chunk = statements.slice(i, i + BATCH_SIZE).join('\n');
    const r = await queryD1ViaApi(accountId, apiToken, opts.databaseId, chunk);
    if (!r.ok) {
      throw new Error(`Batch statement #${i + 1}-${Math.min(i + BATCH_SIZE, statements.length)} gagal: ${r.error}`);
    }
    done += Math.min(BATCH_SIZE, statements.length - i);
    if (done % 250 === 0 || done === statements.length) {
      console.log(`[d1-seed] Progress: ${done}/${statements.length} statement terkirim...`);
    }
  }

  const nowTs = Math.floor(Date.now() / 1000);
  const verify = await queryD1ViaApi(
    accountId,
    apiToken,
    opts.databaseId,
    `SELECT
      (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM entries) AS entries,
      (SELECT COUNT(*) FROM tenants) AS tenants,
      (SELECT COUNT(*) FROM gariswaktu_cards) AS total_cards,
      (SELECT COUNT(*) FROM gariswaktu_cards WHERE created_at > ${nowTs}) AS scheduled_future_cards,
      (SELECT COUNT(*) FROM timeline_comments) AS comments;`,
  );
  if (verify.ok && verify.results?.[0]) {
    console.log('[d1-seed] VERIFIKASI LIVE D1:', JSON.stringify(verify.results[0]));
  }
}

function executeViaWrangler(opts: CliOptions, rootDir: string): void {
  const scopeFlag = opts.target === 'local' ? '--local' : '--remote';
  console.log(`[d1-seed] Menjalankan ${opts.outFile} ke D1 "${opts.dbName}" (${opts.target}) via Wrangler...`);
  const execRes = runWrangler(
    ['d1', 'execute', opts.dbName, scopeFlag, `--file=${opts.outFile}`, '--yes'],
    rootDir,
  );
  if (!execRes.ok) {
    throw new Error(`Wrangler d1 execute gagal:\n${execRes.stderr || execRes.stdout}`);
  }
  const nowTs = Math.floor(Date.now() / 1000);
  const verifyRes = runWrangler(
    [
      'd1',
      'execute',
      opts.dbName,
      scopeFlag,
      `--command=SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM entries) AS entries, (SELECT COUNT(*) FROM tenants) AS tenants, (SELECT COUNT(*) FROM gariswaktu_cards) AS total_cards, (SELECT COUNT(*) FROM gariswaktu_cards WHERE created_at > ${nowTs}) AS scheduled_future_cards, (SELECT COUNT(*) FROM timeline_comments) AS comments`,
      '--json',
    ],
    rootDir,
  );
  if (verifyRes.ok && verifyRes.stdout.trim()) {
    console.log('[d1-seed] VERIFIKASI D1:', verifyRes.stdout.trim());
  }
}

async function main(): Promise<void> {
  const rootDir = process.cwd();
  loadDotEnvIfPresent(rootDir);
  const opts = parseCliArgs(process.argv.slice(2), rootDir);

  if (opts.help) {
    printHelp();
    return;
  }

  const pack = buildSeedPack(opts);
  fs.writeFileSync(opts.outFile, pack.sql, 'utf8');
  const sizeKb = (pack.stats.sizeBytes / 1024).toFixed(1);
  const s = pack.stats;

  console.log(`[d1-seed] File SQL siap: ${path.relative(rootDir, opts.outFile) || opts.outFile} (${sizeKb} KB, ${s.statementCount} statement)`);
  console.log(`[d1-seed] User seed    : ${s.baseUsers} base + ${s.extraUsers} ekstra = ${s.totalUsersGenerated} users, ${s.entries} entries, ${s.groups} groups, ${s.baseTimelineCards} initial cards, ${s.baseComments} comments`);
  if (s.includePlannedPosts) {
    console.log(`[d1-seed] Planned posts: ${s.plannedPosts} cards (${s.plannedStartDate} .. ${s.plannedEndDate}, WIB)`);
    console.log(`[d1-seed] Authors/day  : ${s.dailyAuthorsMin}–${s.dailyAuthorsMax} unik per hari (${s.uniqueAuthorsUsed}/${s.userPoolForPlanned} pool user terpakai)`);
    console.log(`[d1-seed] Distribusi   : subuh=${s.bucketCounts.subuh} (${s.bucketPercents.subuh}%), pagi=${s.bucketCounts.pagi} (${s.bucketPercents.pagi}%), siang=${s.bucketCounts.siang} (${s.bucketPercents.siang}%), malam=${s.bucketCounts.malam} (${s.bucketPercents.malam}%)`);
  } else {
    console.log('[d1-seed] Planned posts: dinonaktifkan (--no-planned)');
  }

  if (!opts.execute) {
    console.log('\n[d1-seed] Untuk memasukkan ke D1 live:');
    console.log(`  npx wrangler d1 execute ${opts.dbName} --remote --file=./${path.relative(rootDir, opts.outFile)}`);
    console.log('  atau set CLOUDFLARE_API_TOKEN & CLOUDFLARE_ACCOUNT_ID lalu jalankan: npm run db:seed:live');
    return;
  }

  const hasApiCreds = Boolean(
    (process.env.CLOUDFLARE_API_TOKEN || '').trim() &&
      (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim(),
  );
  let effectiveMode: 'api' | 'wrangler' = 'wrangler';
  if (opts.target === 'local') {
    if (opts.mode === 'api') {
      throw new Error('Mode --api hanya untuk target --remote.');
    }
    effectiveMode = 'wrangler';
  } else if (opts.mode === 'api') {
    effectiveMode = 'api';
  } else if (opts.mode === 'wrangler') {
    effectiveMode = 'wrangler';
  } else {
    effectiveMode = hasApiCreds && opts.databaseId ? 'api' : 'wrangler';
  }

  if (effectiveMode === 'api') {
    await executeViaApi(opts, pack.statements);
  } else {
    executeViaWrangler(opts, rootDir);
  }
}

main().catch((err) => {
  console.error(`\n[d1-seed] GAGAL: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
