import {
  CORE_FAQ_ITEMS_ID,
  DEFAULT_OG_IMAGE,
  SITE_NAME,
  SITE_ORIGIN,
} from '../src/seo/routeSeo.ts';
import { getWorkerSeedHelperJs } from './workerSeedHelper.ts';

export const LOGS_WORKER_VERSION = '2026.12.28-logs-v13';
export const LOGS_SCHEMA_VERSION = '6';
export const LOGS_DB_NAME = 'logsmyid-db';
export const LOGS_DB_ID = '3d154727-2bfe-4f7a-b653-f0dd236d3dce';

export const WRANGLER_TOML_CONTENT = `name = "logsmyid"
main = "worker.js"
compatibility_date = "2026-12-01"
compatibility_flags = ["nodejs_compat"]

routes = [
  { pattern = "logs.my.id", custom_domain = true }
]

[[d1_databases]]
binding = "DB"
database_name = "${LOGS_DB_NAME}"
database_id = "${LOGS_DB_ID}"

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

[vars]
APP_ORIGIN = "https://logs.my.id"
`;

export const SCHEMA_SQL_CONTENT = `-- Cloudflare D1 Schema for logs.my.id
-- Database: ${LOGS_DB_NAME} (ID: ${LOGS_DB_ID})
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    google_sub TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    username TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL DEFAULT '',
    alias_email_public INTEGER NOT NULL DEFAULT 0,
    alias_phone_public INTEGER NOT NULL DEFAULT 0,
    display_name TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    lang TEXT NOT NULL DEFAULT 'id',
    currency_code TEXT NOT NULL DEFAULT 'IDR',
    calendar_public INTEGER NOT NULL DEFAULT 0,
    timeline_public INTEGER NOT NULL DEFAULT 0,
    hide_amounts_public INTEGER NOT NULL DEFAULT 1,
    hide_menstrual_public INTEGER NOT NULL DEFAULT 1,
    hidden_categories_public TEXT NOT NULL DEFAULT '["menstrual"]',
    enabled_categories TEXT NOT NULL DEFAULT '["makan","minum","belanja","uang_masuk","menstrual","pekerjaan","diary"]',
    custom_categories TEXT NOT NULL DEFAULT '[]',
    default_category_mode TEXT NOT NULL DEFAULT 'last_used',
    default_category TEXT NOT NULL DEFAULT 'diary',
    last_used_category TEXT NOT NULL DEFAULT '',
    admin_role TEXT NOT NULL DEFAULT 'none' CHECK (admin_role IN ('none','staff','founder')),
    staff_permissions TEXT NOT NULL DEFAULT '[]',
    allowed_tenant_ids TEXT NOT NULL DEFAULT '[]',
    suspended_at INTEGER DEFAULT NULL,
    suspended_reason TEXT NOT NULL DEFAULT '',
    suspended_by TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_unique ON users(phone) WHERE phone != '';

CREATE TABLE IF NOT EXISTS entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    entry_date TEXT NOT NULL,
    entry_time TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'diary',
    amount REAL NOT NULL DEFAULT 0,
    note TEXT NOT NULL,
    is_public INTEGER NOT NULL DEFAULT 0,
    reader_count INTEGER NOT NULL DEFAULT 0,
    network_hash BLOB DEFAULT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_entries_user_date ON entries(user_id, entry_date, entry_time);
CREATE INDEX IF NOT EXISTS idx_entries_user_cat ON entries(user_id, category, entry_date);
CREATE INDEX IF NOT EXISTS idx_entries_net_created ON entries(network_hash, created_at) WHERE network_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS rate_limits (
    bucket_key TEXT PRIMARY KEY,
    hits INTEGER NOT NULL DEFAULT 0,
    reset_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_reset ON rate_limits(reset_at);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

INSERT OR IGNORE INTO settings (key, value) VALUES ('schema_version', '6');
INSERT OR IGNORE INTO settings (key, value) VALUES ('site_domain', 'logs.my.id');

-- BAGIAN A — FONDASI GRUP (TIM / GRUP / KANTOR / KOMUNITAS / PERUSAHAAN)
CREATE TABLE IF NOT EXISTS tenants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('company','group','team')),
    group_type TEXT NOT NULL DEFAULT 'tim' CHECK (group_type IN ('tim','grup','kantor','komunitas','perusahaan')),
    description TEXT NOT NULL DEFAULT '',
    visibility_default TEXT NOT NULL DEFAULT 'tenant' CHECK (visibility_default IN ('tenant','friends','public')),
    owner_user_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    archived_at INTEGER DEFAULT NULL,
    FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_tenants_slug ON tenants(slug);
CREATE INDEX IF NOT EXISTS idx_tenants_owner ON tenants(owner_user_id);

CREATE TABLE IF NOT EXISTS tenant_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','member')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','invited','removed')),
    invited_by INTEGER DEFAULT NULL,
    joined_at INTEGER DEFAULT NULL,
    removed_at INTEGER DEFAULT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE(tenant_id, user_id),
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tenant_members_user_status ON tenant_members(user_id, status);
CREATE INDEX IF NOT EXISTS idx_tenant_members_tenant_status ON tenant_members(tenant_id, status);

CREATE TABLE IF NOT EXISTS tenant_invites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id INTEGER NOT NULL,
    invitee_email_or_user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','member')),
    expires_at INTEGER NOT NULL,
    accepted_at INTEGER DEFAULT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tenant_invites_tenant ON tenant_invites(tenant_id);

-- BAGIAN B — TIMELINE /GARISWAKTU & KOMENTAR MODERASI DUA LAPIS
CREATE TABLE IF NOT EXISTS user_friends (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    friend_user_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','removed')),
    created_at INTEGER NOT NULL,
    UNIQUE(user_id, friend_user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (friend_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_user_friends_user_status ON user_friends(user_id, status);

CREATE TABLE IF NOT EXISTS gariswaktu_cards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    tenant_id INTEGER DEFAULT NULL,
    visibility_scope TEXT NOT NULL DEFAULT 'public' CHECK (visibility_scope IN ('public','friends','tenant')),
    entry_date TEXT NOT NULL,
    role TEXT NOT NULL,
    alias TEXT NOT NULL,
    date_label TEXT NOT NULL,
    entries_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','hidden')),
    report_count INTEGER NOT NULL DEFAULT 0,
    hidden_reason TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_gariswaktu_scope_updated ON gariswaktu_cards(visibility_scope, tenant_id, status, updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_gariswaktu_tenant_status ON gariswaktu_cards(tenant_id, status, visibility_scope, updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_gariswaktu_user_created ON gariswaktu_cards(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS gariswaktu_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id INTEGER NOT NULL,
    reporter_hash TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT 'spam',
    created_at INTEGER NOT NULL,
    UNIQUE(card_id, reporter_hash),
    FOREIGN KEY (card_id) REFERENCES gariswaktu_cards(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_gariswaktu_reports_card ON gariswaktu_reports(card_id);

CREATE TABLE IF NOT EXISTS timeline_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id INTEGER DEFAULT NULL,
    card_id INTEGER NOT NULL,
    owner_user_id INTEGER NOT NULL,
    author_user_id INTEGER NOT NULL,
    body_text TEXT NOT NULL,
    admin_status TEXT NOT NULL DEFAULT 'pending' CHECK (admin_status IN ('pending','approved','rejected','hidden')),
    owner_status TEXT NOT NULL DEFAULT 'pending' CHECK (owner_status IN ('pending','published','deleted')),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    moderated_at INTEGER DEFAULT NULL,
    moderated_by TEXT NOT NULL DEFAULT '',
    published_at INTEGER DEFAULT NULL,
    FOREIGN KEY (card_id) REFERENCES gariswaktu_cards(id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
    FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (author_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_timeline_comments_lookup ON timeline_comments(tenant_id, card_id, admin_status, owner_status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_timeline_comments_owner ON timeline_comments(owner_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS moderation_audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    comment_id INTEGER NOT NULL,
    tenant_id INTEGER DEFAULT NULL,
    card_id INTEGER NOT NULL,
    actor_user_id INTEGER DEFAULT NULL,
    actor_label TEXT NOT NULL,
    actor_scope TEXT NOT NULL CHECK (actor_scope IN ('founder_admin','tenant_admin','entry_owner')),
    action TEXT NOT NULL,
    prev_status TEXT NOT NULL,
    next_status TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (comment_id) REFERENCES timeline_comments(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_mod_audit_comment ON moderation_audit_logs(comment_id, created_at DESC);

-- BAGIAN C — HIERARKI ADMIN (FOUNDER VS ADMIN PEGAWAI) & WAJIB 2FA TOTP
CREATE TABLE IF NOT EXISTS admin_accounts (
    admin_key TEXT PRIMARY KEY,
    role TEXT NOT NULL CHECK (role IN ('founder','staff')),
    user_id INTEGER DEFAULT NULL,
    email TEXT NOT NULL DEFAULT '',
    passcode_hash TEXT NOT NULL DEFAULT '',
    totp_secret_enc TEXT NOT NULL DEFAULT '',
    pending_totp_secret_enc TEXT NOT NULL DEFAULT '',
    totp_enabled INTEGER NOT NULL DEFAULT 0,
    last_totp_step INTEGER NOT NULL DEFAULT -1,
    recovery_hashes_json TEXT NOT NULL DEFAULT '[]',
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS admin_sessions (
    token_hash TEXT PRIMARY KEY,
    admin_key TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('founder','staff')),
    two_factor_verified INTEGER NOT NULL DEFAULT 0,
    last_step_up_at INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (admin_key) REFERENCES admin_accounts(admin_key) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_key ON admin_sessions(admin_key);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON admin_sessions(expires_at);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_admin_key TEXT NOT NULL,
    actor_label TEXT NOT NULL,
    actor_role TEXT NOT NULL CHECK (actor_role IN ('founder','staff')),
    action TEXT NOT NULL,
    target_type TEXT NOT NULL CHECK (target_type IN ('user','tenant','comment','2fa','staff','auth')),
    target_id TEXT NOT NULL DEFAULT '',
    reason TEXT NOT NULL DEFAULT '',
    details_json TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_logs(created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS entry_reader_hits (
    dedup_key TEXT PRIMARY KEY,
    entry_id INTEGER NOT NULL,
    viewed_date TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (entry_id) REFERENCES entries(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_entry_reader_hits_entry ON entry_reader_hits(entry_id);
CREATE INDEX IF NOT EXISTS idx_entry_reader_hits_date ON entry_reader_hits(viewed_date);
`;

