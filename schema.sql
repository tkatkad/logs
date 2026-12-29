-- Cloudflare D1 Schema for logs.my.id
-- Database: logsmyid-db (ID: 3d154727-2bfe-4f7a-b653-f0dd236d3dce)
-- Direct end-user architecture (no multi-tenant domains, no public comment threads).
-- Run via: wrangler d1 execute logsmyid-db --remote --file=./schema.sql
-- Or let the Worker auto-bootstrap on first request via ensureSchema().

-- 1. Users (authenticated exclusively via Google Account)
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    google_sub TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    username TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL DEFAULT '',                 -- optional normalized digits (8-16), e.g. 08156677668
    alias_email_public INTEGER NOT NULL DEFAULT 0,  -- 1=allow /@username_gmail.com alias
    alias_phone_public INTEGER NOT NULL DEFAULT 0,  -- 1=allow /@08156677668 alias
    display_name TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    lang TEXT NOT NULL DEFAULT 'id',                -- 'id' | 'en'
    currency_code TEXT NOT NULL DEFAULT 'IDR',      -- ISO 4217 3-letter currency code (e.g. IDR, USD, SGD, EUR)
    calendar_public INTEGER NOT NULL DEFAULT 0,     -- 0=private, 1=public
    timeline_public INTEGER NOT NULL DEFAULT 0,     -- 0=private, 1=public
    hide_amounts_public INTEGER NOT NULL DEFAULT 1, -- 1=strip financial amounts on public view
    hide_menstrual_public INTEGER NOT NULL DEFAULT 1, -- 1=hide menstrual entries on public view (synced)
    hidden_categories_public TEXT NOT NULL DEFAULT '["menstrual"]', -- JSON array of categories hidden on public view
    enabled_categories TEXT NOT NULL DEFAULT '["makan","minum","belanja","uang_masuk","menstrual","pekerjaan","diary"]',
    custom_categories TEXT NOT NULL DEFAULT '[]',   -- JSON array of user-defined {id,label,color,amount_type}
    default_category_mode TEXT NOT NULL DEFAULT 'last_used', -- 'last_used' | 'most_used' | 'fixed'
    default_category TEXT NOT NULL DEFAULT 'diary',
    last_used_category TEXT NOT NULL DEFAULT '',
    admin_role TEXT NOT NULL DEFAULT 'none' CHECK (admin_role IN ('none','staff','founder')),
    staff_permissions TEXT NOT NULL DEFAULT '[]',   -- JSON array e.g. ["moderate_comments","suspend_users","view_users_groups"]
    allowed_tenant_ids TEXT NOT NULL DEFAULT '[]',  -- JSON array of special-access tenant IDs for staff
    suspended_at INTEGER DEFAULT NULL,
    suspended_reason TEXT NOT NULL DEFAULT '',
    suspended_by TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,                    -- unix epoch seconds
    updated_at INTEGER NOT NULL                     -- unix epoch seconds
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_unique ON users(phone) WHERE phone != '';

-- 2. Daily log entries (18 built-in + user-defined custom categories)
CREATE TABLE IF NOT EXISTS entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    entry_date TEXT NOT NULL,                       -- YYYY-MM-DD
    entry_time TEXT NOT NULL,                       -- HH:mm (24h)
    category TEXT NOT NULL DEFAULT 'diary',         -- built-in category or custom_* id
    amount REAL NOT NULL DEFAULT 0,                 -- numeric amount in user's currency_code (non-negative)
    note TEXT NOT NULL,                             -- entry text (max 500 chars)
    is_public INTEGER NOT NULL DEFAULT 0,           -- 0=private by default, 1=opt-in public when profile allows
    reader_count INTEGER NOT NULL DEFAULT 0,        -- unique real-human reads via interaction beacon
    network_hash BLOB DEFAULT NULL,                 -- 8-byte HMAC-SHA256(NETWORK_SALT, IP prefix) for anti-spam only
    created_at INTEGER NOT NULL,                    -- unix epoch seconds
    updated_at INTEGER NOT NULL,                    -- unix epoch seconds
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_entries_user_date ON entries(user_id, entry_date, entry_time);
CREATE INDEX IF NOT EXISTS idx_entries_user_cat ON entries(user_id, category, entry_date);
CREATE INDEX IF NOT EXISTS idx_entries_net_created ON entries(network_hash, created_at) WHERE network_hash IS NOT NULL;

-- 3. Server-side user sessions (stores SHA-256 hash of bearer/cookie token only)
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,                    -- unix epoch seconds
    created_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

