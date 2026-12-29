import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const EXPECTED_TABLES = [
  'admin_accounts',
  'admin_audit_logs',
  'admin_sessions',
  'entries',
  'entry_reader_hits',
  'gariswaktu_cards',
  'gariswaktu_reports',
  'moderation_audit_logs',
  'rate_limits',
  'sessions',
  'settings',
  'tenant_invites',
  'tenant_members',
  'tenants',
  'timeline_comments',
  'user_friends',
  'users',
] as const;

const IDEMPOTENT_MIGRATIONS: string[] = [
  "ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''",
  'ALTER TABLE users ADD COLUMN alias_email_public INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE users ADD COLUMN alias_phone_public INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE users ADD COLUMN hidden_categories_public TEXT NOT NULL DEFAULT \'["menstrual"]\'',
  'ALTER TABLE users ADD COLUMN enabled_categories TEXT NOT NULL DEFAULT \'["makan","minum","belanja","uang_masuk","menstrual","pekerjaan","diary"]\'',
  "ALTER TABLE users ADD COLUMN default_category_mode TEXT NOT NULL DEFAULT 'last_used'",
  "ALTER TABLE users ADD COLUMN default_category TEXT NOT NULL DEFAULT 'diary'",
  "ALTER TABLE users ADD COLUMN last_used_category TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN currency_code TEXT NOT NULL DEFAULT 'IDR'",
  "ALTER TABLE users ADD COLUMN custom_categories TEXT NOT NULL DEFAULT '[]'",
  "ALTER TABLE users ADD COLUMN admin_role TEXT NOT NULL DEFAULT 'none'",
  "ALTER TABLE users ADD COLUMN staff_permissions TEXT NOT NULL DEFAULT '[]'",
  "ALTER TABLE users ADD COLUMN allowed_tenant_ids TEXT NOT NULL DEFAULT '[]'",
  'ALTER TABLE users ADD COLUMN suspended_at INTEGER DEFAULT NULL',
  "ALTER TABLE users ADD COLUMN suspended_reason TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN suspended_by TEXT NOT NULL DEFAULT ''",
  'ALTER TABLE entries ADD COLUMN reader_count INTEGER NOT NULL DEFAULT 0',
  "ALTER TABLE tenants ADD COLUMN group_type TEXT NOT NULL DEFAULT 'tim'",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_unique ON users(phone) WHERE phone != ''",
  "INSERT OR REPLACE INTO settings (key, value) VALUES ('schema_version', '6')",
  "INSERT OR IGNORE INTO settings (key, value) VALUES ('site_domain', 'logs.my.id')",
];

interface CliOptions {
  target: 'remote' | 'local';
  mode: 'auto' | 'api' | 'wrangler';
  dbName: string;
  databaseId: string;
  schemaFile: string;
  createIfMissing: boolean;
  updateWranglerToml: boolean;
  skipMigrations: boolean;
  dryRun: boolean;
  help: boolean;
}

interface WranglerD1Config {
  databaseName: string;
  databaseId: string;
}