export function getLogsWorkerSource(): string {
  return `// logs.my.id — Production Cloudflare Worker + D1
// Version: ${LOGS_WORKER_VERSION}
// Database: ${LOGS_DB_NAME} (ID: ${LOGS_DB_ID})
// Auth: Google Identity Services (ID token verified server-side)
// Anti-Spam: Cloudflare Turnstile + HMAC-hashed IP-prefix rate limits + Honeypot + Link guard

const DEFAULT_ENABLED_CATEGORIES = [
  "makan",
  "minum",
  "belanja",
  "uang_masuk",
  "menstrual",
  "pekerjaan",
  "diary",
];

const ALLOWED_CATEGORIES = new Set([
  "makan",
  "minum",
  "belanja",
  "uang_masuk",
  "menstrual",
  "pekerjaan",
  "diary",
  "olahraga",
  "tidur",
  "kesehatan",
  "ibadah",
  "mood",
  "belajar",
  "transport",
  "tagihan",
  "tabungan",
  "hobi",
  "keluarga",
]);

const ALLOWED_CUSTOM_COLORS = new Set([
  "emerald", "teal", "cyan", "sky", "indigo", "violet",
  "pink", "rose", "orange", "amber", "lime", "slate",
]);
const ALLOWED_AMOUNT_TYPES = new Set(["expense", "income", "none"]);
const MAX_CUSTOM_CATEGORIES = 30;
const ALLOWED_DEFAULT_MODES = new Set(["last_used", "most_used", "fixed"]);

const RESERVED_USERNAMES = new Set([
  "admin",
  "api",
  "app",
  "auth",
  "blog",
  "diary",
  "help",
  "home",
  "login",
  "logout",
  "logs",
  "privacy",
  "public",
  "root",
  "settings",
  "setup",
  "signin",
  "signup",
  "support",
  "terms",
  "tentang",
  "kontak",
  "privasi",
  "ketentuan",
  "disclaimer",
  "faq",
  "panduan",
  "gariswaktu",
  "jejak-harian",
  "group",
  "groups",
  "grup",
  "grups",
  "tenant",
  "tenants",
  "sitemap",
  "robots",
]);

const TENANT_KIND_SET = new Set(["company", "group", "team"]);
const GROUP_TYPE_SET = new Set(["tim", "grup", "kantor", "komunitas", "perusahaan"]);
const TENANT_VISIBILITY_SET = new Set(["tenant", "friends", "public"]);
const TENANT_ROLE_SET = new Set(["owner", "admin", "member"]);
const RESERVED_TENANT_SLUGS = new Set([
  "admin", "api", "app", "auth", "create", "gariswaktu", "group", "groups", "grup", "grups", "jejak-harian",
  "login", "logout", "new", "privacy", "privasi", "public", "root",
  "settings", "setup", "support", "tenant", "tenants", "tentang",
  "kontak", "ketentuan", "disclaimer", "faq", "panduan", "sitemap", "robots",
]);

function mapGroupTypeToKind(groupType) {
  if (groupType === "kantor" || groupType === "perusahaan") return "company";
  if (groupType === "grup" || groupType === "komunitas") return "group";
  return "team";
}

function inferGroupTypeFromKind(kind, rawGroupType) {
  const g = String(rawGroupType || "").trim().toLowerCase();
  if (GROUP_TYPE_SET.has(g)) return g;
  const k = String(kind || "").trim().toLowerCase();
  if (k === "company") return "perusahaan";
  if (k === "group") return "grup";
  return "tim";
}

const GARISWAKTU_ROLES = [
  "Karyawan",
  "Mahasiswa",
  "Ibu Rumah Tangga",
  "Pedagang / Usaha Kecil",
  "Pekerja Lepas",
  "Lainnya",
];
const GARISWAKTU_ALLOWED_CATEGORIES = new Set([
  "makan", "minum", "pekerjaan", "olahraga", "belajar", "ibadah", "diary", "hobi",
]);
const GARISWAKTU_CATEGORY_LABELS_ID = {
  makan: "Makan",
  minum: "Minum",
  pekerjaan: "Pekerjaan",
  olahraga: "Olahraga",
  belajar: "Belajar & Baca",
  ibadah: "Ibadah",
  diary: "Diary",
  hobi: "Hobi",
};
const GARISWAKTU_REPORT_REASONS = new Set(["spam", "pribadi", "tidak_pantas"]);
const COMMENT_ADMIN_STATUS_SET = new Set(["pending", "approved", "rejected", "hidden"]);
const ADMIN_MODERATION_ACTIONS = new Set(["approve", "reject", "hide"]);
const OWNER_MODERATION_ACTIONS = new Set(["publish", "delete"]);
const GARISWAKTU_RULES = {
  MIN_ENTRIES_PER_CARD: 1,
  MAX_ENTRIES_PER_CARD: 4,
  MAX_ENTRY_TEXT_LENGTH: 140,
  MAX_COMMENT_LENGTH: 300,
  MAX_PUBLIC_CARDS: 30,
  AUTO_HIDE_REPORTS: 2,
};
const GW_WEEKDAYS_ID = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const GW_MONTHS_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const GW_BLOCKED_WORDS_RE = new RegExp(
  [
    "\\b(judi|judol|slot|gacor|maxwin|togel|scatter|casino|sbobet|taruhan|zeus\\s*slot)\\b",
    "\\b(pinjol|pinjaman\\s+online|dana\\s+cepat|kredit\\s+tanpa\\s+agunan|paylater\\s+cair)\\b",
    "\\b(promo|diskon|cashback\\s+kode|order\\s+sekarang|beli\\s+sekarang|hubungi\\s+wa|chat\\s+wa|dm\\s+untuk|open\\s+po|ready\\s+stock|klik\\s+link|cek\\s+bio|jualan|reseller|affiliat)\\b",
    "\\b(anjing|bangsat|kontol|memek|ngentot|goblok|tolol|bego|asu|jancok|bajingan|pelacur|babi\\s+lu)\\b",
    "\\b(kafir\\s+bunuh|usir\\s+etnis|rasis|pribumi\\s+vs)\\b",
  ].join("|"),
  "i"
);
const GW_LINK_RE = /(https?:\\/\\/|www\\.|t\\.me\\/|wa\\.me\\/|bit\\.ly\\/|tinyurl\\.com\\/|s\\.id\\/|linktr\\.ee|@[a-z0-9_]{3,}|[a-z0-9-]+\\.(com|id|net|org|co|me|xyz|io|app|info|biz|gg|ly|shop|store|online|site)\\b)/i;
const GW_EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}/i;
const GW_REPEATED_RE = /(.)\\1{4,}/i;

const SESSION_TTL_SEC = 60 * 60 * 24 * 30; // 30 days
let schemaBootstrapped = false;
let schemaBootstrapPromise = null;

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      ...extraHeaders,
    },
  });
}

function nowSec() {
  return Math.floor(Date.now() / 1000);
}

function getCookie(request, name) {
  const cookieHeader = request.headers.get("Cookie") || "";
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch (_e) {
        return "";
      }
    }
  }
  return "";
}

function getBearerToken(request) {
  const auth = request.headers.get("Authorization") || "";
  const m = auth.match(/^Bearer\\s+([A-Za-z0-9_-]{32,128})$/);
  return m ? m[1] : "";
}

function randomTokenHex(bytes = 32) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(input) {
  const data = new TextEncoder().encode(String(input || ""));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function getIpPrefix(ip) {
  const raw = String(ip || "").split(",")[0].trim().toLowerCase();
  if (!raw) return "";
  if (raw.includes(":")) {
    const parts = raw.split(":");
    const out = [];
    for (let i = 0; i < 4; i++) out.push((parts[i] || "0").padStart(4, "0"));
    return out.join(":") + "::/64";
  }
  const oct = raw.split(".");
  if (oct.length >= 3) return oct.slice(0, 3).join(".") + ".0/24";
  return "";
}

async function computeNetworkHashBytes(env, ip) {
  const salt = String(env.NETWORK_SALT || "").trim();
  if (!salt) return null;
  const prefix = getIpPrefix(ip);
  if (!prefix) return null;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(salt),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(prefix));
  return new Uint8Array(sig).slice(0, 8);
}

async function ensureSchema(env) {
  if (schemaBootstrapped) return;
  if (!env || !env.DB) return;
  if (schemaBootstrapPromise) {
    await schemaBootstrapPromise;
    return;
  }
  schemaBootstrapPromise = (async () => {
    try {
      const vRow = await env.DB.prepare(
        "SELECT value FROM settings WHERE key = 'schema_version' LIMIT 1"
      ).first();
      if (vRow && String(vRow.value || "") === "6") {
        schemaBootstrapped = true;
        return;
      }
    } catch (_e) {
      // Fresh empty D1 database: settings table does not exist yet
    }
    await env.DB.batch([
    env.DB.prepare(\`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      google_sub TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      username TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      alias_email_public INTEGER NOT NULL DEFAULT 0,
      alias_phone_public INTEGER NOT NULL DEFAULT 0,
      display_name TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      lang TEXT NOT NULL DEFAULT 'id',
      currency_code TEXT NOT NULL DEFAULT 'IDR',
      calendar_public INTEGER NOT NULL DEFAULT 0,
      timeline_public INTEGER NOT NULL DEFAULT 0,
      hide_amounts_public INTEGER NOT NULL DEFAULT 1,
      hide_menstrual_public INTEGER NOT NULL DEFAULT 1,
      hidden_categories_public TEXT NOT NULL DEFAULT '["menstrual"]',
      enabled_categories TEXT NOT NULL DEFAULT '["makan","minum","belanja","uang_masuk","menstrual","pekerjaan","diary"]',
      custom_categories TEXT NOT NULL DEFAULT '[]',
      default_category_mode TEXT NOT NULL DEFAULT 'last_used',
      default_category TEXT NOT NULL DEFAULT 'diary',
      last_used_category TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )\`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)"),
    env.DB.prepare(\`CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      entry_date TEXT NOT NULL,
      entry_time TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'diary',
      amount REAL NOT NULL DEFAULT 0,
      note TEXT NOT NULL,
      is_public INTEGER NOT NULL DEFAULT 0,
      reader_count INTEGER NOT NULL DEFAULT 0,
      network_hash BLOB DEFAULT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )\`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_entries_user_date ON entries(user_id, entry_date, entry_time)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_entries_user_cat ON entries(user_id, category, entry_date)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_entries_net_created ON entries(network_hash, created_at) WHERE network_hash IS NOT NULL"),
    env.DB.prepare(\`CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )\`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at)"),
    env.DB.prepare(\`CREATE TABLE IF NOT EXISTS rate_limits (
      bucket_key TEXT PRIMARY KEY,
      hits INTEGER NOT NULL DEFAULT 0,
      reset_at INTEGER NOT NULL
    )\`),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)"),
    env.DB.prepare(\`CREATE TABLE IF NOT EXISTS tenants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('company','group','team')),
      group_type TEXT NOT NULL DEFAULT 'tim' CHECK (group_type IN ('tim','grup','kantor','komunitas','perusahaan')),
      description TEXT NOT NULL DEFAULT '',
      visibility_default TEXT NOT NULL DEFAULT 'tenant' CHECK (visibility_default IN ('tenant','friends','public')),
      owner_user_id INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      archived_at INTEGER DEFAULT NULL,
      FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE RESTRICT
    )\`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_tenants_slug ON tenants(slug)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_tenants_owner ON tenants(owner_user_id)"),
    env.DB.prepare(\`CREATE TABLE IF NOT EXISTS tenant_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','member')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','invited','removed')),
      invited_by INTEGER DEFAULT NULL,
      joined_at INTEGER DEFAULT NULL,
      removed_at INTEGER DEFAULT NULL,
      updated_at INTEGER NOT NULL,
      UNIQUE(tenant_id, user_id),
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )\`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_tenant_members_user_status ON tenant_members(user_id, status)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_tenant_members_tenant_status ON tenant_members(tenant_id, status)"),
    env.DB.prepare(\`CREATE TABLE IF NOT EXISTS tenant_invites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id INTEGER NOT NULL,
      invitee_email_or_user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','member')),
      expires_at INTEGER NOT NULL,
      accepted_at INTEGER DEFAULT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    )\`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_tenant_invites_tenant ON tenant_invites(tenant_id)"),
    env.DB.prepare(\`CREATE TABLE IF NOT EXISTS user_friends (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      friend_user_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','removed')),
      created_at INTEGER NOT NULL,
      UNIQUE(user_id, friend_user_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (friend_user_id) REFERENCES users(id) ON DELETE CASCADE
    )\`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_user_friends_user_status ON user_friends(user_id, status)"),
    env.DB.prepare(\`CREATE TABLE IF NOT EXISTS gariswaktu_cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      tenant_id INTEGER DEFAULT NULL,
      visibility_scope TEXT NOT NULL DEFAULT 'public' CHECK (visibility_scope IN ('public','friends','tenant')),
      entry_date TEXT NOT NULL,
      role TEXT NOT NULL,
      alias TEXT NOT NULL,
      date_label TEXT NOT NULL,
      entries_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','hidden')),
      report_count INTEGER NOT NULL DEFAULT 0,
      hidden_reason TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
    )\`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_gariswaktu_scope_updated ON gariswaktu_cards(visibility_scope, tenant_id, status, updated_at DESC, id DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_gariswaktu_user_created ON gariswaktu_cards(user_id, created_at DESC)"),
    env.DB.prepare(\`CREATE TABLE IF NOT EXISTS gariswaktu_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      card_id INTEGER NOT NULL,
      reporter_hash TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT 'spam',
      created_at INTEGER NOT NULL,
      UNIQUE(card_id, reporter_hash),
      FOREIGN KEY (card_id) REFERENCES gariswaktu_cards(id) ON DELETE CASCADE
    )\`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_gariswaktu_reports_card ON gariswaktu_reports(card_id)"),
    env.DB.prepare(\`CREATE TABLE IF NOT EXISTS timeline_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tenant_id INTEGER DEFAULT NULL,
      card_id INTEGER NOT NULL,
      owner_user_id INTEGER NOT NULL,
      author_user_id INTEGER NOT NULL,
      body_text TEXT NOT NULL,
      admin_status TEXT NOT NULL DEFAULT 'pending' CHECK (admin_status IN ('pending','approved','rejected','hidden')),
      owner_status TEXT NOT NULL DEFAULT 'pending' CHECK (owner_status IN ('pending','published','deleted')),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      moderated_at INTEGER DEFAULT NULL,
      moderated_by TEXT NOT NULL DEFAULT '',
      published_at INTEGER DEFAULT NULL,
      FOREIGN KEY (card_id) REFERENCES gariswaktu_cards(id) ON DELETE CASCADE,
      FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
      FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (author_user_id) REFERENCES users(id) ON DELETE CASCADE
    )\`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_gariswaktu_tenant_status ON gariswaktu_cards(tenant_id, status, visibility_scope, updated_at DESC, id DESC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_timeline_comments_lookup ON timeline_comments(tenant_id, card_id, admin_status, owner_status, created_at ASC)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_timeline_comments_owner ON timeline_comments(owner_user_id, created_at DESC)"),
    env.DB.prepare(\`CREATE TABLE IF NOT EXISTS moderation_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      comment_id INTEGER NOT NULL,
      tenant_id INTEGER DEFAULT NULL,
      card_id INTEGER NOT NULL,
      actor_user_id INTEGER DEFAULT NULL,
      actor_label TEXT NOT NULL,
      actor_scope TEXT NOT NULL CHECK (actor_scope IN ('founder_admin','tenant_admin','entry_owner')),
      action TEXT NOT NULL,
      prev_status TEXT NOT NULL,
      next_status TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (comment_id) REFERENCES timeline_comments(id) ON DELETE CASCADE
    )\`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_mod_audit_comment ON moderation_audit_logs(comment_id, created_at DESC)"),
    env.DB.prepare(\`CREATE TABLE IF NOT EXISTS admin_accounts (
      admin_key TEXT PRIMARY KEY,
      role TEXT NOT NULL CHECK (role IN ('founder','staff')),
      user_id INTEGER DEFAULT NULL,
      email TEXT NOT NULL DEFAULT '',
      passcode_hash TEXT NOT NULL DEFAULT '',
      totp_secret_enc TEXT NOT NULL DEFAULT '',
      pending_totp_secret_enc TEXT NOT NULL DEFAULT '',
      totp_enabled INTEGER NOT NULL DEFAULT 0,
      last_totp_step INTEGER NOT NULL DEFAULT -1,
      recovery_hashes_json TEXT NOT NULL DEFAULT '[]',
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )\`),
    env.DB.prepare(\`CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,
      admin_key TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('founder','staff')),
      two_factor_verified INTEGER NOT NULL DEFAULT 0,
      last_step_up_at INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (admin_key) REFERENCES admin_accounts(admin_key) ON DELETE CASCADE
    )\`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_admin_sessions_key ON admin_sessions(admin_key)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON admin_sessions(expires_at)"),
    env.DB.prepare(\`CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_admin_key TEXT NOT NULL,
      actor_label TEXT NOT NULL,
      actor_role TEXT NOT NULL CHECK (actor_role IN ('founder','staff')),
      action TEXT NOT NULL,
      target_type TEXT NOT NULL CHECK (target_type IN ('user','tenant','comment','2fa','staff','auth')),
      target_id TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL
    )\`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_logs(created_at DESC, id DESC)"),
    env.DB.prepare(\`CREATE TABLE IF NOT EXISTS entry_reader_hits (
      dedup_key TEXT PRIMARY KEY,
      entry_id INTEGER NOT NULL,
      viewed_date TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (entry_id) REFERENCES entries(id) ON DELETE CASCADE
    )\`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_entry_reader_hits_entry ON entry_reader_hits(entry_id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_entry_reader_hits_date ON entry_reader_hits(viewed_date)"),
  ]);
  // Idempotent column migrations for existing logsmyid-db tables
  const alters = [
    "ALTER TABLE users ADD COLUMN phone TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN alias_email_public INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE users ADD COLUMN alias_phone_public INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE users ADD COLUMN hidden_categories_public TEXT NOT NULL DEFAULT '[\\\"menstrual\\\"]'",
    "ALTER TABLE users ADD COLUMN enabled_categories TEXT NOT NULL DEFAULT '[\\\"makan\\\",\\\"minum\\\",\\\"belanja\\\",\\\"uang_masuk\\\",\\\"menstrual\\\",\\\"pekerjaan\\\",\\\"diary\\\"]'",
    "ALTER TABLE users ADD COLUMN default_category_mode TEXT NOT NULL DEFAULT 'last_used'",
    "ALTER TABLE users ADD COLUMN default_category TEXT NOT NULL DEFAULT 'diary'",
    "ALTER TABLE users ADD COLUMN last_used_category TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN currency_code TEXT NOT NULL DEFAULT 'IDR'",
    "ALTER TABLE users ADD COLUMN custom_categories TEXT NOT NULL DEFAULT '[]'",
    "ALTER TABLE users ADD COLUMN admin_role TEXT NOT NULL DEFAULT 'none'",
    "ALTER TABLE users ADD COLUMN staff_permissions TEXT NOT NULL DEFAULT '[]'",
    "ALTER TABLE users ADD COLUMN allowed_tenant_ids TEXT NOT NULL DEFAULT '[]'",
    "ALTER TABLE users ADD COLUMN suspended_at INTEGER DEFAULT NULL",
    "ALTER TABLE users ADD COLUMN suspended_reason TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE users ADD COLUMN suspended_by TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE entries ADD COLUMN reader_count INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE tenants ADD COLUMN group_type TEXT NOT NULL DEFAULT 'tim'",
  ];
  for (const sql of alters) {
    try {
      await env.DB.prepare(sql).run();
    } catch (_e) {
      // Column already exists
    }
  }
  try {
    await env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_unique ON users(phone) WHERE phone != ''").run();
  } catch (_e) {
    // Index already exists
  }
  await env.DB.batch([
    env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('schema_version', '6')"),
    env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('site_domain', 'logs.my.id')"),
  ]);
  schemaBootstrapped = true;
  })();
  try {
    await schemaBootstrapPromise;
  } catch (err) {
    schemaBootstrapPromise = null;
    throw err;
  }
}

function isSameOriginMutation(request, url) {
  if (getBearerToken(request)) return true;
  const origin = request.headers.get("Origin");
  if (!origin) return false;
  try {
    const o = new URL(origin);
    return o.host === url.host;
  } catch (_e) {
    return false;
  }
}

async function checkRateLimit(env, bucketKey, maxHits, windowSec) {
  const t = nowSec();
  const row = await env.DB.prepare(
    "SELECT hits, reset_at FROM rate_limits WHERE bucket_key = ?"
  ).bind(bucketKey).first();

  if (!row || Number(row.reset_at) <= t) {
    await env.DB.prepare(
      "INSERT OR REPLACE INTO rate_limits (bucket_key, hits, reset_at) VALUES (?, 1, ?)"
    ).bind(bucketKey, t + windowSec).run();
    return true;
  }
  const hits = Number(row.hits) + 1;
  if (hits > maxHits) return false;
  await env.DB.prepare(
    "UPDATE rate_limits SET hits = ? WHERE bucket_key = ?"
  ).bind(hits, bucketKey).run();
  return true;
}

async function verifyTurnstile(env, token, ip) {
  const site = String(env.TURNSTILE_SITE_KEY || "").trim();
  const secret = String(env.TURNSTILE_SECRET_KEY || "").trim();
  if (Boolean(site) !== Boolean(secret)) return { ok: false, mismatch: true };
  if (!secret) return { ok: true };
  if (!token || typeof token !== "string") return { ok: false };
  const body = new FormData();
  body.append("secret", secret);
  body.append("response", token);
  if (ip) body.append("remoteip", ip);
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body,
  });
  const data = await res.json();
  return { ok: Boolean(data && data.success) };
}

function evaluateWorkerReadiness(env, includeKeyDetails) {
  const g = (k) => String((env && env[k]) || "").trim();
  const placeholderRe = /(contoh|placeholder|ganti_dengan|changeme|your[_-]?key|dummy|xxx+)/i;
  const emailRe = /^[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}$/i;
  const tgTokRe = /^\\d{6,}:[A-Za-z0-9_-]{20,}$/;
  const tgChatRe = /^-?\\d{5,}$/;
  const isWeak = (v) => placeholderRe.test(v) || /\\s/.test(v) || v.length < 24;
  const vals = {
    ADMIN_EMAILS: g("ADMIN_EMAILS"),
    ADMIN_SECRET: g("ADMIN_SECRET"),
    GOOGLE_CLIENT_ID: g("GOOGLE_CLIENT_ID"),
    GOOGLE_CLIENT_SECRET: g("GOOGLE_CLIENT_SECRET"),
    NETWORK_SALT: g("NETWORK_SALT"),
    RESEND_API_KEY: g("RESEND_API_KEY"),
    RESEND_FROM_EMAIL: g("RESEND_FROM_EMAIL"),
    SESSION_SECRET: g("SESSION_SECRET"),
    TELEGRAM_BOT_TOKEN: g("TELEGRAM_BOT_TOKEN"),
    TELEGRAM_CHAT_ID: g("TELEGRAM_CHAT_ID"),
    TURNSTILE_SITE_KEY: g("TURNSTILE_SITE_KEY"),
    TURNSTILE_SECRET_KEY: g("TURNSTILE_SECRET_KEY"),
    DEMO_LOGIN_ENABLED: g("DEMO_LOGIN_ENABLED"),
  };
  const sameAN = Boolean(vals.ADMIN_SECRET && vals.NETWORK_SALT && vals.ADMIN_SECRET === vals.NETWORK_SALT);
  const sameAS = Boolean(vals.ADMIN_SECRET && vals.SESSION_SECRET && vals.ADMIN_SECRET === vals.SESSION_SECRET);
  const sameNS = Boolean(vals.NETWORK_SALT && vals.SESSION_SECRET && vals.NETWORK_SALT === vals.SESSION_SECRET);
  const mk = (key, status, requirement, configured, stages, message_id, message_en) => ({
    key, status, requirement, configured, stages, message_id, message_en,
  });
  const checks = {
    ADMIN_EMAILS: !vals.ADMIN_EMAILS
      ? mk("ADMIN_EMAILS", "missing", "recommended", false, ["gariswaktu_moderation"], "Belum diisi; moderasi founder_admin via email belum aktif.", "Not set; email-based founder_admin moderation is disabled.")
      : vals.ADMIN_EMAILS.split(",").map((s) => s.trim()).filter(Boolean).some((e) => !emailRe.test(e))
        ? mk("ADMIN_EMAILS", "invalid", "recommended", true, ["gariswaktu_moderation"], "Format email admin tidak valid.", "Invalid admin email format.")
        : mk("ADMIN_EMAILS", placeholderRe.test(vals.ADMIN_EMAILS) ? "warning" : "ok", "recommended", true, ["gariswaktu_moderation"], placeholderRe.test(vals.ADMIN_EMAILS) ? "Terdeteksi placeholder." : "Siap untuk founder_admin.", placeholderRe.test(vals.ADMIN_EMAILS) ? "Placeholder detected." : "Ready for founder_admin."),
    ADMIN_SECRET: !vals.ADMIN_SECRET
      ? mk("ADMIN_SECRET", "missing", "recommended", false, ["gariswaktu_moderation"], "Belum diisi; Bearer token founder_admin tidak aktif.", "Not set; Bearer founder_admin disabled.")
      : isWeak(vals.ADMIN_SECRET)
        ? mk("ADMIN_SECRET", "invalid", "recommended", true, ["gariswaktu_moderation"], "Terlalu lemah atau placeholder.", "Too weak or placeholder.")
        : (sameAN || sameAS)
          ? mk("ADMIN_SECRET", "warning", "recommended", true, ["gariswaktu_moderation"], "Nilai sama dengan secret lain; pisahkan.", "Matches another secret; keep unique.")
          : mk("ADMIN_SECRET", "ok", "recommended", true, ["gariswaktu_moderation"], "Siap untuk autentikasi cadangan founder_admin.", "Ready for founder_admin fallback auth."),
    GOOGLE_CLIENT_ID: !vals.GOOGLE_CLIENT_ID
      ? mk("GOOGLE_CLIENT_ID", "missing", "required_prod", false, ["auth"], "Belum diisi; Login Google mengembalikan 503.", "Not set; Google Sign-In returns 503.")
      : (placeholderRe.test(vals.GOOGLE_CLIENT_ID) || !vals.GOOGLE_CLIENT_ID.endsWith(".apps.googleusercontent.com"))
        ? mk("GOOGLE_CLIENT_ID", "invalid", "required_prod", true, ["auth"], "Format harus *.apps.googleusercontent.com.", "Must end with .apps.googleusercontent.com.")
        : mk("GOOGLE_CLIENT_ID", "ok", "required_prod", true, ["auth"], "Siap untuk verifikasi token Google.", "Ready for Google token verification."),
    GOOGLE_CLIENT_SECRET: !vals.GOOGLE_CLIENT_SECRET
      ? mk("GOOGLE_CLIENT_SECRET", "missing", "optional", false, ["auth"], "Opsional untuk alur GIS ID token.", "Optional for GIS ID-token flow.")
      : (placeholderRe.test(vals.GOOGLE_CLIENT_SECRET) || vals.GOOGLE_CLIENT_SECRET.length < 16)
        ? mk("GOOGLE_CLIENT_SECRET", "invalid", "optional", true, ["auth"], "Format tidak valid atau placeholder.", "Invalid or placeholder.")
        : mk("GOOGLE_CLIENT_SECRET", "ok", "optional", true, ["auth"], "Tersedia untuk OAuth server-side.", "Available for server-side OAuth."),
    NETWORK_SALT: !vals.NETWORK_SALT
      ? mk("NETWORK_SALT", "missing", "required_prod", false, ["anti_spam", "diary_tenant", "gariswaktu_moderation"], "Belum diisi; hashing IP dinonaktifkan.", "Not set; IP hashing disabled.")
      : isWeak(vals.NETWORK_SALT)
        ? mk("NETWORK_SALT", "invalid", "required_prod", true, ["anti_spam", "diary_tenant", "gariswaktu_moderation"], "Terlalu lemah atau placeholder.", "Too weak or placeholder.")
        : (sameAN || sameNS)
          ? mk("NETWORK_SALT", "warning", "required_prod", true, ["anti_spam", "diary_tenant", "gariswaktu_moderation"], "Nilai sama dengan secret lain.", "Matches another secret.")
          : mk("NETWORK_SALT", "ok", "required_prod", true, ["anti_spam", "diary_tenant", "gariswaktu_moderation"], "Siap untuk HMAC-SHA256 rate limit.", "Ready for HMAC-SHA256 rate limit."),
    RESEND_API_KEY: !vals.RESEND_API_KEY && !vals.RESEND_FROM_EMAIL
      ? mk("RESEND_API_KEY", "missing", "optional", false, ["email_notifications"], "Opsional; email belum aktif.", "Optional; email inactive.")
      : !vals.RESEND_API_KEY
        ? mk("RESEND_API_KEY", "invalid", "optional", false, ["email_notifications"], "RESEND_FROM_EMAIL diisi tanpa RESEND_API_KEY.", "Missing pair RESEND_API_KEY.")
        : (placeholderRe.test(vals.RESEND_API_KEY) || !vals.RESEND_API_KEY.startsWith("re_"))
          ? mk("RESEND_API_KEY", "invalid", "optional", true, ["email_notifications"], "API key harus diawali re_.", "API key must start with re_.")
          : mk("RESEND_API_KEY", "ok", "optional", true, ["email_notifications"], "Format API key Resend valid.", "Resend API key format valid."),
    RESEND_FROM_EMAIL: !vals.RESEND_FROM_EMAIL && !vals.RESEND_API_KEY
      ? mk("RESEND_FROM_EMAIL", "missing", "optional", false, ["email_notifications"], "Opsional; isi bersama RESEND_API_KEY.", "Optional; set with RESEND_API_KEY.")
      : !vals.RESEND_FROM_EMAIL
        ? mk("RESEND_FROM_EMAIL", "invalid", "optional", false, ["email_notifications"], "RESEND_API_KEY diisi tanpa RESEND_FROM_EMAIL.", "Missing pair RESEND_FROM_EMAIL.")
        : (placeholderRe.test(vals.RESEND_FROM_EMAIL) || !emailRe.test(vals.RESEND_FROM_EMAIL))
          ? mk("RESEND_FROM_EMAIL", "invalid", "optional", true, ["email_notifications"], "Alamat email pengirim tidak valid.", "Invalid sender email.")
          : mk("RESEND_FROM_EMAIL", "ok", "optional", true, ["email_notifications"], "Format pengirim email valid.", "Sender email valid."),
    SESSION_SECRET: !vals.SESSION_SECRET
      ? mk("SESSION_SECRET", "missing", "recommended", false, ["auth"], "Disarankan untuk signing sesi lanjutan.", "Recommended for future session signing.")
      : isWeak(vals.SESSION_SECRET)
        ? mk("SESSION_SECRET", "invalid", "recommended", true, ["auth"], "Terlalu lemah atau placeholder.", "Too weak or placeholder.")
        : (sameAS || sameNS)
          ? mk("SESSION_SECRET", "warning", "recommended", true, ["auth"], "Nilai sama dengan secret lain.", "Matches another secret.")
          : mk("SESSION_SECRET", "ok", "recommended", true, ["auth"], "Siap untuk signing sesi.", "Ready for session signing."),
    TELEGRAM_BOT_TOKEN: !vals.TELEGRAM_BOT_TOKEN && !vals.TELEGRAM_CHAT_ID
      ? mk("TELEGRAM_BOT_TOKEN", "missing", "optional", false, ["gariswaktu_moderation"], "Opsional; alert auto-hide tidak dikirim ke Telegram.", "Optional; Telegram alerts disabled.")
      : !vals.TELEGRAM_BOT_TOKEN
        ? mk("TELEGRAM_BOT_TOKEN", "invalid", "optional", false, ["gariswaktu_moderation"], "TELEGRAM_CHAT_ID diisi tanpa token bot.", "Missing TELEGRAM_BOT_TOKEN.")
        : (placeholderRe.test(vals.TELEGRAM_BOT_TOKEN) || !tgTokRe.test(vals.TELEGRAM_BOT_TOKEN))
          ? mk("TELEGRAM_BOT_TOKEN", "invalid", "optional", true, ["gariswaktu_moderation"], "Format token bot tidak valid.", "Invalid bot token format.")
          : mk("TELEGRAM_BOT_TOKEN", "ok", "optional", true, ["gariswaktu_moderation"], "Format token bot Telegram valid.", "Telegram bot token valid."),
    TELEGRAM_CHAT_ID: !vals.TELEGRAM_CHAT_ID && !vals.TELEGRAM_BOT_TOKEN
      ? mk("TELEGRAM_CHAT_ID", "missing", "optional", false, ["gariswaktu_moderation"], "Opsional; isi bersama TELEGRAM_BOT_TOKEN.", "Optional; set with TELEGRAM_BOT_TOKEN.")
      : !vals.TELEGRAM_CHAT_ID
        ? mk("TELEGRAM_CHAT_ID", "invalid", "optional", false, ["gariswaktu_moderation"], "TELEGRAM_BOT_TOKEN diisi tanpa chat ID.", "Missing TELEGRAM_CHAT_ID.")
        : (placeholderRe.test(vals.TELEGRAM_CHAT_ID) || !tgChatRe.test(vals.TELEGRAM_CHAT_ID))
          ? mk("TELEGRAM_CHAT_ID", "invalid", "optional", true, ["gariswaktu_moderation"], "Chat ID harus angka.", "Chat ID must be numeric.")
          : mk("TELEGRAM_CHAT_ID", "ok", "optional", true, ["gariswaktu_moderation"], "Format chat ID valid.", "Chat ID format valid."),
    TURNSTILE_SITE_KEY: !vals.TURNSTILE_SITE_KEY && vals.TURNSTILE_SECRET_KEY
      ? mk("TURNSTILE_SITE_KEY", "invalid", "required_prod", false, ["anti_spam"], "Pasangan tidak lengkap tanpa TURNSTILE_SITE_KEY.", "Missing TURNSTILE_SITE_KEY pair.")
      : !vals.TURNSTILE_SITE_KEY
        ? mk("TURNSTILE_SITE_KEY", "missing", "required_prod", false, ["anti_spam"], "Belum diisi; Turnstile klien nonaktif.", "Not set; client Turnstile inactive.")
        : (placeholderRe.test(vals.TURNSTILE_SITE_KEY) || vals.TURNSTILE_SITE_KEY.length < 12)
          ? mk("TURNSTILE_SITE_KEY", "invalid", "required_prod", true, ["anti_spam"], "Site key tidak valid atau placeholder.", "Invalid or placeholder site key.")
          : mk("TURNSTILE_SITE_KEY", "ok", "required_prod", true, ["anti_spam"], "Site Key Turnstile siap.", "Turnstile site key ready."),
    TURNSTILE_SECRET_KEY: !vals.TURNSTILE_SECRET_KEY && vals.TURNSTILE_SITE_KEY
      ? mk("TURNSTILE_SECRET_KEY", "invalid", "required_prod", false, ["anti_spam"], "Pasangan tidak lengkap tanpa TURNSTILE_SECRET_KEY.", "Missing TURNSTILE_SECRET_KEY pair.")
      : !vals.TURNSTILE_SECRET_KEY
        ? mk("TURNSTILE_SECRET_KEY", "missing", "required_prod", false, ["anti_spam"], "Belum diisi; verifikasi Turnstile nonaktif.", "Not set; server Turnstile inactive.")
        : (placeholderRe.test(vals.TURNSTILE_SECRET_KEY) || vals.TURNSTILE_SECRET_KEY.length < 12)
          ? mk("TURNSTILE_SECRET_KEY", "invalid", "required_prod", true, ["anti_spam"], "Secret key tidak valid atau placeholder.", "Invalid or placeholder secret key.")
          : mk("TURNSTILE_SECRET_KEY", "ok", "required_prod", true, ["anti_spam"], "Secret Key Turnstile siap.", "Turnstile secret key ready."),
    DEMO_LOGIN_ENABLED: (() => {
      const lv = vals.DEMO_LOGIN_ENABLED.toLowerCase();
      if (lv && lv !== "true" && lv !== "false") return mk("DEMO_LOGIN_ENABLED", "invalid", "required_prod", true, ["bootstrap", "auth"], "Harus true atau false.", "Must be true or false.");
      if (lv === "true") return mk("DEMO_LOGIN_ENABLED", "warning", "required_prod", true, ["bootstrap", "auth"], "Login demo aktif; setel false di produksi.", "Demo login enabled; set false in prod.");
      if (!lv) return mk("DEMO_LOGIN_ENABLED", "ok", "required_prod", false, ["bootstrap", "auth"], "Worker tidak membuka login demo secara default.", "Worker disables demo login by default.");
      return mk("DEMO_LOGIN_ENABLED", "ok", "required_prod", true, ["bootstrap", "auth"], "Login demo dinonaktifkan.", "Demo login disabled.");
    })(),
  };
  const stageDefs = [
    ["bootstrap", 1, "Bootstrapping & Mode Server", "Bootstrap & Runtime Mode", "Inisialisasi Worker dan saklar akun demo.", "Worker startup and demo switch.", ["DEMO_LOGIN_ENABLED"], [], "Pastikan DEMO_LOGIN_ENABLED=false di produksi.", "Ensure DEMO_LOGIN_ENABLED=false in prod."],
    ["auth", 2, "Login & Sesi Pengguna", "User Sign-In & Sessions", "Login Google dan pembuatan sesi pengguna.", "Google Sign-In and user sessions.", ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "SESSION_SECRET", "DEMO_LOGIN_ENABLED"], ["GOOGLE_CLIENT_ID"], "Isi GOOGLE_CLIENT_ID di Cloudflare.", "Set GOOGLE_CLIENT_ID in Cloudflare."],
    ["anti_spam", 3, "Form, Komentar & Anti-Spam", "Forms, Comments & Anti-Spam", "Validasi Turnstile dan rate limit IP ter-hash.", "Turnstile and hashed-IP rate limiting.", ["TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY", "NETWORK_SALT"], ["TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY", "NETWORK_SALT"], "Isi pasangan kunci Turnstile dan NETWORK_SALT.", "Set both Turnstile keys and NETWORK_SALT."],
    ["diary_tenant", 4, "Catatan Harian & Multi-Tenant", "Daily Logs & Multi-Tenant", "Kalender, pencarian, Money Insights, dan tenant.", "Calendar, search, Money Insights, and tenants.", ["NETWORK_SALT"], [], "NETWORK_SALT menjaga konsistensi rate limit.", "NETWORK_SALT ensures consistent rate limits."],
    ["gariswaktu_moderation", 5, "Timeline /gariswaktu & Moderasi", "/gariswaktu Timeline & Moderation", "Timeline anonim, laporan auto-hide, dan moderasi.", "Anonymous timeline, reports, and moderation.", ["ADMIN_EMAILS", "ADMIN_SECRET", "NETWORK_SALT", "TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"], [], "Isi minimal ADMIN_EMAILS atau ADMIN_SECRET.", "Set ADMIN_EMAILS or ADMIN_SECRET."],
    ["email_notifications", 6, "Email Transaksional & Undangan", "Transactional Email & Invites", "Pengiriman email otomatis melalui Resend.", "Automated email delivery via Resend.", ["RESEND_API_KEY", "RESEND_FROM_EMAIL"], [], "Isi pasangan kunci Resend bersamaan.", "Set both Resend keys together."],
  ];
  const stages = stageDefs.map(([id, order, label_id, label_en, flow_id, flow_en, keys, blockingKeys, hint_id, hint_en]) => {
    let ok_count = 0, warning_count = 0, missing_or_invalid_count = 0;
    for (const k of keys) {
      if (checks[k].status === "ok") ok_count++;
      else if (checks[k].status === "warning") warning_count++;
      else missing_or_invalid_count++;
    }
    const hasInvalid = keys.some((k) => checks[k].status === "invalid");
    const hasBlocking = blockingKeys.some((k) => checks[k].status === "missing" || checks[k].status === "invalid");
    const status = (hasInvalid || hasBlocking) ? "blocked" : (warning_count > 0 || (id === "gariswaktu_moderation" && !checks.ADMIN_EMAILS.configured && !checks.ADMIN_SECRET.configured)) ? "degraded" : "ready";
    return { id, order, label_id, label_en, flow_id, flow_en, status, required_ok: status !== "blocked", ok_count, warning_count, missing_or_invalid_count, hint_id, hint_en, keys };
  });
  const allKeys = Object.values(checks);
  const stages_blocked = stages.filter((s) => s.status === "blocked").length;
  const stages_degraded = stages.filter((s) => s.status === "degraded").length;
  const report = {
    overall: stages_blocked > 0 ? "blocked" : stages_degraded > 0 ? "degraded" : "ready",
    ready_for_production: stages_blocked === 0 && checks.GOOGLE_CLIENT_ID.status === "ok" && checks.NETWORK_SALT.status === "ok" && checks.TURNSTILE_SITE_KEY.status === "ok" && checks.TURNSTILE_SECRET_KEY.status === "ok" && vals.DEMO_LOGIN_ENABLED.toLowerCase() !== "true",
    mode: "production",
    checked_at: new Date().toISOString(),
    summary: {
      stages_ready: stages.filter((s) => s.status === "ready").length,
      stages_degraded,
      stages_blocked,
      keys_ok: allKeys.filter((k) => k.status === "ok").length,
      keys_warning: allKeys.filter((k) => k.status === "warning").length,
      keys_missing: allKeys.filter((k) => k.status === "missing").length,
      keys_invalid: allKeys.filter((k) => k.status === "invalid").length,
    },
    stages,
  };
  if (includeKeyDetails) report.keys = allKeys;
  return report;
}

async function verifyGoogleIdToken(env, idToken) {
  const clientId = String(env.GOOGLE_CLIENT_ID || "").trim();
  if (!clientId) {
    throw new Error("GOOGLE_CLIENT_ID belum dikonfigurasi pada Cloudflare Worker.");
  }
  if (!idToken || typeof idToken !== "string" || idToken.length > 4096) {
    return null;
  }
  const res = await fetch(
    "https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(idToken)
  );
  if (!res.ok) return null;
  const payload = await res.json();
  const issOk =
    payload.iss === "https://accounts.google.com" || payload.iss === "accounts.google.com";
  const audOk = payload.aud === clientId;
  const verified = payload.email_verified === true || payload.email_verified === "true";
  const expOk = Number(payload.exp || 0) > nowSec();
  if (!issOk || !audOk || !verified || !expOk || !payload.sub || !payload.email) {
    return null;
  }
  const safeAvatar = sanitizeSafeAvatarUrl(payload.picture);
  const safeName = stripUnsafeControlChars(
    String(payload.name || payload.email.split("@")[0]),
    false
  ).replace(/[<>]/g, "").slice(0, 60);
  return {
    sub: String(payload.sub),
    email: String(payload.email).toLowerCase(),
    name: safeName || "Pengguna",
    picture: safeAvatar,
  };
}

function sanitizeUsername(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 28);
}

function isValidUsername(u) {
  return /^[a-z0-9][a-z0-9_]{2,27}$/.test(u) && !RESERVED_USERNAMES.has(u);
}

function isValidDateStr(s) {
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function isValidTimeStr(s) {
  return /^([01]\\d|2[0-3]):[0-5]\\d$/.test(s);
}

const UNSAFE_CTRL_INLINE_RE = /[\\x00-\\x1f\\x7f]/g;
const UNSAFE_CTRL_MULTILINE_RE = /[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f]/g;
const HTML_ENTITY_NAMED_MAP = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  colon: ":",
  tab: "\\t",
  newline: "\\n",
};
const ACTIVE_HTML_TAG_RE = /<\\/?\\s*(?:script|iframe|frame|frameset|object|embed|svg|math|style|link|meta|base|form|input|textarea|button|select|option|img|a|video|audio|source|track|body|html|head|applet|marquee|details|dialog|template|noscript|portal)\\b/i;
const GENERIC_HTML_TAG_RE = /<\\/?[a-z][a-z0-9:-]*(?:\\s+[^>]*)?>/i;
const EVENT_HANDLER_ATTR_RE = /(?:^|[\\s"'/\\x60<>])on(?:abort|afterprint|animation\\w*|before\\w*|blur|canplay\\w*|change|click|contextmenu|copy|cut|dblclick|drag\\w*|drop|durationchange|ended|error|focus\\w*|formdata|hashchange|input|invalid|key\\w*|load\\w*|message|mouse\\w*|offline|online|page\\w*|paste|pause|play\\w*|pointer\\w*|popstate|progress|ratechange|reset|resize|scroll|search|seek\\w*|select|show|stalled|storage|submit|suspend|timeupdate|toggle|touch\\w*|transition\\w*|unload|volumechange|waiting|wheel)\\s*=/i;
const DANGEROUS_SCHEME_RE = /(?:javascript|vbscript|file)\\s*:/i;
const DANGEROUS_DATA_URI_RE = /data\\s*:\\s*(?:text\\/html|application\\/|image\\/svg\\+xml|text\\/javascript|application\\/x-javascript)/i;
const ANY_DATA_URI_RE = /(?:^|[\\s"'=(])data\\s*:[a-z0-9/+.-]+/i;
const BLOB_URI_RE = /(?:^|[\\s"'=(])blob\\s*:/i;
const DOM_XSS_SINK_RE = /\\b(?:document\\.(?:cookie|domain|write|writeln)|window\\.location\\s*=|eval\\s*\\(|new\\s+Function\\s*\\(|setTimeout\\s*\\(\\s*['"\\x60]|setInterval\\s*\\(\\s*['"\\x60]|(?:innerHTML|outerHTML)\\s*=|insertAdjacentHTML\\s*\\()/i;
const CSS_EXPR_RE = /expression\\s*\\(|-moz-binding\\s*:/i;

function stripUnsafeControlChars(raw, allowNewlines = false) {
  const s = String(raw ?? "").normalize("NFC");
  if (!allowNewlines) {
    return s.replace(UNSAFE_CTRL_INLINE_RE, " ").replace(/[ \\t]+/g, " ").trim();
  }
  return s
    .replace(/\\r\\n/g, "\\n")
    .replace(/\\r/g, "\\n")
    .replace(UNSAFE_CTRL_MULTILINE_RE, "")
    .replace(/\\n{4,}/g, "\\n\\n\\n")
    .trim();
}

function decodeHtmlEntitiesForInspection(raw) {
  return String(raw || "").replace(/&(#x?[0-9a-f]+|[a-z]+);?/gi, (match, body) => {
    const lower = String(body).toLowerCase();
    if (lower.startsWith("#x")) {
      const cp = Number.parseInt(lower.slice(2), 16);
      if (Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff) return String.fromCodePoint(cp);
      return match;
    }
    if (lower.startsWith("#")) {
      const cp = Number.parseInt(lower.slice(1), 10);
      if (Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff) return String.fromCodePoint(cp);
      return match;
    }
    return HTML_ENTITY_NAMED_MAP[lower] || match;
  });
}

function detectDangerousHtmlOrJs(rawText, options = {}) {
  const base = String(rawText ?? "");
  const decoded = decodeHtmlEntitiesForInspection(base);
  const compactSchemes = decoded.replace(/[\\x00-\\x20]/g, "");

  if (options.strictNoAngleBrackets && (/[<>]/.test(base) || /[<>]/.test(decoded))) {
    return { safe: false, reason: "Mengandung karakter tag HTML (< atau >) yang tidak diizinkan." };
  }
  if (
    DANGEROUS_SCHEME_RE.test(decoded) ||
    DANGEROUS_SCHEME_RE.test(compactSchemes) ||
    DANGEROUS_DATA_URI_RE.test(decoded) ||
    DANGEROUS_DATA_URI_RE.test(compactSchemes) ||
    BLOB_URI_RE.test(decoded) ||
    (options.blockAllDataUris && ANY_DATA_URI_RE.test(decoded))
  ) {
    return { safe: false, reason: "Skema tautan tidak diizinkan (javascript:, data:, vbscript:, file:, atau blob:)." };
  }
  if (
    ACTIVE_HTML_TAG_RE.test(base) ||
    ACTIVE_HTML_TAG_RE.test(decoded) ||
    GENERIC_HTML_TAG_RE.test(base) ||
    GENERIC_HTML_TAG_RE.test(decoded)
  ) {
    return { safe: false, reason: "Tag HTML aktif (<script>, <img>, <a>, <svg>, atau tag HTML lain) tidak diizinkan." };
  }
  if (EVENT_HANDLER_ATTR_RE.test(base) || EVENT_HANDLER_ATTR_RE.test(decoded)) {
    return { safe: false, reason: "Atribut event handler skrip (seperti onerror=/onload=/onclick=) tidak diizinkan." };
  }
  if (DOM_XSS_SINK_RE.test(decoded) || CSS_EXPR_RE.test(decoded)) {
    return { safe: false, reason: "Pola injeksi skrip browser tidak diizinkan." };
  }
  return { safe: true };
}

function validateEntryUrls(rawText, maxUrls = 2) {
  const decoded = decodeHtmlEntitiesForInspection(rawText);
  const compact = decoded.replace(/[\\x00-\\x20]/g, "");
  if (
    DANGEROUS_SCHEME_RE.test(decoded) ||
    DANGEROUS_SCHEME_RE.test(compact) ||
    ANY_DATA_URI_RE.test(decoded) ||
    ANY_DATA_URI_RE.test(compact) ||
    BLOB_URI_RE.test(decoded)
  ) {
    return { ok: false, reason: "Skema tautan tidak aman (javascript/data/vbscript/file/blob) tidak diizinkan." };
  }
  const matches = rawText.match(/https?:\\/\\/[^\\s"'<>\\x60]+/gi) || [];
  if (matches.length > maxUrls) {
    return {
      ok: false,
      reason: maxUrls === 0 ? "Tautan URL tidak diizinkan pada kolom ini." : "Maksimal " + maxUrls + " tautan http/https aman per catatan.",
    };
  }
  for (const rawUrl of matches) {
    const cleaned = rawUrl.replace(/[),.;!?]+$/, "");
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return { ok: false, reason: "Hanya tautan http:// atau https:// yang diizinkan." };
      }
      if (parsed.username || parsed.password) {
        return { ok: false, reason: "Tautan tidak boleh mengandung kredensial user:password." };
      }
    } catch (_e) {
      return { ok: false, reason: "Format URL pada catatan tidak valid." };
    }
  }
  return { ok: true, urlCount: matches.length };
}

function validateEntryNoteInput(rawNote, maxLen = 500) {
  const text = stripUnsafeControlChars(rawNote, true);
  if (text.length < 1 || text.length > maxLen) {
    return { ok: false, reason: "Catatan wajib diisi (maks " + maxLen + " karakter)." };
  }
  const danger = detectDangerousHtmlOrJs(text, { strictNoAngleBrackets: false, blockAllDataUris: true });
  if (!danger.safe) {
    return { ok: false, reason: "Catatan: " + danger.reason };
  }
  const urlCheck = validateEntryUrls(text, 2);
  if (!urlCheck.ok) return urlCheck;
  return { ok: true, text };
}

function validateProfileTextField(raw, fieldLabel, maxLen, options = {}) {
  const text = stripUnsafeControlChars(raw, false).slice(0, maxLen);
  if (!text) {
    return options.allowEmpty !== false
      ? { ok: true, text: "" }
      : { ok: false, reason: fieldLabel + " tidak boleh kosong." };
  }
  const danger = detectDangerousHtmlOrJs(text, { strictNoAngleBrackets: true, blockAllDataUris: true });
  if (!danger.safe) return { ok: false, reason: fieldLabel + ": " + danger.reason };
  const urlCheck = validateEntryUrls(text, options.maxUrls ?? 0);
  if (!urlCheck.ok) return { ok: false, reason: fieldLabel + ": " + urlCheck.reason };
  return { ok: true, text };
}

function sanitizeSafeAvatarUrl(raw) {
  const s = stripUnsafeControlChars(raw, false);
  if (!s || s.length > 300 || /[<>"'\\s\\x60]/.test(s)) return "";
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== "https:") return "";
    if (parsed.username || parsed.password) return "";
    if (/\\.svg(?:$|\\?)/i.test(parsed.pathname)) return "";
    return parsed.toString().slice(0, 300);
  } catch (_e) {
    return "";
  }
}

function emailToAlias(email) {
  return String(email || "")
    .trim()
    .toLowerCase()
    .replace("@", "_")
    .replace(/[^a-z0-9._-]/g, "")
    .slice(0, 64);
}

function normalizePhoneDigits(raw) {
  const trimmed = String(raw || "").trim();
  let digits = trimmed.replace(/\\D+/g, "");
  if (!digits) return "";
  if (digits.startsWith("00") && digits.length > 4) {
    digits = digits.slice(2);
  }
  if (!trimmed.startsWith("+") && digits.startsWith("0")) {
    return ("62" + digits.replace(/^0+/, "")).slice(0, 16);
  }
  return digits.slice(0, 16);
}

function phoneLookupCandidates(raw) {
  const canonical = normalizePhoneDigits(raw);
  if (!canonical) return [];
  const list = [canonical];
  if (canonical.startsWith("62") && canonical.length >= 10) {
    const legacy = "0" + canonical.slice(2);
    if (!list.includes(legacy)) list.push(legacy);
  }
  return list;
}

function isValidPhoneAlias(raw) {
  const digits = normalizePhoneDigits(raw);
  return digits.length === 0 || (digits.length >= 8 && digits.length <= 16);
}

function sanitizePublicIdentifier(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(s)) return "";
  if (s.includes("..") || s.endsWith(".")) return "";
  return s;
}

function sanitizeCurrencyCode(raw) {
  const code = String(raw || "").trim().toUpperCase().replace(/[^A-Z]/g, "");
  return /^[A-Z]{3}$/.test(code) ? code : "IDR";
}

function sanitizeCustomCategories(input) {
  let list = input;
  if (typeof input === "string") {
    try {
      list = JSON.parse(input);
    } catch (_e) {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const id = String(item.id || "").trim().toLowerCase();
    const label = stripUnsafeControlChars(item.label || "", false).replace(/[<>]/g, "").slice(0, 32);
    if (!/^custom_[a-z0-9_]{1,40}$/.test(id) || !label || seen.has(id)) continue;
    const labelDanger = detectDangerousHtmlOrJs(label, { strictNoAngleBrackets: true, blockAllDataUris: true });
    if (!labelDanger.safe) continue;
    const color = ALLOWED_CUSTOM_COLORS.has(item.color) ? item.color : "emerald";
    const amount_type = ALLOWED_AMOUNT_TYPES.has(item.amount_type) ? item.amount_type : "expense";
    seen.add(id);
    out.push({ id, label, color, amount_type });
    if (out.length >= MAX_CUSTOM_CATEGORIES) break;
  }
  return out;
}

function isAllowedCategoryForUser(category, customCats) {
  if (ALLOWED_CATEGORIES.has(category)) return true;
  return (customCats || []).some((c) => c.id === category);
}

function getCategoryAmountTypeForUser(category, customCats) {
  if (category === "uang_masuk") return "income";
  if (ALLOWED_CATEGORIES.has(category)) return "expense";
  const found = (customCats || []).find((c) => c.id === category);
  return found ? found.amount_type : "expense";
}

function sanitizeAmount(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(1000000000, Math.round(n * 100) / 100);
}

function sanitizeEnabledCategories(input, customCats = []) {
  let list = input;
  if (typeof input === "string") {
    try {
      list = JSON.parse(input);
    } catch (_e) {
      return [...DEFAULT_ENABLED_CATEGORIES];
    }
  }
  if (!Array.isArray(list)) return [...DEFAULT_ENABLED_CATEGORIES];
  const customSet = new Set((customCats || []).map((c) => c.id));
  const out = [];
  for (const raw of list) {
    const c = String(raw || "").trim();
    if ((ALLOWED_CATEGORIES.has(c) || customSet.has(c)) && !out.includes(c)) out.push(c);
  }
  return out.length > 0 ? out : [...DEFAULT_ENABLED_CATEGORIES];
}

function sanitizeHiddenCategories(input, legacyHideMenstrual = true, customCats = []) {
  let list = input;
  if (typeof input === "string") {
    try {
      list = JSON.parse(input);
    } catch (_e) {
      return legacyHideMenstrual ? ["menstrual"] : [];
    }
  }
  if (!Array.isArray(list)) return legacyHideMenstrual ? ["menstrual"] : [];
  const customSet = new Set((customCats || []).map((c) => c.id));
  const out = [];
  for (const raw of list) {
    const c = String(raw || "").trim();
    if ((ALLOWED_CATEGORIES.has(c) || customSet.has(c)) && !out.includes(c)) out.push(c);
  }
  return out;
}

function buildPublicAliases(u) {
  const list = [u.username];
  if (u.alias_email_public && u.email) {
    const ea = emailToAlias(u.email);
    if (ea && !list.includes(ea)) list.push(ea);
  }
  if (u.alias_phone_public && u.phone && !list.includes(u.phone)) {
    list.push(u.phone);
  }
  return list;
}

function isEmailAdmin(email, env) {
  const cleaned = String(email || "").trim().toLowerCase();
  if (!cleaned) return false;
  const raw = String((env && env.ADMIN_EMAILS) || "");
  for (const part of raw.split(",")) {
    if (part.trim().toLowerCase() === cleaned) return true;
  }
  return false;
}

async function timingSafeStringMatch(provided, expected) {
  if (!provided || !expected) return false;
  const h1 = await sha256Hex(String(provided));
  const h2 = await sha256Hex(String(expected));
  if (h1.length !== h2.length) return false;
  let diff = 0;
  for (let i = 0; i < h1.length; i++) diff |= h1.charCodeAt(i) ^ h2.charCodeAt(i);
  return diff === 0;
}

async function resolveFounderAdmin(request, env, sess) {
  const auth = request.headers.get("Authorization") || "";
  const m = auth.match(/^Bearer\\s+(.+)$/);
  const headerSecret = (request.headers.get("X-Admin-Secret") || "").trim();
  const providedSecret = m ? m[1].trim() : headerSecret;
  const secret = String((env && env.ADMIN_SECRET) || "").trim();
  if (providedSecret && secret && (await timingSafeStringMatch(providedSecret, secret))) {
    return { actor: "admin-secret", isBearerSecret: true };
  }
  if (sess && isEmailAdmin(sess.user.email, env)) {
    return { actor: sess.user.email.toLowerCase(), isBearerSecret: false };
  }
  return null;
}

function sanitizeTenantSlug(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

function isValidTenantSlug(slug) {
  return /^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/.test(slug) && !RESERVED_TENANT_SLUGS.has(slug);
}

function isValidGarisWaktuRole(raw) {
  return typeof raw === "string" && GARISWAKTU_ROLES.includes(raw);
}

function generateAnonymousAlias(role) {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  const num = 10 + (arr[0] % 990);
  return role + " · #" + num;
}

function formatCoarseDateLabel(dateKey) {
  const parts = String(dateKey || "").split("-");
  if (parts.length !== 3) return "Baru saja";
  const y = Number(parts[0]);
  const m = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return "Baru saja";
  const dt = new Date(y, m, d);
  const weekday = GW_WEEKDAYS_ID[dt.getDay()] || "";
  const monthName = GW_MONTHS_ID[m] || "";
  if (!weekday || !monthName) return "Baru saja";
  return weekday + ", " + d + " " + monthName;
}

function gwCheckSafeText(rawText, maxLen, allowNewlines = false) {
  const base = stripUnsafeControlChars(rawText, allowNewlines);
  const cleaned = allowNewlines
    ? base.replace(/\\n{3,}/g, "\\n\\n").replace(/[ \\t]+/g, " ").trim()
    : base.replace(/\\s+/g, " ").trim();
  if (!cleaned) return { ok: false, reason: "Teks tidak boleh kosong." };
  if (cleaned.length > maxLen) return { ok: false, reason: "Melebihi batas " + maxLen + " karakter." };
  const danger = detectDangerousHtmlOrJs(cleaned, { strictNoAngleBrackets: true, blockAllDataUris: true });
  if (!danger.safe) return { ok: false, reason: danger.reason };
  if (GW_EMAIL_RE.test(cleaned)) return { ok: false, reason: "Mengandung alamat email." };
  if (GW_LINK_RE.test(cleaned)) return { ok: false, reason: "Mengandung tautan, domain, atau penyebutan akun." };
  if (/\\d{7,}/.test(cleaned.replace(/[\\s\\-./()+]/g, ""))) {
    return { ok: false, reason: "Mengandung deretan angka 7 digit atau lebih." };
  }
  if (GW_BLOCKED_WORDS_RE.test(cleaned)) {
    return { ok: false, reason: "Mengandung kata yang tidak diizinkan (promosi/judi/pinjol/kasar)." };
  }
  const letters = cleaned.replace(/[^a-zA-Z]/g, "");
  if (letters.length >= 10) {
    const uppers = letters.replace(/[^A-Z]/g, "").length;
    if (uppers / letters.length > 0.65) return { ok: false, reason: "Terlalu banyak huruf kapital." };
  }
  if (GW_REPEATED_RE.test(cleaned)) return { ok: false, reason: "Mengandung karakter berulang berlebihan." };
  return { ok: true, text: cleaned };
}

function gwFilterEntries(rows) {
  const sorted = (rows || []).slice().sort((a, b) =>
    String(a.entry_time).localeCompare(String(b.entry_time)) || Number(a.id) - Number(b.id)
  );
  const passed = [];
  const skipped = [];
  for (const item of sorted) {
    const cat = String(item.category || "");
    if (!GARISWAKTU_ALLOWED_CATEGORIES.has(cat)) {
      skipped.push({
        time: String(item.entry_time || ""),
        category: cat,
        reason: cat.startsWith("custom_")
          ? "Kategori custom diblokir dari timeline."
          : "Kategori sensitif atau terkait uang diblokir.",
      });
      continue;
    }
    const safety = gwCheckSafeText(item.note, GARISWAKTU_RULES.MAX_ENTRY_TEXT_LENGTH, false);
    if (!safety.ok) {
      skipped.push({ time: String(item.entry_time || ""), category: cat, reason: safety.reason });
      continue;
    }
    if (passed.length >= GARISWAKTU_RULES.MAX_ENTRIES_PER_CARD) {
      skipped.push({
        time: String(item.entry_time || ""),
        category: cat,
        reason: "Batas maksimal " + GARISWAKTU_RULES.MAX_ENTRIES_PER_CARD + " entri per kartu.",
      });
      continue;
    }
    passed.push({
      time: String(item.entry_time || "").slice(0, 5),
      category: cat,
      category_label: GARISWAKTU_CATEGORY_LABELS_ID[cat] || cat,
      text: safety.text,
    });
  }
  return { passed, skipped };
}

function gwVisibleComment(adminStatus, ownerStatus) {
  if (adminStatus === "rejected" || adminStatus === "hidden") return false;
  return adminStatus === "approved" || ownerStatus === "published";
}

function parseEntriesJson(raw) {
  try {
    const parsed = JSON.parse(String(raw || "[]"));
    return Array.isArray(parsed) ? parsed : [];
  } catch (_e) {
    return [];
  }
}

async function sendAutoHideAlert(env, params) {
  const botToken = String((env && env.TELEGRAM_BOT_TOKEN) || "").trim();
  const chatId = String((env && env.TELEGRAM_CHAT_ID) || "").trim();
  const summary =
    "[logs.my.id] Garis Waktu #" + params.cardId + " (" + params.alias + ", " + params.dateLabel +
    ") otomatis disembunyikan setelah " + params.reportCount + " laporan (" + params.reason + ").";
  if (!botToken || !chatId) return;
  try {
    await fetch("https://api.telegram.org/bot" + encodeURIComponent(botToken) + "/sendMessage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: summary, disable_web_page_preview: true }),
    });
  } catch (_e) {
    // non-fatal alert failure
  }
}

async function findTenantBySlug(env, rawSlug) {
  const slug = sanitizeTenantSlug(rawSlug);
  if (!slug) return null;
  return env.DB.prepare("SELECT * FROM tenants WHERE slug = ? AND archived_at IS NULL").bind(slug).first();
}

async function getActiveMember(env, tenantId, userId) {
  return env.DB.prepare(
    "SELECT * FROM tenant_members WHERE tenant_id = ? AND user_id = ? AND status = 'active'"
  ).bind(tenantId, userId).first();
}

async function countActiveTenantMembers(env, tenantId) {
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS cnt FROM tenant_members WHERE tenant_id = ? AND status = 'active'"
  ).bind(tenantId).first();
  return Number((row && row.cnt) || 0);
}

async function countActiveTenantOwners(env, tenantId) {
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS cnt FROM tenant_members WHERE tenant_id = ? AND status = 'active' AND role = 'owner'"
  ).bind(tenantId).first();
  return Number((row && row.cnt) || 0);
}

async function getManagedTenantIds(env, userId) {
  const { results } = await env.DB.prepare(
    "SELECT tenant_id FROM tenant_members WHERE user_id = ? AND status = 'active' AND role IN ('owner','admin')"
  ).bind(userId).all();
  return new Set((results || []).map((r) => Number(r.tenant_id)));
}

async function formatTenantSummary(env, t, myRole) {
  const cnt = await countActiveTenantMembers(env, Number(t.id));
  return {
    id: Number(t.id),
    slug: String(t.slug),
    name: String(t.name),
    kind: String(t.kind),
    group_type: inferGroupTypeFromKind(t.kind, t.group_type),
    description: String(t.description || ""),
    visibility_default: String(t.visibility_default || "tenant"),
    owner_user_id: Number(t.owner_user_id),
    my_role: String(myRole),
    active_member_count: cnt,
    created_at: Number(t.created_at),
    updated_at: Number(t.updated_at),
  };
}

async function canReadTimelineCard(env, card, viewerId) {
  if (!card || String(card.status) !== "active") return { ok: false, status: 404 };
  const scope = String(card.visibility_scope);
  if (scope === "public") return { ok: true, status: 200 };
  if (!viewerId) return { ok: false, status: 401 };
  if (Number(card.user_id) === Number(viewerId)) {
    if (scope === "tenant" && card.tenant_id !== null && card.tenant_id !== undefined) {
      const m = await getActiveMember(env, Number(card.tenant_id), viewerId);
      return m ? { ok: true, status: 200 } : { ok: false, status: 403 };
    }
    return { ok: true, status: 200 };
  }
  if (scope === "friends") {
    const f = await env.DB.prepare(
      "SELECT 1 FROM user_friends WHERE user_id = ? AND friend_user_id = ? AND status = 'active'"
    ).bind(viewerId, Number(card.user_id)).first();
    return f ? { ok: true, status: 200 } : { ok: false, status: 403 };
  }
  if (scope === "tenant" && card.tenant_id !== null && card.tenant_id !== undefined) {
    const m = await getActiveMember(env, Number(card.tenant_id), viewerId);
    return m ? { ok: true, status: 200 } : { ok: false, status: 403 };
  }
  return { ok: false, status: 403 };
}

async function countVisibleTimelineComments(env, cardId, tenantId) {
  const row = await env.DB.prepare(
    \`SELECT COUNT(*) AS cnt FROM timeline_comments
     WHERE card_id = ? AND tenant_id IS ?
       AND admin_status = 'approved'
       AND owner_status = 'published'
       AND admin_status NOT IN ('rejected','hidden')\`
  ).bind(cardId, tenantId === undefined ? null : tenantId).first();
  return Number((row && row.cnt) || 0);
}

async function writeAuditLog(env, params) {
  await env.DB.prepare(
    \`INSERT INTO moderation_audit_logs
     (comment_id, tenant_id, card_id, actor_user_id, actor_label, actor_scope, action, prev_status, next_status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)\`
  ).bind(
    params.comment_id,
    params.tenant_id,
    params.card_id,
    params.actor_user_id,
    params.actor_label,
    params.actor_scope,
    params.action,
    params.prev_status,
    params.next_status,
    nowSec()
  ).run();
}

function mapUserRow(row, env = null) {
  const customCats = sanitizeCustomCategories(row.custom_categories);
  const mode = ALLOWED_DEFAULT_MODES.has(row.default_category_mode)
    ? row.default_category_mode
    : "last_used";
  const defCat = isAllowedCategoryForUser(row.default_category, customCats) ? row.default_category : "diary";
  const lastCat = row.last_used_category && isAllowedCategoryForUser(row.last_used_category, customCats)
    ? row.last_used_category
    : null;
  const hiddenCats = sanitizeHiddenCategories(
    row.hidden_categories_public,
    Boolean(Number(row.hide_menstrual_public)),
    customCats
  );
  return {
    id: Number(row.id),
    email: String(row.email),
    username: String(row.username),
    phone: String(row.phone || ""),
    alias_email_public: Boolean(Number(row.alias_email_public)),
    alias_phone_public: Boolean(Number(row.alias_phone_public)),
    display_name: String(row.display_name || ""),
    bio: String(row.bio || ""),
    avatar_url: sanitizeSafeAvatarUrl(row.avatar_url),
    lang: row.lang === "en" ? "en" : "id",
    currency_code: sanitizeCurrencyCode(row.currency_code),
    calendar_public: Boolean(Number(row.calendar_public)),
    timeline_public: Boolean(Number(row.timeline_public)),
    hide_amounts_public: Boolean(Number(row.hide_amounts_public)),
    hide_menstrual_public: hiddenCats.includes("menstrual"),
    hidden_categories_public: hiddenCats,
    enabled_categories: sanitizeEnabledCategories(row.enabled_categories, customCats),
    custom_categories: customCats,
    default_category_mode: mode,
    default_category: defCat,
    last_used_category: lastCat,
    created_at: Number(row.created_at),
    is_admin: env ? isEmailAdmin(row.email, env) : false,
  };
}

function mapEntryRow(row, hideAmount = false) {
  return {
    id: Number(row.id),
    user_id: Number(row.user_id),
    entry_date: String(row.entry_date),
    entry_time: String(row.entry_time),
    category: String(row.category || "diary"),
    amount: hideAmount ? 0 : sanitizeAmount(row.amount),
    note: String(row.note || ""),
    is_public: Boolean(Number(row.is_public)),
    reader_count: Math.max(0, Number(row.reader_count) || 0),
    created_at: Number(row.created_at),
    updated_at: Number(row.updated_at),
  };
}

function csvSafeCell(val) {
  let s = String(val ?? "").replace(/\\0/g, "");
  if (/^[\\s\\x00-\\x1f]*[=+\\-@\\t\\r\\n]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

async function getSessionUser(request, env) {
  const token = getBearerToken(request) || getCookie(request, "logs_session");
  if (!token) return null;
  const hash = await sha256Hex(token);
  const row = await env.DB.prepare(
    "SELECT u.* FROM sessions s INNER JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?"
  ).bind(hash, nowSec()).first();
  return row ? { user: mapUserRow(row, env), tokenHash: hash } : null;
}

${getWorkerSeedHelperJs()}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();
    const ip = request.headers.get("CF-Connecting-IP") || "";

    const isStaticAssetExt = /\\.(?:js|mjs|css|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|map|txt)$/i.test(path)
      && path !== "/robots.txt"
      && path !== "/ads.txt";
    if (!isStaticAssetExt) {
      await ensureSchema(env);
    }

    // 1. Public Config & Readiness Checks
    if (path === "/api/readiness" && method === "GET") {
      return json(evaluateWorkerReadiness(env, false));
    }

    if (path === "/api/admin/readiness" && method === "GET") {
      const sess = await getSessionUser(request, env);
      const founder = await resolveFounderAdmin(request, env, sess);
      if (!founder) return json({ error: "Akses khusus Founder Admin." }, 403);
      return json(evaluateWorkerReadiness(env, true));
    }

    if (path === "/api/public-config" && method === "GET") {
      const r = evaluateWorkerReadiness(env, false);
      const sm = Object.fromEntries(r.stages.map((s) => [s.id, s.status]));
      return json({
        domain: "logs.my.id",
        databaseName: "${LOGS_DB_NAME}",
        databaseId: "${LOGS_DB_ID}",
        googleClientId: String(env.GOOGLE_CLIENT_ID || "").trim(),
        turnstileSiteKey: String(env.TURNSTILE_SITE_KEY || "").trim(),
        antiSpam: {
          turnstile: Boolean(String(env.TURNSTILE_SITE_KEY || "").trim() && String(env.TURNSTILE_SECRET_KEY || "").trim()),
          rateLimit: true,
          honeypot: true,
          linkGuard: true,
        },
        readiness: {
          overall: r.overall,
          auth: sm.auth || "degraded",
          anti_spam: sm.anti_spam || "degraded",
          gariswaktu_moderation: sm.gariswaktu_moderation || "degraded",
        },
      });
    }

    // 2. Google Sign-In
    if (path === "/api/auth/google" && method === "POST") {
      const netBytes = await computeNetworkHashBytes(env, ip);
      const netKey = netBytes
        ? "auth:" + Array.from(netBytes, (b) => b.toString(16).padStart(2, "0")).join("")
        : "auth:global";
      if (!(await checkRateLimit(env, netKey, 20, 300))) {
        return json({ error: "Terlalu banyak percobaan login. Coba lagi dalam 5 menit." }, 429);
      }

      const body = await request.json().catch(() => ({}));
      if (body.website) return json({ error: "Permintaan ditolak." }, 400);
      const tsRes = await verifyTurnstile(env, body.turnstileToken, ip);
      if (tsRes.mismatch) {
        return json({ error: "Pasangan kunci Turnstile belum lengkap.", code: "CONFIG_MISMATCH", stage: "anti_spam" }, 503);
      }
      if (!tsRes.ok) {
        return json({ error: "Verifikasi anti-spam gagal." }, 403);
      }

      let gUser;
      try {
        gUser = await verifyGoogleIdToken(env, body.credential);
      } catch (err) {
        return json({ error: err.message, code: "KEY_NOT_CONFIGURED", stage: "auth" }, 503);
      }
      if (!gUser) {
        return json({ error: "Token Google tidak valid atau kedaluwarsa." }, 401);
      }

      const ts = nowSec();
      let row = await env.DB.prepare("SELECT * FROM users WHERE google_sub = ?").bind(gUser.sub).first();
      if (!row) {
        const base = sanitizeUsername(gUser.email.split("@")[0]) || "pengguna";
        let candidate = base.length >= 3 ? base : base + "log";
        if (RESERVED_USERNAMES.has(candidate)) candidate = candidate + "_id";
        const exists = await env.DB.prepare("SELECT id FROM users WHERE username = ?").bind(candidate).first();
        if (exists) candidate = candidate.slice(0, 22) + "_" + Math.floor(1000 + Math.random() * 8999);

        await env.DB.prepare(
          \`INSERT INTO users (google_sub, email, username, display_name, avatar_url, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)\`
        ).bind(gUser.sub, gUser.email, candidate, gUser.name, gUser.picture, ts, ts).run();
        row = await env.DB.prepare("SELECT * FROM users WHERE google_sub = ?").bind(gUser.sub).first();
      } else {
        await env.DB.prepare(
          "UPDATE users SET email = ?, avatar_url = ?, updated_at = ? WHERE id = ?"
        ).bind(gUser.email, gUser.picture || row.avatar_url, ts, row.id).run();
        row = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(row.id).first();
      }

      const rawToken = randomTokenHex(32);
      const tokenHash = await sha256Hex(rawToken);
      await env.DB.prepare(
        "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)"
      ).bind(tokenHash, row.id, ts + SESSION_TTL_SEC, ts).run();

      const cookie =
        "logs_session=" + rawToken +
        "; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=" + SESSION_TTL_SEC;
      return json({ token: rawToken, user: mapUserRow(row, env) }, 200, { "Set-Cookie": cookie });
    }

    // 3. Logout
    if (path === "/api/auth/logout" && method === "POST") {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const sess = await getSessionUser(request, env);
      if (sess) {
        await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(sess.tokenHash).run();
      }
      return json(
        { ok: true },
        200,
        { "Set-Cookie": "logs_session=; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=0" }
      );
    }

    // 4. Current User Profile
    if (path === "/api/me" && method === "GET") {
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Belum login." }, 401);
      return json({ user: sess.user });
    }

    if (path === "/api/me" && method === "PATCH") {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Belum login." }, 401);
      const body = await request.json().catch(() => ({}));
      if (body.website) return json({ error: "Permintaan ditolak." }, 400);

      let nextUsername = sess.user.username;
      if (typeof body.username === "string") {
        const cleaned = sanitizeUsername(body.username);
        if (!isValidUsername(cleaned)) {
          return json({ error: "Username harus 3–28 karakter (huruf kecil, angka, garis bawah) dan bukan kata terlarang." }, 400);
        }
        if (cleaned !== sess.user.username) {
          const taken = await env.DB.prepare(
            "SELECT id FROM users WHERE username = ? AND id != ?"
          ).bind(cleaned, sess.user.id).first();
          if (taken) return json({ error: "Username tersebut sudah dipakai." }, 409);
          nextUsername = cleaned;
        }
      }

      let nextPhone = sess.user.phone;
      if (typeof body.phone === "string") {
        const cleanedPhone = normalizePhoneDigits(body.phone);
        if (!isValidPhoneAlias(cleanedPhone)) {
          return json({ error: "Nomor telepon harus terdiri dari 8–16 digit." }, 400);
        }
        if (cleanedPhone && cleanedPhone !== sess.user.phone) {
          const candidates = phoneLookupCandidates(cleanedPhone);
          const legacyCand = candidates[1] || candidates[0];
          const takenPhone = await env.DB.prepare(
            "SELECT id FROM users WHERE (phone = ? OR phone = ?) AND id != ?"
          ).bind(candidates[0], legacyCand, sess.user.id).first();
          if (takenPhone) return json({ error: "Nomor telepon tersebut sudah digunakan akun lain." }, 409);
        }
        nextPhone = cleanedPhone;
      }

      const aliasEmailPublic = typeof body.alias_email_public === "boolean"
        ? (body.alias_email_public ? 1 : 0)
        : (sess.user.alias_email_public ? 1 : 0);
      const aliasPhonePublic = nextPhone
        ? (typeof body.alias_phone_public === "boolean" ? (body.alias_phone_public ? 1 : 0) : (sess.user.alias_phone_public ? 1 : 0))
        : 0;
      const customCats = Array.isArray(body.custom_categories)
        ? sanitizeCustomCategories(body.custom_categories)
        : sess.user.custom_categories;
      const enabledCats = Array.isArray(body.enabled_categories)
        ? sanitizeEnabledCategories(body.enabled_categories, customCats)
        : sanitizeEnabledCategories(sess.user.enabled_categories, customCats);
      const defaultMode = typeof body.default_category_mode === "string" && ALLOWED_DEFAULT_MODES.has(body.default_category_mode)
        ? body.default_category_mode
        : sess.user.default_category_mode;
      const defaultCategoryCandidate = typeof body.default_category === "string" && isAllowedCategoryForUser(body.default_category, customCats)
        ? body.default_category
        : sess.user.default_category;
      const defaultCategory = isAllowedCategoryForUser(defaultCategoryCandidate, customCats)
        ? defaultCategoryCandidate
        : (enabledCats[0] || "diary");

      let displayName = sess.user.display_name;
      if (typeof body.display_name === "string") {
        const checkName = validateProfileTextField(body.display_name, "Nama tampilan", 60, { maxUrls: 0, allowEmpty: true });
        if (!checkName.ok) return json({ error: checkName.reason }, 400);
        displayName = checkName.text;
      }
      let bio = sess.user.bio;
      if (typeof body.bio === "string") {
        const checkBio = validateProfileTextField(body.bio, "Bio", 180, { maxUrls: 1, allowEmpty: true });
        if (!checkBio.ok) return json({ error: checkBio.reason }, 400);
        bio = checkBio.text;
      }
      let nextAvatarUrl = sess.user.avatar_url;
      if (body.avatar_url !== undefined) {
        if (typeof body.avatar_url !== "string") return json({ error: "Format avatar URL tidak valid." }, 400);
        const trimmedAv = body.avatar_url.trim();
        if (trimmedAv && !sanitizeSafeAvatarUrl(trimmedAv)) {
          return json({ error: "Avatar URL harus berupa tautan https:// yang aman (non-SVG)." }, 400);
        }
        nextAvatarUrl = trimmedAv ? sanitizeSafeAvatarUrl(trimmedAv) : "";
      }
      const lang = body.lang === "en" ? "en" : body.lang === "id" ? "id" : sess.user.lang;
      const currencyCode = typeof body.currency_code === "string"
        ? sanitizeCurrencyCode(body.currency_code)
        : sess.user.currency_code;
      const calendarPublic = typeof body.calendar_public === "boolean" ? (body.calendar_public ? 1 : 0) : (sess.user.calendar_public ? 1 : 0);
      const timelinePublic = typeof body.timeline_public === "boolean" ? (body.timeline_public ? 1 : 0) : (sess.user.timeline_public ? 1 : 0);
      const hideAmounts = typeof body.hide_amounts_public === "boolean" ? (body.hide_amounts_public ? 1 : 0) : (sess.user.hide_amounts_public ? 1 : 0);
      let hiddenCats = Array.isArray(body.hidden_categories_public)
        ? sanitizeHiddenCategories(body.hidden_categories_public, true, customCats)
        : sanitizeHiddenCategories(sess.user.hidden_categories_public, true, customCats);
      if (!Array.isArray(body.hidden_categories_public) && typeof body.hide_menstrual_public === "boolean") {
        const set = new Set(hiddenCats);
        if (body.hide_menstrual_public) set.add("menstrual");
        else set.delete("menstrual");
        hiddenCats = Array.from(set);
      }
      const hideMenstrual = hiddenCats.includes("menstrual") ? 1 : 0;

      await env.DB.prepare(
        \`UPDATE users
         SET username = ?, phone = ?, alias_email_public = ?, alias_phone_public = ?,
             display_name = ?, bio = ?, avatar_url = ?, lang = ?, currency_code = ?,
             calendar_public = ?, timeline_public = ?, hide_amounts_public = ?,
             hide_menstrual_public = ?, hidden_categories_public = ?, enabled_categories = ?,
             custom_categories = ?, default_category_mode = ?, default_category = ?, updated_at = ?
         WHERE id = ?\`
      ).bind(
        nextUsername,
        nextPhone,
        aliasEmailPublic,
        aliasPhonePublic,
        displayName,
        bio,
        nextAvatarUrl,
        lang,
        currencyCode,
        calendarPublic,
        timelinePublic,
        hideAmounts,
        hideMenstrual,
        JSON.stringify(hiddenCats),
        JSON.stringify(enabledCats),
        JSON.stringify(customCats),
        defaultMode,
        defaultCategory,
        nowSec(),
        sess.user.id
      ).run();

      const updated = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(sess.user.id).first();
      return json({ user: mapUserRow(updated, env) });
    }

    if (path === "/api/me" && method === "DELETE") {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Belum login." }, 401);
      await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(sess.user.id).run();
      return json(
        { ok: true },
        200,
        { "Set-Cookie": "logs_session=; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=0" }
      );
    }

    // 5. Private Entries CRUD
    if (path === "/api/entries" && method === "GET") {
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Belum login." }, 401);
      const month = String(url.searchParams.get("month") || "").trim();
      const hasMonth = /^\\d{4}-\\d{2}$/.test(month);
      const stmt = hasMonth
        ? env.DB.prepare(
            "SELECT * FROM entries WHERE user_id = ? AND entry_date LIKE ? ORDER BY entry_date ASC, entry_time ASC, id ASC"
          ).bind(sess.user.id, month + "-%")
        : env.DB.prepare(
            "SELECT * FROM entries WHERE user_id = ? ORDER BY entry_date DESC, entry_time DESC, id DESC LIMIT 500"
          ).bind(sess.user.id);
      const { results } = await stmt.all();
      return json({ entries: (results || []).map((r) => mapEntryRow(r, false)) });
    }

    if (path === "/api/entries" && method === "POST") {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Belum login." }, 401);
      const body = await request.json().catch(() => ({}));
      if (body.website) return json({ error: "Permintaan ditolak." }, 400);

      if (!(await checkRateLimit(env, "entry_u:" + sess.user.id, 30, 300))) {
        return json({ error: "Batas kecepatan tercapai. Tunggu sebentar sebelum menambah catatan." }, 429);
      }
      const netBytes = await computeNetworkHashBytes(env, ip);
      if (netBytes) {
        const nk = "entry_n:" + Array.from(netBytes, (b) => b.toString(16).padStart(2, "0")).join("");
        if (!(await checkRateLimit(env, nk, 60, 300))) {
          return json({ error: "Terlalu banyak aktivitas dari jaringan ini." }, 429);
        }
      }
      const tsRes = await verifyTurnstile(env, body.turnstileToken, ip);
      if (tsRes.mismatch) {
        return json({ error: "Pasangan kunci Turnstile belum lengkap.", code: "CONFIG_MISMATCH", stage: "anti_spam" }, 503);
      }
      if (!tsRes.ok) {
        return json({ error: "Verifikasi anti-spam Turnstile gagal." }, 403);
      }

      const entryDate = String(body.entry_date || "").trim();
      const entryTime = String(body.entry_time || "").trim();
      const category = String(body.category || "diary").trim();
      const rawAmount = sanitizeAmount(body.amount);
      const amount = getCategoryAmountTypeForUser(category, sess.user.custom_categories) === "none" ? 0 : rawAmount;
      const noteCheck = validateEntryNoteInput(body.note, 500);
      const isPublic = body.is_public === false ? 0 : 1;

      if (!isValidDateStr(entryDate)) return json({ error: "Format tanggal tidak valid." }, 400);
      if (!isValidTimeStr(entryTime)) return json({ error: "Format jam tidak valid." }, 400);
      if (!isAllowedCategoryForUser(category, sess.user.custom_categories)) return json({ error: "Kategori tidak valid." }, 400);
      if (!noteCheck.ok) return json({ error: noteCheck.reason }, 400);
      const note = noteCheck.text;

      const ts = nowSec();
      const dup = await env.DB.prepare(
        "SELECT id FROM entries WHERE user_id = ? AND entry_date = ? AND entry_time = ? AND note = ? AND created_at > ?"
      ).bind(sess.user.id, entryDate, entryTime, note, ts - 20).first();
      if (dup) return json({ error: "Catatan duplikat terdeteksi." }, 409);

      const info = await env.DB.prepare(
        \`INSERT INTO entries (user_id, entry_date, entry_time, category, amount, note, is_public, network_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)\`
      ).bind(sess.user.id, entryDate, entryTime, category, amount, note, isPublic, netBytes, ts, ts).run();

      await env.DB.prepare(
        "UPDATE users SET last_used_category = ?, updated_at = ? WHERE id = ?"
      ).bind(category, ts, sess.user.id).run();

      const inserted = await env.DB.prepare(
        "SELECT * FROM entries WHERE id = ? AND user_id = ?"
      ).bind(info.meta.last_row_id, sess.user.id).first();
      return json({ entry: mapEntryRow(inserted, false), last_used_category: category }, 201);
    }

    if (path === "/api/entries/export" && method === "GET") {
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Belum login." }, 401);
      const format = url.searchParams.get("format") === "csv" ? "csv" : "json";
      const { results } = await env.DB.prepare(
        "SELECT * FROM entries WHERE user_id = ? ORDER BY entry_date ASC, entry_time ASC"
      ).bind(sess.user.id).all();
      const rows = (results || []).map((r) => mapEntryRow(r, false));
      if (format === "csv") {
        const lines = ["date,time,category,amount,is_public,note"];
        for (const r of rows) {
          lines.push(
            [r.entry_date, r.entry_time, r.category, r.amount, r.is_public ? 1 : 0, r.note]
              .map(csvSafeCell)
              .join(",")
          );
        }
        return new Response(lines.join("\\n"), {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="logs-my-id-backup.csv"',
            "Cache-Control": "no-store",
          },
        });
      }
      return json(
        { exported_at: new Date().toISOString(), username: sess.user.username, entries: rows },
        200,
        { "Content-Disposition": 'attachment; filename="logs-my-id-backup.json"' }
      );
    }

    const entryIdMatch = path.match(/^\\/api\\/entries\\/(\\d+)$/);
    if (entryIdMatch && (method === "PATCH" || method === "DELETE")) {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Belum login." }, 401);
      const entryId = Number(entryIdMatch[1]);
      const existing = await env.DB.prepare(
        "SELECT * FROM entries WHERE id = ? AND user_id = ?"
      ).bind(entryId, sess.user.id).first();
      if (!existing) return json({ error: "Catatan tidak ditemukan." }, 404);

      if (method === "DELETE") {
        await env.DB.prepare("DELETE FROM entries WHERE id = ? AND user_id = ?").bind(entryId, sess.user.id).run();
        return json({ ok: true });
      }

      const body = await request.json().catch(() => ({}));
      const entryDate = typeof body.entry_date === "string" ? body.entry_date.trim() : existing.entry_date;
      const entryTime = typeof body.entry_time === "string" ? body.entry_time.trim() : existing.entry_time;
      const category = typeof body.category === "string" ? body.category.trim() : existing.category;
      const rawAmount = body.amount !== undefined ? sanitizeAmount(body.amount) : sanitizeAmount(existing.amount);
      const amount = getCategoryAmountTypeForUser(category, sess.user.custom_categories) === "none" ? 0 : rawAmount;
      const noteInput = body.note !== undefined ? body.note : existing.note;
      const noteCheck = validateEntryNoteInput(noteInput, 500);
      const isPublic = typeof body.is_public === "boolean" ? (body.is_public ? 1 : 0) : Number(existing.is_public);

      if (!isValidDateStr(entryDate)) return json({ error: "Format tanggal tidak valid." }, 400);
      if (!isValidTimeStr(entryTime)) return json({ error: "Format jam tidak valid." }, 400);
      if (!isAllowedCategoryForUser(category, sess.user.custom_categories)) return json({ error: "Kategori tidak valid." }, 400);
      if (!noteCheck.ok) return json({ error: noteCheck.reason }, 400);
      const note = noteCheck.text;

      await env.DB.prepare(
        \`UPDATE entries
         SET entry_date = ?, entry_time = ?, category = ?, amount = ?, note = ?, is_public = ?, updated_at = ?
         WHERE id = ? AND user_id = ?\`
      ).bind(entryDate, entryTime, category, amount, note, isPublic, nowSec(), entryId, sess.user.id).run();
      const updated = await env.DB.prepare("SELECT * FROM entries WHERE id = ? AND user_id = ?").bind(entryId, sess.user.id).first();
      return json({ entry: mapEntryRow(updated, false) });
    }

    // 6. Public Profile Endpoint (supports @username, opt-in @username_gmail.com, opt-in @08156677668)
    const pubMatch = path.match(/^\\/api\\/public\\/([a-z0-9][a-z0-9._-]{2,63})$/i);
    if (pubMatch && method === "GET") {
      const identifier = sanitizePublicIdentifier(pubMatch[1]);
      if (!identifier) return json({ error: "Pengguna tidak ditemukan." }, 404);
      const monthParam = String(url.searchParams.get("month") || "").trim();
      const now = new Date();
      const month = /^\\d{4}-\\d{2}$/.test(monthParam)
        ? monthParam
        : now.getUTCFullYear() + "-" + String(now.getUTCMonth() + 1).padStart(2, "0");

      let uRow = await env.DB.prepare("SELECT * FROM users WHERE username = ?").bind(identifier).first();
      if (!uRow && /^\\d{8,16}$/.test(identifier)) {
        const candidates = phoneLookupCandidates(identifier);
        const legacyCand = candidates[1] || candidates[0];
        uRow = await env.DB.prepare(
          "SELECT * FROM users WHERE (phone = ? OR phone = ?) AND alias_phone_public = 1"
        ).bind(candidates[0], legacyCand).first();
      }
      if (!uRow && identifier.includes("_")) {
        uRow = await env.DB.prepare(
          "SELECT * FROM users WHERE REPLACE(LOWER(email), '@', '_') = ? AND alias_email_public = 1"
        ).bind(identifier).first();
      }
      if (!uRow) return json({ error: "Pengguna tidak ditemukan." }, 404);
      const u = mapUserRow(uRow);
      const hiddenSet = new Set(u.hidden_categories_public || []);
      const profilePublic = {
        username: u.username,
        display_name: u.display_name,
        bio: u.bio,
        avatar_url: u.avatar_url,
        lang: u.lang,
        currency_code: u.currency_code,
        custom_categories: (u.custom_categories || []).filter((c) => !hiddenSet.has(c.id)),
        calendar_public: u.calendar_public,
        timeline_public: u.timeline_public,
        hide_amounts_public: u.hide_amounts_public,
        hide_menstrual_public: hiddenSet.has("menstrual"),
        hidden_categories_public: u.hidden_categories_public || [],
        aliases: buildPublicAliases(u),
      };

      if (!u.calendar_public && !u.timeline_public) {
        return json({ profile: profilePublic, access: "private", month });
      }

      const { results } = await env.DB.prepare(
        "SELECT * FROM entries WHERE user_id = ? AND is_public = 1 AND entry_date LIKE ? ORDER BY entry_date ASC, entry_time ASC"
      ).bind(u.id, month + "-%").all();
      const filteredRows = (results || []).filter(
        (r) => !hiddenSet.has(String(r.category))
      );

      const byDay = new Map();
      for (const r of filteredRows) {
        const dk = String(r.entry_date);
        let agg = byDay.get(dk);
        if (!agg) {
          agg = {
            date: dk,
            count: 0,
            categories: [],
            spend: 0,
            income: 0,
            first_time: r.entry_time,
            last_time: r.entry_time,
          };
          byDay.set(dk, agg);
        }
        agg.count += 1;
        if (!agg.categories.includes(r.category)) agg.categories.push(r.category);
        if (!u.hide_amounts_public) {
          const amt = sanitizeAmount(r.amount);
          const amtType = getCategoryAmountTypeForUser(r.category, u.custom_categories);
          if (amtType === "income") agg.income += amt;
          else if (amtType === "expense") agg.spend += amt;
        }
        if (r.entry_time < agg.first_time) agg.first_time = r.entry_time;
        if (r.entry_time > agg.last_time) agg.last_time = r.entry_time;
      }

      if (u.calendar_public && !u.timeline_public) {
        return json({
          profile: profilePublic,
          access: "calendar_only",
          month,
          calendar_days: Array.from(byDay.values()),
        });
      }

      const mappedEntries = filteredRows.map((r) => mapEntryRow(r, u.hide_amounts_public));
      if (!u.calendar_public && u.timeline_public) {
        return json({
          profile: profilePublic,
          access: "timeline_only",
          month,
          entries: mappedEntries,
        });
      }

      return json({
        profile: profilePublic,
        access: "full",
        month,
        calendar_days: Array.from(byDay.values()),
        entries: mappedEntries,
      });
    }

    // 6b. Real Human Reader Tracking Beacon (interaction-gated client JS)
    if (path === "/api/track-reader" && method === "POST") {
      const origin = request.headers.get("Origin");
      if (origin) {
        try {
          if (new URL(origin).host !== url.host) {
            return json({ ok: false, error: "Forbidden origin." }, 403);
          }
        } catch (_e) {
          return json({ ok: false, error: "Forbidden origin." }, 403);
        }
      }
      const fetchSite = String(request.headers.get("Sec-Fetch-Site") || "").toLowerCase();
      if (fetchSite === "cross-site") {
        return json({ ok: true, ignored: "cross-site" });
      }

      const ua = String(request.headers.get("User-Agent") || "").trim();
      const BOT_UA_RE = /(?:bot|crawl|spider|headless|playwright|puppeteer|selenium|phantomjs|axios|curl|wget|python-requests|go-http-client|java\\/|httpclient|node-fetch|undici|lighthouse|pagespeed|slurp|mediapartners|facebookexternalhit|twitterbot|whatsapp|telegrambot|discordbot|scraper|bingpreview|applebot|googlebot|yandex|duckduckbot|baiduspider|semrush|ahrefs|mj12bot)/i;
      if (!ua || BOT_UA_RE.test(ua)) {
        return json({ ok: true, ignored: "bot" });
      }

      const rawBody = await request.text();
      if (!rawBody || rawBody.length > 8192) {
        return json({ ok: true, ignored: "payload" });
      }
      let payload = {};
      try {
        payload = JSON.parse(rawBody);
      } catch (_e) {
        return json({ ok: true, ignored: "invalid-json" });
      }

      const rawIds = Array.isArray(payload.entry_ids)
        ? payload.entry_ids
        : payload.entry_id !== undefined
          ? [payload.entry_id]
          : [];
      const entryIds = Array.from(
        new Set(
          rawIds
            .map((x) => Number(x))
            .filter((n) => Number.isInteger(n) && n > 0)
        )
      ).slice(0, 25);

      if (entryIds.length === 0) {
        return json({ ok: true, counted: [], counts: {} });
      }

      const netBytes = await computeNetworkHashBytes(env, ip);
      const netHex = netBytes
        ? Array.from(netBytes, (b) => b.toString(16).padStart(2, "0")).join("")
        : await sha256Hex("ua:" + ua.slice(0, 120)).then((h) => h.slice(0, 16));

      if (!(await checkRateLimit(env, "reader_rl:" + netHex, 60, 60))) {
        return json({ ok: true, ignored: "rate-limit" });
      }

      const viewerSess = await getSessionUser(request, env);
      const viewerId = viewerSess ? viewerSess.user.id : 0;
      const utcDate = new Date().toISOString().slice(0, 10);
      const ts = nowSec();
      const counted = [];
      const counts = {};

      for (const entryId of entryIds) {
        const row = await env.DB.prepare(
          "SELECT e.id, e.user_id, e.category, e.is_public, e.reader_count, u.timeline_public, u.hidden_categories_public, u.suspended_at FROM entries e INNER JOIN users u ON u.id = e.user_id WHERE e.id = ? LIMIT 1"
        ).bind(entryId).first();
        if (!row) continue;
        if (row.suspended_at !== null) continue;
        if (Number(row.is_public) !== 1 || Number(row.timeline_public) !== 1) continue;
        let hiddenCats = ["menstrual"];
        try {
          const parsed = JSON.parse(String(row.hidden_categories_public || "[]"));
          if (Array.isArray(parsed)) hiddenCats = parsed.map((c) => String(c));
        } catch (_e) {
          hiddenCats = ["menstrual"];
        }
        if (hiddenCats.includes(String(row.category))) continue;

        const currentCount = Math.max(0, Number(row.reader_count) || 0);
        if (viewerId > 0 && Number(row.user_id) === viewerId) {
          counts[String(entryId)] = currentCount;
          continue;
        }

        const dedupKey = await sha256Hex(netHex + ":" + entryId + ":" + utcDate);
        const ins = await env.DB.prepare(
          "INSERT OR IGNORE INTO entry_reader_hits (dedup_key, entry_id, viewed_date, created_at) VALUES (?, ?, ?, ?)"
        ).bind(dedupKey, entryId, utcDate, ts).run();

        if (ins && ins.meta && Number(ins.meta.changes) > 0) {
          await env.DB.prepare(
            "UPDATE entries SET reader_count = reader_count + 1 WHERE id = ? AND is_public = 1"
          ).bind(entryId).run();
          counted.push(entryId);
          counts[String(entryId)] = currentCount + 1;
        } else {
          counts[String(entryId)] = currentCount;
        }
      }

      return json({ ok: true, counted, counts });
    }

    // =========================================================================
    // 7. BAGIAN A — API TENANT & KEANGGOTAAN
    // =========================================================================
    if (path === "/api/tenants" && method === "POST") {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Silakan login terlebih dahulu." }, 401);
      const netBytes = await computeNetworkHashBytes(env, ip);
      const rlKey = netBytes
        ? "t_create:" + Array.from(netBytes, (b) => b.toString(16).padStart(2, "0")).join("")
        : "t_create:u:" + sess.user.id;
      if (!(await checkRateLimit(env, rlKey, 10, 3600))) {
        return json({ error: "Terlalu banyak pembuatan grup. Coba lagi nanti." }, 429);
      }
      const body = await request.json().catch(() => ({}));
      const nameCheck = gwCheckSafeText(body.name, 80, false);
      if (!nameCheck.ok) return json({ error: "Nama grup: " + nameCheck.reason }, 400);
      const slug = sanitizeTenantSlug(body.slug || nameCheck.text);
      if (!isValidTenantSlug(slug)) {
        return json({ error: "Tautan tidak valid (3–48 karakter, huruf kecil/angka/strip, bukan kata cadangan)." }, 400);
      }
      const exists = await env.DB.prepare("SELECT id FROM tenants WHERE slug = ?").bind(slug).first();
      if (exists) return json({ error: "Tautan grup sudah digunakan." }, 409);
      let resolvedGroupType = "tim";
      let resolvedKind = "team";
      if (body.group_type !== undefined) {
        const gt = String(body.group_type || "").trim().toLowerCase();
        if (!GROUP_TYPE_SET.has(gt)) {
          return json({ error: "Tipe grup harus tim, grup, kantor, komunitas, atau perusahaan." }, 400);
        }
        resolvedGroupType = gt;
        resolvedKind = mapGroupTypeToKind(gt);
      } else {
        const kind = String(body.kind || "team").trim().toLowerCase();
        if (!TENANT_KIND_SET.has(kind)) return json({ error: "Tipe grup tidak valid." }, 400);
        resolvedKind = kind;
        resolvedGroupType = inferGroupTypeFromKind(kind);
      }
      const vis = String(body.visibility_default || "tenant").trim().toLowerCase();
      if (!TENANT_VISIBILITY_SET.has(vis)) return json({ error: "Visibilitas default tidak valid." }, 400);
      let desc = "";
      if (String(body.description || "").trim()) {
        const dc = gwCheckSafeText(body.description, 240, true);
        if (!dc.ok) return json({ error: "Deskripsi: " + dc.reason }, 400);
        desc = dc.text;
      }
      const ts = nowSec();
      const info = await env.DB.prepare(
        \`INSERT INTO tenants (slug, name, kind, group_type, description, visibility_default, owner_user_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)\`
      ).bind(slug, nameCheck.text, resolvedKind, resolvedGroupType, desc, vis, sess.user.id, ts, ts).run();
      const tenantId = Number(info.meta.last_row_id);
      await env.DB.prepare(
        \`INSERT INTO tenant_members (tenant_id, user_id, role, status, invited_by, joined_at, updated_at)
         VALUES (?, ?, 'owner', 'active', NULL, ?, ?)\`
      ).bind(tenantId, sess.user.id, ts, ts).run();
      const created = await env.DB.prepare("SELECT * FROM tenants WHERE id = ?").bind(tenantId).first();
      return json({ tenant: await formatTenantSummary(env, created, "owner") }, 201);
    }

    if (path === "/api/tenants" && method === "GET") {
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Belum login." }, 401);
      const { results } = await env.DB.prepare(
        \`SELECT t.*, tm.role AS my_role
         FROM tenant_members tm
         INNER JOIN tenants t ON t.id = tm.tenant_id
         WHERE tm.user_id = ? AND tm.status = 'active' AND t.archived_at IS NULL
         ORDER BY t.updated_at DESC, t.id DESC\`
      ).bind(sess.user.id).all();
      const tenants = [];
      for (const r of results || []) {
        tenants.push(await formatTenantSummary(env, r, r.my_role));
      }
      return json({ tenants });
    }

    const tenantSlugMatch = path.match(/^\\/api\\/tenants\\/([a-z0-9-]+)$/i);
    if (tenantSlugMatch && method === "GET") {
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Silakan login terlebih dahulu." }, 401);
      const tenant = await findTenantBySlug(env, tenantSlugMatch[1]);
      if (!tenant) return json({ error: "Grup tidak ditemukan." }, 404);
      const myMember = await getActiveMember(env, Number(tenant.id), sess.user.id);
      if (!myMember) return json({ error: "Kamu bukan anggota aktif grup ini." }, 403);
      const { results: memberRows } = await env.DB.prepare(
        \`SELECT tm.*, u.username, u.display_name
         FROM tenant_members tm
         LEFT JOIN users u ON u.id = tm.user_id
         WHERE tm.tenant_id = ?
         ORDER BY tm.id ASC\`
      ).bind(tenant.id).all();
      const members = (memberRows || []).map((m) => ({
        id: Number(m.id),
        tenant_id: Number(m.tenant_id),
        user_id: Number(m.user_id),
        username: String(m.username || "user_" + m.user_id),
        display_name: String(m.display_name || ""),
        role: String(m.role),
        status: String(m.status),
        joined_at: m.joined_at !== null ? Number(m.joined_at) : null,
        removed_at: m.removed_at !== null ? Number(m.removed_at) : null,
        updated_at: Number(m.updated_at),
      }));
      const { results: inviteRows } = await env.DB.prepare(
        \`SELECT id, invitee_email_or_user_id, role, expires_at, accepted_at, created_at
         FROM tenant_invites WHERE tenant_id = ? AND accepted_at IS NULL ORDER BY id DESC\`
      ).bind(tenant.id).all();
      return json({
        tenant: await formatTenantSummary(env, tenant, myMember.role),
        members,
        invites: (inviteRows || []).map((inv) => ({
          id: Number(inv.id),
          invitee_email_or_user_id: String(inv.invitee_email_or_user_id),
          role: String(inv.role),
          expires_at: Number(inv.expires_at),
          accepted_at: inv.accepted_at !== null ? Number(inv.accepted_at) : null,
          created_at: Number(inv.created_at),
        })),
      });
    }

    if (tenantSlugMatch && method === "PATCH") {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Belum login." }, 401);
      const tenant = await findTenantBySlug(env, tenantSlugMatch[1]);
      if (!tenant) return json({ error: "Grup tidak ditemukan." }, 404);
      const myMember = await getActiveMember(env, Number(tenant.id), sess.user.id);
      if (!myMember || (myMember.role !== "owner" && myMember.role !== "admin")) {
        return json({ error: "Hanya owner atau admin grup yang dapat mengubah info." }, 403);
      }
      const body = await request.json().catch(() => ({}));
      let nextName = String(tenant.name);
      let nextKind = String(tenant.kind || "team");
      let nextGroupType = inferGroupTypeFromKind(tenant.kind, tenant.group_type);
      let nextDesc = String(tenant.description || "");
      let nextVis = String(tenant.visibility_default || "tenant");
      if (body.name !== undefined) {
        const nc = gwCheckSafeText(body.name, 80, false);
        if (!nc.ok) return json({ error: "Nama grup: " + nc.reason }, 400);
        nextName = nc.text;
      }
      if (body.group_type !== undefined) {
        const gt = String(body.group_type || "").trim().toLowerCase();
        if (!GROUP_TYPE_SET.has(gt)) {
          return json({ error: "Tipe grup harus tim, grup, kantor, komunitas, atau perusahaan." }, 400);
        }
        nextGroupType = gt;
        nextKind = mapGroupTypeToKind(gt);
      }
      if (body.description !== undefined) {
        const rawDesc = String(body.description || "").trim();
        if (rawDesc) {
          const dc = gwCheckSafeText(rawDesc, 240, true);
          if (!dc.ok) return json({ error: "Deskripsi: " + dc.reason }, 400);
          nextDesc = dc.text;
        } else {
          nextDesc = "";
        }
      }
      if (body.visibility_default !== undefined) {
        const v = String(body.visibility_default || "").trim().toLowerCase();
        if (!TENANT_VISIBILITY_SET.has(v)) return json({ error: "Visibilitas default tidak valid." }, 400);
        nextVis = v;
      }
      await env.DB.prepare(
        "UPDATE tenants SET name = ?, kind = ?, group_type = ?, description = ?, visibility_default = ?, updated_at = ? WHERE id = ?"
      ).bind(nextName, nextKind, nextGroupType, nextDesc, nextVis, nowSec(), tenant.id).run();
      const updated = await env.DB.prepare("SELECT * FROM tenants WHERE id = ?").bind(tenant.id).first();
      return json({ tenant: await formatTenantSummary(env, updated, myMember.role) });
    }

    const tenantMembersMatch = path.match(/^\\/api\\/tenants\\/([a-z0-9-]+)\\/members$/i);
    if (tenantMembersMatch && method === "POST") {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Belum login." }, 401);
      const tenant = await findTenantBySlug(env, tenantMembersMatch[1]);
      if (!tenant) return json({ error: "Grup tidak ditemukan." }, 404);
      const myMember = await getActiveMember(env, Number(tenant.id), sess.user.id);
      if (!myMember || (myMember.role !== "owner" && myMember.role !== "admin")) {
        return json({ error: "Hanya owner atau admin grup yang dapat menambah anggota." }, 403);
      }
      const body = await request.json().catch(() => ({}));
      const rawId = stripUnsafeControlChars(body.identifier || body.email || body.username || "", false).slice(0, 120);
      if (!rawId) return json({ error: "Masukkan email, username, atau user ID." }, 400);
      const idDanger = detectDangerousHtmlOrJs(rawId, { strictNoAngleBrackets: true, blockAllDataUris: true });
      if (!idDanger.safe) return json({ error: "Identitas anggota: " + idDanger.reason }, 400);
      const rawRole = String(body.role || "member").trim().toLowerCase();
      const role = rawRole === "admin" && TENANT_ROLE_SET.has(rawRole) ? "admin" : "member";

      let targetUser = null;
      if (/^\\d+$/.test(rawId)) {
        targetUser = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(Number(rawId)).first();
      } else if (rawId.includes("@")) {
        targetUser = await env.DB.prepare("SELECT * FROM users WHERE LOWER(email) = ?").bind(rawId.toLowerCase()).first();
      } else {
        targetUser = await env.DB.prepare("SELECT * FROM users WHERE username = ?").bind(rawId.toLowerCase().replace(/^@/, "")).first();
      }

      const ts = nowSec();
      if (targetUser) {
        const existing = await env.DB.prepare(
          "SELECT * FROM tenant_members WHERE tenant_id = ? AND user_id = ?"
        ).bind(tenant.id, targetUser.id).first();
        if (existing && String(existing.status) === "active") {
          return json({ error: "Pengguna sudah menjadi anggota aktif." }, 409);
        }
        const nextRole = existing && String(existing.role) === "owner" ? "member" : role;
        if (existing) {
          await env.DB.prepare(
            "UPDATE tenant_members SET role = ?, status = 'active', invited_by = ?, joined_at = ?, removed_at = NULL, updated_at = ? WHERE id = ?"
          ).bind(nextRole, sess.user.id, ts, ts, existing.id).run();
        } else {
          await env.DB.prepare(
            "INSERT INTO tenant_members (tenant_id, user_id, role, status, invited_by, joined_at, updated_at) VALUES (?, ?, ?, 'active', ?, ?, ?)"
          ).bind(tenant.id, targetUser.id, nextRole, sess.user.id, ts, ts).run();
        }
        await env.DB.prepare("UPDATE tenants SET updated_at = ? WHERE id = ?").bind(ts, tenant.id).run();
        const saved = await env.DB.prepare(
          "SELECT * FROM tenant_members WHERE tenant_id = ? AND user_id = ?"
        ).bind(tenant.id, targetUser.id).first();
        return json({
          ok: true,
          message: "Anggota @" + targetUser.username + " berhasil ditambahkan.",
          member: saved,
        }, 201);
      }

      const rawToken = randomTokenHex(24);
      const tokenHash = await sha256Hex(rawToken);
      await env.DB.prepare(
        \`INSERT INTO tenant_invites (tenant_id, invitee_email_or_user_id, token_hash, role, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?)\`
      ).bind(tenant.id, rawId.slice(0, 120), tokenHash, role, ts + 7 * 86400, ts).run();
      return json({
        ok: true,
        message: "Pengguna belum terdaftar; undangan dibuat untuk " + rawId.slice(0, 120) + ".",
        invite_token: rawToken,
      }, 201);
    }

    const tenantMemberItemMatch = path.match(/^\\/api\\/tenants\\/([a-z0-9-]+)\\/members\\/(\\d+)$/i);
    if (tenantMemberItemMatch && method === "PATCH") {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Belum login." }, 401);
      const tenant = await findTenantBySlug(env, tenantMemberItemMatch[1]);
      if (!tenant) return json({ error: "Grup tidak ditemukan." }, 404);
      const myMember = await getActiveMember(env, Number(tenant.id), sess.user.id);
      if (!myMember || (myMember.role !== "owner" && myMember.role !== "admin")) {
        return json({ error: "Hanya owner atau admin grup yang dapat mengubah anggota." }, 403);
      }
      const targetUserId = Number(tenantMemberItemMatch[2]);
      const target = await env.DB.prepare(
        "SELECT * FROM tenant_members WHERE tenant_id = ? AND user_id = ?"
      ).bind(tenant.id, targetUserId).first();
      if (!target) return json({ error: "Anggota tidak ditemukan." }, 404);
      if (String(target.role) === "owner" && String(myMember.role) !== "owner") {
        return json({ error: "Admin tidak dapat mengubah atau melepas owner." }, 403);
      }
      const body = await request.json().catch(() => ({}));
      const ts = nowSec();
      const activeOwners = await countActiveTenantOwners(env, Number(tenant.id));

      if (body.status === "removed") {
        if (String(target.role) === "owner" && String(target.status) === "active" && activeOwners <= 1) {
          return json({ error: "Tidak dapat melepas owner terakhir tanpa transfer kepemilikan." }, 409);
        }
        await env.DB.prepare(
          "UPDATE tenant_members SET status = 'removed', removed_at = ?, updated_at = ? WHERE id = ?"
        ).bind(ts, ts, target.id).run();
        await env.DB.prepare("UPDATE tenants SET updated_at = ? WHERE id = ?").bind(ts, tenant.id).run();
        const saved = await env.DB.prepare("SELECT * FROM tenant_members WHERE id = ?").bind(target.id).first();
        return json({ ok: true, message: "Anggota dilepas; akses grup langsung dicabut.", member: saved });
      }

      if (body.role !== undefined) {
        const nextRole = String(body.role || "").trim().toLowerCase();
        if (!TENANT_ROLE_SET.has(nextRole)) return json({ error: "Peran tidak valid." }, 400);
        if (nextRole === "owner" && String(myMember.role) !== "owner") {
          return json({ error: "Hanya owner yang dapat menunjuk owner baru." }, 403);
        }
        if (String(target.role) === "owner" && nextRole !== "owner" && String(target.status) === "active" && activeOwners <= 1) {
          return json({ error: "Tidak dapat menurunkan peran owner terakhir." }, 409);
        }
        await env.DB.prepare(
          "UPDATE tenant_members SET role = ?, updated_at = ? WHERE id = ?"
        ).bind(nextRole, ts, target.id).run();
        if (nextRole === "owner") {
          await env.DB.prepare("UPDATE tenants SET owner_user_id = ?, updated_at = ? WHERE id = ?").bind(targetUserId, ts, tenant.id).run();
        } else {
          await env.DB.prepare("UPDATE tenants SET updated_at = ? WHERE id = ?").bind(ts, tenant.id).run();
        }
        const saved = await env.DB.prepare("SELECT * FROM tenant_members WHERE id = ?").bind(target.id).first();
        return json({ ok: true, message: "Peran diperbarui menjadi " + nextRole + ".", member: saved });
      }

      return json({ error: "Tidak ada perubahan yang dikirim." }, 400);
    }

    const tenantLeaveMatch = path.match(/^\\/api\\/tenants\\/([a-z0-9-]+)\\/leave$/i);
    if (tenantLeaveMatch && method === "POST") {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Belum login." }, 401);
      const tenant = await findTenantBySlug(env, tenantLeaveMatch[1]);
      if (!tenant) return json({ error: "Grup tidak ditemukan." }, 404);
      const myMember = await getActiveMember(env, Number(tenant.id), sess.user.id);
      if (!myMember) return json({ error: "Kamu bukan anggota aktif grup ini." }, 404);
      if (String(myMember.role) === "owner" && (await countActiveTenantOwners(env, Number(tenant.id))) <= 1) {
        return json({ error: "Kamu adalah owner terakhir. Transfer kepemilikan terlebih dahulu sebelum keluar." }, 409);
      }
      const ts = nowSec();
      await env.DB.prepare(
        "UPDATE tenant_members SET status = 'removed', removed_at = ?, updated_at = ? WHERE id = ?"
      ).bind(ts, ts, myMember.id).run();
      await env.DB.prepare("UPDATE tenants SET updated_at = ? WHERE id = ?").bind(ts, tenant.id).run();
      return json({ ok: true, message: "Kamu telah keluar dari grup." });
    }

    // =========================================================================
    // 8. REDIRECT LEGACY /tenant -> /grup & /jejak-harian -> /gariswaktu
    // =========================================================================
    if (path === "/tenant" && method === "GET") {
      return Response.redirect(url.origin + "/grup" + url.search, 301);
    }
    const legacyTenantMatch = path.match(/^\\/tenant\\/([a-z0-9-]+)$/i);
    if (legacyTenantMatch && method === "GET") {
      const cleanSlug = sanitizeTenantSlug(legacyTenantMatch[1]);
      return Response.redirect(
        url.origin + (cleanSlug ? "/grup/" + encodeURIComponent(cleanSlug) : "/grup") + url.search,
        301
      );
    }
    if (path === "/jejak-harian" && method === "GET") {
      return Response.redirect(url.origin + "/gariswaktu", 301);
    }

    if (path === "/api/gariswaktu" && method === "GET") {
      const sess = await getSessionUser(request, env);
      const rawScope = String(url.searchParams.get("scope") || "public").trim().toLowerCase();
      const scope = TENANT_VISIBILITY_SET.has(rawScope) ? rawScope : "public";

      const nowTs = nowSec();
      let rows = [];
      if (scope === "public") {
        const res = await env.DB.prepare(
          \`SELECT c.*, t.slug AS tenant_slug, t.name AS tenant_name
           FROM gariswaktu_cards c
           LEFT JOIN tenants t ON t.id = c.tenant_id
           WHERE c.status = 'active' AND c.visibility_scope = 'public' AND c.created_at <= ?
           ORDER BY c.updated_at DESC, c.created_at DESC, c.id DESC
           LIMIT ?\`
        ).bind(nowTs, GARISWAKTU_RULES.MAX_PUBLIC_CARDS).all();
        rows = res.results || [];
      } else if (scope === "friends") {
        if (!sess) return json({ error: "Silakan login untuk melihat garis waktu teman." }, 401);
        const res = await env.DB.prepare(
          \`SELECT c.*, t.slug AS tenant_slug, t.name AS tenant_name
           FROM gariswaktu_cards c
           LEFT JOIN tenants t ON t.id = c.tenant_id
           WHERE c.status = 'active' AND c.visibility_scope = 'friends' AND c.created_at <= ?
             AND (c.user_id = ? OR EXISTS (
               SELECT 1 FROM user_friends uf WHERE uf.user_id = ? AND uf.friend_user_id = c.user_id AND uf.status = 'active'
             ))
           ORDER BY c.updated_at DESC, c.created_at DESC, c.id DESC
           LIMIT ?\`
        ).bind(nowTs, sess.user.id, sess.user.id, GARISWAKTU_RULES.MAX_PUBLIC_CARDS).all();
        rows = res.results || [];
      } else if (scope === "tenant") {
        if (!sess) return json({ error: "Silakan login untuk melihat garis waktu grup." }, 401);
        const slug = sanitizeTenantSlug(url.searchParams.get("grup") || url.searchParams.get("tenant") || "");
        if (!slug) return json({ error: "Pilih grup terlebih dahulu." }, 400);
        const tenant = await findTenantBySlug(env, slug);
        if (!tenant) return json({ error: "Grup tidak ditemukan." }, 404);
        const member = await getActiveMember(env, Number(tenant.id), sess.user.id);
        if (!member) return json({ error: "Akses ditolak: kamu bukan anggota aktif grup ini." }, 403);
        const res = await env.DB.prepare(
          \`SELECT c.*, t.slug AS tenant_slug, t.name AS tenant_name
           FROM gariswaktu_cards c
           LEFT JOIN tenants t ON t.id = c.tenant_id
           WHERE c.status = 'active' AND c.visibility_scope = 'tenant' AND c.tenant_id = ? AND c.created_at <= ?
           ORDER BY c.updated_at DESC, c.created_at DESC, c.id DESC
           LIMIT ?\`
        ).bind(tenant.id, nowTs, GARISWAKTU_RULES.MAX_PUBLIC_CARDS).all();
        rows = res.results || [];
      }

      const cards = [];
      for (const c of rows) {
        const parsedEntries = parseEntriesJson(c.entries_json);
        const primary = parsedEntries[0] || {
          time: "00:00",
          category: "diary",
          category_label: "Diary",
          text: "",
        };
        const commentCount = await countVisibleTimelineComments(env, Number(c.id), c.tenant_id !== null ? Number(c.tenant_id) : null);
        // Strictly omit user_id, owner_id, email, username, alias, role, entry_date, amounts, and vanity metrics
        const item = {
          id: Number(c.id),
          date_label: String(c.date_label),
          time: String(primary.time || ""),
          category: String(primary.category || "diary"),
          category_label: String(primary.category_label || primary.category || "Diary"),
          text: String(primary.text || ""),
          visibility_scope: String(c.visibility_scope),
          tenant_slug: c.tenant_slug ? String(c.tenant_slug) : null,
          tenant_name: c.tenant_name ? String(c.tenant_name) : null,
          comment_count: commentCount,
          created_at: Number(c.created_at),
          updated_at: Number(c.updated_at),
          is_owner: sess ? Number(c.user_id) === sess.user.id : false,
        };
        if (parsedEntries.length > 1) item.entries = parsedEntries;
        cards.push(item);
      }
      return json({ cards, scope });
    }

    if (path === "/api/gariswaktu/preview" && method === "POST") {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Silakan login terlebih dahulu." }, 401);
      const body = await request.json().catch(() => ({}));
      const entryDate = String(body.entry_date || "").trim();
      if (!isValidDateStr(entryDate)) return json({ error: "Format tanggal tidak valid." }, 400);
      const role = isValidGarisWaktuRole(body.role) ? body.role : "Karyawan";
      const rawScope = String(body.visibility_scope || "public").trim().toLowerCase();
      const scope = TENANT_VISIBILITY_SET.has(rawScope) ? rawScope : "public";
      if (scope === "tenant") {
        const tenant = await findTenantBySlug(env, String(body.tenant_slug || ""));
        if (!tenant || !(await getActiveMember(env, Number(tenant.id), sess.user.id))) {
          return json({ error: "Kamu bukan anggota aktif grup tersebut." }, 403);
        }
      }
      const { results } = await env.DB.prepare(
        "SELECT id, entry_date, entry_time, category, note FROM entries WHERE user_id = ? AND entry_date = ? ORDER BY entry_time ASC, id ASC"
      ).bind(sess.user.id, entryDate).all();
      const filtered = gwFilterEntries(results || []);
      const canSubmit = filtered.passed.length >= GARISWAKTU_RULES.MIN_ENTRIES_PER_CARD;
      return json({
        date_label: formatCoarseDateLabel(entryDate),
        sample_alias: role + " · #27",
        role,
        passed_entries: filtered.passed,
        skipped_entries: filtered.skipped,
        can_submit: canSubmit,
        reason: canSubmit ? "" : "Minimal " + GARISWAKTU_RULES.MIN_ENTRIES_PER_CARD + " catatan aman diperlukan.",
      });
    }

    if (path === "/api/gariswaktu" && method === "POST") {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Silakan login terlebih dahulu." }, 401);
      const netBytes = await computeNetworkHashBytes(env, ip);
      const rlKey = netBytes
        ? "gw_submit:" + Array.from(netBytes, (b) => b.toString(16).padStart(2, "0")).join("")
        : "gw_submit:u:" + sess.user.id;
      if (!(await checkRateLimit(env, rlKey, 10, 3600))) {
        return json({ error: "Terlalu banyak kiriman. Coba lagi nanti." }, 429);
      }
      const body = await request.json().catch(() => ({}));
      const entryDate = String(body.entry_date || "").trim();
      if (!isValidDateStr(entryDate)) return json({ error: "Format tanggal tidak valid." }, 400);
      const role = isValidGarisWaktuRole(body.role) ? body.role : "Karyawan";
      if (body.consent !== true) return json({ error: "Harap centang persetujuan terlebih dahulu." }, 400);
      const rawScope = String(body.visibility_scope || "public").trim().toLowerCase();
      if (!TENANT_VISIBILITY_SET.has(rawScope)) return json({ error: "Cakupan visibilitas tidak valid." }, 400);

      let tenantId = null;
      let tenantSlug = null;
      let tenantName = null;
      if (rawScope === "tenant") {
        const tenant = await findTenantBySlug(env, String(body.tenant_slug || ""));
        if (!tenant || !(await getActiveMember(env, Number(tenant.id), sess.user.id))) {
          return json({ error: "Kamu bukan anggota aktif grup tersebut." }, 403);
        }
        tenantId = Number(tenant.id);
        tenantSlug = String(tenant.slug);
        tenantName = String(tenant.name);
      }

      const { results } = await env.DB.prepare(
        "SELECT id, entry_date, entry_time, category, note FROM entries WHERE user_id = ? AND entry_date = ? ORDER BY entry_time ASC, id ASC"
      ).bind(sess.user.id, entryDate).all();
      const filtered = gwFilterEntries(results || []);
      const requestedIndices = Array.isArray(body.entry_indices)
        ? body.entry_indices
            .map((n) => Number(n))
            .filter((n) => Number.isInteger(n) && n >= 0 && n < filtered.passed.length)
        : null;
      const selectedEntries = (
        requestedIndices && requestedIndices.length > 0
          ? Array.from(new Set(requestedIndices)).map((idx) => filtered.passed[idx])
          : filtered.passed
      ).slice(0, GARISWAKTU_RULES.MAX_ENTRIES_PER_CARD);

      if (selectedEntries.length < GARISWAKTU_RULES.MIN_ENTRIES_PER_CARD) {
        return json({ error: "Minimal " + GARISWAKTU_RULES.MIN_ENTRIES_PER_CARD + " catatan aman diperlukan." }, 400);
      }

      // Store 1 row per entry so 1 entry = 1 card_id = 1 unambiguous comment target
      const ts = nowSec();
      const dateLabel = formatCoarseDateLabel(entryDate);
      const createdCards = [];
      for (let idx = 0; idx < selectedEntries.length; idx += 1) {
        const entry = selectedEntries[idx];
        const cardTs = ts + idx;
        const contextLabel = entry.category_label + " · " + entry.time;
        const info = await env.DB.prepare(
          \`INSERT INTO gariswaktu_cards
           (user_id, tenant_id, visibility_scope, entry_date, role, alias, date_label, entries_json, status, report_count, hidden_reason, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', 0, '', ?, ?)\`
        ).bind(sess.user.id, tenantId, rawScope, entryDate, role, contextLabel, dateLabel, JSON.stringify([entry]), cardTs, cardTs).run();
        createdCards.push({
          id: Number(info.meta.last_row_id),
          date_label: dateLabel,
          time: entry.time,
          category: entry.category,
          category_label: entry.category_label,
          text: entry.text,
          visibility_scope: rawScope,
          tenant_slug: tenantSlug,
          tenant_name: tenantName,
          comment_count: 0,
          created_at: cardTs,
          updated_at: cardTs,
          is_owner: true,
        });
      }

      return json({
        cards: createdCards,
        card: createdCards[0],
      }, 201);
    }

    const gwCardIdMatch = path.match(/^\\/api\\/gariswaktu\\/(\\d+)$/);
    if (gwCardIdMatch && method === "DELETE") {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Belum login." }, 401);
      const cardId = Number(gwCardIdMatch[1]);
      const card = await env.DB.prepare("SELECT * FROM gariswaktu_cards WHERE id = ? AND user_id = ?").bind(cardId, sess.user.id).first();
      if (!card) return json({ error: "Kartu tidak ditemukan." }, 404);
      await env.DB.prepare("DELETE FROM gariswaktu_cards WHERE id = ? AND user_id = ?").bind(cardId, sess.user.id).run();
      return json({ ok: true });
    }

    const gwReportMatch = path.match(/^\\/api\\/gariswaktu\\/(\\d+)\\/report$/);
    if (gwReportMatch && method === "POST") {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const cardId = Number(gwReportMatch[1]);
      const card = await env.DB.prepare("SELECT * FROM gariswaktu_cards WHERE id = ?").bind(cardId).first();
      const sess = await getSessionUser(request, env);
      const access = await canReadTimelineCard(env, card, sess ? sess.user.id : null);
      if (!card || !access.ok) return json({ error: "Kartu tidak ditemukan atau tidak dapat diakses." }, access.status);
      const netBytes = await computeNetworkHashBytes(env, ip);
      const reporterHash = netBytes
        ? Array.from(netBytes, (b) => b.toString(16).padStart(2, "0")).join("")
        : "anon:" + (await sha256Hex(request.headers.get("User-Agent") || "ua")).slice(0, 16);
      if (!(await checkRateLimit(env, "gw_report:" + reporterHash, 10, 600))) {
        return json({ error: "Terlalu banyak laporan. Coba lagi nanti." }, 429);
      }
      const body = await request.json().catch(() => ({}));
      const rawReason = String(body.reason || "spam").trim();
      const reason = GARISWAKTU_REPORT_REASONS.has(rawReason) ? rawReason : "spam";
      const dup = await env.DB.prepare(
        "SELECT id FROM gariswaktu_reports WHERE card_id = ? AND reporter_hash = ?"
      ).bind(cardId, reporterHash).first();
      if (dup) return json({ ok: true, already_reported: true, hidden: false });

      const ts = nowSec();
      await env.DB.prepare(
        "INSERT INTO gariswaktu_reports (card_id, reporter_hash, reason, created_at) VALUES (?, ?, ?, ?)"
      ).bind(cardId, reporterHash, reason, ts).run();
      const nextCount = Number(card.report_count || 0) + 1;
      let hidden = false;
      if (nextCount >= GARISWAKTU_RULES.AUTO_HIDE_REPORTS) {
        hidden = true;
        await env.DB.prepare(
          "UPDATE gariswaktu_cards SET report_count = ?, status = 'hidden', hidden_reason = 'auto_reports', updated_at = ? WHERE id = ?"
        ).bind(nextCount, ts, cardId).run();
        await sendAutoHideAlert(env, {
          cardId,
          alias: String(card.alias),
          dateLabel: String(card.date_label),
          reportCount: nextCount,
          reason,
        });
      } else {
        await env.DB.prepare(
          "UPDATE gariswaktu_cards SET report_count = ?, updated_at = ? WHERE id = ?"
        ).bind(nextCount, ts, cardId).run();
      }
      return json({ ok: true, already_reported: false, hidden });
    }

    const gwCommentsMatch = path.match(/^\\/api\\/gariswaktu\\/(\\d+)\\/comments$/);
    if (gwCommentsMatch && method === "GET") {
      const cardId = Number(gwCommentsMatch[1]);
      const card = await env.DB.prepare("SELECT * FROM gariswaktu_cards WHERE id = ?").bind(cardId).first();
      const sess = await getSessionUser(request, env);
      const access = await canReadTimelineCard(env, card, sess ? sess.user.id : null);
      if (!card || !access.ok) {
        return json({ error: "Kartu tidak dapat diakses.", comments: [], visible_count: 0 }, access.status);
      }
      const { results } = await env.DB.prepare(
        \`SELECT id, card_id, tenant_id, author_user_id, body_text, admin_status, owner_status, created_at, updated_at
         FROM timeline_comments
         WHERE card_id = ? AND tenant_id IS ?
           AND admin_status = 'approved'
           AND owner_status = 'published'
           AND admin_status NOT IN ('rejected','hidden')
         ORDER BY created_at ASC, id ASC\`
      ).bind(cardId, card.tenant_id !== null ? Number(card.tenant_id) : null).all();
      const visible = (results || []).map((c) => ({
        id: Number(c.id),
        card_id: Number(c.card_id),
        tenant_id: c.tenant_id !== null ? Number(c.tenant_id) : null,
        author_user_id: Number(c.author_user_id),
        body_text: String(c.body_text),
        admin_status: String(c.admin_status),
        owner_status: String(c.owner_status),
        created_at: Number(c.created_at),
        updated_at: Number(c.updated_at),
      }));
      return json({ comments: visible, visible_count: visible.length });
    }

    if (gwCommentsMatch && method === "POST") {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Wajib login atau daftar untuk mengirim komentar." }, 401);
      const cardId = Number(gwCommentsMatch[1]);
      const card = await env.DB.prepare("SELECT * FROM gariswaktu_cards WHERE id = ? AND status = 'active'").bind(cardId).first();
      if (!card) return json({ error: "Kartu tidak ditemukan." }, 404);
      const access = await canReadTimelineCard(env, card, sess.user.id);
      if (!access.ok) return json({ error: "Akses ditolak: entry di luar cakupan atau grup yang diizinkan." }, 403);
      const body = await request.json().catch(() => ({}));
      if (body.website) return json({ error: "Permintaan ditolak." }, 400);
      const netBytes = await computeNetworkHashBytes(env, ip);
      const rlBase = netBytes
        ? Array.from(netBytes, (b) => b.toString(16).padStart(2, "0")).join("")
        : "u:" + sess.user.id;
      if (
        !(await checkRateLimit(env, "gw_cmt_10m:" + rlBase, 5, 600)) ||
        !(await checkRateLimit(env, "gw_cmt_24h:" + rlBase, 20, 86400))
      ) {
        return json({ error: "Terlalu banyak komentar. Coba lagi nanti." }, 429);
      }
      const safe = gwCheckSafeText(body.body_text, GARISWAKTU_RULES.MAX_COMMENT_LENGTH, true);
      if (!safe.ok) return json({ error: "Komentar: " + safe.reason }, 400);
      const ts = nowSec();
      const info = await env.DB.prepare(
        \`INSERT INTO timeline_comments
         (tenant_id, card_id, owner_user_id, author_user_id, body_text, admin_status, owner_status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'pending', 'pending', ?, ?)\`
      ).bind(
        card.tenant_id !== null ? Number(card.tenant_id) : null,
        Number(card.id),
        Number(card.user_id),
        sess.user.id,
        safe.text,
        ts,
        ts
      ).run();
      return json({
        ok: true,
        id: Number(info.meta.last_row_id),
        admin_status: "pending",
        owner_status: "pending",
        message: "Komentar diterima. Komentar ditinjau admin lalu pemilik catatan sebelum tampil; identitas penulis catatan tetap disembunyikan.",
      }, 201);
    }

    if (path === "/api/gariswaktu/my-inbox" && method === "GET") {
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Silakan login terlebih dahulu." }, 401);
      const { results } = await env.DB.prepare(
        \`SELECT tc.*, c.alias AS card_alias, c.date_label AS card_date_label, c.visibility_scope, t.slug AS tenant_slug
         FROM timeline_comments tc
         INNER JOIN gariswaktu_cards c ON c.id = tc.card_id
         LEFT JOIN tenants t ON t.id = tc.tenant_id
         WHERE tc.owner_user_id = ?
           AND (tc.tenant_id IS NULL OR EXISTS (
             SELECT 1 FROM tenant_members tm
             WHERE tm.tenant_id = tc.tenant_id AND tm.user_id = ? AND tm.status = 'active'
           ))
         ORDER BY tc.created_at DESC, tc.id DESC
         LIMIT 100\`
      ).bind(sess.user.id, sess.user.id).all();
      const items = (results || []).map((c) => ({
        id: Number(c.id),
        card_id: Number(c.card_id),
        tenant_id: c.tenant_id !== null ? Number(c.tenant_id) : null,
        author_user_id: Number(c.author_user_id),
        body_text: String(c.body_text),
        admin_status: String(c.admin_status),
        owner_status: String(c.owner_status),
        created_at: Number(c.created_at),
        updated_at: Number(c.updated_at),
        moderated_at: c.moderated_at !== null ? Number(c.moderated_at) : null,
        moderated_by: String(c.moderated_by || ""),
        published_at: c.published_at !== null ? Number(c.published_at) : null,
        card_alias: String(c.card_alias || "Kartu #" + c.card_id),
        card_date_label: String(c.card_date_label || "-"),
        visibility_scope: String(c.visibility_scope || "public"),
        tenant_slug: c.tenant_slug ? String(c.tenant_slug) : null,
      }));
      return json({ comments: items });
    }

    const ownerModMatch = path.match(/^\\/api\\/gariswaktu\\/comments\\/(\\d+)\\/owner-moderate$/);
    if (ownerModMatch && method === "POST") {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const sess = await getSessionUser(request, env);
      if (!sess) return json({ error: "Belum login." }, 401);
      const commentId = Number(ownerModMatch[1]);
      const comment = await env.DB.prepare(
        "SELECT * FROM timeline_comments WHERE id = ? AND owner_user_id = ?"
      ).bind(commentId, sess.user.id).first();
      if (!comment) return json({ error: "Komentar tidak ditemukan." }, 404);
      if (comment.tenant_id !== null) {
        const mem = await getActiveMember(env, Number(comment.tenant_id), sess.user.id);
        if (!mem) return json({ error: "Akses moderasi grup telah dicabut." }, 403);
      }
      const body = await request.json().catch(() => ({}));
      const action = String(body.action || "").trim().toLowerCase();
      if (!OWNER_MODERATION_ACTIONS.has(action)) return json({ error: "Aksi harus publish atau delete." }, 400);
      if (action === "publish") {
        if (comment.admin_status === "rejected" || comment.admin_status === "hidden") {
          return json({ error: "Tidak dapat menerbitkan komentar yang sudah ditolak atau disembunyikan admin." }, 403);
        }
        if (comment.admin_status !== "approved") {
          return json({ error: "Menunggu tinjauan admin (Tahap 1) sebelum pemilik entri dapat menerbitkan komentar." }, 409);
        }
      }
      const prevStatus = String(comment.owner_status);
      const nextStatus = action === "publish" ? "published" : "deleted";
      const ts = nowSec();
      if (nextStatus === "published") {
        await env.DB.prepare(
          "UPDATE timeline_comments SET owner_status = ?, published_at = ?, updated_at = ? WHERE id = ?"
        ).bind(nextStatus, ts, ts, commentId).run();
      } else {
        await env.DB.prepare(
          "UPDATE timeline_comments SET owner_status = ?, updated_at = ? WHERE id = ?"
        ).bind(nextStatus, ts, commentId).run();
      }
      await writeAuditLog(env, {
        comment_id: commentId,
        tenant_id: comment.tenant_id !== null ? Number(comment.tenant_id) : null,
        card_id: Number(comment.card_id),
        actor_user_id: sess.user.id,
        actor_label: "user#" + sess.user.id,
        actor_scope: "entry_owner",
        action,
        prev_status: "owner:" + prevStatus,
        next_status: "owner:" + nextStatus,
      });
      return json({ ok: true, id: commentId, owner_status: nextStatus, actor_scope: "entry_owner" });
    }

    if (path === "/api/admin/gariswaktu/comments" && method === "GET") {
      const sess = await getSessionUser(request, env);
      const founder = await resolveFounderAdmin(request, env, sess);
      const managedIds = sess ? await getManagedTenantIds(env, sess.user.id) : new Set();
      if (!founder && managedIds.size === 0) {
        return json({ error: "Akses khusus Founder Admin atau Owner/Admin Grup." }, 403);
      }
      const actorScope = founder ? "founder_admin" : "tenant_admin";
      const statusParam = String(url.searchParams.get("status") || "pending").trim().toLowerCase();
      const targetStatus = COMMENT_ADMIN_STATUS_SET.has(statusParam) ? statusParam : "pending";
      const tenantFilter = String(url.searchParams.get("grup") || url.searchParams.get("tenant") || "all").trim().toLowerCase();

      let filterTenantId = null;
      let filterScope = null;
      if (tenantFilter === "public" || tenantFilter === "friends") {
        if (!founder) return json({ error: "Admin grup hanya dapat memoderasi grup miliknya." }, 403);
        filterScope = tenantFilter;
      } else if (tenantFilter && tenantFilter !== "all") {
        const t = await findTenantBySlug(env, tenantFilter);
        if (!t) return json({ error: "Grup tidak ditemukan." }, 404);
        if (!founder && !managedIds.has(Number(t.id))) {
          return json({ error: "Tidak berwenang memoderasi grup ini." }, 403);
        }
        filterTenantId = Number(t.id);
      }

      const { results } = await env.DB.prepare(
        \`SELECT tc.*, c.alias AS card_alias, c.date_label AS card_date_label, c.visibility_scope, t.slug AS tenant_slug
         FROM timeline_comments tc
         INNER JOIN gariswaktu_cards c ON c.id = tc.card_id
         LEFT JOIN tenants t ON t.id = tc.tenant_id
         WHERE tc.admin_status = ?
         ORDER BY tc.created_at DESC, tc.id DESC
         LIMIT 200\`
      ).bind(targetStatus).all();

      const items = [];
      for (const c of results || []) {
        const tId = c.tenant_id !== null ? Number(c.tenant_id) : null;
        if (!founder && (tId === null || !managedIds.has(tId))) continue;
        if (filterScope && String(c.visibility_scope) !== filterScope) continue;
        if (filterTenantId !== null && tId !== filterTenantId) continue;
        const { results: auditRows } = await env.DB.prepare(
          "SELECT * FROM moderation_audit_logs WHERE comment_id = ? ORDER BY created_at DESC, id DESC LIMIT 20"
        ).bind(Number(c.id)).all();
        items.push({
          id: Number(c.id),
          card_id: Number(c.card_id),
          tenant_id: tId,
          author_user_id: Number(c.author_user_id),
          body_text: String(c.body_text),
          admin_status: String(c.admin_status),
          owner_status: String(c.owner_status),
          created_at: Number(c.created_at),
          updated_at: Number(c.updated_at),
          moderated_at: c.moderated_at !== null ? Number(c.moderated_at) : null,
          moderated_by: String(c.moderated_by || ""),
          published_at: c.published_at !== null ? Number(c.published_at) : null,
          card_alias: String(c.card_alias || "Kartu #" + c.card_id),
          card_date_label: String(c.card_date_label || "-"),
          visibility_scope: String(c.visibility_scope || "public"),
          tenant_slug: c.tenant_slug ? String(c.tenant_slug) : null,
          audit_logs: (auditRows || []).map((a) => ({
            id: Number(a.id),
            comment_id: Number(a.comment_id),
            tenant_id: a.tenant_id !== null ? Number(a.tenant_id) : null,
            card_id: Number(a.card_id),
            actor_user_id: a.actor_user_id !== null ? Number(a.actor_user_id) : null,
            actor_label: String(a.actor_label),
            actor_scope: String(a.actor_scope),
            action: String(a.action),
            prev_status: String(a.prev_status),
            next_status: String(a.next_status),
            created_at: Number(a.created_at),
          })),
        });
        if (items.length >= 100) break;
      }
      return json({ comments: items, status: targetStatus, actor_scope: actorScope });
    }

    const adminModMatch = path.match(/^\\/api\\/admin\\/gariswaktu\\/comments\\/(\\d+)\\/moderate$/);
    if (adminModMatch && method === "POST") {
      const sess = await getSessionUser(request, env);
      const founder = await resolveFounderAdmin(request, env, sess);
      const managedIds = sess ? await getManagedTenantIds(env, sess.user.id) : new Set();
      if (!founder && managedIds.size === 0) {
        return json({ error: "Akses khusus Founder Admin atau Owner/Admin Grup." }, 403);
      }
      if ((!founder || !founder.isBearerSecret) && !isSameOriginMutation(request, url)) {
        return json({ error: "CSRF check failed." }, 403);
      }
      const commentId = Number(adminModMatch[1]);
      const comment = await env.DB.prepare("SELECT * FROM timeline_comments WHERE id = ?").bind(commentId).first();
      if (!comment) return json({ error: "Komentar tidak ditemukan." }, 404);
      const tId = comment.tenant_id !== null ? Number(comment.tenant_id) : null;
      if (!founder && (tId === null || !managedIds.has(tId))) {
        return json({ error: "Admin grup tidak berwenang memoderasi komentar di luar grupnya." }, 403);
      }
      const actorScope = founder ? "founder_admin" : "tenant_admin";
      const actorLabel = founder ? founder.actor : sess.user.email.toLowerCase();
      const body = await request.json().catch(() => ({}));
      const action = String(body.action || "").trim().toLowerCase();
      if (!ADMIN_MODERATION_ACTIONS.has(action)) {
        return json({ error: "Aksi moderasi harus approve, reject, atau hide." }, 400);
      }
      const nextMap = { approve: "approved", reject: "rejected", hide: "hidden" };
      const prevStatus = String(comment.admin_status);
      const nextStatus = nextMap[action];
      const ts = nowSec();
      await env.DB.prepare(
        "UPDATE timeline_comments SET admin_status = ?, moderated_at = ?, moderated_by = ?, updated_at = ? WHERE id = ?"
      ).bind(nextStatus, ts, actorLabel, ts, commentId).run();
      await writeAuditLog(env, {
        comment_id: commentId,
        tenant_id: tId,
        card_id: Number(comment.card_id),
        actor_user_id: sess ? sess.user.id : null,
        actor_label: actorLabel,
        actor_scope: actorScope,
        action,
        prev_status: "admin:" + prevStatus,
        next_status: "admin:" + nextStatus,
      });
      return json({
        ok: true,
        id: commentId,
        admin_status: nextStatus,
        moderated_at: ts,
        moderated_by: actorLabel,
        actor_scope: actorScope,
      });
    }

    // Direct zero-CLI D1 seeder status & bootstrap (Founder/Admin protected)
    if (path === "/api/seed-status" && method === "GET") {
      const sess = await getSessionUser(request, env);
      const founder = await resolveFounderAdmin(request, env, sess);
      if (!founder) {
        return json({
          ok: false,
          authorized: false,
          target: "d1_live",
          requires_auth: true,
          error: "Verifikasi admin diperlukan (login email admin atau masukkan ADMIN_SECRET).",
        }, 401);
      }
      const counts = await seedReadStatus(env);
      return json({
        ok: true,
        authorized: true,
        actor: founder.actor,
        counts,
      }, 200, { "Cache-Control": "no-store" });
    }

    if (path === "/api/seed-apply" && method === "POST") {
      if (!isSameOriginMutation(request, url)) return json({ error: "CSRF check failed." }, 403);
      const sess = await getSessionUser(request, env);
      const founder = await resolveFounderAdmin(request, env, sess);
      if (!founder) {
        return json({
          ok: false,
          authorized: false,
          requires_auth: true,
          error: "Verifikasi admin diperlukan (login email admin atau masukkan ADMIN_SECRET).",
        }, 401);
      }
      const rlKey = "seed_apply:" + founder.actor;
      if (!(await checkRateLimit(env, rlKey, 12, 300))) {
        return json({ error: "Terlalu banyak permintaan bootstrap seeder. Coba lagi dalam 5 menit." }, 429);
      }
      const body = await request.json().catch(() => ({}));
      const result = await seedApplyToD1(env, body || {});
      if (result && result.error) {
        return json({ ok: false, error: result.error }, 400);
      }
      return json(result, 200, { "Cache-Control": "no-store" });
    }

    // SEO & AdSense crawler routes tailored strictly to logs.my.id
    if (path === "/robots.txt" && method === "GET") {
      return new Response(
        [
          "User-agent: *",
          "Allow: /",
          "Disallow: /admin",
          "Disallow: /admin/",
          "Disallow: /api/",
          "Disallow: /setup",
          "Sitemap: ${SITE_ORIGIN}/sitemap.xml",
        ].join("\\n") + "\\n",
        { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } }
      );
    }

    if (path === "/sitemap.xml" && method === "GET") {
      const urls = [
        ["${SITE_ORIGIN}/", "weekly", "1.0"],
        ["${SITE_ORIGIN}/gariswaktu", "daily", "0.9"],
        ["${SITE_ORIGIN}/grup", "weekly", "0.8"],
        ["${SITE_ORIGIN}/panduan", "monthly", "0.8"],
        ["${SITE_ORIGIN}/faq", "monthly", "0.8"],
        ["${SITE_ORIGIN}/tentang", "monthly", "0.7"],
        ["${SITE_ORIGIN}/kontak", "monthly", "0.6"],
        ["${SITE_ORIGIN}/privasi", "monthly", "0.5"],
        ["${SITE_ORIGIN}/ketentuan", "monthly", "0.5"],
        ["${SITE_ORIGIN}/disclaimer", "monthly", "0.5"],
      ];
      const xml =
        '<?xml version="1.0" encoding="UTF-8"?>\\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\\n' +
        urls
          .map(
            ([loc, freq, prio]) =>
              "  <url>\\n    <loc>" + loc + "</loc>\\n    <changefreq>" + freq + "</changefreq>\\n    <priority>" + prio + "</priority>\\n  </url>"
          )
          .join("\\n") +
        "\\n</urlset>\\n";
      return new Response(xml, {
        status: 200,
        headers: { "Content-Type": "application/xml; charset=utf-8" },
      });
    }

    // Serve SPA assets via Workers Static Assets binding with crawler-aware SEO & JSON-LD HTML injection
    if (env.ASSETS && typeof env.ASSETS.fetch === "function") {
      const assetRes = await env.ASSETS.fetch(request);
      const ct = (assetRes.headers.get("Content-Type") || "").toLowerCase();
      if (method === "GET" && ct.includes("text/html") && !path.startsWith("/api/")) {
        const html = await assetRes.text();
        const injected = await injectWorkerSeoHtml(html, path, env);
        const headers = new Headers(assetRes.headers);
        headers.delete("content-length");
        headers.set("Content-Type", "text/html; charset=utf-8");
        headers.set("X-Content-Type-Options", "nosniff");
        headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
        headers.set("Content-Security-Policy", "object-src 'none'; base-uri 'self'");
        const cleanHtmlPath = path.replace(/\\/+$/, "") || "/";
        if (cleanHtmlPath === "/setupLogsMyId" || cleanHtmlPath.startsWith("/setupLogsMyId/") || cleanHtmlPath === "/admin" || cleanHtmlPath.startsWith("/admin/")) {
          headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
          headers.set("Cache-Control", "no-store");
        }
        return new Response(injected, { status: assetRes.status, headers });
      }
      return assetRes;
    }

    return json({ status: "ok", service: "logs.my.id", database: "${LOGS_DB_NAME}", version: "${LOGS_WORKER_VERSION}" });
  },
};

const WORKER_FAQ_ITEMS = ${JSON.stringify(CORE_FAQ_ITEMS_ID)};

function workerEscapeAttr(v) {
  return String(v || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function workerEscapeText(v) {
  return String(v || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function workerSafeJsonLd(s) {
  return JSON.stringify(s).replace(/</g, "\\\\u003c").replace(/>/g, "\\\\u003e").replace(/\\u2028/g, "\\\\u2028").replace(/\\u2029/g, "\\\\u2029");
}
function workerBreadcrumb(items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: it.name,
      item: "${SITE_ORIGIN}" + (it.path === "/" ? "/" : it.path),
    })),
  };
}

async function injectWorkerSeoHtml(htmlTemplate, rawPath, env) {
  const clean = (rawPath || "/").split("?")[0].replace(/\\/+$/, "") || "/";
  const orgSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "${SITE_NAME}",
    url: "${SITE_ORIGIN}",
    logo: "${SITE_ORIGIN}/favicon-96x96.png",
    contactPoint: { "@type": "ContactPoint", email: "admin@logs.my.id", contactType: "customer support" },
  };
  const siteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "${SITE_NAME}",
    url: "${SITE_ORIGIN}",
    potentialAction: { "@type": "SearchAction", target: "${SITE_ORIGIN}/gariswaktu?q={search_term_string}", "query-input": "required name=search_term_string" },
  };
  const appSchema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "logs.my.id — Catatan Harian & Kalender 31 Hari",
    url: "${SITE_ORIGIN}",
    applicationCategory: "LifestyleApplication",
    operatingSystem: "Web, Android, iOS",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "IDR" },
  };
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: WORKER_FAQ_ITEMS.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  };

  let seo = {
    canonicalPath: "/",
    title: "logs.my.id — Catatan Harian & Keuangan Kalender 31 Hari",
    description: "Catat makan, minum, belanja, uang masuk, pekerjaan, dan diary harian dalam kalender 31 hari dengan jam:menit akurat. Privat bawaan, gratis, dan ekspor JSON/CSV.",
    ogType: "website",
    robots: "index, follow",
    jsonLd: [siteSchema, appSchema, orgSchema, workerBreadcrumb([{ name: "Beranda", path: "/" }]), faqSchema],
    heading: "logs.my.id — Catatan Harian & Keuangan Kalender 31 Hari",
    lead: "Catat aktivitas makan, minum, belanja, uang masuk, siklus menstrual, pekerjaan, dan diary pribadi dalam kalender 31 hari lengkap dengan jam:menit.",
    sections: [
      { heading: "Privat Secara Bawaan", body: "Setiap akun baru dimulai dalam mode privat tanpa like, tanpa view count, dan mendukung ekspor JSON atau CSV kapan saja." },
      { heading: "Garis Waktu Anonim & Grup Tertutup", body: "Jelajahi /gariswaktu atau bentuk ruang kolaborasi tertutup tim, keluarga, dan komunitas di /grup. Baca /panduan dan /faq untuk informasi lengkap." },
    ],
  };

  if (clean === "/admin" || clean.startsWith("/admin/")) {
    seo = {
      canonicalPath: "/admin",
      title: "Panel Moderasi & Administrasi — logs.my.id",
      description: "Halaman internal administrasi dan moderasi dua faktor logs.my.id.",
      ogType: "website",
      robots: "noindex, nofollow, noarchive",
      jsonLd: [],
      heading: "Akses Terbatas — Panel Administrasi",
      lead: "Halaman ini memerlukan autentikasi pengelola terverifikasi dua faktor.",
      sections: [],
    };
  } else if (clean === "/gariswaktu" || clean === "/jejak-harian") {
    seo = {
      canonicalPath: "/gariswaktu",
      title: "Garis Waktu Harian Anonim — Refleksi Sehari-hari | logs.my.id",
      description: "Jelajahi catatan aktivitas harian anonim satu entri per kartu di logs.my.id tanpa nama akun, nominal uang, tombol like, maupun jumlah tayangan.",
      ogType: "website",
      robots: "index, follow",
      jsonLd: [siteSchema, workerBreadcrumb([{ name: "Beranda", path: "/" }, { name: "Garis Waktu", path: "/gariswaktu" }])],
      heading: "Garis Waktu Harian Anonim — logs.my.id",
      lead: "Potongan aktivitas sehari-hari secara anonim satu entri per kartu tanpa nama penulis, nominal keuangan, like, maupun view count.",
      sections: [{ heading: "Moderasi Komentar Dua Lapis", body: "Komentar ditinjau admin dan disetujui pemilik catatan sebelum tampil." }],
    };
  } else if (clean === "/grup" || clean === "/tenant" || /^\\/(?:grup|tenant)\\/[a-z0-9-]+$/i.test(clean)) {
    const slugMatch = clean.match(/^\\/(?:grup|tenant)\\/([a-z0-9-]+)$/i);
    const gSlug = slugMatch ? slugMatch[1].toLowerCase() : null;
    seo = {
      canonicalPath: gSlug ? "/grup/" + gSlug : "/grup",
      title: gSlug ? "Ruang Grup " + gSlug + " — Kolaborasi Tertutup | logs.my.id" : "Grup & Komunitas — Ruang Catatan Tim, Keluarga & Kantor | logs.my.id",
      description: gSlug ? "Ruang kolaborasi tertutup " + gSlug + " di logs.my.id khusus anggota aktif." : "Kelola ruang catatan harian tertutup untuk keluarga, komunitas, tim kerja, kantor, dan UMKM dengan isolasi anggota aktif di logs.my.id.",
      ogType: "website",
      robots: gSlug ? "noindex, follow" : "index, follow",
      jsonLd: [orgSchema, workerBreadcrumb([{ name: "Beranda", path: "/" }, { name: "Grup", path: "/grup" }])],
      heading: gSlug ? "Ruang Grup Tertutup: " + gSlug : "Grup & Ruang Catatan Kolaboratif Tertutup — logs.my.id",
      lead: "Akses catatan kelompok terisolasi khusus untuk anggota aktif tanpa membocorkan nominal keuangan pribadi.",
      sections: [],
    };
  } else if (clean === "/panduan") {
    seo = {
      canonicalPath: "/panduan",
      title: "Panduan Mencatat Harian, Keuangan Rumah Tangga & UMKM | logs.my.id",
      description: "Pelajari cara memanfaatkan kalender 31 hari logs.my.id untuk mengatur belanja keluarga, kas warung UMKM, jadwal shift kerja, hingga catatan belajar mahasiswa.",
      ogType: "article",
      robots: "index, follow",
      jsonLd: [siteSchema, orgSchema, workerBreadcrumb([{ name: "Beranda", path: "/" }, { name: "Panduan Penggunaan", path: "/panduan" }])],
      heading: "Panduan Praktis Pencatatan Harian & Keuangan di logs.my.id",
      lead: "Alur pencatatan 60 detik untuk rumah tangga, pemilik UMKM, pekerja shift, pekerja lepas, dan mahasiswa rantau.",
      sections: [
        { heading: "Pemisahan Kas & Kategori Kustom", body: "Gunakan kategori kustom seperti Kulakan Bahan, Bensin Motor, atau Kebutuhan Anak agar laporan bulanan lebih bersih." },
      ],
    };
  } else if (clean === "/faq") {
    seo = {
      canonicalPath: "/faq",
      title: "Tanya Jawab (FAQ) Privasi, Kalender & Fitur — logs.my.id",
      description: "Jawaban lengkap seputar cara kerja kalender 31 hari logs.my.id, keamanan login Google, privasi data pribadi, moderasi /gariswaktu, dan ekspor CSV/JSON.",
      ogType: "website",
      robots: "index, follow",
      jsonLd: [siteSchema, orgSchema, workerBreadcrumb([{ name: "Beranda", path: "/" }, { name: "FAQ", path: "/faq" }]), faqSchema],
      heading: "Pertanyaan yang Sering Diajukan (FAQ) — logs.my.id",
      lead: "Jawaban atas pertanyaan umum seputar privasi bawaan, akun Google, /grup, /gariswaktu, dan ekspor data.",
      sections: WORKER_FAQ_ITEMS.map((f) => ({ heading: f.question, body: f.answer })),
    };
  } else if (clean === "/setupLogsMyId" || clean.startsWith("/setupLogsMyId/")) {
    seo = {
      canonicalPath: "/setupLogsMyId",
      title: "Setup — logs.my.id",
      description: "Halaman konfigurasi dan deploy internal.",
      ogType: "website",
      robots: "noindex, nofollow, noarchive",
      jsonLd: [],
      heading: "Halaman Setup Internal",
      lead: "Halaman ini tidak diindeks oleh mesin pencari.",
      sections: [],
    };
  } else if (clean === "/tentang" || clean === "/kontak" || clean === "/privasi" || clean === "/ketentuan" || clean === "/disclaimer") {
    const map = {
      "/tentang": ["Tentang logs.my.id — Misi & Arsitek Utama Andreas Wikan", "Mengenal visi logs.my.id sebagai jurnal harian dan pencatat keuangan kalender 31 hari yang tenang, privat secara bawaan, dan dirancang oleh Andreas Wikan.", "Tentang Kami"],
      "/kontak": ["Kontak Resmi & Dukungan Pengguna — logs.my.id", "Hubungi pengelola logs.my.id melalui email admin@logs.my.id untuk bantuan akun Google, permintaan ekspor/penghapusan data, atau pelaporan penyalahgunaan.", "Kontak"],
      "/privasi": ["Kebijakan Privasi & Perlindungan Data — logs.my.id", "Transparansi pemrosesan data Google Sign-In, penyimpanan catatan di Cloudflare D1, pembatasan IP ter-hash sesuai UU PDP, serta pengaturan cookie Google AdSense.", "Kebijakan Privasi"],
      "/ketentuan": ["Syarat & Ketentuan Penggunaan Layanan — logs.my.id", "Ketentuan resmi penggunaan aplikasi catatan harian logs.my.id, aturan halaman publik /@username, hak kepemilikan catatan pengguna, dan kebijakan anti-spam.", "Syarat & Ketentuan"],
      "/disclaimer": ["Disclaimer & Batasan Tanggung Jawab — logs.my.id", "Penafian resmi terkait sifat catatan pribadi keuangan maupun kesehatan pada logs.my.id serta batasan tanggung jawab atas konten publik pengguna.", "Disclaimer"],
    }[clean];
    seo = {
      canonicalPath: clean,
      title: map[0],
      description: map[1],
      ogType: "website",
      robots: "index, follow",
      jsonLd: [orgSchema, workerBreadcrumb([{ name: "Beranda", path: "/" }, { name: map[2], path: clean }])],
      heading: map[2] + " — logs.my.id",
      lead: map[1],
      sections: [],
    };
  } else {
    const pubMatch = clean.match(/^\\/@([a-z0-9][a-z0-9._-]{2,63})$/i);
    if (pubMatch) {
      const handle = pubMatch[1].toLowerCase();
      const row = await env.DB.prepare(
        "SELECT username, display_name, bio, calendar_public, timeline_public, suspended_at FROM users WHERE username = ? LIMIT 1"
      ).bind(handle).first().catch(() => null);
      const isPublic = Boolean(row && row.suspended_at === null && (Number(row.calendar_public) === 1 || Number(row.timeline_public) === 1));
      if (!isPublic) {
        seo = {
          canonicalPath: "/@" + handle,
          title: "@" + handle + " — Profil Privat | logs.my.id",
          description: "Halaman kalender dan catatan akun ini diatur privat oleh pemiliknya.",
          ogType: "website",
          robots: "noindex, nofollow",
          jsonLd: [],
          heading: "Akun @" + handle + " Bersifat Privat",
          lead: "Pemilik akun menjaga seluruh catatan tetap privat.",
          sections: [],
        };
      } else {
        const dName = String(row.display_name || ("@" + row.username));
        const bioStr = String(row.bio || "");
        const profileSchema = {
          "@context": "https://schema.org",
          "@type": "ProfilePage",
          name: dName + " (@" + row.username + ") — logs.my.id",
          url: "${SITE_ORIGIN}/@" + row.username,
          inLanguage: "id-ID",
          mainEntity: {
            "@type": "Person",
            name: dName,
            alternateName: "@" + row.username,
            ...(bioStr ? { description: bioStr } : {}),
          },
        };
        seo = {
          canonicalPath: "/@" + row.username,
          title: dName + " (@" + row.username + ") — logs.my.id",
          description: bioStr ? bioStr.slice(0, 115) + " — Catatan kalender publik @" + row.username + " di logs.my.id." : "Halaman kalender publik @" + row.username + " di logs.my.id.",
          ogType: "website",
          robots: "index, follow",
          jsonLd: [profileSchema, workerBreadcrumb([{ name: "Beranda", path: "/" }, { name: "@" + row.username, path: "/@" + row.username }])],
          heading: dName + " (@" + row.username + ")",
          lead: bioStr || "Kalender aktivitas publik opsional yang dikendalikan pemilik akun.",
          sections: [],
        };
      }
    }
  }

  const canonicalUrl = "${SITE_ORIGIN}" + (seo.canonicalPath === "/" ? "/" : seo.canonicalPath);
  const headTags = [
    "<title>" + workerEscapeText(seo.title) + "</title>",
    '<meta name="description" content="' + workerEscapeAttr(seo.description) + '" />',
    '<meta name="robots" content="' + workerEscapeAttr(seo.robots) + '" />',
    '<link rel="canonical" href="' + workerEscapeAttr(canonicalUrl) + '" />',
    '<meta property="og:type" content="' + workerEscapeAttr(seo.ogType) + '" />',
    '<meta property="og:site_name" content="${SITE_NAME}" />',
    '<meta property="og:locale" content="id_ID" />',
    '<meta property="og:locale:alternate" content="en_US" />',
    '<meta property="og:url" content="' + workerEscapeAttr(canonicalUrl) + '" />',
    '<meta property="og:title" content="' + workerEscapeAttr(seo.title) + '" />',
    '<meta property="og:description" content="' + workerEscapeAttr(seo.description) + '" />',
    '<meta property="og:image" content="${DEFAULT_OG_IMAGE}" />',
    '<meta property="og:image:alt" content="logs.my.id — Jurnal harian dan kalender 31 hari yang tenang" />',
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    '<meta name="twitter:title" content="' + workerEscapeAttr(seo.title) + '" />',
    '<meta name="twitter:description" content="' + workerEscapeAttr(seo.description) + '" />',
    '<meta name="twitter:image" content="${DEFAULT_OG_IMAGE}" />',
    '<meta name="twitter:image:alt" content="logs.my.id — Jurnal harian dan kalender 31 hari yang tenang" />',
    ...seo.jsonLd.map((s, idx) => '<script type="application/ld+json" data-seo-jsonld="' + idx + '">' + workerSafeJsonLd(s) + "</script>"),
  ].join("\\n    ");

  let out = htmlTemplate;
  out = out.replace(/<title>[\\s\\S]*?<\\/title>/i, "");
  out = out.replace(/<meta\\s+name="description"[\\s\\S]*?\\/>/gi, "");
  out = out.replace(/<meta\\s+name="robots"[\\s\\S]*?\\/>/gi, "");
  out = out.replace(/<link\\s+rel="canonical"[\\s\\S]*?\\/>/gi, "");
  out = out.replace(/<meta\\s+property="og:[^"]+"[\\s\\S]*?\\/>/gi, "");
  out = out.replace(/<meta\\s+name="twitter:[^"]+"[\\s\\S]*?\\/>/gi, "");
  out = out.replace(/<script[^>]*type="application\\/ld\\+json"[^>]*>[\\s\\S]*?<\\/script>/gi, "");
  out = out.replace("</head>", () => "    " + headTags + "\\n  </head>");

  const navLinks = [["/","Beranda"],["/gariswaktu","Garis Waktu"],["/grup","Grup"],["/panduan","Panduan"],["/faq","FAQ"],["/tentang","Tentang Kami"],["/privasi","Privasi"],["/kontak","Kontak"]]
    .map(([h, l]) => '<a href="' + h + '">' + workerEscapeText(l) + "</a>").join(" · ");
  const secHtml = seo.sections.map((s) => "<section><h2>" + workerEscapeText(s.heading) + "</h2><p>" + workerEscapeText(s.body) + "</p></section>").join("");
  const rootHtml = '<main data-ssr-preview="true" style="max-width:960px;margin:0 auto;padding:32px 20px;font-family:system-ui,-apple-system,sans-serif;color:#0f172a;line-height:1.6"><header><p><strong>logs.my.id</strong></p><nav aria-label="Navigasi utama">' + navLinks + "</nav></header><article><h1>" + workerEscapeText(seo.heading) + "</h1><p>" + workerEscapeText(seo.lead) + "</p>" + secHtml + "</article></main>";
  return out.replace(/<div id="root"><\\/div>/i, () => '<div id="root">' + rootHtml + "</div>");
}
`;
}