-- 4. Anti-spam & rate limiting buckets (no raw IP stored)
CREATE TABLE IF NOT EXISTS rate_limits (
    bucket_key TEXT PRIMARY KEY,
    hits INTEGER NOT NULL DEFAULT 0,
    reset_at INTEGER NOT NULL                       -- unix epoch seconds
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_reset ON rate_limits(reset_at);

-- 5. Key-value app settings
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

INSERT OR IGNORE INTO settings (key, value) VALUES ('schema_version', '6');
INSERT OR IGNORE INTO settings (key, value) VALUES ('site_domain', 'logs.my.id');

-- ============================================================================
-- BAGIAN A — FONDASI GRUP (TIM / GRUP / KANTOR / KOMUNITAS / PERUSAHAAN)
-- ============================================================================

-- 6. Tenants (wadah /grup; mempertahankan nama tabel/kolom tenant_id untuk keamanan migrasi)
CREATE TABLE IF NOT EXISTS tenants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('company','group','team')),
    group_type TEXT NOT NULL DEFAULT 'tim' CHECK (group_type IN ('tim','grup','kantor','komunitas','perusahaan')),
    description TEXT NOT NULL DEFAULT '',
    visibility_default TEXT NOT NULL DEFAULT 'tenant' CHECK (visibility_default IN ('tenant','friends','public')),
    owner_user_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL,                    -- unix epoch seconds
    updated_at INTEGER NOT NULL,                    -- unix epoch seconds
    archived_at INTEGER DEFAULT NULL,
    FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_tenants_slug ON tenants(slug);
CREATE INDEX IF NOT EXISTS idx_tenants_owner ON tenants(owner_user_id);

-- 7. Tenant members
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

-- 8. Tenant invites (minimal token-hashed invite table for pending/external users)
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

-- ============================================================================
-- BAGIAN B — TIMELINE /GARISWAKTU & KOMENTAR MODERASI DUA LAPIS
-- ============================================================================

-- 9. Minimal friendships table (supports visibility_scope = 'friends')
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

-- 10. Garis Waktu cards (replaces /jejak-harian; strictly anonymous in API/UI)
CREATE TABLE IF NOT EXISTS gariswaktu_cards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,                       -- server-only, never exposed in /gariswaktu
    tenant_id INTEGER DEFAULT NULL,                 -- nullable for public/friends scope
    visibility_scope TEXT NOT NULL DEFAULT 'public' CHECK (visibility_scope IN ('public','friends','tenant')),
    entry_date TEXT NOT NULL,                       -- YYYY-MM-DD server-only
    role TEXT NOT NULL,                             -- closed allowlist
    alias TEXT NOT NULL,                            -- generated e.g. "Karyawan · #27"
    date_label TEXT NOT NULL,                       -- coarse label e.g. "Jumat, Desember"
    entries_json TEXT NOT NULL,                     -- JSON array of 2-4 {time,category,category_label,text}
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','hidden')),
    report_count INTEGER NOT NULL DEFAULT 0,
    hidden_reason TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,                    -- unix epoch seconds
    updated_at INTEGER NOT NULL,                    -- unix epoch seconds
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_gariswaktu_scope_updated ON gariswaktu_cards(visibility_scope, tenant_id, status, updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_gariswaktu_tenant_status ON gariswaktu_cards(tenant_id, status, visibility_scope, updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_gariswaktu_user_created ON gariswaktu_cards(user_id, created_at DESC);

-- 11. Garis Waktu reports (deduplicated via HMAC network hash)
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

-- 12. Timeline comments (login required + two-layer moderation: founder/tenant admin + entry owner)
CREATE TABLE IF NOT EXISTS timeline_comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id INTEGER DEFAULT NULL,                 -- nullable for public/friends
    card_id INTEGER NOT NULL,
    owner_user_id INTEGER NOT NULL,                 -- server-only (entry owner)
    author_user_id INTEGER NOT NULL,                -- commenter user_id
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

-- 13. Moderation audit logs (explicit actor_scope trail)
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

-- ============================================================================
-- BAGIAN C — HIERARKI ADMIN (FOUNDER VS ADMIN PEGAWAI) & WAJIB 2FA TOTP
-- ============================================================================

-- 14. Admin accounts & mandatory TOTP 2FA state
CREATE TABLE IF NOT EXISTS admin_accounts (
    admin_key TEXT PRIMARY KEY,                     -- 'founder:root' or 'user:<id>'
    role TEXT NOT NULL CHECK (role IN ('founder','staff')),
    user_id INTEGER DEFAULT NULL,
    email TEXT NOT NULL DEFAULT '',
    passcode_hash TEXT NOT NULL DEFAULT '',         -- scrypt salt:hash (optional bootstrap/staff passcode)
    totp_secret_enc TEXT NOT NULL DEFAULT '',       -- AES-GCM encrypted Base32 secret
    pending_totp_secret_enc TEXT NOT NULL DEFAULT '',
    totp_enabled INTEGER NOT NULL DEFAULT 0,
    last_totp_step INTEGER NOT NULL DEFAULT -1,
    recovery_hashes_json TEXT NOT NULL DEFAULT '[]',-- SHA-256 hashes of one-time recovery codes
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 15. Admin sessions (separated from user sessions; requires 2fa_verified=1)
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

-- 16. Admin audit logs (all critical actions with mandatory reason)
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

-- 17. Real human reader deduplication hits (salted hash of IP prefix + entry + UTC date, no raw IP)
CREATE TABLE IF NOT EXISTS entry_reader_hits (
    dedup_key TEXT PRIMARY KEY,
    entry_id INTEGER NOT NULL,
    viewed_date TEXT NOT NULL,                      -- YYYY-MM-DD (UTC)
    created_at INTEGER NOT NULL,
    FOREIGN KEY (entry_id) REFERENCES entries(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_entry_reader_hits_entry ON entry_reader_hits(entry_id);
CREATE INDEX IF NOT EXISTS idx_entry_reader_hits_date ON entry_reader_hits(viewed_date);