interface D1QueryResult<T = Record<string, unknown>> {
  success: boolean;
  results?: T[];
  error?: string;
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

function readWranglerConfig(rootDir: string): WranglerD1Config {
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
logs.my.id — Auto Bootstrap SQL ke Cloudflare D1

Pemakaian:
  npm run db:bootstrap [-- [opsi]]
  npm run db:bootstrap:local

Opsi:
  --remote                 Jalankan ke D1 produksi/remote Cloudflare (default)
  --local                  Jalankan ke database D1 lokal Wrangler (.wrangler/state)
  --api                    Paksa lewat Cloudflare D1 HTTP API (butuh CLOUDFLARE_API_TOKEN & CLOUDFLARE_ACCOUNT_ID)
  --wrangler               Paksa lewat Wrangler CLI (npx wrangler d1 execute)
  --db=<nama>              Override database_name (default dari wrangler.toml: logsmyid-db)
  --database-id=<uuid>     Override database_id (default dari wrangler.toml / CLOUDFLARE_D1_DATABASE_ID)
  --file=<path>            Override file SQL (default: ./schema.sql)
  --create                 Buat database D1 otomatis jika belum ada di akun Cloudflare
  --update-wrangler        Simpan database_id baru ke wrangler.toml saat --create dijalankan
  --skip-migrations        Lewati langkah idempotent ALTER TABLE (khusus database baru)
  --dry-run                Validasi & tampilkan rencana eksekusi tanpa mengubah D1
  -h, --help               Tampilkan bantuan ini

Variabel lingkungan opsional:
  CLOUDFLARE_API_TOKEN     API Token Cloudflare dengan izin D1:Edit (untuk mode --api / CI)
  CLOUDFLARE_ACCOUNT_ID    Account ID Cloudflare (untuk mode --api / CI)
  CLOUDFLARE_D1_DATABASE_ID Override UUID database D1
`.trim());
}

function parseCliArgs(argv: string[], rootDir: string): CliOptions {
  const wranglerCfg = readWranglerConfig(rootDir);
  const opts: CliOptions = {
    target: 'remote',
    mode: 'auto',
    dbName: (process.env.CLOUDFLARE_D1_DATABASE_NAME || wranglerCfg.databaseName || 'logsmyid-db').trim(),
    databaseId: (process.env.CLOUDFLARE_D1_DATABASE_ID || wranglerCfg.databaseId || '').trim(),
    schemaFile: path.join(rootDir, 'schema.sql'),
    createIfMissing: false,
    updateWranglerToml: false,
    skipMigrations: false,
    dryRun: false,
    help: false,
  };

  for (const arg of argv) {
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '--local') {
      opts.target = 'local';
    } else if (arg === '--remote') {
      opts.target = 'remote';
    } else if (arg === '--api') {
      opts.mode = 'api';
    } else if (arg === '--wrangler') {
      opts.mode = 'wrangler';
    } else if (arg === '--create' || arg === '--create-if-missing') {
      opts.createIfMissing = true;
    } else if (arg === '--update-wrangler') {
      opts.updateWranglerToml = true;
    } else if (arg === '--skip-migrations') {
      opts.skipMigrations = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg.startsWith('--db=')) {
      opts.dbName = arg.slice('--db='.length).trim();
    } else if (arg.startsWith('--database-id=')) {
      opts.databaseId = arg.slice('--database-id='.length).trim();
    } else if (arg.startsWith('--file=')) {
      const p = arg.slice('--file='.length).trim();
      opts.schemaFile = path.isAbsolute(p) ? p : path.resolve(rootDir, p);
    } else {
      throw new Error(`Argumen tidak dikenal: ${arg}. Jalankan dengan --help untuk melihat opsi.`);
    }
  }

  return opts;
}

/**
 * Memecah file SQL menjadi daftar statement individual secara aman dengan
 * memperhatikan string literal ('...'), identifier ("..."), komentar (-- dan /* *\/).
 */
export function splitSqlStatements(sqlText: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sqlText.length; i++) {
    const ch = sqlText[i];
    const next = sqlText[i + 1] ?? '';

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
        current += ch;
      }
      continue;
    }

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }

    if (!inSingleQuote && !inDoubleQuote) {
      if (ch === '-' && next === '-') {
        inLineComment = true;
        i++;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i++;
        continue;
      }
    }

    if (ch === "'" && !inDoubleQuote) {
      current += ch;
      if (inSingleQuote && next === "'") {
        current += next;
        i++;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }

    if (ch === '"' && !inSingleQuote) {
      current += ch;
      if (inDoubleQuote && next === '"') {
        current += next;
        i++;
      } else {
        inDoubleQuote = !inDoubleQuote;
      }
      continue;
    }

    if (ch === ';' && !inSingleQuote && !inDoubleQuote) {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
      continue;
    }

    current += ch;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

function isIgnorableMigrationError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('duplicate column name') ||
    lower.includes('already exists') ||
    lower.includes('duplicate column')
  );
}

function updateWranglerDatabaseId(rootDir: string, dbName: string, newId: string): boolean {
  const tomlPath = path.join(rootDir, 'wrangler.toml');
  if (!fs.existsSync(tomlPath)) return false;
  const content = fs.readFileSync(tomlPath, 'utf8');
  let updated = content;
  if (/^\s*database_id\s*=\s*"[^"]*"/m.test(updated)) {
    updated = updated.replace(/^(\s*database_id\s*=\s*)"[^"]*"/m, `$1"${newId}"`);
  }
  if (/^\s*database_name\s*=\s*"[^"]*"/m.test(updated)) {
    updated = updated.replace(/^(\s*database_name\s*=\s*)"[^"]*"/m, `$1"${dbName}"`);
  }
  if (updated !== content) {
    fs.writeFileSync(tomlPath, updated, 'utf8');
    return true;
  }
  return false;
}

async function cfApiRequest<T>(
  accountId: string,
  apiToken: string,
  endpointPath: string,
  method: 'GET' | 'POST',
  body?: unknown,
): Promise<T> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}${endpointPath}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json()) as {
    success?: boolean;
    errors?: Array<{ code?: number; message?: string }>;
    result?: T;
  };
  if (!res.ok || !json.success) {
    const errMsg =
      json.errors?.map((e) => e.message).filter(Boolean).join('; ') ||
      `HTTP ${res.status} ${res.statusText}`;
    throw new Error(errMsg);
  }
  return json.result as T;
}

async function ensureDatabaseViaApi(
  accountId: string,
  apiToken: string,
  opts: CliOptions,
  rootDir: string,
): Promise<string> {
  const list = await cfApiRequest<Array<{ uuid: string; name: string }>>(
    accountId,
    apiToken,
    `/d1/database?name=${encodeURIComponent(opts.dbName)}`,
    'GET',
  );
  const exact = Array.isArray(list) ? list.find((d) => d.name === opts.dbName) : undefined;
  if (exact?.uuid) {
    if (opts.databaseId && opts.databaseId !== exact.uuid) {
      console.log(
        `[d1-bootstrap] Info: database_id dari Cloudflare API (${exact.uuid}) berbeda dari konfigurasi (${opts.databaseId}). Memakai ${exact.uuid}.`,
      );
    }
    return exact.uuid;
  }

  if (!opts.createIfMissing) {
    if (opts.databaseId) return opts.databaseId;
    throw new Error(
      `Database D1 "${opts.dbName}" tidak ditemukan di akun Cloudflare. Jalankan ulang dengan --create untuk membuatnya otomatis.`,
    );
  }

  console.log(`[d1-bootstrap] Membuat database D1 baru "${opts.dbName}" via Cloudflare API...`);
  const created = await cfApiRequest<{ uuid: string; name: string }>(
    accountId,
    apiToken,
    '/d1/database',
    'POST',
    { name: opts.dbName },
  );
  if (!created?.uuid) {
    throw new Error('Cloudflare API tidak mengembalikan uuid database baru.');
  }
  console.log(`[d1-bootstrap] Database D1 dibuat: ${created.name} (ID: ${created.uuid})`);
  if (opts.updateWranglerToml && updateWranglerDatabaseId(rootDir, opts.dbName, created.uuid)) {
    console.log('[d1-bootstrap] wrangler.toml diperbarui dengan database_id baru.');
  }
  return created.uuid;
}

async function queryD1ViaApi<T = Record<string, unknown>>(
  accountId: string,
  apiToken: string,
  databaseId: string,
  sql: string,
): Promise<D1QueryResult<T>> {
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
    result?: Array<{ success?: boolean; results?: T[] }>;
  };
  if (!res.ok || !json.success) {
    const errMsg =
      json.errors?.map((e) => e.message).filter(Boolean).join('; ') ||
      `HTTP ${res.status} ${res.statusText}`;
    return { success: false, error: errMsg };
  }
  const first = Array.isArray(json.result) ? json.result[0] : undefined;
  return {
    success: true,
    results: first?.results || [],
  };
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

function parseWranglerJsonResults<T = Record<string, unknown>>(stdout: string): T[] {
  const trimmed = stdout.trim();
  if (!trimmed) return [];
  try {
    const parsed = JSON.parse(trimmed) as Array<{ results?: T[] }> | { results?: T[] };
    if (Array.isArray(parsed)) {
      return parsed[0]?.results || [];
    }
    return parsed.results || [];
  } catch {
    const idx = trimmed.indexOf('[');
    if (idx >= 0) {
      try {
        const parsed = JSON.parse(trimmed.slice(idx)) as Array<{ results?: T[] }>;
        return parsed[0]?.results || [];
      } catch {
        return [];
      }
    }
    return [];
  }
}

async function runBootstrapViaApi(
  opts: CliOptions,
  statements: string[],
  rootDir: string,
): Promise<void> {
  const apiToken = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
  const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  if (!apiToken || !accountId) {
    throw new Error(
      'Mode --api memerlukan env CLOUDFLARE_API_TOKEN dan CLOUDFLARE_ACCOUNT_ID.',
    );
  }

  const databaseId = await ensureDatabaseViaApi(accountId, apiToken, opts, rootDir);
  console.log(
    `[d1-bootstrap] Mengeksekusi ${statements.length} statement SQL ke D1 "${opts.dbName}" (${databaseId}) via Cloudflare API...`,
  );

  let appliedCount = 0;
  for (let i = 0; i < statements.length; i++) {
    const stmt = statements[i];
    const r = await queryD1ViaApi(accountId, apiToken, databaseId, stmt);
    if (!r.success) {
      throw new Error(
        `Statement #${i + 1} gagal:\n${stmt.slice(0, 180)}\nError: ${r.error}`,
      );
    }
    appliedCount++;
  }
  console.log(`[d1-bootstrap] Skema utama selesai (${appliedCount} statement berhasil).`);

  if (!opts.skipMigrations) {
    let addedCols = 0;
    let skippedCols = 0;
    for (const mig of IDEMPOTENT_MIGRATIONS) {
      const r = await queryD1ViaApi(accountId, apiToken, databaseId, mig);
      if (r.success) {
        addedCols++;
      } else if (isIgnorableMigrationError(r.error || '')) {
        skippedCols++;
      } else {
        throw new Error(`Migrasi idempoten gagal:\n${mig}\nError: ${r.error}`);
      }
    }
    console.log(
      `[d1-bootstrap] Sinkronisasi kolom v6 selesai (${addedCols} diterapkan, ${skippedCols} sudah ada).`,
    );
  }

  const tablesRes = await queryD1ViaApi<{ name: string }>(
    accountId,
    apiToken,
    databaseId,
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name",
  );
  if (!tablesRes.success) {
    throw new Error(`Gagal memverifikasi tabel D1: ${tablesRes.error}`);
  }
  const presentTables = new Set((tablesRes.results || []).map((r) => String(r.name)));
  const missingTables = EXPECTED_TABLES.filter((t) => !presentTables.has(t));
  if (missingTables.length > 0) {
    throw new Error(`Tabel belum lengkap di D1: ${missingTables.join(', ')}`);
  }

  const settingsRes = await queryD1ViaApi<{ key: string; value: string }>(
    accountId,
    apiToken,
    databaseId,
    "SELECT key, value FROM settings WHERE key IN ('schema_version', 'site_domain')",
  );
  const settingsMap = new Map(
    (settingsRes.results || []).map((row) => [String(row.key), String(row.value)]),
  );

  console.log(
    `[d1-bootstrap] VERIFIKASI OK: ${presentTables.size} tabel aktif (${EXPECTED_TABLES.length} wajib tersedia), schema_version=${settingsMap.get('schema_version') || '?'}, site_domain=${settingsMap.get('site_domain') || '?'}.`,
  );
}

function runBootstrapViaWrangler(
  opts: CliOptions,
  statements: string[],
  rootDir: string,
): void {
  const scopeFlag = opts.target === 'local' ? '--local' : '--remote';

  if (opts.target === 'remote' && opts.createIfMissing) {
    const infoCheck = runWrangler(['d1', 'info', opts.dbName, '--json'], rootDir);
    if (!infoCheck.ok) {
      console.log(`[d1-bootstrap] Membuat database D1 "${opts.dbName}" via Wrangler...`);
      const created = runWrangler(['d1', 'create', opts.dbName], rootDir);
      if (!created.ok) {
        throw new Error(`Gagal membuat D1 database via Wrangler:\n${created.stderr || created.stdout}`);
      }
      console.log(created.stdout.trim());
      const uuidMatch = created.stdout.match(/database_id\s*=\s*"([0-9a-f-]{36})"/i);
      if (uuidMatch?.[1] && opts.updateWranglerToml) {
        if (updateWranglerDatabaseId(rootDir, opts.dbName, uuidMatch[1])) {
          console.log('[d1-bootstrap] wrangler.toml diperbarui dengan database_id baru.');
        }
      }
    }
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'logs-d1-bootstrap-'));
  const cleanSqlPath = path.join(tmpDir, 'schema-clean.sql');
  try {
    fs.writeFileSync(cleanSqlPath, `${statements.join(';\n\n')};\n`, 'utf8');
    console.log(
      `[d1-bootstrap] Menjalankan ${statements.length} statement SQL ke "${opts.dbName}" (${opts.target}) via Wrangler...`,
    );
    const execRes = runWrangler(
      ['d1', 'execute', opts.dbName, scopeFlag, `--file=${cleanSqlPath}`, '--yes'],
      rootDir,
    );
    if (!execRes.ok) {
      throw new Error(
        `Wrangler d1 execute gagal:\n${execRes.stderr || execRes.stdout}`,
      );
    }
    console.log('[d1-bootstrap] Skema utama selesai.');

    if (!opts.skipMigrations) {
      let addedCols = 0;
      let skippedCols = 0;
      for (const mig of IDEMPOTENT_MIGRATIONS) {
        const res = runWrangler(
          ['d1', 'execute', opts.dbName, scopeFlag, `--command=${mig}`, '--yes'],
          rootDir,
        );
        if (res.ok) {
          addedCols++;
        } else if (isIgnorableMigrationError(`${res.stderr}\n${res.stdout}`)) {
          skippedCols++;
        } else {
          throw new Error(`Migrasi idempoten gagal:\n${mig}\n${res.stderr || res.stdout}`);
        }
      }
      console.log(
        `[d1-bootstrap] Sinkronisasi kolom v6 selesai (${addedCols} diterapkan, ${skippedCols} sudah ada).`,
      );
    }

    const verifyTables = runWrangler(
      [
        'd1',
        'execute',
        opts.dbName,
        scopeFlag,
        "--command=SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name",
        '--json',
      ],
      rootDir,
    );
    if (!verifyTables.ok) {
      throw new Error(`Gagal memverifikasi tabel D1: ${verifyTables.stderr || verifyTables.stdout}`);
    }
    const rows = parseWranglerJsonResults<{ name: string }>(verifyTables.stdout);
    const presentTables = new Set(rows.map((r) => String(r.name)));
    const missingTables = EXPECTED_TABLES.filter((t) => !presentTables.has(t));
    if (missingTables.length > 0) {
      throw new Error(`Tabel belum lengkap di D1: ${missingTables.join(', ')}`);
    }

    const verifySettings = runWrangler(
      [
        'd1',
        'execute',
        opts.dbName,
        scopeFlag,
        "--command=SELECT key, value FROM settings WHERE key IN ('schema_version', 'site_domain')",
        '--json',
      ],
      rootDir,
    );
    const settingRows = verifySettings.ok
      ? parseWranglerJsonResults<{ key: string; value: string }>(verifySettings.stdout)
      : [];
    const settingsMap = new Map(settingRows.map((r) => [String(r.key), String(r.value)]));

    console.log(
      `[d1-bootstrap] VERIFIKASI OK: ${presentTables.size} tabel aktif (${EXPECTED_TABLES.length} wajib tersedia), schema_version=${settingsMap.get('schema_version') || '?'}, site_domain=${settingsMap.get('site_domain') || '?'}.`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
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

  if (!fs.existsSync(opts.schemaFile)) {
    throw new Error(`File schema SQL tidak ditemukan: ${opts.schemaFile}`);
  }

  const sqlRaw = fs.readFileSync(opts.schemaFile, 'utf8');
  const statements = splitSqlStatements(sqlRaw);
  if (statements.length === 0) {
    throw new Error(`File SQL kosong atau tidak mengandung statement valid: ${opts.schemaFile}`);
  }

  const hasApiCreds = Boolean(
    (process.env.CLOUDFLARE_API_TOKEN || '').trim() &&
      (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim(),
  );

  let effectiveMode: 'api' | 'wrangler' = 'wrangler';
  if (opts.target === 'local') {
    if (opts.mode === 'api') {
      throw new Error('Mode --api hanya bisa dipakai untuk target --remote, bukan --local.');
    }
    effectiveMode = 'wrangler';
  } else if (opts.mode === 'api') {
    effectiveMode = 'api';
  } else if (opts.mode === 'wrangler') {
    effectiveMode = 'wrangler';
  } else {
    effectiveMode = hasApiCreds && (opts.databaseId || opts.createIfMissing) ? 'api' : 'wrangler';
  }

  if (opts.dryRun) {
    console.log('[d1-bootstrap] DRY-RUN MODE (tidak ada query yang dikirim ke D1)');
    console.log(`  Database Name : ${opts.dbName}`);
    console.log(`  Database ID   : ${opts.databaseId || '(belum diisi)'}`);
    console.log(`  Target        : ${opts.target}`);
    console.log(`  Transport     : ${effectiveMode}`);
    console.log(`  Schema File   : ${path.relative(rootDir, opts.schemaFile) || opts.schemaFile}`);
    console.log(`  Statements    : ${statements.length} statement SQL utama`);
    console.log(
      `  Migrations v6 : ${opts.skipMigrations ? 'dilewati' : `${IDEMPOTENT_MIGRATIONS.length} langkah idempoten`}`,
    );
    console.log(`  Tabel Wajib   : ${EXPECTED_TABLES.length} tabel (${EXPECTED_TABLES.join(', ')})`);
    return;
  }

  if (effectiveMode === 'api') {
    await runBootstrapViaApi(opts, statements, rootDir);
  } else {
    runBootstrapViaWrangler(opts, statements, rootDir);
  }
}

main().catch((err) => {
  console.error(`\n[d1-bootstrap] GAGAL: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
