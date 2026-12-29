import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { injectSeoIntoHtml } from './src/seo/routeSeo.ts';
import {
  getLogsWorkerSource,
  LOGS_DB_ID,
  LOGS_DB_NAME,
  LOGS_SCHEMA_VERSION,
  LOGS_WORKER_VERSION,
  SCHEMA_SQL_CONTENT,
  WRANGLER_TOML_CONTENT,
} from './server/logsWorker.ts';
import {
  evaluateEnvReadiness,
  formatReadinessLogLines,
} from './server/envReadiness.ts';
import {
  ADMIN_MODERATION_ACTIONS,
  checkSafeText,
  COMMENT_ADMIN_STATUS_SET,
  filterDayEntriesForTimeline,
  formatCoarseDateLabel,
  GARISWAKTU_REPORT_REASONS,
  GARISWAKTU_RULES,
  generateAnonymousAlias,
  GROUP_TYPE_SET,
  inferGroupTypeFromKind,
  isCommentVisiblePublicly,
  isEmailAdmin,
  isValidGarisWaktuRole,
  isValidTenantSlug,
  mapGroupTypeToKind,
  OWNER_MODERATION_ACTIONS,
  sanitizeTenantSlug,
  sendAutoHideAlert,
  TENANT_KIND_SET,
  TENANT_ROLE_SET,
  TENANT_VISIBILITY_SET,
  type CommentAdminStatus,
  type CommentOwnerStatus,
  type GarisWaktuRole,
  type GroupType,
  type ModerationActorScope,
  type SafeTimelineEntry,
  type TenantKind,
  type TenantMemberRole,
  type TenantMemberStatus,
  type TenantVisibility,
} from './server/gariswaktuRules.ts';
import {
  buildOtpAuthUri,
  consumeRecoveryCode,
  decryptSecret,
  encryptSecret,
  generateQrDataUrl,
  generateRecoveryCodes,
  generateTotpSecret,
  hashPasscode,
  verifyPasscode,
  verifyTotpCode,
} from './server/totp.ts';
import {
  buildEarlyAdopterUsers,
  EARLY_ADOPTER_GROUPS,
  EARLY_ADOPTER_TIMELINE_CARDS,
} from './server/earlyAdopters.ts';
import { buildSeedPack } from './server/seedPackGenerator.ts';
import {
  csvSafeCellEnhanced,
  detectDangerousHtmlOrJs,
  sanitizeSafeAvatarUrl,
  stripUnsafeControlChars,
  validateEntryNoteInput,
  validateProfileTextField,
} from './server/inputSecurity.ts';

type BuiltInCategory =
  | 'makan'
  | 'minum'
  | 'belanja'
  | 'uang_masuk'
  | 'menstrual'
  | 'pekerjaan'
  | 'diary'
  | 'olahraga'
  | 'tidur'
  | 'kesehatan'
  | 'ibadah'
  | 'mood'
  | 'belajar'
  | 'transport'
  | 'tagihan'
  | 'tabungan'
  | 'hobi'
  | 'keluarga';

type CategoryColorKey =
  | 'emerald'
  | 'sky'
  | 'indigo'
  | 'violet'
  | 'pink'
  | 'rose'
  | 'orange'
  | 'amber'
  | 'teal'
  | 'cyan'
  | 'lime'
  | 'slate';

type CategoryAmountType = 'expense' | 'income' | 'none';

interface CustomCategory {
  id: string;
  label: string;
  color: CategoryColorKey;
  amount_type: CategoryAmountType;
}

type DiaryCategory = BuiltInCategory | string;

type DefaultCategoryMode = 'last_used' | 'most_used' | 'fixed';

type AdminRole = 'none' | 'staff' | 'founder';
type StaffPermission = 'moderate_comments' | 'suspend_users' | 'view_users_groups';

interface UserRow {
  id: number;
  google_sub: string;
  email: string;
  username: string;
  phone: string;
  alias_email_public: boolean;
  alias_phone_public: boolean;
  display_name: string;
  bio: string;
  avatar_url: string;
  lang: 'id' | 'en';
  currency_code: string;
  calendar_public: boolean;
  timeline_public: boolean;
  hide_amounts_public: boolean;
  hide_menstrual_public: boolean;
  hidden_categories_public: DiaryCategory[];
  enabled_categories: DiaryCategory[];
  custom_categories: CustomCategory[];
  default_category_mode: DefaultCategoryMode;
  default_category: DiaryCategory;
  last_used_category: DiaryCategory | null;
  admin_role: AdminRole;
  staff_permissions: StaffPermission[];
  allowed_tenant_ids: number[];
  suspended_at: number | null;
  suspended_reason: string;
  suspended_by: string;
  created_at: number;
  updated_at: number;
}

interface EntryRow {
  id: number;
  user_id: number;
  entry_date: string;
  entry_time: string;
  category: DiaryCategory;
  amount: number;
  note: string;
  is_public: boolean;
  reader_count: number;
  created_at: number;
  updated_at: number;
}

interface SessionRow {
  token_hash: string;
  user_id: number;
  expires_at: number;
  created_at: number;
}

const PORT = 3000;
const HOST = '0.0.0.0';

const GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || '').trim();
const TURNSTILE_SITE_KEY = (process.env.TURNSTILE_SITE_KEY || '').trim();
const TURNSTILE_SECRET_KEY = (process.env.TURNSTILE_SECRET_KEY || '').trim();
const NETWORK_SALT = (process.env.NETWORK_SALT || '').trim();
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || '').trim();
const ADMIN_SECRET = (process.env.ADMIN_SECRET || '').trim();
const DEMO_LOGIN_ENABLED = process.env.DEMO_LOGIN_ENABLED !== 'false';
const DEMO_GOOGLE_SUB = '__demo_user_logs_my_id__';
const DEMO_USER_EMAIL = 'nadiademo@gmail.com';
const EPHEMERAL_SALT = crypto.randomBytes(32).toString('hex');
const TOTP_ENC_SEED = (process.env.SESSION_SECRET || '').trim() || EPHEMERAL_SALT;
const ADMIN_SESSION_TTL_SEC = 60 * 60 * 8;
const STAFF_PERMISSION_SET = new Set<StaffPermission>([
  'moderate_comments',
  'suspend_users',
  'view_users_groups',
]);
const DEFAULT_STAFF_PERMISSIONS: StaffPermission[] = [
  'moderate_comments',
  'suspend_users',
  'view_users_groups',
];

const DEFAULT_ENABLED_CATEGORIES: DiaryCategory[] = [
  'makan',
  'minum',
  'belanja',
  'uang_masuk',
  'menstrual',
  'pekerjaan',
  'diary',
];

const ALLOWED_CATEGORIES = new Set<string>([
  'makan',
  'minum',
  'belanja',
  'uang_masuk',
  'menstrual',
  'pekerjaan',
  'diary',
  'olahraga',
  'tidur',
  'kesehatan',
  'ibadah',
  'mood',
  'belajar',
  'transport',
  'tagihan',
  'tabungan',
  'hobi',
  'keluarga',
]);

const ALLOWED_CUSTOM_COLORS = new Set<CategoryColorKey>([
  'emerald',
  'teal',
  'cyan',
  'sky',
  'indigo',
  'violet',
  'pink',
  'rose',
  'orange',
  'amber',
  'lime',
  'slate',
]);

const ALLOWED_AMOUNT_TYPES = new Set<CategoryAmountType>(['expense', 'income', 'none']);
const MAX_CUSTOM_CATEGORIES = 30;
const ALLOWED_DEFAULT_MODES = new Set<DefaultCategoryMode>(['last_used', 'most_used', 'fixed']);

const RESERVED_USERNAMES = new Set([
  'admin',
  'api',
  'app',
  'auth',
  'blog',
  'diary',
  'help',
  'home',
  'login',
  'logout',
  'logs',
  'privacy',
  'public',
  'root',
  'settings',
  'setup',
  'signin',
  'signup',
  'support',
  'terms',
  'tentang',
  'kontak',
  'privasi',
  'ketentuan',
  'disclaimer',
  'faq',
  'panduan',
  'gariswaktu',
  'jejak-harian',
  'group',
  'groups',
  'grup',
  'grups',
  'tenant',
  'tenants',
  'sitemap',
  'robots',
]);

const SESSION_TTL_SEC = 60 * 60 * 24 * 30;

// ===== Bagian A & B in-memory row interfaces (mirroring schema.sql v4) =====
interface TenantRow {
  id: number;
  slug: string;
  name: string;
  kind: TenantKind;
  group_type: GroupType;
  description: string;
  visibility_default: TenantVisibility;
  owner_user_id: number;
  created_at: number;
  updated_at: number;
  archived_at: number | null;
}

interface TenantMemberRow {
  id: number;
  tenant_id: number;
  user_id: number;
  role: TenantMemberRole;
  status: TenantMemberStatus;
  invited_by: number | null;
  joined_at: number | null;
  removed_at: number | null;
  updated_at: number;
}

interface TenantInviteRow {
  id: number;
  tenant_id: number;
  invitee_email_or_user_id: string;
  token_hash: string;
  role: TenantMemberRole;
  expires_at: number;
  accepted_at: number | null;
  created_at: number;
}

interface TimelineCardRow {
  id: number;
  user_id: number;
  tenant_id: number | null;
  visibility_scope: TenantVisibility;
  entry_date: string;
  role: GarisWaktuRole;
  alias: string;
  date_label: string;
  entries: SafeTimelineEntry[];
  status: 'active' | 'hidden';
  report_count: number;
  hidden_reason: string;
  created_at: number;
  updated_at: number;
}

interface TimelineReportRow {
  card_id: number;
  reporter_hash: string;
  reason: string;
  created_at: number;
}

interface TimelineCommentRow {
  id: number;
  tenant_id: number | null;
  card_id: number;
  owner_user_id: number;
  author_user_id: number;
  body_text: string;
  admin_status: CommentAdminStatus;
  owner_status: CommentOwnerStatus;
  created_at: number;
  updated_at: number;
  moderated_at: number | null;
  moderated_by: string;
  published_at: number | null;
}

interface ModerationAuditRow {
  id: number;
  comment_id: number;
  tenant_id: number | null;
  card_id: number;
  actor_user_id: number | null;
  actor_label: string;
  actor_scope: ModerationActorScope;
  action: string;
  prev_status: string;
  next_status: string;
  created_at: number;
}

interface AdminAccountRow {
  admin_key: string; // 'founder:root' | 'user:<id>'
  role: 'founder' | 'staff';
  user_id: number | null;
  email: string;
  passcode_hash: string;
  totp_secret_enc: string;
  pending_totp_secret_enc: string;
  totp_enabled: boolean;
  last_totp_step: number;
  recovery_hashes: string[];
  updated_at: number;
}

interface AdminSessionRow {
  token_hash: string;
  admin_key: string;
  role: 'founder' | 'staff';
  two_factor_verified: boolean;
  last_step_up_at: number;
  expires_at: number;
  created_at: number;
}

interface AdminAuditLogRow {
  id: number;
  actor_admin_key: string;
  actor_label: string;
  actor_role: 'founder' | 'staff';
  action: string;
  target_type: 'user' | 'tenant' | 'comment' | '2fa' | 'staff' | 'auth';
  target_id: string;
  reason: string;
  details: Record<string, unknown>;
  created_at: number;
}

// In-memory Node.js store mirroring the D1 schema (logsmyid-db) for local preview
let nextUserId = 1;
let nextEntryId = 1;
let nextTenantId = 1;
let nextTenantMemberId = 1;
let nextTenantInviteId = 1;
let nextTimelineCardId = 1;
let nextTimelineCommentId = 1;
let nextAuditId = 1;
let nextAdminAuditId = 1;
const usersStore = new Map<number, UserRow>();
const entriesStore = new Map<number, EntryRow>();
const entryReaderHitsStore = new Set<string>(); // `${netHash}:${entryId}:${YYYY-MM-DD}`
const sessionsStore = new Map<string, SessionRow>();
const rateLimitsStore = new Map<string, { hits: number; reset_at: number }>();
const tenantsStore = new Map<number, TenantRow>();
const tenantMembersStore = new Map<string, TenantMemberRow>(); // `${tenant_id}:${user_id}`
const tenantInvitesStore = new Map<number, TenantInviteRow>();
const userFriendsStore = new Set<string>(); // `${user_id}:${friend_user_id}`
const timelineCardsStore = new Map<number, TimelineCardRow>();
const timelineReportsStore = new Map<string, TimelineReportRow>();
const timelineCommentsStore = new Map<number, TimelineCommentRow>();
const moderationAuditStore: ModerationAuditRow[] = [];
const adminAccountsStore = new Map<string, AdminAccountRow>();
const adminSessionsStore = new Map<string, AdminSessionRow>();
const adminAuditLogsStore: AdminAuditLogRow[] = [];

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function getIpPrefix(ip: string): string {
  const raw = String(ip || '').split(',')[0].trim().toLowerCase();
  if (!raw) return '';
  if (raw.includes(':')) {
    const parts = raw.split(':');
    const out: string[] = [];
    for (let i = 0; i < 4; i++) out.push((parts[i] || '0').padStart(4, '0'));
    return `${out.join(':')}::/64`;
  }
  const oct = raw.split('.');
  if (oct.length >= 3) return `${oct.slice(0, 3).join('.')}.0/24`;
  return '';
}

function hashNetwork(req: express.Request): string {
  const ip = String(req.get('cf-connecting-ip') || req.get('x-forwarded-for') || req.ip || '');
  const prefix = getIpPrefix(ip);
  if (!prefix) return '';
  return crypto
    .createHmac('sha256', NETWORK_SALT || EPHEMERAL_SALT)
    .update(prefix)
    .digest()
    .subarray(0, 8)
    .toString('hex');
}

function checkRateLimit(bucketKey: string, maxHits: number, windowSec: number): boolean {
  const t = nowSec();
  const existing = rateLimitsStore.get(bucketKey);
  if (!existing || existing.reset_at <= t) {
    rateLimitsStore.set(bucketKey, { hits: 1, reset_at: t + windowSec });
    return true;
  }
  if (existing.hits + 1 > maxHits) return false;
  existing.hits += 1;
  return true;
}

function getCookie(req: express.Request, name: string): string {
  const header = req.get('Cookie') || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return '';
      }
    }
  }
  return '';
}

function getBearerToken(req: express.Request): string {
  const auth = req.get('Authorization') || '';
  const m = auth.match(/^Bearer\s+([A-Za-z0-9_-]{32,128})$/);
  return m ? m[1] : '';
}

function getSessionUser(req: express.Request): { user: UserRow; tokenHash: string } | null {
  const token = getBearerToken(req) || getCookie(req, 'logs_session');
  if (!token) return null;
  const hash = sha256Hex(token);
  const sess = sessionsStore.get(hash);
  if (!sess || sess.expires_at <= nowSec()) {
    sessionsStore.delete(hash);
    return null;
  }
  const user = usersStore.get(sess.user_id);
  if (!user || user.suspended_at !== null) {
    if (user?.suspended_at !== null) sessionsStore.delete(hash);
    return null;
  }
  return { user, tokenHash: hash };
}

function isSameOriginMutation(req: express.Request): boolean {
  if (getBearerToken(req)) return true;
  const origin = req.get('Origin');
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host;
    const reqHost = (req.get('X-Forwarded-Host') || req.get('Host') || '').split(',')[0].trim();
    return Boolean(reqHost && originHost === reqHost);
  } catch {
    return false;
  }
}

function sanitizeUsername(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 28);
}

function isValidUsername(u: string): boolean {
  return /^[a-z0-9][a-z0-9_]{2,27}$/.test(u) && !RESERVED_USERNAMES.has(u);
}

function isValidDateStr(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isValidTimeStr(s: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

function csvSafeCell(val: unknown): string {
  return csvSafeCellEnhanced(val);
}

function emailToAlias(email: string): string {
  return String(email || '')
    .trim()
    .toLowerCase()
    .replace('@', '_')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 64);
}

function normalizePhoneDigits(raw: string): string {
  const trimmed = String(raw || '').trim();
  let digits = trimmed.replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('00') && digits.length > 4) {
    digits = digits.slice(2);
  }
  if (!trimmed.startsWith('+') && digits.startsWith('0')) {
    return `62${digits.replace(/^0+/, '')}`.slice(0, 16);
  }
  return digits.slice(0, 16);
}

function phoneLookupCandidates(raw: string): string[] {
  const canonical = normalizePhoneDigits(raw);
  if (!canonical) return [];
  const list = [canonical];
  if (canonical.startsWith('62') && canonical.length >= 10) {
    const legacy = `0${canonical.slice(2)}`;
    if (!list.includes(legacy)) list.push(legacy);
  }
  return list;
}

function isValidPhoneAlias(raw: string): boolean {
  const digits = normalizePhoneDigits(raw);
  return digits.length === 0 || (digits.length >= 8 && digits.length <= 16);
}

function sanitizeCurrencyCode(raw: unknown): string {
  const code = String(raw || '').trim().toUpperCase().replace(/[^A-Z]/g, '');
  return /^[A-Z]{3}$/.test(code) ? code : 'IDR';
}

function sanitizeCustomCategories(raw: unknown): CustomCategory[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CustomCategory[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = String(obj.id || '').trim().toLowerCase();
    const label = stripUnsafeControlChars(obj.label || '', false)
      .replace(/[<>]/g, '')
      .slice(0, 32);
    if (!/^custom_[a-z0-9_]{1,40}$/.test(id) || !label || seen.has(id)) continue;
    const danger = detectDangerousHtmlOrJs(label, { strictNoAngleBrackets: true, blockAllDataUris: true });
    if (!danger.safe) continue;
    const colorRaw = String(obj.color || 'emerald').trim() as CategoryColorKey;
    const color = ALLOWED_CUSTOM_COLORS.has(colorRaw) ? colorRaw : 'emerald';
    const typeRaw = String(obj.amount_type || 'expense').trim() as CategoryAmountType;
    const amount_type = ALLOWED_AMOUNT_TYPES.has(typeRaw) ? typeRaw : 'expense';
    seen.add(id);
    out.push({ id, label, color, amount_type });
    if (out.length >= MAX_CUSTOM_CATEGORIES) break;
  }
  return out;
}

function isAllowedCategoryForUser(category: string, user: UserRow): boolean {
  if (ALLOWED_CATEGORIES.has(category)) return true;
  return user.custom_categories.some((c) => c.id === category);
}

function getCategoryAmountTypeForUser(category: string, user: UserRow): CategoryAmountType {
  if (category === 'uang_masuk') return 'income';
  if (ALLOWED_CATEGORIES.has(category)) return 'expense';
  const custom = user.custom_categories.find((c) => c.id === category);
  return custom ? custom.amount_type : 'expense';
}

function sanitizeAmount(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(1_000_000_000, Math.round(n * 100) / 100);
}

function sanitizeEnabledCategories(raw: unknown, customCats: CustomCategory[] = []): DiaryCategory[] {
  if (!Array.isArray(raw)) return [...DEFAULT_ENABLED_CATEGORIES];
  const customSet = new Set(customCats.map((c) => c.id));
  const out: DiaryCategory[] = [];
  for (const item of raw) {
    const c = String(item || '').trim() as DiaryCategory;
    if ((ALLOWED_CATEGORIES.has(c) || customSet.has(c)) && !out.includes(c)) out.push(c);
  }
  return out.length > 0 ? out : [...DEFAULT_ENABLED_CATEGORIES];
}

function sanitizeHiddenCategories(raw: unknown, customCats: CustomCategory[] = []): DiaryCategory[] {
  if (!Array.isArray(raw)) return ['menstrual'];
  const customSet = new Set(customCats.map((c) => c.id));
  const out: DiaryCategory[] = [];
  for (const item of raw) {
    const c = String(item || '').trim() as DiaryCategory;
    if ((ALLOWED_CATEGORIES.has(c) || customSet.has(c)) && !out.includes(c)) out.push(c);
  }
  return out;
}

function sanitizePublicIdentifier(raw: string): string {
  const s = String(raw || '').trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(s)) return '';
  if (s.includes('..') || s.endsWith('.')) return '';
  return s;
}

function buildPublicAliases(u: UserRow): string[] {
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

function resolveEffectiveAdminRole(u: UserRow): AdminRole {
  if (isEmailAdmin(u.email, ADMIN_EMAILS) || u.admin_role === 'founder') return 'founder';
  return u.admin_role === 'staff' ? 'staff' : 'none';
}

function formatPublicUser(u: UserRow) {
  const effectiveRole = resolveEffectiveAdminRole(u);
  return {
    id: u.id,
    email: u.email,
    username: u.username,
    phone: u.phone,
    alias_email_public: u.alias_email_public,
    alias_phone_public: u.alias_phone_public,
    display_name: u.display_name,
    bio: u.bio,
    avatar_url: sanitizeSafeAvatarUrl(u.avatar_url),
    lang: u.lang,
    currency_code: u.currency_code,
    calendar_public: u.calendar_public,
    timeline_public: u.timeline_public,
    hide_amounts_public: u.hide_amounts_public,
    hide_menstrual_public: u.hidden_categories_public.includes('menstrual'),
    hidden_categories_public: u.hidden_categories_public,
    enabled_categories: u.enabled_categories,
    custom_categories: u.custom_categories,
    default_category_mode: u.default_category_mode,
    default_category: u.default_category,
    last_used_category: u.last_used_category,
    created_at: u.created_at,
    admin_role: effectiveRole,
    staff_permissions: effectiveRole === 'staff' ? u.staff_permissions : [],
    allowed_tenant_ids: effectiveRole === 'staff' ? u.allowed_tenant_ids : [],
    suspended: u.suspended_at !== null,
    is_admin: effectiveRole === 'founder',
  };
}

function findUserByUsername(uname: string): UserRow | undefined {
  for (const u of usersStore.values()) {
    if (u.username === uname) return u;
  }
  return undefined;
}

function findUserByPhone(phone: string, excludeUserId?: number): UserRow | undefined {
  const candidates = new Set(phoneLookupCandidates(phone));
  if (candidates.size === 0) return undefined;
  for (const u of usersStore.values()) {
    if (u.id === excludeUserId) continue;
    if (u.phone && (candidates.has(u.phone) || candidates.has(normalizePhoneDigits(u.phone)))) {
      return u;
    }
  }
  return undefined;
}

function resolveUserByPublicIdentifier(rawIdentifier: string): UserRow | undefined {
  const id = sanitizePublicIdentifier(rawIdentifier);
  if (!id) return undefined;

  // 1. Primary @username
  const byUsername = findUserByUsername(id);
  if (byUsername) return byUsername;

  // 2. Opt-in email alias (@username_gmail.com)
  for (const u of usersStore.values()) {
    if (u.alias_email_public && emailToAlias(u.email) === id) {
      return u;
    }
  }

  // 3. Opt-in phone alias (canonical @628156677668 or legacy @08156677668)
  if (/^\d{8,16}$/.test(id)) {
    const candidates = new Set(phoneLookupCandidates(id));
    for (const u of usersStore.values()) {
      if (
        u.alias_phone_public &&
        u.phone &&
        (candidates.has(u.phone) || candidates.has(normalizePhoneDigits(u.phone)))
      ) {
        return u;
      }
    }
  }

  return undefined;
}

function findUserByGoogleSub(sub: string): UserRow | undefined {
  for (const u of usersStore.values()) {
    if (u.google_sub === sub) return u;
  }
  return undefined;
}

function seedDemoUserEntries(userId: number, ts: number): void {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const maxDay = Math.max(1, Math.min(now.getDate(), 28));
  const mm = String(m).padStart(2, '0');
  const dk = (offsetFromToday: number) => {
    const day = Math.max(1, Math.min(maxDay - offsetFromToday, 28));
    return `${y}-${mm}-${String(day).padStart(2, '0')}`;
  };

  const samples: Array<{
    date: string;
    time: string;
    category: DiaryCategory;
    amount: number;
    note: string;
    is_public: boolean;
  }> = [
    { date: dk(0), time: '06:30', category: 'ibadah', amount: 0, note: 'Salat subuh & doa pagi sebelum mulai aktivitas.', is_public: true },
    { date: dk(0), time: '07:15', category: 'olahraga', amount: 0, note: 'Jogging ringan 3 km di taman kompleks.', is_public: true },
    { date: dk(0), time: '08:20', category: 'makan', amount: 22000, note: 'Sarapan nasi uduk telur balado.', is_public: true },
    { date: dk(0), time: '09:40', category: 'minum', amount: 18000, note: 'Es kopi susu gula aren less sugar.', is_public: true },
    { date: dk(0), time: '11:00', category: 'pekerjaan', amount: 0, note: 'Review jadwal mingguan & kirim laporan klien.', is_public: true },
    { date: dk(0), time: '20:30', category: 'diary', amount: 0, note: 'Hari cukup produktif, badan terasa lebih segar setelah olahraga pagi.', is_public: false },
    { date: dk(1), time: '12:30', category: 'makan', amount: 35000, note: 'Makan siang ayam bakar + es teh tawar.', is_public: true },
    { date: dk(1), time: '15:10', category: 'belajar', amount: 0, note: 'Membaca 25 halaman buku catatan kebiasaan harian.', is_public: true },
    { date: dk(1), time: '18:45', category: 'belanja', amount: 128000, note: 'Belanja buah, sayur, dan kebutuhan dapur.', is_public: true },
    { date: dk(2), time: '09:00', category: 'uang_masuk', amount: 1500000, note: 'Pembayaran proyek desain kalender digital.', is_public: true },
    { date: dk(2), time: '09:30', category: 'tabungan', amount: 500000, note: 'Sisihkan ke rekening tabungan darurat.', is_public: true },
    { date: dk(2), time: '16:20', category: 'pekerjaan', amount: 0, note: 'Rapat koordinasi tim & rapikan catatan revisi.', is_public: true },
    { date: dk(3), time: '08:10', category: 'menstrual', amount: 0, note: 'Hari ke-1, istirahat cukup & minum air hangat.', is_public: true },
    { date: dk(3), time: '13:00', category: 'makan', amount: 28000, note: 'Soto ayam bening hangat untuk makan siang.', is_public: true },
    { date: dk(3), time: '17:45', category: 'tagihan', amount: 420000, note: 'Bayar tagihan listrik & internet bulanan.', is_public: true },
    { date: dk(4), time: '19:30', category: 'belanja', amount: 85000, note: 'Beli buku catatan saku & pulpen gel.', is_public: true },
    { date: dk(4), time: '21:15', category: 'diary', amount: 0, note: 'Mencatat ide rencana liburan singkat akhir bulan.', is_public: true },
    { date: dk(5), time: '07:00', category: 'olahraga', amount: 0, note: 'Peregangan & yoga 20 menit di rumah.', is_public: true },
    { date: dk(5), time: '10:15', category: 'minum', amount: 22000, note: 'Matcha latte hangat saat bekerja dari meja.', is_public: true },
  ];

  for (const s of samples) {
    const entry: EntryRow = {
      id: nextEntryId++,
      user_id: userId,
      entry_date: s.date,
      entry_time: s.time,
      category: s.category,
      amount: s.amount,
      note: s.note,
      is_public: s.is_public,
      reader_count: 0,
      created_at: ts,
      updated_at: ts,
    };
    entriesStore.set(entry.id, entry);
  }
}

function ensureDemoUser(): UserRow {
  const existing = findUserByGoogleSub(DEMO_GOOGLE_SUB);
  if (existing) return existing;

  const ts = nowSec();
  let username = 'nadiademo';
  if (findUserByUsername(username)) {
    username = `nadiademo_${crypto.randomInt(100, 999)}`;
  }
  const demoPhone = findUserByPhone('08156677668') ? '' : '08156677668';
  const user: UserRow = {
    id: nextUserId++,
    google_sub: DEMO_GOOGLE_SUB,
    email: DEMO_USER_EMAIL,
    username,
    phone: demoPhone,
    alias_email_public: true,
    alias_phone_public: Boolean(demoPhone),
    display_name: 'Nadia Pratama (Demo)',
    bio: 'Akun contoh logs.my.id untuk mencoba panel pengguna, 18 kategori, alias publik, dan kontrol privasi.',
    avatar_url: '',
    lang: 'id',
    currency_code: 'IDR',
    calendar_public: true,
    timeline_public: true,
    hide_amounts_public: false,
    hide_menstrual_public: true,
    hidden_categories_public: ['menstrual', 'tagihan'],
    enabled_categories: [
      'makan',
      'minum',
      'belanja',
      'uang_masuk',
      'menstrual',
      'pekerjaan',
      'diary',
      'olahraga',
      'ibadah',
      'belajar',
      'tagihan',
      'tabungan',
    ],
    custom_categories: [],
    default_category_mode: 'last_used',
    default_category: 'makan',
    last_used_category: 'minum',
    admin_role: 'none',
    staff_permissions: [],
    allowed_tenant_ids: [],
    suspended_at: null,
    suspended_reason: '',
    suspended_by: '',
    created_at: ts,
    updated_at: ts,
  };
  usersStore.set(user.id, user);
  seedDemoUserEntries(user.id, ts);
  seedInitialMultiTenantData(user, ts);
  return user;
}

function findTenantBySlug(rawSlug: string): TenantRow | undefined {
  const s = sanitizeTenantSlug(rawSlug);
  for (const t of tenantsStore.values()) {
    if (t.slug === s && t.archived_at === null) return t;
  }
  return undefined;
}

let earlyAdoptersSeeded = false;

function seedEarlyAdopters(): void {
  if (earlyAdoptersSeeded) return;
  earlyAdoptersSeeded = true;

  const ts = nowSec();
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const maxDay = Math.max(10, Math.min(now.getDate(), 28));
  const mm = String(m).padStart(2, '0');
  const formatOffsetDate = (offsetDays: number) => {
    const day = Math.max(1, Math.min(maxDay - offsetDays, 28));
    return `${y}-${mm}-${String(day).padStart(2, '0')}`;
  };

  const seeds = buildEarlyAdopterUsers(ts);
  const indexToUser = new Map<number, UserRow>();

  for (const s of seeds) {
    let user = findUserByGoogleSub(s.google_sub);
    if (!user) {
      let uname = s.username;
      if (findUserByUsername(uname)) {
        uname = `${uname.slice(0, 22)}_${s.index + 1}`;
      }
      user = {
        id: nextUserId++,
        google_sub: s.google_sub,
        email: s.email,
        username: uname,
        phone: '',
        alias_email_public: false,
        alias_phone_public: false,
        display_name: s.display_name,
        bio: s.bio,
        avatar_url: '',
        lang: 'id',
        currency_code: s.currency_code,
        calendar_public: s.calendar_public,
        timeline_public: s.timeline_public,
        hide_amounts_public: s.hide_amounts_public,
        hide_menstrual_public: s.hide_menstrual_public,
        hidden_categories_public: ['menstrual'],
        enabled_categories: [...s.enabled_categories],
        custom_categories: s.custom_categories.map((c) => ({ ...c })),
        default_category_mode: 'last_used',
        default_category: s.default_category,
        last_used_category: s.entries[0]?.category || s.default_category,
        admin_role: 'none',
        staff_permissions: [],
        allowed_tenant_ids: [],
        suspended_at: null,
        suspended_reason: '',
        suspended_by: '',
        created_at: ts - s.createdOffsetDays * 86400,
        updated_at: ts - (s.index % 6) * 3600,
      };
      usersStore.set(user.id, user);

      for (const e of s.entries) {
        const entryDate = formatOffsetDate(e.offsetDays);
        const createdAt = ts - e.offsetDays * 86400 - (s.index % 5) * 1800;
        const row: EntryRow = {
          id: nextEntryId++,
          user_id: user.id,
          entry_date: entryDate,
          entry_time: e.time,
          category: e.category,
          amount: e.amount,
          note: e.note,
          is_public: e.is_public,
          reader_count: 0,
          created_at: createdAt,
          updated_at: createdAt,
        };
        entriesStore.set(row.id, row);
      }
    }
    indexToUser.set(s.index, user);
  }

  // Bidirectional realistic friendships across cohorts
  const friendPairs: Array<[number, number]> = [
    [0, 1], [0, 3], [0, 6], [1, 7], [2, 8], [3, 64], [4, 10], [6, 17],
    [20, 21], [20, 24], [35, 36], [35, 37], [36, 39], [50, 51], [50, 52],
    [64, 66], [65, 67], [80, 81], [82, 83], [84, 85],
  ];
  for (const [aIdx, bIdx] of friendPairs) {
    const a = indexToUser.get(aIdx);
    const b = indexToUser.get(bIdx);
    if (a && b && a.id !== b.id) {
      userFriendsStore.add(`${a.id}:${b.id}`);
      userFriendsStore.add(`${b.id}:${a.id}`);
    }
  }

  // Seed authentic Indonesian groups/communities
  const slugToTenant = new Map<string, TenantRow>();
  for (const g of EARLY_ADOPTER_GROUPS) {
    let existing = findTenantBySlug(g.slug);
    const owner = indexToUser.get(g.ownerIndex);
    if (!existing && owner) {
      existing = {
        id: nextTenantId++,
        slug: g.slug,
        name: g.name,
        kind: g.kind,
        group_type: g.group_type,
        description: g.description,
        visibility_default: g.visibility_default,
        owner_user_id: owner.id,
        created_at: ts - 18 * 86400,
        updated_at: ts - 1800,
        archived_at: null,
      };
      tenantsStore.set(existing.id, existing);

      const adminSet = new Set(g.adminIndices);
      const memberSet = new Set<number>([g.ownerIndex, ...g.adminIndices, ...g.memberIndices]);
      for (const mIdx of memberSet) {
        const memUser = indexToUser.get(mIdx);
        if (!memUser) continue;
        const role: TenantMemberRole =
          mIdx === g.ownerIndex ? 'owner' : adminSet.has(mIdx) ? 'admin' : 'member';
        tenantMembersStore.set(`${existing.id}:${memUser.id}`, {
          id: nextTenantMemberId++,
          tenant_id: existing.id,
          user_id: memUser.id,
          role,
          status: 'active',
          invited_by: mIdx === g.ownerIndex ? null : owner.id,
          joined_at: ts - 14 * 86400,
          removed_at: null,
          updated_at: ts - 14 * 86400,
        });
      }
    }
    if (existing) slugToTenant.set(g.slug, existing);
  }

  // Seed single-entry anonymous /gariswaktu cards & moderated comments
  for (let i = 0; i < EARLY_ADOPTER_TIMELINE_CARDS.length; i++) {
    const c = EARLY_ADOPTER_TIMELINE_CARDS[i];
    const owner = indexToUser.get(c.ownerIndex);
    if (!owner) continue;
    const tenant = c.groupSlug ? slugToTenant.get(c.groupSlug) : undefined;
    if (c.visibility_scope === 'tenant' && !tenant) continue;
    const entryDate = formatOffsetDate(c.offsetDays);
    const createdAt = ts - c.offsetDays * 86400 - (i + 1) * 1400;
    const cardId = nextTimelineCardId++;
    timelineCardsStore.set(cardId, {
      id: cardId,
      user_id: owner.id,
      tenant_id: tenant ? tenant.id : null,
      visibility_scope: c.visibility_scope,
      entry_date: entryDate,
      role: c.role,
      alias: `${c.category_label} · ${c.time}`,
      date_label: formatCoarseDateLabel(entryDate),
      entries: [
        {
          time: c.time,
          category: c.category,
          category_label: c.category_label,
          text: c.text,
        },
      ],
      status: 'active',
      report_count: 0,
      hidden_reason: '',
      created_at: createdAt,
      updated_at: createdAt,
    });

    for (const cm of c.comments) {
      const author = indexToUser.get(cm.authorIndex);
      if (!author) continue;
      const cid = nextTimelineCommentId++;
      const cTs = createdAt + 900;
      timelineCommentsStore.set(cid, {
        id: cid,
        tenant_id: tenant ? tenant.id : null,
        card_id: cardId,
        owner_user_id: owner.id,
        author_user_id: author.id,
        body_text: cm.body_text,
        admin_status: cm.admin_status,
        owner_status: cm.owner_status,
        created_at: cTs,
        updated_at: cTs,
        moderated_at: cm.admin_status === 'approved' ? cTs + 120 : null,
        moderated_by: cm.admin_status === 'approved' ? 'system-review' : '',
        published_at: cm.owner_status === 'published' ? cTs + 240 : null,
      });
    }
  }
}

function seedInitialMultiTenantData(demoUser: UserRow, ts: number): void {
  if (findTenantBySlug('tim-produk')) return;

  // Create a secondary seeded colleague account for realistic preview (friends + tenant)
  const colleague: UserRow = {
    id: nextUserId++,
    google_sub: '__seed_colleague_logs__',
    email: 'rekan.demo@example.invalid',
    username: 'rekandemo',
    phone: '',
    alias_email_public: false,
    alias_phone_public: false,
    display_name: 'Rekan Tim',
    bio: '',
    avatar_url: '',
    lang: 'id',
    currency_code: 'IDR',
    calendar_public: false,
    timeline_public: false,
    hide_amounts_public: true,
    hide_menstrual_public: true,
    hidden_categories_public: ['menstrual'],
    enabled_categories: [...DEFAULT_ENABLED_CATEGORIES],
    custom_categories: [],
    default_category_mode: 'last_used',
    default_category: 'diary',
    last_used_category: null,
    admin_role: 'none',
    staff_permissions: [],
    allowed_tenant_ids: [],
    suspended_at: null,
    suspended_reason: '',
    suspended_by: '',
    created_at: ts - 14 * 86400,
    updated_at: ts,
  };
  usersStore.set(colleague.id, colleague);

  // Bidirectional friendship for 'friends' scope testing
  userFriendsStore.add(`${demoUser.id}:${colleague.id}`);
  userFriendsStore.add(`${colleague.id}:${demoUser.id}`);

  // Seed default tenant owned by demo user
  const tenant: TenantRow = {
    id: nextTenantId++,
    slug: 'tim-produk',
    name: 'Tim Produk Demo',
    kind: 'team',
    group_type: 'tim',
    description: 'Ruang catatan harian ringan untuk sinkronisasi tim kecil tanpa data nominal.',
    visibility_default: 'tenant',
    owner_user_id: demoUser.id,
    created_at: ts - 10 * 86400,
    updated_at: ts - 3600,
    archived_at: null,
  };
  tenantsStore.set(tenant.id, tenant);

  tenantMembersStore.set(`${tenant.id}:${demoUser.id}`, {
    id: nextTenantMemberId++,
    tenant_id: tenant.id,
    user_id: demoUser.id,
    role: 'owner',
    status: 'active',
    invited_by: null,
    joined_at: ts - 10 * 86400,
    removed_at: null,
    updated_at: ts - 10 * 86400,
  });
  tenantMembersStore.set(`${tenant.id}:${colleague.id}`, {
    id: nextTenantMemberId++,
    tenant_id: tenant.id,
    user_id: colleague.id,
    role: 'member',
    status: 'active',
    invited_by: demoUser.id,
    joined_at: ts - 7 * 86400,
    removed_at: null,
    updated_at: ts - 7 * 86400,
  });

  // Seed single-entry public, friends, and tenant timeline cards (1 entry = 1 comment target)
  const seedCards: Array<Omit<TimelineCardRow, 'id'>> = [
    {
      user_id: colleague.id,
      tenant_id: null,
      visibility_scope: 'public',
      entry_date: '2026-12-26',
      role: 'Karyawan',
      alias: 'Pekerjaan · 17:05',
      date_label: 'Sabtu, 26 Des',
      entries: [
        { time: '17:05', category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Rekap mingguan selesai dikirim tepat waktu sebelum akhir pekan.' },
      ],
      status: 'active',
      report_count: 0,
      hidden_reason: '',
      created_at: ts - 2 * 3600,
      updated_at: ts - 1200,
    },
    {
      user_id: colleague.id,
      tenant_id: null,
      visibility_scope: 'public',
      entry_date: '2026-12-26',
      role: 'Karyawan',
      alias: 'Makan · 12:25',
      date_label: 'Sabtu, 26 Des',
      entries: [
        { time: '12:25', category: 'makan', category_label: 'Makan', text: 'Nasi rames dekat kantor, lumayan kenyang sampai sore.' },
      ],
      status: 'active',
      report_count: 0,
      hidden_reason: '',
      created_at: ts - 5 * 3600,
      updated_at: ts - 5 * 3600,
    },
    {
      user_id: colleague.id,
      tenant_id: null,
      visibility_scope: 'public',
      entry_date: '2026-12-26',
      role: 'Karyawan',
      alias: 'Minum · 07:10',
      date_label: 'Sabtu, 26 Des',
      entries: [
        { time: '07:10', category: 'minum', category_label: 'Minum', text: 'Teh tawar hangat sebelum mulai rapikan catatan minggu ini.' },
      ],
      status: 'active',
      report_count: 0,
      hidden_reason: '',
      created_at: ts - 9 * 3600,
      updated_at: ts - 9 * 3600,
    },
    {
      user_id: colleague.id,
      tenant_id: null,
      visibility_scope: 'public',
      entry_date: '2026-12-25',
      role: 'Mahasiswa',
      alias: 'Belajar & Baca · 09:30',
      date_label: 'Jumat, 25 Des',
      entries: [
        { time: '09:30', category: 'belajar', category_label: 'Belajar & Baca', text: 'Lanjut baca referensi tugas akhir, dapat dua halaman penuh.' },
      ],
      status: 'active',
      report_count: 0,
      hidden_reason: '',
      created_at: ts - 28 * 3600,
      updated_at: ts - 28 * 3600,
    },
    {
      user_id: colleague.id,
      tenant_id: null,
      visibility_scope: 'friends',
      entry_date: '2026-12-26',
      role: 'Pekerja Lepas',
      alias: 'Olahraga · 16:30',
      date_label: 'Sabtu, 26 Des',
      entries: [
        { time: '16:30', category: 'olahraga', category_label: 'Olahraga', text: 'Jalan santai 30 menit keliling kompleks.' },
      ],
      status: 'active',
      report_count: 0,
      hidden_reason: '',
      created_at: ts - 3 * 3600,
      updated_at: ts - 3 * 3600,
    },
    {
      user_id: colleague.id,
      tenant_id: null,
      visibility_scope: 'friends',
      entry_date: '2026-12-26',
      role: 'Pekerja Lepas',
      alias: 'Minum · 08:50',
      date_label: 'Sabtu, 26 Des',
      entries: [
        { time: '08:50', category: 'minum', category_label: 'Minum', text: 'Seduh kopi sendiri sebelum baca berita pagi.' },
      ],
      status: 'active',
      report_count: 0,
      hidden_reason: '',
      created_at: ts - 8 * 3600,
      updated_at: ts - 8 * 3600,
    },
    {
      user_id: demoUser.id,
      tenant_id: tenant.id,
      visibility_scope: 'tenant',
      entry_date: '2026-12-26',
      role: 'Karyawan',
      alias: 'Pekerjaan · 09:00',
      date_label: 'Sabtu, 26 Des',
      entries: [
        { time: '09:00', category: 'pekerjaan', category_label: 'Pekerjaan', text: 'Sinkronisasi prioritas sprint minggu ini bersama tim.' },
      ],
      status: 'active',
      report_count: 0,
      hidden_reason: '',
      created_at: ts - 3 * 3600,
      updated_at: ts - 900,
    },
    {
      user_id: demoUser.id,
      tenant_id: tenant.id,
      visibility_scope: 'tenant',
      entry_date: '2026-12-25',
      role: 'Karyawan',
      alias: 'Belajar & Baca · 15:15',
      date_label: 'Jumat, 25 Des',
      entries: [
        { time: '15:15', category: 'belajar', category_label: 'Belajar & Baca', text: 'Catatan singkat hasil diskusi desain kalender.' },
      ],
      status: 'active',
      report_count: 0,
      hidden_reason: '',
      created_at: ts - 24 * 3600,
      updated_at: ts - 24 * 3600,
    },
  ];
  for (const sc of seedCards) {
    const id = nextTimelineCardId++;
    timelineCardsStore.set(id, { id, ...sc });
  }

  // Seed 1 pending comment on the demo user's tenant single-entry card so owner inbox & tenant moderation work immediately
  const demoTenantCard = Array.from(timelineCardsStore.values()).find((c) => c.tenant_id === tenant.id);
  if (demoTenantCard) {
    const cid = nextTimelineCommentId++;
    timelineCommentsStore.set(cid, {
      id: cid,
      tenant_id: tenant.id,
      card_id: demoTenantCard.id,
      owner_user_id: demoUser.id,
      author_user_id: colleague.id,
      body_text: 'Terima kasih catatannya, membantu banget untuk sinkronisasi besok pagi.',
      admin_status: 'pending',
      owner_status: 'pending',
      created_at: ts - 600,
      updated_at: ts - 600,
      moderated_at: null,
      moderated_by: '',
      published_at: null,
    });
  }
}

async function verifyTurnstile(
  token: unknown,
  req: express.Request,
): Promise<{ ok: boolean; mismatch?: boolean }> {
  const hasSite = Boolean(TURNSTILE_SITE_KEY);
  const hasSecret = Boolean(TURNSTILE_SECRET_KEY);
  if (hasSite !== hasSecret) return { ok: false, mismatch: true };
  if (!hasSecret) return { ok: true };
  if (typeof token !== 'string' || !token) return { ok: false };
  try {
    const body = new URLSearchParams({
      secret: TURNSTILE_SECRET_KEY,
      response: token,
      remoteip: String(req.get('cf-connecting-ip') || req.ip || ''),
    });
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const data = (await res.json()) as { success?: boolean };
    return { ok: Boolean(data?.success) };
  } catch {
    return { ok: false };
  }
}

async function verifyGoogleIdToken(idToken: unknown): Promise<{
  sub: string;
  email: string;
  name: string;
  picture: string;
} | null> {
  if (!GOOGLE_CLIENT_ID) {
    throw new Error('GOOGLE_CLIENT_ID belum dikonfigurasi di server.');
  }
  if (typeof idToken !== 'string' || !idToken || idToken.length > 4096) return null;
  const res = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
  );
  if (!res.ok) return null;
  const payload = (await res.json()) as Record<string, unknown>;
  const issOk =
    payload.iss === 'https://accounts.google.com' || payload.iss === 'accounts.google.com';
  const audOk = payload.aud === GOOGLE_CLIENT_ID;
  const verified = payload.email_verified === true || payload.email_verified === 'true';
  const expOk = Number(payload.exp || 0) > nowSec();
  if (!issOk || !audOk || !verified || !expOk || !payload.sub || !payload.email) {
    return null;
  }
  const safeAvatar = sanitizeSafeAvatarUrl(payload.picture);
  const safeName = stripUnsafeControlChars(
    String(payload.name || String(payload.email).split('@')[0]),
    false,
  )
    .replace(/[<>]/g, '')
    .slice(0, 60);
  return {
    sub: String(payload.sub),
    email: String(payload.email).toLowerCase(),
    name: safeName || 'Pengguna',
    picture: safeAvatar,
  };
}

function setSessionCookie(res: express.Response, token: string, maxAgeSec: number): void {
  res.append(
    'Set-Cookie',
    `logs_session=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=${maxAgeSec}`,
  );
}

function setAdminSessionCookie(res: express.Response, token: string, maxAgeSec: number): void {
  res.append(
    'Set-Cookie',
    `logs_admin_session=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=None; Partitioned; Path=/; Max-Age=${maxAgeSec}`,
  );
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use(express.text({ type: 'text/plain', limit: '8kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    if (process.env.NODE_ENV === 'production') {
      res.setHeader('Content-Security-Policy', "object-src 'none'; base-uri 'self'");
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    const r = evaluateEnvReadiness(process.env, {
      isProd: process.env.NODE_ENV === 'production',
      includeKeyDetails: false,
    });
    res.json({
      ok: true,
      service: 'logs.my.id',
      database: LOGS_DB_NAME,
      databaseId: LOGS_DB_ID,
      readiness: r.overall,
      ready_for_production: r.ready_for_production,
    });
  });

  app.get('/api/readiness', (_req, res) => {
    const report = evaluateEnvReadiness(process.env, {
      isProd: process.env.NODE_ENV === 'production',
      includeKeyDetails: false,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json(report);
  });

  app.get('/api/admin/readiness', (req, res) => {
    const auth = requireVerifiedAdmin(req, { allowedRoles: ['founder'] });
    if (!auth.ok) {
      res.status(auth.status).json({
        error: auth.error,
        code: auth.code,
      });
      return;
    }
    const report = evaluateEnvReadiness(process.env, {
      isProd: process.env.NODE_ENV === 'production',
      includeKeyDetails: true,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json(report);
  });

  seedEarlyAdopters();

  if (DEMO_LOGIN_ENABLED) {
    ensureDemoUser();
  }

  app.get('/api/public-config', (_req, res) => {
    const r = evaluateEnvReadiness(process.env, {
      isProd: process.env.NODE_ENV === 'production',
      includeKeyDetails: false,
    });
    const stageMap = new Map(r.stages.map((s) => [s.id, s.status]));
    res.json({
      domain: 'logs.my.id',
      databaseName: LOGS_DB_NAME,
      databaseId: LOGS_DB_ID,
      googleClientId: GOOGLE_CLIENT_ID,
      turnstileSiteKey: TURNSTILE_SITE_KEY,
      demoLoginEnabled: DEMO_LOGIN_ENABLED,
      antiSpam: {
        turnstile: Boolean(TURNSTILE_SITE_KEY && TURNSTILE_SECRET_KEY),
        rateLimit: true,
        honeypot: true,
        linkGuard: true,
      },
      readiness: {
        overall: r.overall,
        auth: stageMap.get('auth') || 'degraded',
        anti_spam: stageMap.get('anti_spam') || 'degraded',
        gariswaktu_moderation: stageMap.get('gariswaktu_moderation') || 'degraded',
      },
    });
  });

  app.get('/api/deploy-bundle', (_req, res) => {
    const workerJs = getLogsWorkerSource();
    const rootDir = process.cwd();
    let schemaSql = SCHEMA_SQL_CONTENT;
    let wranglerToml = WRANGLER_TOML_CONTENT;

    try {
      const diskSchema = fs.readFileSync(path.join(rootDir, 'schema.sql'), 'utf8');
      if (diskSchema.trim()) schemaSql = diskSchema;
    } catch {
      // Fallback to bundled SCHEMA_SQL_CONTENT
    }
    try {
      const diskWrangler = fs.readFileSync(path.join(rootDir, 'wrangler.toml'), 'utf8');
      if (diskWrangler.trim()) wranglerToml = diskWrangler;
    } catch {
      // Fallback to bundled WRANGLER_TOML_CONTENT
    }

    const versionMatch = schemaSql.match(/'schema_version'\s*,\s*'([^']+)'/i);
    const schemaVersion = versionMatch?.[1]?.trim() || LOGS_SCHEMA_VERSION;
    const schemaTables = Array.from(
      new Set(
        Array.from(schemaSql.matchAll(/CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+([a-zA-Z0-9_]+)/gi)).map(
          (m) => m[1],
        ),
      ),
    ).sort();
    const wranglerNameMatch = wranglerToml.match(/^\s*name\s*=\s*"([^"]+)"/m);
    const workerName = wranglerNameMatch?.[1]?.trim() || 'logsmyid';

    res.json({
      databaseName: LOGS_DB_NAME,
      databaseId: LOGS_DB_ID,
      workerName,
      workerVersion: LOGS_WORKER_VERSION,
      schemaVersion,
      tableCount: schemaTables.length,
      schemaTables,
      schemaSizeBytes: Buffer.byteLength(schemaSql, 'utf8'),
      workerSizeBytes: Buffer.byteLength(workerJs, 'utf8'),
      wranglerToml,
      schemaSql,
      workerJs,
    });
  });

  app.post('/api/seed-bundle', (req, res) => {
    const netKey = `seedbundle:${hashNetwork(req) || 'local'}`;
    if (!checkRateLimit(netKey, 30, 300)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan paket seed. Coba lagi sebentar lagi.' });
      return;
    }

    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawSplit = (body.timeSplit || {}) as Record<string, unknown>;
      const includeBase = body.includeBase !== false;
      const extraUsersCount = Math.max(0, Math.min(500, Math.floor(Number(body.extraUsersCount ?? 0) || 0)));
      const includePlannedPosts = body.includePlannedPosts !== false;

      if (!includeBase && extraUsersCount === 0 && !includePlannedPosts) {
        res.status(400).json({ error: 'Pilih minimal satu opsi seeder atau planned posts.' });
        return;
      }

      const pack = buildSeedPack({
        includeBase,
        extraUsersCount,
        includePlannedPosts,
        plannedMode: body.plannedMode === 'total' ? 'total' : 'per_100_users',
        postsPer100Users: Number(body.postsPer100Users ?? 900) || 900,
        totalPlannedPosts: Number(body.totalPlannedPosts ?? 900) || 900,
        days: Number(body.days ?? 30) || 30,
        authorsPerDay: Number(body.authorsPerDay ?? 20) || 20,
        startDate: typeof body.startDate === 'string' ? body.startDate.trim() : undefined,
        seed: body.seed !== undefined && body.seed !== '' ? Number(body.seed) : 20261228,
        timeSplit: {
          subuh: Number(rawSplit.subuh ?? 10),
          pagi: Number(rawSplit.pagi ?? 20),
          siang: Number(rawSplit.siang ?? 40),
          malam: Number(rawSplit.malam ?? 30),
        },
        dbName: LOGS_DB_NAME,
      });

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        filename: pack.filename,
        cliCommand: pack.cliCommand,
        sql: pack.sql,
        stats: pack.stats,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal membuat paket SQL seeder.',
      });
    }
  });

  const getCfApiConfig = () => {
    const apiToken = (process.env.CLOUDFLARE_API_TOKEN || '').trim();
    const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
    let databaseId = (process.env.CLOUDFLARE_D1_DATABASE_ID || LOGS_DB_ID || '').trim();
    try {
      const toml = fs.readFileSync(path.join(process.cwd(), 'wrangler.toml'), 'utf8');
      const m = toml.match(/^\s*database_id\s*=\s*"([^"]+)"/m);
      if (m?.[1]?.trim()) databaseId = m[1].trim();
    } catch {
      // use fallback
    }
    return {
      enabled: Boolean(apiToken && accountId && databaseId),
      apiToken,
      accountId,
      databaseId,
    };
  };

  const cfD1Query = async (
    cfg: { apiToken: string; accountId: string; databaseId: string },
    sql: string,
  ): Promise<{ ok: boolean; error?: string; results?: Array<Record<string, unknown>> }> => {
    const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cfg.accountId)}/d1/database/${encodeURIComponent(cfg.databaseId)}/query`;
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ sql }),
    });
    const j = (await r.json()) as {
      success?: boolean;
      errors?: Array<{ message?: string }>;
      result?: Array<{ results?: Array<Record<string, unknown>> }>;
    };
    if (!r.ok || !j.success) {
      return {
        ok: false,
        error:
          j.errors?.map((e) => e.message).filter(Boolean).join('; ') ||
          `HTTP ${r.status} ${r.statusText}`,
      };
    }
    return { ok: true, results: j.result?.[0]?.results || [] };
  };

  const readPreviewSeedCounts = () => {
    const ts = nowSec();
    const allUsers = Array.from(usersStore.values());
    const allCards = Array.from(timelineCardsStore.values());
    return {
      target: 'preview_memory' as const,
      users: allUsers.length,
      public_users: allUsers.filter((u) => u.calendar_public || u.timeline_public).length,
      entries: entriesStore.size,
      tenants: tenantsStore.size,
      total_cards: allCards.length,
      live_public_cards: allCards.filter(
        (c) => c.status === 'active' && c.visibility_scope === 'public' && c.created_at <= ts,
      ).length,
      scheduled_future_cards: allCards.filter(
        (c) => c.status === 'active' && c.created_at > ts,
      ).length,
      comments: timelineCommentsStore.size,
    };
  };

  const checkSeedAdmin = (req: express.Request): { ok: boolean; actor: string } => {
    const isProd = process.env.NODE_ENV === 'production';
    const authHeader = String(req.headers.authorization || '');
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/);
    const headerSecret = String(req.headers['x-admin-secret'] || '').trim();
    const providedSecret = bearerMatch ? bearerMatch[1].trim() : headerSecret;
    const envSecret = String(ADMIN_SECRET || process.env.ADMIN_SECRET || '').trim();
    if (providedSecret && envSecret && timingSafeStringMatch(providedSecret, envSecret)) {
      return { ok: true, actor: 'admin-secret' };
    }
    const sess = getSessionUser(req);
    if (sess) {
      const email = sess.user.email.trim().toLowerCase();
      const allowedEmails = ADMIN_EMAILS.split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      if (allowedEmails.includes(email) || sess.user.admin_role === 'founder') {
        return { ok: true, actor: email };
      }
    }
    if (!isProd && !getCfApiConfig().enabled) {
      return { ok: true, actor: 'local-preview' };
    }
    return { ok: false, actor: '' };
  };

  app.get('/api/seed-status', async (req, res) => {
    const auth = checkSeedAdmin(req);
    const cf = getCfApiConfig();
    if (!auth.ok) {
      res.status(401).json({
        ok: false,
        authorized: false,
        requires_auth: true,
        target: cf.enabled ? 'd1_live' : 'preview_memory',
        error: 'Verifikasi admin diperlukan (login email admin atau masukkan ADMIN_SECRET).',
      });
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    if (cf.enabled) {
      const ts = nowSec();
      const q = await cfD1Query(
        cf,
        `SELECT
          (SELECT COUNT(*) FROM users) AS users,
          (SELECT COUNT(*) FROM users WHERE calendar_public = 1 OR timeline_public = 1) AS public_users,
          (SELECT COUNT(*) FROM entries) AS entries,
          (SELECT COUNT(*) FROM tenants) AS tenants,
          (SELECT COUNT(*) FROM gariswaktu_cards) AS total_cards,
          (SELECT COUNT(*) FROM gariswaktu_cards WHERE status = 'active' AND visibility_scope = 'public' AND created_at <= ${ts}) AS live_public_cards,
          (SELECT COUNT(*) FROM gariswaktu_cards WHERE status = 'active' AND created_at > ${ts}) AS scheduled_future_cards,
          (SELECT COUNT(*) FROM timeline_comments) AS comments;`,
      );
      if (!q.ok) {
        res.status(502).json({
          ok: false,
          authorized: true,
          target: 'd1_live',
          error: `Gagal membaca status D1 live: ${q.error}`,
        });
        return;
      }
      const row = q.results?.[0] || {};
      res.json({
        ok: true,
        authorized: true,
        actor: auth.actor,
        counts: {
          target: 'd1_live',
          users: Number(row.users || 0),
          public_users: Number(row.public_users || 0),
          entries: Number(row.entries || 0),
          tenants: Number(row.tenants || 0),
          total_cards: Number(row.total_cards || 0),
          live_public_cards: Number(row.live_public_cards || 0),
          scheduled_future_cards: Number(row.scheduled_future_cards || 0),
          comments: Number(row.comments || 0),
        },
      });
      return;
    }

    res.json({
      ok: true,
      authorized: true,
      actor: auth.actor,
      counts: readPreviewSeedCounts(),
    });
  });

  app.post('/api/seed-apply', async (req, res) => {
    const auth = checkSeedAdmin(req);
    if (!auth.ok) {
      res.status(401).json({
        ok: false,
        authorized: false,
        requires_auth: true,
        error: 'Verifikasi admin diperlukan (login email admin atau masukkan ADMIN_SECRET).',
      });
      return;
    }
    const netKey = `seedapply:${hashNetwork(req) || 'local'}`;
    if (!checkRateLimit(netKey, 15, 300)) {
      res.status(429).json({ error: 'Terlalu banyak permintaan bootstrap seeder. Coba lagi sebentar lagi.' });
      return;
    }

    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const rawSplit = (body.timeSplit || {}) as Record<string, unknown>;
      const includeBase = body.includeBase !== false;
      const extraUsersCount = Math.max(0, Math.min(500, Math.floor(Number(body.extraUsersCount ?? 0) || 0)));
      const includePlannedPosts = body.includePlannedPosts !== false;

      if (!includeBase && extraUsersCount === 0 && !includePlannedPosts) {
        res.status(400).json({ error: 'Pilih minimal satu opsi seeder atau planned posts.' });
        return;
      }

      const pack = buildSeedPack({
        includeBase,
        extraUsersCount,
        includePlannedPosts,
        plannedMode: body.plannedMode === 'total' ? 'total' : 'per_100_users',
        postsPer100Users: Number(body.postsPer100Users ?? 900) || 900,
        totalPlannedPosts: Number(body.totalPlannedPosts ?? 900) || 900,
        days: Number(body.days ?? 30) || 30,
        authorsPerDay: Number(body.authorsPerDay ?? 20) || 20,
        startDate: typeof body.startDate === 'string' ? body.startDate.trim() : undefined,
        seed: body.seed !== undefined && body.seed !== '' ? Number(body.seed) : 20261228,
        timeSplit: {
          subuh: Number(rawSplit.subuh ?? 10),
          pagi: Number(rawSplit.pagi ?? 20),
          siang: Number(rawSplit.siang ?? 40),
          malam: Number(rawSplit.malam ?? 30),
        },
        dbName: LOGS_DB_NAME,
      });

      const cf = getCfApiConfig();
      if (cf.enabled) {
        // Directly apply to live Cloudflare D1 via HTTP API (zero shell / zero Wrangler!)
        const BATCH_SIZE = 25;
        for (let i = 0; i < pack.statements.length; i += BATCH_SIZE) {
          const chunk = pack.statements.slice(i, i + BATCH_SIZE).join('\n');
          const r = await cfD1Query(cf, chunk);
          if (!r.ok) {
            res.status(502).json({
              ok: false,
              target: 'd1_live',
              error: `Gagal menulis batch #${i + 1} ke D1 live: ${r.error}`,
            });
            return;
          }
        }
        const ts = nowSec();
        const verify = await cfD1Query(
          cf,
          `SELECT
            (SELECT COUNT(*) FROM users) AS users,
            (SELECT COUNT(*) FROM users WHERE calendar_public = 1 OR timeline_public = 1) AS public_users,
            (SELECT COUNT(*) FROM entries) AS entries,
            (SELECT COUNT(*) FROM tenants) AS tenants,
            (SELECT COUNT(*) FROM gariswaktu_cards) AS total_cards,
            (SELECT COUNT(*) FROM gariswaktu_cards WHERE status = 'active' AND visibility_scope = 'public' AND created_at <= ${ts}) AS live_public_cards,
            (SELECT COUNT(*) FROM gariswaktu_cards WHERE status = 'active' AND created_at > ${ts}) AS scheduled_future_cards,
            (SELECT COUNT(*) FROM timeline_comments) AS comments;`,
        );
        const row = verify.results?.[0] || {};
        res.setHeader('Cache-Control', 'no-store');
        res.json({
          ok: true,
          target: 'd1_live',
          applied: {
            usersAttempted: pack.stats.totalUsersGenerated,
            entriesAttempted: pack.stats.entries,
            groupsAttempted: pack.stats.groups,
            plannedAttempted: pack.stats.plannedPosts,
            bucketCounts: pack.stats.bucketCounts,
            bucketPercents: pack.stats.bucketPercents,
            startDate: pack.stats.plannedStartDate,
            endDate: pack.stats.plannedEndDate,
          },
          counts: {
            target: 'd1_live',
            users: Number(row.users || 0),
            public_users: Number(row.public_users || 0),
            entries: Number(row.entries || 0),
            tenants: Number(row.tenants || 0),
            total_cards: Number(row.total_cards || 0),
            live_public_cards: Number(row.live_public_cards || 0),
            scheduled_future_cards: Number(row.scheduled_future_cards || 0),
            comments: Number(row.comments || 0),
          },
        });
        return;
      }

      // Local preview fallback: apply directly to running in-memory store for instant visual inspection
      if (includeBase) {
        seedEarlyAdopters();
      }
      const ts = nowSec();
      const extraInsertedUsers: UserRow[] = [];
      for (const stmt of pack.statements) {
        if (stmt.startsWith('INSERT OR IGNORE INTO users') && stmt.includes('__extra_seeder_')) {
          const valsMatch = stmt.match(/VALUES \((.+)\);$/);
          if (!valsMatch) continue;
          // Lightweight parse of quoted string literals for extra user creation
          const subMatch = stmt.match(/'(__extra_seeder_\d+__)'/);
          const emailMatch = stmt.match(/'([^']+@example\.id)'/);
          const sub = subMatch?.[1];
          const email = emailMatch?.[1];
          if (!sub || !email) continue;
          let existing = findUserByGoogleSub(sub);
          if (!existing) {
            const uname = email.split('@')[0];
            const isPub = stmt.includes(', 1, 1, 1, 1,');
            existing = {
              id: nextUserId++,
              google_sub: sub,
              email,
              username: findUserByUsername(uname) ? `${uname}_${nextUserId}` : uname,
              phone: '',
              alias_email_public: false,
              alias_phone_public: false,
              display_name: uname.replace(/_\d+$/, ''),
              bio: 'Akun seeder tambahan untuk simulasi dinamika.',
              avatar_url: '',
              lang: 'id',
              currency_code: 'IDR',
              calendar_public: isPub,
              timeline_public: isPub,
              hide_amounts_public: true,
              hide_menstrual_public: true,
              hidden_categories_public: ['menstrual'],
              enabled_categories: ['makan', 'minum', 'belanja', 'pekerjaan', 'diary'],
              custom_categories: [],
              default_category_mode: 'last_used',
              default_category: 'diary',
              last_used_category: 'diary',
              admin_role: 'none',
              staff_permissions: [],
              allowed_tenant_ids: [],
              suspended_at: null,
              suspended_reason: '',
              suspended_by: '',
              created_at: ts,
              updated_at: ts,
            };
            usersStore.set(existing.id, existing);
            extraInsertedUsers.push(existing);
          }
        }
      }
      if (includePlannedPosts && pack.stats.plannedPosts > 0) {
        const poolUsers = Array.from(usersStore.values()).filter((u) =>
          u.google_sub.startsWith('__early_adopter_') || u.google_sub.startsWith('__extra_seeder_'),
        );
        const existingKeys = new Set(
          Array.from(timelineCardsStore.values()).map(
            (c) => `${c.user_id}|${c.entry_date}|${c.alias}|${c.created_at}`,
          ),
        );
        for (const stmt of pack.statements) {
          if (!stmt.startsWith('INSERT INTO gariswaktu_cards')) continue;
          const m = stmt.match(
            /SELECT u\.id, NULL, 'public', '([^']+)', '([^']+)', '([^']+)', '([^']+)', '(\[.*?\])', 'active', 0, '', (\d+), (\d+) FROM users u WHERE u\.google_sub = '([^']+)'/,
          );
          if (!m) continue;
          const [, eDate, role, alias, dateLabel, jsonRaw, pubTsStr, , gSub] = m;
          const owner = findUserByGoogleSub(gSub) || poolUsers[0];
          if (!owner) continue;
          const pubTs = Number(pubTsStr) || ts;
          const dedupKey = `${owner.id}|${eDate}|${alias}|${pubTs}`;
          if (existingKeys.has(dedupKey)) continue;
          existingKeys.add(dedupKey);
          try {
            const parsed = JSON.parse(jsonRaw.replace(/''/g, "'")) as TimelineCardRow['entries'];
            const cardId = nextTimelineCardId++;
            timelineCardsStore.set(cardId, {
              id: cardId,
              user_id: owner.id,
              tenant_id: null,
              visibility_scope: 'public',
              entry_date: eDate,
              role: role as TimelineCardRow['role'],
              alias,
              date_label: dateLabel,
              entries: parsed,
              status: 'active',
              report_count: 0,
              hidden_reason: '',
              created_at: pubTs,
              updated_at: pubTs,
            });
          } catch {
            // skip malformed entry
          }
        }
      }

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        target: 'preview_memory',
        applied: {
          usersAttempted: pack.stats.totalUsersGenerated,
          entriesAttempted: pack.stats.entries,
          groupsAttempted: pack.stats.groups,
          plannedAttempted: pack.stats.plannedPosts,
          bucketCounts: pack.stats.bucketCounts,
          bucketPercents: pack.stats.bucketPercents,
          startDate: pack.stats.plannedStartDate,
          endDate: pack.stats.plannedEndDate,
        },
        counts: readPreviewSeedCounts(),
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Gagal menjalankan bootstrap seeder.',
      });
    }
  });

  app.post('/api/auth/google', async (req, res) => {
    const netKey = `auth:${hashNetwork(req) || 'local'}`;
    if (!checkRateLimit(netKey, 20, 300)) {
      res.status(429).json({ error: 'Terlalu banyak percobaan login. Coba lagi dalam 5 menit.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    if (body.website) {
      res.status(400).json({ error: 'Permintaan ditolak.' });
      return;
    }
    const tsCheck = await verifyTurnstile(body.turnstileToken, req);
    if (tsCheck.mismatch) {
      res.status(503).json({
        error: 'Pasangan kunci Turnstile belum lengkap di server. Cek konfigurasi server dan doku.key.md.',
        code: 'CONFIG_MISMATCH',
        stage: 'anti_spam',
      });
      return;
    }
    if (!tsCheck.ok) {
      res.status(403).json({ error: 'Verifikasi anti-spam gagal.' });
      return;
    }

    let gUser: Awaited<ReturnType<typeof verifyGoogleIdToken>>;
    try {
      gUser = await verifyGoogleIdToken(body.credential);
    } catch (err) {
      res.status(503).json({
        error: err instanceof Error ? err.message : 'OAuth belum dikonfigurasi.',
        code: 'KEY_NOT_CONFIGURED',
        stage: 'auth',
      });
      return;
    }
    if (!gUser) {
      res.status(401).json({ error: 'Token Google tidak valid atau kedaluwarsa.' });
      return;
    }

    const ts = nowSec();
    let user = findUserByGoogleSub(gUser.sub);
    if (!user) {
      const base = sanitizeUsername(gUser.email.split('@')[0]) || 'pengguna';
      let candidate = base.length >= 3 ? base : `${base}log`;
      if (RESERVED_USERNAMES.has(candidate)) candidate = `${candidate}_id`;
      if (findUserByUsername(candidate)) {
        candidate = `${candidate.slice(0, 22)}_${crypto.randomInt(1000, 9999)}`;
      }
      user = {
        id: nextUserId++,
        google_sub: gUser.sub,
        email: gUser.email,
        username: candidate,
        phone: '',
        alias_email_public: false,
        alias_phone_public: false,
        display_name: gUser.name,
        bio: '',
        avatar_url: gUser.picture,
        lang: 'id',
        currency_code: 'IDR',
        calendar_public: false,
        timeline_public: false,
        hide_amounts_public: true,
        hide_menstrual_public: true,
        hidden_categories_public: ['menstrual'],
        enabled_categories: [...DEFAULT_ENABLED_CATEGORIES],
        custom_categories: [],
        default_category_mode: 'last_used',
        default_category: 'diary',
        last_used_category: null,
        admin_role: isEmailAdmin(gUser.email, ADMIN_EMAILS) ? 'founder' : 'none',
        staff_permissions: [],
        allowed_tenant_ids: [],
        suspended_at: null,
        suspended_reason: '',
        suspended_by: '',
        created_at: ts,
        updated_at: ts,
      };
      usersStore.set(user.id, user);
    } else {
      if (user.suspended_at !== null) {
        res.status(403).json({
          error: user.suspended_reason
            ? `Akun Anda disuspend: ${user.suspended_reason}`
            : 'Akun Anda sedang disuspend oleh admin.',
        });
        return;
      }
      user.email = gUser.email;
      user.avatar_url = gUser.picture || user.avatar_url;
      user.updated_at = ts;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256Hex(rawToken);
    sessionsStore.set(tokenHash, {
      token_hash: tokenHash,
      user_id: user.id,
      expires_at: ts + SESSION_TTL_SEC,
      created_at: ts,
    });
    setSessionCookie(res, rawToken, SESSION_TTL_SEC);
    res.json({ token: rawToken, user: formatPublicUser(user) });
  });

  app.post('/api/auth/demo', (req, res) => {
    if (!DEMO_LOGIN_ENABLED) {
      res.status(403).json({ error: 'Akun demo tidak diaktifkan.' });
      return;
    }
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const netKey = `demo:${hashNetwork(req) || 'local'}`;
    if (!checkRateLimit(netKey, 30, 300)) {
      res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi sebentar lagi.' });
      return;
    }
    const ts = nowSec();
    const user = ensureDemoUser();
    if (user.suspended_at !== null) {
      res.status(403).json({
        error: user.suspended_reason
          ? `Akun demo sedang disuspend: ${user.suspended_reason}`
          : 'Akun demo sedang disuspend oleh admin.',
      });
      return;
    }
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256Hex(rawToken);
    sessionsStore.set(tokenHash, {
      token_hash: tokenHash,
      user_id: user.id,
      expires_at: ts + SESSION_TTL_SEC,
      created_at: ts,
    });
    setSessionCookie(res, rawToken, SESSION_TTL_SEC);
    res.json({ token: rawToken, user: formatPublicUser(user), isDemo: true });
  });

  app.post('/api/auth/logout', (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const sess = getSessionUser(req);
    if (sess) sessionsStore.delete(sess.tokenHash);
    setSessionCookie(res, '', 0);
    res.json({ ok: true });
  });

  app.get('/api/me', (req, res) => {
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }
    res.json({ user: formatPublicUser(sess.user) });
  });

  app.patch('/api/me', (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    if (body.website) {
      res.status(400).json({ error: 'Permintaan ditolak.' });
      return;
    }
    const user = sess.user;
    if (typeof body.username === 'string') {
      const cleaned = sanitizeUsername(body.username);
      if (!isValidUsername(cleaned)) {
        res.status(400).json({
          error: 'Username harus 3–28 karakter (huruf kecil, angka, garis bawah) dan bukan kata terlarang.',
        });
        return;
      }
      const existing = findUserByUsername(cleaned);
      if (existing && existing.id !== user.id) {
        res.status(409).json({ error: 'Username tersebut sudah dipakai.' });
        return;
      }
      user.username = cleaned;
    }
    if (typeof body.phone === 'string') {
      const cleanedPhone = normalizePhoneDigits(body.phone);
      if (!isValidPhoneAlias(cleanedPhone)) {
        res.status(400).json({ error: 'Nomor telepon harus terdiri dari 8–16 digit.' });
        return;
      }
      if (cleanedPhone && findUserByPhone(cleanedPhone, user.id)) {
        res.status(409).json({ error: 'Nomor telepon tersebut sudah digunakan akun lain.' });
        return;
      }
      user.phone = cleanedPhone;
      if (!cleanedPhone) user.alias_phone_public = false;
    }
    if (typeof body.alias_email_public === 'boolean') {
      user.alias_email_public = body.alias_email_public;
    }
    if (typeof body.alias_phone_public === 'boolean') {
      user.alias_phone_public = Boolean(user.phone && body.alias_phone_public);
    }
    if (Array.isArray(body.custom_categories)) {
      user.custom_categories = sanitizeCustomCategories(body.custom_categories);
      // Clean up references to deleted custom categories
      user.enabled_categories = sanitizeEnabledCategories(user.enabled_categories, user.custom_categories);
      user.hidden_categories_public = sanitizeHiddenCategories(
        user.hidden_categories_public,
        user.custom_categories,
      );
      if (!isAllowedCategoryForUser(user.default_category, user)) {
        user.default_category = user.enabled_categories[0] || 'diary';
      }
      if (user.last_used_category && !isAllowedCategoryForUser(user.last_used_category, user)) {
        user.last_used_category = null;
      }
    }
    if (Array.isArray(body.enabled_categories)) {
      user.enabled_categories = sanitizeEnabledCategories(
        body.enabled_categories,
        user.custom_categories,
      );
    }
    if (
      typeof body.default_category_mode === 'string' &&
      ALLOWED_DEFAULT_MODES.has(body.default_category_mode as DefaultCategoryMode)
    ) {
      user.default_category_mode = body.default_category_mode as DefaultCategoryMode;
    }
    if (
      typeof body.default_category === 'string' &&
      isAllowedCategoryForUser(body.default_category, user)
    ) {
      user.default_category = body.default_category as DiaryCategory;
    }
    if (typeof body.display_name === 'string') {
      const checkName = validateProfileTextField(body.display_name, 'Nama tampilan', 60, {
        maxUrls: 0,
        allowEmpty: true,
      });
      if (!checkName.ok) {
        res.status(400).json({ error: checkName.reason });
        return;
      }
      user.display_name = checkName.text;
    }
    if (typeof body.bio === 'string') {
      const checkBio = validateProfileTextField(body.bio, 'Bio', 180, {
        maxUrls: 1,
        allowEmpty: true,
      });
      if (!checkBio.ok) {
        res.status(400).json({ error: checkBio.reason });
        return;
      }
      user.bio = checkBio.text;
    }
    if (body.avatar_url !== undefined) {
      if (typeof body.avatar_url !== 'string') {
        res.status(400).json({ error: 'Format avatar URL tidak valid.' });
        return;
      }
      const trimmedAv = body.avatar_url.trim();
      if (trimmedAv && !sanitizeSafeAvatarUrl(trimmedAv)) {
        res.status(400).json({ error: 'Avatar URL harus berupa tautan https:// yang aman (non-SVG).' });
        return;
      }
      user.avatar_url = trimmedAv ? sanitizeSafeAvatarUrl(trimmedAv) : '';
    }
    if (body.lang === 'en' || body.lang === 'id') {
      user.lang = body.lang;
    }
    if (typeof body.currency_code === 'string') {
      user.currency_code = sanitizeCurrencyCode(body.currency_code);
    }
    if (typeof body.calendar_public === 'boolean') user.calendar_public = body.calendar_public;
    if (typeof body.timeline_public === 'boolean') user.timeline_public = body.timeline_public;
    if (typeof body.hide_amounts_public === 'boolean') user.hide_amounts_public = body.hide_amounts_public;
    if (Array.isArray(body.hidden_categories_public)) {
      user.hidden_categories_public = sanitizeHiddenCategories(
        body.hidden_categories_public,
        user.custom_categories,
      );
      user.hide_menstrual_public = user.hidden_categories_public.includes('menstrual');
    } else if (typeof body.hide_menstrual_public === 'boolean') {
      user.hide_menstrual_public = body.hide_menstrual_public;
      const set = new Set<DiaryCategory>(user.hidden_categories_public);
      if (body.hide_menstrual_public) set.add('menstrual');
      else set.delete('menstrual');
      user.hidden_categories_public = Array.from(set);
    }
    user.updated_at = nowSec();
    res.json({ user: formatPublicUser(user) });
  });

  app.delete('/api/me', (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }
    for (const [id, entry] of entriesStore.entries()) {
      if (entry.user_id === sess.user.id) entriesStore.delete(id);
    }
    for (const [hash, s] of sessionsStore.entries()) {
      if (s.user_id === sess.user.id) sessionsStore.delete(hash);
    }
    usersStore.delete(sess.user.id);
    setSessionCookie(res, '', 0);
    res.json({ ok: true });
  });

  app.get('/api/entries', (req, res) => {
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }
    const month = String(req.query.month || '').trim();
    const hasMonth = /^\d{4}-\d{2}$/.test(month);
    const items = Array.from(entriesStore.values())
      .filter((e) => e.user_id === sess.user.id && (!hasMonth || e.entry_date.startsWith(`${month}-`)))
      .sort((a, b) =>
        a.entry_date === b.entry_date
          ? a.entry_time.localeCompare(b.entry_time) || a.id - b.id
          : a.entry_date.localeCompare(b.entry_date),
      );
    res.json({ entries: items });
  });

  app.post('/api/entries', async (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    if (body.website) {
      res.status(400).json({ error: 'Permintaan ditolak.' });
      return;
    }
    if (!checkRateLimit(`entry_u:${sess.user.id}`, 30, 300)) {
      res.status(429).json({ error: 'Batas kecepatan tercapai. Tunggu sebentar sebelum menambah catatan.' });
      return;
    }
    const netHash = hashNetwork(req);
    if (netHash && !checkRateLimit(`entry_n:${netHash}`, 60, 300)) {
      res.status(429).json({ error: 'Terlalu banyak aktivitas dari jaringan ini.' });
      return;
    }
    const tsCheck = await verifyTurnstile(body.turnstileToken, req);
    if (tsCheck.mismatch) {
      res.status(503).json({
        error: 'Pasangan kunci Turnstile belum lengkap di server. Cek konfigurasi server dan doku.key.md.',
        code: 'CONFIG_MISMATCH',
        stage: 'anti_spam',
      });
      return;
    }
    if (!tsCheck.ok) {
      res.status(403).json({ error: 'Verifikasi anti-spam Turnstile gagal.' });
      return;
    }

    const entryDate = String(body.entry_date || '').trim();
    const entryTime = String(body.entry_time || '').trim();
    const category = String(body.category || 'diary').trim() as DiaryCategory;
    const rawAmount = sanitizeAmount(body.amount);
    const amount = getCategoryAmountTypeForUser(category, sess.user) === 'none' ? 0 : rawAmount;
    const noteCheck = validateEntryNoteInput(body.note, 500);
    const isPublic = body.is_public === false ? false : true;

    if (!isValidDateStr(entryDate)) {
      res.status(400).json({ error: 'Format tanggal tidak valid.' });
      return;
    }
    if (!isValidTimeStr(entryTime)) {
      res.status(400).json({ error: 'Format jam tidak valid.' });
      return;
    }
    if (!isAllowedCategoryForUser(category, sess.user)) {
      res.status(400).json({ error: 'Kategori tidak valid.' });
      return;
    }
    if (!noteCheck.ok) {
      res.status(400).json({ error: noteCheck.reason });
      return;
    }
    const note = noteCheck.text;

    const ts = nowSec();
    for (const existing of entriesStore.values()) {
      if (
        existing.user_id === sess.user.id &&
        existing.entry_date === entryDate &&
        existing.entry_time === entryTime &&
        existing.note === note &&
        existing.created_at > ts - 20
      ) {
        res.status(409).json({ error: 'Catatan duplikat terdeteksi.' });
        return;
      }
    }

    const entry: EntryRow = {
      id: nextEntryId++,
      user_id: sess.user.id,
      entry_date: entryDate,
      entry_time: entryTime,
      category,
      amount,
      note,
      is_public: isPublic,
      reader_count: 0,
      created_at: ts,
      updated_at: ts,
    };
    entriesStore.set(entry.id, entry);
    sess.user.last_used_category = category;
    sess.user.updated_at = ts;
    res.status(201).json({ entry, last_used_category: category });
  });

  app.get('/api/entries/export', (req, res) => {
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }
    const items = Array.from(entriesStore.values())
      .filter((e) => e.user_id === sess.user.id)
      .sort((a, b) =>
        a.entry_date === b.entry_date
          ? a.entry_time.localeCompare(b.entry_time)
          : a.entry_date.localeCompare(b.entry_date),
      );
    if (req.query.format === 'csv') {
      const lines = ['date,time,category,amount,is_public,note'];
      for (const r of items) {
        lines.push(
          [r.entry_date, r.entry_time, r.category, r.amount, r.is_public ? 1 : 0, r.note]
            .map(csvSafeCell)
            .join(','),
        );
      }
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="logs-my-id-backup.csv"');
      res.setHeader('Cache-Control', 'no-store');
      res.send(lines.join('\n'));
      return;
    }
    res.setHeader('Content-Disposition', 'attachment; filename="logs-my-id-backup.json"');
    res.setHeader('Cache-Control', 'no-store');
    res.json({ exported_at: new Date().toISOString(), username: sess.user.username, entries: items });
  });

  app.patch('/api/entries/:id', (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }
    const id = Number(req.params.id);
    const existing = entriesStore.get(id);
    if (!existing || existing.user_id !== sess.user.id) {
      res.status(404).json({ error: 'Catatan tidak ditemukan.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const entryDate = typeof body.entry_date === 'string' ? body.entry_date.trim() : existing.entry_date;
    const entryTime = typeof body.entry_time === 'string' ? body.entry_time.trim() : existing.entry_time;
    const category = (typeof body.category === 'string' ? body.category.trim() : existing.category) as DiaryCategory;
    const rawAmount = body.amount !== undefined ? sanitizeAmount(body.amount) : existing.amount;
    const amount = getCategoryAmountTypeForUser(category, sess.user) === 'none' ? 0 : rawAmount;
    const noteInput = body.note !== undefined ? body.note : existing.note;
    const noteCheck = validateEntryNoteInput(noteInput, 500);
    const isPublic = typeof body.is_public === 'boolean' ? body.is_public : existing.is_public;

    if (!isValidDateStr(entryDate)) {
      res.status(400).json({ error: 'Format tanggal tidak valid.' });
      return;
    }
    if (!isValidTimeStr(entryTime)) {
      res.status(400).json({ error: 'Format jam tidak valid.' });
      return;
    }
    if (!isAllowedCategoryForUser(category, sess.user)) {
      res.status(400).json({ error: 'Kategori tidak valid.' });
      return;
    }
    if (!noteCheck.ok) {
      res.status(400).json({ error: noteCheck.reason });
      return;
    }
    const note = noteCheck.text;

    existing.entry_date = entryDate;
    existing.entry_time = entryTime;
    existing.category = category;
    existing.amount = amount;
    existing.note = note;
    existing.is_public = isPublic;
    existing.updated_at = nowSec();
    res.json({ entry: existing });
  });

  app.delete('/api/entries/:id', (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }
    const id = Number(req.params.id);
    const existing = entriesStore.get(id);
    if (!existing || existing.user_id !== sess.user.id) {
      res.status(404).json({ error: 'Catatan tidak ditemukan.' });
      return;
    }
    entriesStore.delete(id);
    res.json({ ok: true });
  });

  app.get('/api/public/:username', (req, res) => {
    const identifier = sanitizePublicIdentifier(req.params.username);
    const monthParam = String(req.query.month || '').trim();
    const now = new Date();
    const month = /^\d{4}-\d{2}$/.test(monthParam)
      ? monthParam
      : `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

    const user = identifier ? resolveUserByPublicIdentifier(identifier) : undefined;
    if (!user) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    const hiddenSet = new Set<DiaryCategory>(user.hidden_categories_public);
    const profilePublic = {
      username: user.username,
      display_name: user.display_name,
      bio: user.bio,
      avatar_url: sanitizeSafeAvatarUrl(user.avatar_url),
      lang: user.lang,
      currency_code: user.currency_code,
      custom_categories: user.custom_categories.filter((c) => !hiddenSet.has(c.id)),
      calendar_public: user.calendar_public,
      timeline_public: user.timeline_public,
      hide_amounts_public: user.hide_amounts_public,
      hide_menstrual_public: hiddenSet.has('menstrual'),
      hidden_categories_public: user.hidden_categories_public,
      aliases: buildPublicAliases(user),
    };

    if (!user.calendar_public && !user.timeline_public) {
      res.json({ profile: profilePublic, access: 'private', month });
      return;
    }

    const filtered = Array.from(entriesStore.values())
      .filter(
        (e) =>
          e.user_id === user.id &&
          e.is_public &&
          e.entry_date.startsWith(`${month}-`) &&
          !hiddenSet.has(e.category),
      )
      .sort((a, b) =>
        a.entry_date === b.entry_date
          ? a.entry_time.localeCompare(b.entry_time)
          : a.entry_date.localeCompare(b.entry_date),
      );

    const byDay = new Map<
      string,
      {
        date: string;
        count: number;
        categories: DiaryCategory[];
        spend: number;
        income: number;
        first_time: string;
        last_time: string;
      }
    >();
    for (const r of filtered) {
      let agg = byDay.get(r.entry_date);
      if (!agg) {
        agg = {
          date: r.entry_date,
          count: 0,
          categories: [],
          spend: 0,
          income: 0,
          first_time: r.entry_time,
          last_time: r.entry_time,
        };
        byDay.set(r.entry_date, agg);
      }
      agg.count += 1;
      if (!agg.categories.includes(r.category)) agg.categories.push(r.category);
      if (!user.hide_amounts_public) {
        const amtType = getCategoryAmountTypeForUser(r.category, user);
        if (amtType === 'income') agg.income += r.amount;
        else if (amtType === 'expense') agg.spend += r.amount;
      }
      if (r.entry_time < agg.first_time) agg.first_time = r.entry_time;
      if (r.entry_time > agg.last_time) agg.last_time = r.entry_time;
    }

    if (user.calendar_public && !user.timeline_public) {
      res.json({
        profile: profilePublic,
        access: 'calendar_only',
        month,
        calendar_days: Array.from(byDay.values()),
      });
      return;
    }

    const sanitizedEntries = filtered.map((r) => ({
      ...r,
      amount: user.hide_amounts_public ? 0 : r.amount,
    }));

    if (!user.calendar_public && user.timeline_public) {
      res.json({
        profile: profilePublic,
        access: 'timeline_only',
        month,
        entries: sanitizedEntries,
      });
      return;
    }

    res.json({
      profile: profilePublic,
      access: 'full',
      month,
      calendar_days: Array.from(byDay.values()),
      entries: sanitizedEntries,
    });
  });

  const BOT_UA_RE =
    /(?:bot|crawl|spider|headless|playwright|puppeteer|selenium|phantomjs|axios|curl|wget|python-requests|go-http-client|java\/|httpclient|node-fetch|undici|lighthouse|pagespeed|slurp|mediapartners|facebookexternalhit|twitterbot|whatsapp|telegrambot|discordbot|scraper|bingpreview|applebot|googlebot|yandex|duckduckbot|baiduspider|semrush|ahrefs|mj12bot)/i;

  app.post('/api/track-reader', (req, res) => {
    const origin = req.get('Origin');
    if (origin) {
      try {
        const expectedHost = String(req.get('X-Forwarded-Host') || req.get('Host') || '').split(',')[0].trim();
        if (expectedHost && new URL(origin).host !== expectedHost) {
          res.status(403).json({ ok: false, error: 'Permintaan lintas origin ditolak.' });
          return;
        }
      } catch {
        res.status(403).json({ ok: false, error: 'Permintaan lintas origin ditolak.' });
        return;
      }
    }
    const fetchSite = String(req.get('Sec-Fetch-Site') || '').toLowerCase();
    if (fetchSite === 'cross-site') {
      res.json({ ok: true, ignored: 'cross-site' });
      return;
    }

    const ua = String(req.get('User-Agent') || '').trim();
    if (!ua || BOT_UA_RE.test(ua)) {
      res.json({ ok: true, ignored: 'bot' });
      return;
    }

    let payload: Record<string, unknown> = {};
    if (typeof req.body === 'string') {
      if (req.body.length > 8192) {
        res.json({ ok: true, ignored: 'payload' });
        return;
      }
      try {
        const parsed = JSON.parse(req.body);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          payload = parsed as Record<string, unknown>;
        }
      } catch {
        res.json({ ok: true, ignored: 'invalid-json' });
        return;
      }
    } else if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
      payload = req.body as Record<string, unknown>;
    }

    const rawIds = Array.isArray(payload.entry_ids)
      ? payload.entry_ids
      : payload.entry_id !== undefined
        ? [payload.entry_id]
        : [];
    const entryIds = Array.from(
      new Set(rawIds.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0)),
    ).slice(0, 25);

    if (entryIds.length === 0) {
      res.json({ ok: true, counted: [], counts: {} });
      return;
    }

    const netHash = hashNetwork(req) || sha256Hex(`ua:${ua.slice(0, 120)}`).slice(0, 16);
    if (!checkRateLimit(`reader_rl:${netHash}`, 60, 60)) {
      res.json({ ok: true, ignored: 'rate-limit' });
      return;
    }

    const viewerSess = getSessionUser(req);
    const viewerId = viewerSess ? viewerSess.user.id : 0;
    const utcDate = new Date().toISOString().slice(0, 10);
    const counted: number[] = [];
    const counts: Record<string, number> = {};

    for (const entryId of entryIds) {
      const entry = entriesStore.get(entryId);
      if (!entry || !entry.is_public) continue;
      const owner = usersStore.get(entry.user_id);
      if (!owner || owner.suspended_at !== null || !owner.timeline_public) continue;
      if (owner.hidden_categories_public.includes(entry.category)) continue;

      const currentCount = Math.max(0, entry.reader_count || 0);
      if (viewerId > 0 && owner.id === viewerId) {
        counts[String(entryId)] = currentCount;
        continue;
      }

      const dedupKey = sha256Hex(`${netHash}:${entryId}:${utcDate}`);
      if (!entryReaderHitsStore.has(dedupKey)) {
        entryReaderHitsStore.add(dedupKey);
        entry.reader_count = currentCount + 1;
        counted.push(entryId);
        counts[String(entryId)] = entry.reader_count;
      } else {
        counts[String(entryId)] = currentCount;
      }
    }

    res.json({ ok: true, counted, counts });
  });

  // =========================================================================
  // Helpers for Admin Hierarchy, Mandatory 2FA TOTP, Tenant & Moderation
  // =========================================================================
  function timingSafeStringMatch(provided: string, expected: string): boolean {
    if (!provided || !expected) return false;
    const h1 = crypto.createHash('sha256').update(provided).digest();
    const h2 = crypto.createHash('sha256').update(expected).digest();
    return crypto.timingSafeEqual(h1, h2);
  }

  function ensureFounderAdminAccount(): AdminAccountRow {
    const existing = adminAccountsStore.get('founder:root');
    if (existing) return existing;
    const firstAdminEmail =
      ADMIN_EMAILS.split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)[0] || 'founder@logs.my.id';
    const acc: AdminAccountRow = {
      admin_key: 'founder:root',
      role: 'founder',
      user_id: null,
      email: firstAdminEmail,
      passcode_hash: '',
      totp_secret_enc: '',
      pending_totp_secret_enc: '',
      totp_enabled: false,
      last_totp_step: -1,
      recovery_hashes: [],
      updated_at: nowSec(),
    };
    adminAccountsStore.set(acc.admin_key, acc);
    return acc;
  }

  function ensureUserAdminAccount(user: UserRow, role: 'founder' | 'staff'): AdminAccountRow {
    const key = `user:${user.id}`;
    const existing = adminAccountsStore.get(key);
    if (existing) {
      existing.role = role;
      existing.email = user.email.toLowerCase();
      return existing;
    }
    const acc: AdminAccountRow = {
      admin_key: key,
      role,
      user_id: user.id,
      email: user.email.toLowerCase(),
      passcode_hash: '',
      totp_secret_enc: '',
      pending_totp_secret_enc: '',
      totp_enabled: false,
      last_totp_step: -1,
      recovery_hashes: [],
      updated_at: nowSec(),
    };
    adminAccountsStore.set(key, acc);
    return acc;
  }

  function sanitizeStaffPermissions(raw: unknown): StaffPermission[] {
    if (!Array.isArray(raw)) return [...DEFAULT_STAFF_PERMISSIONS];
    const out: StaffPermission[] = [];
    for (const item of raw) {
      const p = String(item || '').trim() as StaffPermission;
      if (STAFF_PERMISSION_SET.has(p) && !out.includes(p)) out.push(p);
    }
    return out;
  }

  function sanitizeAllowedTenantIds(raw: unknown): number[] {
    if (!Array.isArray(raw)) return [];
    const out: number[] = [];
    for (const item of raw) {
      const n = Number(item);
      if (Number.isInteger(n) && n > 0 && !out.includes(n)) out.push(n);
    }
    return out;
  }

  function writeAdminAuditLog(params: {
    actor_admin_key: string;
    actor_label: string;
    actor_role: 'founder' | 'staff';
    action: string;
    target_type: AdminAuditLogRow['target_type'];
    target_id?: string;
    reason?: string;
    details?: Record<string, unknown>;
  }): void {
    adminAuditLogsStore.unshift({
      id: nextAdminAuditId++,
      actor_admin_key: params.actor_admin_key,
      actor_label: params.actor_label,
      actor_role: params.actor_role,
      action: params.action,
      target_type: params.target_type,
      target_id: params.target_id || '',
      reason: params.reason || '',
      details: params.details || {},
      created_at: nowSec(),
    });
    if (adminAuditLogsStore.length > 500) {
      adminAuditLogsStore.length = 500;
    }
  }

  function getAdminSessionTokenFromReq(req: express.Request): string {
    const headerTok = (req.get('X-Admin-Token') || '').trim();
    if (/^[A-Za-z0-9_-]{32,128}$/.test(headerTok)) return headerTok;
    const cookieTok = getCookie(req, 'logs_admin_session');
    if (/^[A-Za-z0-9_-]{32,128}$/.test(cookieTok)) return cookieTok;
    return '';
  }

  function isAdminMutationOriginValid(req: express.Request): boolean {
    if (req.get('X-Admin-Token')) return true;
    return isSameOriginMutation(req);
  }

  function getAdminSessionContext(req: express.Request): {
    session: AdminSessionRow;
    account: AdminAccountRow;
    user: UserRow | null;
    tokenHash: string;
  } | null {
    const token = getAdminSessionTokenFromReq(req);
    if (!token) return null;
    const hash = sha256Hex(token);
    const sess = adminSessionsStore.get(hash);
    if (!sess || sess.expires_at <= nowSec()) {
      adminSessionsStore.delete(hash);
      return null;
    }
    const account = adminAccountsStore.get(sess.admin_key);
    if (!account) {
      adminSessionsStore.delete(hash);
      return null;
    }
    let user: UserRow | null = null;
    if (account.user_id !== null) {
      user = usersStore.get(account.user_id) || null;
      if (!user || user.suspended_at !== null) {
        adminSessionsStore.delete(hash);
        return null;
      }
      const effRole = resolveEffectiveAdminRole(user);
      if (effRole !== account.role) {
        adminSessionsStore.delete(hash);
        return null;
      }
    }
    return { session: sess, account, user, tokenHash: hash };
  }

  function formatAdminAccountSummary(
    account: AdminAccountRow,
    user: UserRow | null,
    twoFactorVerified: boolean,
  ) {
    const permissions: string[] =
      account.role === 'founder'
        ? [
            'global_users',
            'delete_users',
            'global_groups',
            'delete_groups',
            'moderate_comments',
            'suspend_users',
            'view_users_groups',
            'manage_staff',
            'audit_logs',
            'readiness',
          ]
        : user
          ? [...user.staff_permissions]
          : [];
    return {
      admin_key: account.admin_key,
      role: account.role,
      user_id: account.user_id,
      email: user ? user.email : account.email,
      display_name: user ? user.display_name || user.username : 'Founder / Super Admin',
      totp_enabled: account.totp_enabled,
      two_factor_verified: twoFactorVerified && account.totp_enabled,
      recovery_codes_remaining: account.recovery_hashes.length,
      permissions,
      allowed_tenant_ids: account.role === 'staff' && user ? [...user.allowed_tenant_ids] : [],
    };
  }

  type AdminAuthResult =
    | {
        ok: true;
        session: AdminSessionRow;
        account: AdminAccountRow;
        user: UserRow | null;
        actorLabel: string;
      }
    | { ok: false; status: number; error: string; code: string };

  function requireVerifiedAdmin(
    req: express.Request,
    options?: {
      allowedRoles?: Array<'founder' | 'staff'>;
      requiredPermission?: StaffPermission;
      requireStepUp?: boolean;
      body?: Record<string, unknown>;
      minReasonLen?: number;
    },
  ): AdminAuthResult {
    const ctx = getAdminSessionContext(req);
    if (!ctx) {
      return {
        ok: false,
        status: 401,
        error: 'Sesi admin diperlukan. Silakan masuk melalui Panel Admin (/admin).',
        code: 'ADMIN_UNAUTHENTICATED',
      };
    }
    if (!ctx.account.totp_enabled) {
      return {
        ok: false,
        status: 403,
        error: '2FA (TOTP) wajib diaktifkan terlebih dahulu sebelum mengakses fitur admin.',
        code: 'TWO_FACTOR_SETUP_REQUIRED',
      };
    }
    if (!ctx.session.two_factor_verified) {
      return {
        ok: false,
        status: 403,
        error: 'Verifikasi kode 2FA (6 digit TOTP) diperlukan untuk melanjutkan sesi admin.',
        code: 'TWO_FACTOR_VERIFY_REQUIRED',
      };
    }
    const allowedRoles = options?.allowedRoles || ['founder', 'staff'];
    if (!allowedRoles.includes(ctx.account.role)) {
      return {
        ok: false,
        status: 403,
        error: 'Akses ditolak: tindakan ini khusus Founder / Super Admin.',
        code: 'FORBIDDEN_ROLE',
      };
    }
    if (ctx.account.role === 'staff' && options?.requiredPermission) {
      const perms = ctx.user?.staff_permissions || [];
      if (!perms.includes(options.requiredPermission)) {
        return {
          ok: false,
          status: 403,
          error: `Admin Pegawai tidak memiliki izin "${options.requiredPermission}".`,
          code: 'FORBIDDEN_PERMISSION',
        };
      }
    }
    if (options?.requireStepUp) {
      const b = options.body || ((req.body || {}) as Record<string, unknown>);
      const minLen = options.minReasonLen ?? 5;
      const reasonCheck = checkSafeText(b.reason, 240, true);
      if (!reasonCheck.ok || reasonCheck.text.length < minLen) {
        return {
          ok: false,
          status: 400,
          error: `Alasan tindakan kritis wajib diisi minimal ${minLen} karakter.`,
          code: 'REASON_REQUIRED',
        };
      }
      const totpCode = String(b.totp_code || b.code || '').trim();
      if (!totpCode) {
        return {
          ok: false,
          status: 403,
          error: 'Kode 2FA (6 digit dari Google/Microsoft Authenticator) wajib diisi untuk aksi kritis ini.',
          code: 'STEP_UP_2FA_REQUIRED',
        };
      }
      let secret = '';
      try {
        secret = decryptSecret(ctx.account.totp_secret_enc, TOTP_ENC_SEED);
      } catch {
        return {
          ok: false,
          status: 500,
          error: 'Konfigurasi secret 2FA tidak valid. Hubungi Founder.',
          code: 'TWO_FACTOR_SECRET_ERROR',
        };
      }
      const check = verifyTotpCode(secret, totpCode, ctx.account.last_totp_step);
      if (!check.ok) {
        return {
          ok: false,
          status: 403,
          error: 'Kode 2FA 6 digit tidak valid atau sudah kedaluwarsa/terpakai.',
          code: 'INVALID_STEP_UP_2FA',
        };
      }
      ctx.account.last_totp_step = check.matchedStep;
      ctx.account.updated_at = nowSec();
      ctx.session.last_step_up_at = nowSec();
    }

    const actorLabel =
      ctx.user?.email.toLowerCase() || ctx.account.email || ctx.account.admin_key;
    return {
      ok: true,
      session: ctx.session,
      account: ctx.account,
      user: ctx.user,
      actorLabel,
    };
  }

  function purgeAllAdminSessionsForKey(adminKey: string, exceptTokenHash?: string): void {
    for (const [h, s] of adminSessionsStore.entries()) {
      if (s.admin_key === adminKey && h !== exceptTokenHash) {
        adminSessionsStore.delete(h);
      }
    }
  }

  function purgeAllUserSessions(userId: number): void {
    for (const [h, s] of sessionsStore.entries()) {
      if (s.user_id === userId) {
        sessionsStore.delete(h);
      }
    }
  }

  function canStaffAccessTenant(user: UserRow, tenantId: number): boolean {
    if (user.allowed_tenant_ids.includes(tenantId)) return true;
    return Boolean(getActiveMember(tenantId, user.id));
  }

  function getStaffAccessibleTenantIds(user: UserRow): Set<number> {
    const ids = new Set<number>(user.allowed_tenant_ids);
    for (const m of tenantMembersStore.values()) {
      if (m.user_id === user.id && m.status === 'active') {
        ids.add(m.tenant_id);
      }
    }
    return ids;
  }

  // =========================================================================
  // BAGIAN C — ADMIN HIERARCHY, MANDATORY TOTP 2FA & USER/TENANT MANAGEMENT
  // =========================================================================
  app.get('/api/admin/auth/status', (_req, res) => {
    const founder = ensureFounderAdminAccount();
    let staffCount = 0;
    for (const u of usersStore.values()) {
      if (u.admin_role === 'staff') staffCount += 1;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      has_admin_secret_env: Boolean(ADMIN_SECRET),
      first_run_setup_available: !ADMIN_SECRET && !founder.passcode_hash,
      founder_totp_enabled: founder.totp_enabled,
      admin_emails_configured: Boolean(ADMIN_EMAILS),
      staff_count: staffCount,
    });
  });

  app.post('/api/admin/auth/bootstrap', (req, res) => {
    if (!isAdminMutationOriginValid(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const founder = ensureFounderAdminAccount();
    if (ADMIN_SECRET || founder.passcode_hash) {
      res.status(409).json({
        error: 'Passcode awal Founder sudah ditetapkan. Gunakan form login Founder.',
      });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const passcode = String(body.passcode || '');
    const emailRaw = String(body.email || '').trim().toLowerCase();
    if (passcode.length < 10 || passcode.length > 128) {
      res.status(400).json({ error: 'Passcode Founder minimal 10 karakter.' });
      return;
    }
    if (emailRaw && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
      res.status(400).json({ error: 'Format email Founder tidak valid.' });
      return;
    }
    const ts = nowSec();
    founder.passcode_hash = hashPasscode(passcode);
    if (emailRaw) founder.email = emailRaw;
    founder.updated_at = ts;

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256Hex(rawToken);
    adminSessionsStore.set(tokenHash, {
      token_hash: tokenHash,
      admin_key: founder.admin_key,
      role: 'founder',
      two_factor_verified: false,
      last_step_up_at: 0,
      expires_at: ts + ADMIN_SESSION_TTL_SEC,
      created_at: ts,
    });
    setAdminSessionCookie(res, rawToken, ADMIN_SESSION_TTL_SEC);
    writeAdminAuditLog({
      actor_admin_key: founder.admin_key,
      actor_label: founder.email,
      actor_role: 'founder',
      action: 'founder_bootstrap_passcode',
      target_type: 'auth',
      target_id: founder.admin_key,
      reason: 'Inisialisasi passcode Founder pertama kali',
    });
    res.status(201).json({
      admin_token: rawToken,
      two_factor_verified: false,
      account: formatAdminAccountSummary(founder, null, false),
    });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    if (!isAdminMutationOriginValid(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const netKey = `admin_login:${hashNetwork(req) || 'local'}`;
    if (!checkRateLimit(netKey, 15, 300)) {
      res.status(429).json({ error: 'Terlalu banyak percobaan login admin. Tunggu 5 menit.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const mode = String(body.mode || 'founder').trim().toLowerCase();
    const ts = nowSec();

    let account: AdminAccountRow | null = null;
    let user: UserRow | null = null;

    if (mode === 'founder') {
      const founder = ensureFounderAdminAccount();
      const secretInput = String(body.secret || body.passcode || '');
      if (secretInput) {
        const envMatch = Boolean(ADMIN_SECRET && timingSafeStringMatch(secretInput, ADMIN_SECRET));
        const passMatch = Boolean(
          founder.passcode_hash && verifyPasscode(secretInput, founder.passcode_hash),
        );
        if (!envMatch && !passMatch) {
          res.status(401).json({ error: 'Secret / passcode Founder tidak cocok.' });
          return;
        }
        account = founder;
      } else {
        const appSess = getSessionUser(req);
        if (!appSess || resolveEffectiveAdminRole(appSess.user) !== 'founder') {
          res.status(401).json({
            error: 'Masukkan ADMIN_SECRET / passcode Founder atau login Google dengan email Founder.',
          });
          return;
        }
        user = appSess.user;
        account = ensureUserAdminAccount(user, 'founder');
      }
    } else if (mode === 'staff') {
      const identifier = String(body.identifier || body.email || '').trim().toLowerCase();
      const passcode = String(body.passcode || '');
      if (identifier) {
        const target = Array.from(usersStore.values()).find(
          (u) => u.email.toLowerCase() === identifier || u.username.toLowerCase() === identifier,
        );
        if (!target || resolveEffectiveAdminRole(target) !== 'staff') {
          res.status(401).json({ error: 'Akun Admin Pegawai tidak ditemukan atau belum diaktifkan.' });
          return;
        }
        if (target.suspended_at !== null) {
          res.status(403).json({ error: 'Akun Admin Pegawai ini sedang disuspend.' });
          return;
        }
        const staffAcc = ensureUserAdminAccount(target, 'staff');
        if (!staffAcc.passcode_hash || !passcode || !verifyPasscode(passcode, staffAcc.passcode_hash)) {
          res.status(401).json({ error: 'Email/username atau passcode Admin Pegawai salah.' });
          return;
        }
        user = target;
        account = staffAcc;
      } else {
        const appSess = getSessionUser(req);
        if (!appSess || resolveEffectiveAdminRole(appSess.user) !== 'staff') {
          res.status(401).json({
            error: 'Masukkan email/username dan passcode Admin Pegawai.',
          });
          return;
        }
        user = appSess.user;
        account = ensureUserAdminAccount(user, 'staff');
        if (account.passcode_hash) {
          if (!passcode || !verifyPasscode(passcode, account.passcode_hash)) {
            res.status(401).json({ error: 'Passcode Admin Pegawai wajib diisi dengan benar.' });
            return;
          }
        }
      }
    } else {
      res.status(400).json({ error: 'Mode login admin harus founder atau staff.' });
      return;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256Hex(rawToken);
    adminSessionsStore.set(tokenHash, {
      token_hash: tokenHash,
      admin_key: account.admin_key,
      role: account.role,
      two_factor_verified: false,
      last_step_up_at: 0,
      expires_at: ts + ADMIN_SESSION_TTL_SEC,
      created_at: ts,
    });
    setAdminSessionCookie(res, rawToken, ADMIN_SESSION_TTL_SEC);
    writeAdminAuditLog({
      actor_admin_key: account.admin_key,
      actor_label: user ? user.email : account.email,
      actor_role: account.role,
      action: 'admin_login_step1',
      target_type: 'auth',
      target_id: account.admin_key,
      reason: account.totp_enabled ? 'Menunggu verifikasi 2FA TOTP' : 'Menunggu aktivasi wajib 2FA TOTP',
    });
    res.json({
      admin_token: rawToken,
      two_factor_verified: false,
      account: formatAdminAccountSummary(account, user, false),
    });
  });

  app.post('/api/admin/auth/logout', (req, res) => {
    if (!isAdminMutationOriginValid(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const ctx = getAdminSessionContext(req);
    if (ctx) {
      adminSessionsStore.delete(ctx.tokenHash);
    }
    setAdminSessionCookie(res, '', 0);
    res.json({ ok: true });
  });

  app.get('/api/admin/auth/me', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ctx = getAdminSessionContext(req);
    if (!ctx) {
      res.json({ authenticated: false, two_factor_verified: false, account: null });
      return;
    }
    res.json({
      authenticated: true,
      two_factor_verified: ctx.session.two_factor_verified && ctx.account.totp_enabled,
      account: formatAdminAccountSummary(ctx.account, ctx.user, ctx.session.two_factor_verified),
    });
  });

  app.post('/api/admin/2fa/setup', async (req, res) => {
    if (!isAdminMutationOriginValid(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const ctx = getAdminSessionContext(req);
    if (!ctx) {
      res.status(401).json({ error: 'Sesi admin diperlukan.' });
      return;
    }
    if (ctx.account.totp_enabled && !ctx.session.two_factor_verified) {
      res.status(403).json({ error: '2FA sudah aktif. Verifikasi kode 6 digit terlebih dahulu.' });
      return;
    }
    const secret = generateTotpSecret();
    const label = `${ctx.account.role === 'founder' ? 'Founder' : 'Pegawai'}:${ctx.user?.email || ctx.account.email}`;
    const otpauthUri = buildOtpAuthUri({
      secret,
      accountLabel: label,
      issuer: 'logs.my.id Admin',
    });
    const qrDataUrl = await generateQrDataUrl(otpauthUri);
    ctx.account.pending_totp_secret_enc = encryptSecret(secret, TOTP_ENC_SEED);
    ctx.account.updated_at = nowSec();

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      qr_data_url: qrDataUrl,
      otpauth_uri: otpauthUri,
      manual_secret: secret,
      account_label: label,
    });
  });

  app.post('/api/admin/2fa/verify', (req, res) => {
    if (!isAdminMutationOriginValid(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const netKey = `admin_2fa:${hashNetwork(req) || 'local'}`;
    if (!checkRateLimit(netKey, 12, 300)) {
      res.status(429).json({ error: 'Terlalu banyak percobaan 2FA. Tunggu 5 menit.' });
      return;
    }
    const ctx = getAdminSessionContext(req);
    if (!ctx) {
      res.status(401).json({ error: 'Sesi admin diperlukan.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const rawCode = String(body.code || body.totp_code || '').trim();
    const rawRecovery = String(body.recovery_code || '').trim();
    const ts = nowSec();

    if (!ctx.account.totp_enabled) {
      if (!ctx.account.pending_totp_secret_enc) {
        res.status(400).json({ error: 'Silakan generate QR 2FA terlebih dahulu.' });
        return;
      }
      let pendingSecret = '';
      try {
        pendingSecret = decryptSecret(ctx.account.pending_totp_secret_enc, TOTP_ENC_SEED);
      } catch {
        res.status(400).json({ error: 'Setup 2FA kedaluwarsa. Generate QR baru.' });
        return;
      }
      const check = verifyTotpCode(pendingSecret, rawCode, ctx.account.last_totp_step);
      if (!check.ok) {
        res.status(400).json({ error: 'Kode TOTP 6 digit salah atau belum sinkron.' });
        return;
      }
      const generated = generateRecoveryCodes(8);
      ctx.account.totp_secret_enc = encryptSecret(pendingSecret, TOTP_ENC_SEED);
      ctx.account.pending_totp_secret_enc = '';
      ctx.account.totp_enabled = true;
      ctx.account.last_totp_step = check.matchedStep;
      ctx.account.recovery_hashes = generated.map((g) => g.hash);
      ctx.account.updated_at = ts;
      ctx.session.two_factor_verified = true;
      ctx.session.last_step_up_at = ts;

      writeAdminAuditLog({
        actor_admin_key: ctx.account.admin_key,
        actor_label: ctx.user?.email || ctx.account.email,
        actor_role: ctx.account.role,
        action: '2fa_activated',
        target_type: '2fa',
        target_id: ctx.account.admin_key,
        reason: 'Aktivasi wajib 2FA TOTP pertama kali',
      });

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        activated: true,
        two_factor_verified: true,
        recovery_codes: generated.map((g) => g.code),
        account: formatAdminAccountSummary(ctx.account, ctx.user, true),
      });
      return;
    }

    // Already enabled: verify TOTP or one-time recovery code
    let usedRecovery = false;
    if (rawRecovery) {
      const recCheck = consumeRecoveryCode(rawRecovery, ctx.account.recovery_hashes);
      if (!recCheck.ok) {
        res.status(401).json({ error: 'Recovery code tidak valid atau sudah pernah digunakan.' });
        return;
      }
      ctx.account.recovery_hashes = recCheck.remainingHashes;
      usedRecovery = true;
    } else {
      let secret = '';
      try {
        secret = decryptSecret(ctx.account.totp_secret_enc, TOTP_ENC_SEED);
      } catch {
        res.status(500).json({ error: 'Data 2FA rusak. Hubungi Founder.' });
        return;
      }
      const check = verifyTotpCode(secret, rawCode, ctx.account.last_totp_step);
      if (!check.ok) {
        res.status(401).json({ error: 'Kode 2FA 6 digit tidak cocok atau sudah terpakai.' });
        return;
      }
      ctx.account.last_totp_step = check.matchedStep;
    }

    ctx.account.updated_at = ts;
    ctx.session.two_factor_verified = true;
    ctx.session.last_step_up_at = ts;
    writeAdminAuditLog({
      actor_admin_key: ctx.account.admin_key,
      actor_label: ctx.user?.email || ctx.account.email,
      actor_role: ctx.account.role,
      action: usedRecovery ? '2fa_verified_recovery' : '2fa_verified_totp',
      target_type: '2fa',
      target_id: ctx.account.admin_key,
      reason: usedRecovery ? 'Login menggunakan recovery code satu kali pakai' : 'Verifikasi login TOTP 6 digit',
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      activated: false,
      used_recovery_code: usedRecovery,
      two_factor_verified: true,
      account: formatAdminAccountSummary(ctx.account, ctx.user, true),
    });
  });

  app.post('/api/admin/2fa/recovery-codes', (req, res) => {
    if (!isAdminMutationOriginValid(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const auth = requireVerifiedAdmin(req, {
      allowedRoles: ['founder', 'staff'],
      requireStepUp: true,
      body: {
        ...(req.body || {}),
        reason: (req.body as Record<string, unknown> | undefined)?.reason || 'Regenerasi 8 kode pemulihan 2FA baru',
      },
    });
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error, code: auth.code });
      return;
    }
    const generated = generateRecoveryCodes(8);
    auth.account.recovery_hashes = generated.map((g) => g.hash);
    auth.account.updated_at = nowSec();
    writeAdminAuditLog({
      actor_admin_key: auth.account.admin_key,
      actor_label: auth.actorLabel,
      actor_role: auth.account.role,
      action: '2fa_recovery_regenerated',
      target_type: '2fa',
      target_id: auth.account.admin_key,
      reason: String((req.body as Record<string, unknown>)?.reason || 'Regenerasi 8 kode pemulihan 2FA'),
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      recovery_codes: generated.map((g) => g.code),
      recovery_codes_remaining: generated.length,
    });
  });

  app.post('/api/admin/2fa/disable', (req, res) => {
    if (!isAdminMutationOriginValid(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const targetAdminKey = String(body.target_admin_key || '').trim();

    if (targetAdminKey) {
      const auth = requireVerifiedAdmin(req, {
        allowedRoles: ['founder'],
        requireStepUp: true,
        body,
      });
      if (!auth.ok) {
        res.status(auth.status).json({ error: auth.error, code: auth.code });
        return;
      }
      if (targetAdminKey === auth.account.admin_key) {
        res.status(400).json({ error: 'Untuk menonaktifkan 2FA sendiri, gunakan recovery code.' });
        return;
      }
      const targetAcc = adminAccountsStore.get(targetAdminKey);
      if (!targetAcc || targetAcc.role !== 'staff') {
        res.status(404).json({ error: 'Akun 2FA Admin Pegawai tidak ditemukan.' });
        return;
      }
      targetAcc.totp_enabled = false;
      targetAcc.totp_secret_enc = '';
      targetAcc.pending_totp_secret_enc = '';
      targetAcc.last_totp_step = -1;
      targetAcc.recovery_hashes = [];
      targetAcc.updated_at = nowSec();
      purgeAllAdminSessionsForKey(targetAcc.admin_key);

      writeAdminAuditLog({
        actor_admin_key: auth.account.admin_key,
        actor_label: auth.actorLabel,
        actor_role: 'founder',
        action: 'staff_2fa_reset',
        target_type: '2fa',
        target_id: targetAcc.admin_key,
        reason: String(body.reason || '').trim(),
      });
      res.json({ ok: true, target_admin_key: targetAcc.admin_key });
      return;
    }

    // Self-disable: strictly requires verified admin + recovery_code + reason
    const auth = requireVerifiedAdmin(req, { allowedRoles: ['founder', 'staff'] });
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error, code: auth.code });
      return;
    }
    const reasonCheck = checkSafeText(body.reason, 240, true);
    if (!reasonCheck.ok || reasonCheck.text.length < 5) {
      res.status(400).json({ error: 'Alasan reset 2FA wajib diisi minimal 5 karakter.' });
      return;
    }
    const recCheck = consumeRecoveryCode(body.recovery_code, auth.account.recovery_hashes);
    if (!recCheck.ok) {
      res.status(403).json({
        error: 'Recovery code yang valid wajib dimasukkan untuk menonaktifkan/reset 2FA sendiri.',
      });
      return;
    }
    auth.account.totp_enabled = false;
    auth.account.totp_secret_enc = '';
    auth.account.pending_totp_secret_enc = '';
    auth.account.last_totp_step = -1;
    auth.account.recovery_hashes = [];
    auth.account.updated_at = nowSec();
    auth.session.two_factor_verified = false;
    purgeAllAdminSessionsForKey(auth.account.admin_key, auth.session.token_hash);

    writeAdminAuditLog({
      actor_admin_key: auth.account.admin_key,
      actor_label: auth.actorLabel,
      actor_role: auth.account.role,
      action: '2fa_disabled_self',
      target_type: '2fa',
      target_id: auth.account.admin_key,
      reason: reasonCheck.text,
    });
    res.json({
      ok: true,
      two_factor_verified: false,
      totp_enabled: false,
      message: '2FA direset. Anda wajib menautkan Authenticator baru sebelum mengakses panel admin.',
    });
  });

  // ===== Global Users Hierarchy Management =====
  function formatAdminUserRow(u: UserRow) {
    const effRole = resolveEffectiveAdminRole(u);
    const acc = adminAccountsStore.get(`user:${u.id}`);
    let entryCount = 0;
    for (const e of entriesStore.values()) {
      if (e.user_id === u.id) entryCount += 1;
    }
    let tenantCount = 0;
    for (const m of tenantMembersStore.values()) {
      if (m.user_id === u.id && m.status === 'active') tenantCount += 1;
    }
    return {
      id: u.id,
      email: u.email,
      username: u.username,
      display_name: u.display_name,
      lang: u.lang,
      currency_code: u.currency_code,
      admin_role: effRole,
      staff_permissions: effRole === 'staff' ? [...u.staff_permissions] : [],
      allowed_tenant_ids: effRole === 'staff' ? [...u.allowed_tenant_ids] : [],
      suspended_at: u.suspended_at,
      suspended_reason: u.suspended_reason,
      suspended_by: u.suspended_by,
      totp_enabled: acc?.totp_enabled || false,
      has_passcode: Boolean(acc?.passcode_hash),
      entry_count: entryCount,
      tenant_count: tenantCount,
      created_at: u.created_at,
      updated_at: u.updated_at,
    };
  }

  app.get('/api/admin/users', (req, res) => {
    const auth = requireVerifiedAdmin(req, {
      allowedRoles: ['founder', 'staff'],
      requiredPermission: 'view_users_groups',
    });
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error, code: auth.code });
      return;
    }
    const q = String(req.query.q || '').trim().toLowerCase();
    const list = Array.from(usersStore.values())
      .filter((u) => {
        if (!q) return true;
        return (
          u.email.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          u.display_name.toLowerCase().includes(q) ||
          String(u.id) === q
        );
      })
      .sort((a, b) => b.id - a.id)
      .map(formatAdminUserRow);
    res.json({ users: list, total: list.length });
  });

  app.post('/api/admin/users', (req, res) => {
    if (!isAdminMutationOriginValid(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const auth = requireVerifiedAdmin(req, {
      allowedRoles: ['founder'],
      requireStepUp: true,
      body,
    });
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error, code: auth.code });
      return;
    }
    const email = String(body.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Email user tidak valid.' });
      return;
    }
    for (const existing of usersStore.values()) {
      if (existing.email.toLowerCase() === email) {
        res.status(409).json({ error: 'Email sudah terdaftar.' });
        return;
      }
    }
    const rawUsername = sanitizeUsername(String(body.username || email.split('@')[0]));
    let username = isValidUsername(rawUsername) ? rawUsername : `user_${crypto.randomInt(1000, 9999)}`;
    if (findUserByUsername(username)) {
      username = `${username.slice(0, 22)}_${crypto.randomInt(100, 999)}`;
    }
    const displayName = String(body.display_name || username).trim().slice(0, 60);
    const adminRole: AdminRole = body.admin_role === 'staff' ? 'staff' : 'none';
    const staffPermissions =
      adminRole === 'staff' ? sanitizeStaffPermissions(body.staff_permissions) : [];
    const allowedTenantIds =
      adminRole === 'staff' ? sanitizeAllowedTenantIds(body.allowed_tenant_ids) : [];
    const staffPasscode = String(body.staff_passcode || '').trim();
    if (adminRole === 'staff' && staffPasscode.length < 8) {
      res.status(400).json({ error: 'Passcode Admin Pegawai minimal 8 karakter.' });
      return;
    }

    const ts = nowSec();
    const user: UserRow = {
      id: nextUserId++,
      google_sub: `__admin_created_${crypto.randomBytes(8).toString('hex')}__`,
      email,
      username,
      phone: '',
      alias_email_public: false,
      alias_phone_public: false,
      display_name: displayName,
      bio: '',
      avatar_url: '',
      lang: 'id',
      currency_code: 'IDR',
      calendar_public: false,
      timeline_public: false,
      hide_amounts_public: true,
      hide_menstrual_public: true,
      hidden_categories_public: ['menstrual'],
      enabled_categories: [...DEFAULT_ENABLED_CATEGORIES],
      custom_categories: [],
      default_category_mode: 'last_used',
      default_category: 'diary',
      last_used_category: null,
      admin_role: adminRole,
      staff_permissions: staffPermissions,
      allowed_tenant_ids: allowedTenantIds,
      suspended_at: null,
      suspended_reason: '',
      suspended_by: '',
      created_at: ts,
      updated_at: ts,
    };
    usersStore.set(user.id, user);
    if (adminRole === 'staff') {
      const acc = ensureUserAdminAccount(user, 'staff');
      acc.passcode_hash = hashPasscode(staffPasscode);
      acc.updated_at = ts;
    }

    writeAdminAuditLog({
      actor_admin_key: auth.account.admin_key,
      actor_label: auth.actorLabel,
      actor_role: 'founder',
      action: adminRole === 'staff' ? 'staff_created' : 'user_created',
      target_type: adminRole === 'staff' ? 'staff' : 'user',
      target_id: String(user.id),
      reason: String(body.reason || '').trim(),
      details: { email: user.email, admin_role: adminRole },
    });

    res.status(201).json({ user: formatAdminUserRow(user) });
  });

  app.get('/api/admin/users/:id', (req, res) => {
    const auth = requireVerifiedAdmin(req, {
      allowedRoles: ['founder', 'staff'],
      requiredPermission: 'view_users_groups',
    });
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error, code: auth.code });
      return;
    }
    const id = Number(req.params.id);
    const target = usersStore.get(id);
    if (!target) {
      res.status(404).json({ error: 'User tidak ditemukan.' });
      return;
    }
    res.json({ user: formatAdminUserRow(target) });
  });

  function handleAdminUpdateUser(req: express.Request, res: express.Response) {
    if (!isAdminMutationOriginValid(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const auth = requireVerifiedAdmin(req, {
      allowedRoles: ['founder'],
      requireStepUp: true,
      body,
    });
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error, code: auth.code });
      return;
    }
    const id = Number(req.params.id);
    const target = usersStore.get(id);
    if (!target) {
      res.status(404).json({ error: 'User tidak ditemukan.' });
      return;
    }
    if (typeof body.display_name === 'string') {
      target.display_name = body.display_name.trim().slice(0, 60);
    }
    if (typeof body.username === 'string') {
      const cleaned = sanitizeUsername(body.username);
      if (!isValidUsername(cleaned)) {
        res.status(400).json({ error: 'Format username tidak valid.' });
        return;
      }
      const dup = findUserByUsername(cleaned);
      if (dup && dup.id !== target.id) {
        res.status(409).json({ error: 'Username sudah dipakai user lain.' });
        return;
      }
      target.username = cleaned;
    }
    if (typeof body.currency_code === 'string') {
      target.currency_code = sanitizeCurrencyCode(body.currency_code);
    }
    if (body.lang === 'id' || body.lang === 'en') {
      target.lang = body.lang;
    }

    if (body.admin_role !== undefined) {
      if (isEmailAdmin(target.email, ADMIN_EMAILS)) {
        res.status(409).json({ error: 'Peran Founder dari ADMIN_EMAILS tidak dapat diturunkan.' });
        return;
      }
      const nextRole = String(body.admin_role).trim().toLowerCase();
      if (nextRole !== 'none' && nextRole !== 'staff') {
        res.status(400).json({ error: 'admin_role harus none atau staff.' });
        return;
      }
      target.admin_role = nextRole as AdminRole;
      if (nextRole === 'none') {
        target.staff_permissions = [];
        target.allowed_tenant_ids = [];
        purgeAllAdminSessionsForKey(`user:${target.id}`);
        adminAccountsStore.delete(`user:${target.id}`);
      } else {
        const staffAcc = ensureUserAdminAccount(target, 'staff');
        const pass = String(body.staff_passcode || '').trim();
        if (pass) {
          if (pass.length < 8) {
            res.status(400).json({ error: 'Passcode Admin Pegawai minimal 8 karakter.' });
            return;
          }
          staffAcc.passcode_hash = hashPasscode(pass);
          staffAcc.updated_at = nowSec();
        } else if (!staffAcc.passcode_hash) {
          res.status(400).json({ error: 'Tetapkan passcode minimal 8 karakter saat mengangkat Admin Pegawai.' });
          return;
        }
      }
    }

    if (body.staff_permissions !== undefined && target.admin_role === 'staff') {
      target.staff_permissions = sanitizeStaffPermissions(body.staff_permissions);
    }
    if (body.allowed_tenant_ids !== undefined && target.admin_role === 'staff') {
      target.allowed_tenant_ids = sanitizeAllowedTenantIds(body.allowed_tenant_ids);
    }
    if (typeof body.staff_passcode === 'string' && body.staff_passcode.trim() && target.admin_role === 'staff') {
      const pass = body.staff_passcode.trim();
      if (pass.length < 8) {
        res.status(400).json({ error: 'Passcode Admin Pegawai minimal 8 karakter.' });
        return;
      }
      const staffAcc = ensureUserAdminAccount(target, 'staff');
      staffAcc.passcode_hash = hashPasscode(pass);
      staffAcc.updated_at = nowSec();
      purgeAllAdminSessionsForKey(staffAcc.admin_key);
    }

    target.updated_at = nowSec();
    writeAdminAuditLog({
      actor_admin_key: auth.account.admin_key,
      actor_label: auth.actorLabel,
      actor_role: 'founder',
      action: 'user_updated',
      target_type: target.admin_role === 'staff' ? 'staff' : 'user',
      target_id: String(target.id),
      reason: String(body.reason || '').trim(),
      details: { admin_role: target.admin_role, staff_permissions: target.staff_permissions },
    });
    res.json({ user: formatAdminUserRow(target) });
  }

  app.put('/api/admin/users/:id', handleAdminUpdateUser);
  app.patch('/api/admin/users/:id', handleAdminUpdateUser);

  app.post('/api/admin/users/:id/suspend', (req, res) => {
    if (!isAdminMutationOriginValid(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const auth = requireVerifiedAdmin(req, {
      allowedRoles: ['founder', 'staff'],
      requiredPermission: 'suspend_users',
      requireStepUp: true,
      body,
    });
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error, code: auth.code });
      return;
    }
    const id = Number(req.params.id);
    const target = usersStore.get(id);
    if (!target) {
      res.status(404).json({ error: 'User tidak ditemukan.' });
      return;
    }
    if (auth.user?.id === target.id) {
      res.status(409).json({ error: 'Tidak dapat mensuspend akun Anda sendiri.' });
      return;
    }
    const targetRole = resolveEffectiveAdminRole(target);
    if (targetRole === 'founder') {
      res.status(403).json({ error: 'Akun Founder tidak dapat disuspend.' });
      return;
    }
    if (auth.account.role === 'staff' && targetRole === 'staff') {
      res.status(403).json({ error: 'Admin Pegawai tidak berwenang mensuspend sesama Admin Pegawai.' });
      return;
    }
    const ts = nowSec();
    const reasonText = String(body.reason || '').trim();
    target.suspended_at = ts;
    target.suspended_reason = reasonText;
    target.suspended_by = auth.actorLabel;
    target.updated_at = ts;
    purgeAllUserSessions(target.id);
    purgeAllAdminSessionsForKey(`user:${target.id}`);

    writeAdminAuditLog({
      actor_admin_key: auth.account.admin_key,
      actor_label: auth.actorLabel,
      actor_role: auth.account.role,
      action: 'user_suspend',
      target_type: 'user',
      target_id: String(target.id),
      reason: reasonText,
      details: { email: target.email },
    });
    res.json({ ok: true, user: formatAdminUserRow(target) });
  });

  app.post('/api/admin/users/:id/unsuspend', (req, res) => {
    if (!isAdminMutationOriginValid(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const auth = requireVerifiedAdmin(req, {
      allowedRoles: ['founder', 'staff'],
      requiredPermission: 'suspend_users',
      requireStepUp: true,
      body,
    });
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error, code: auth.code });
      return;
    }
    const id = Number(req.params.id);
    const target = usersStore.get(id);
    if (!target) {
      res.status(404).json({ error: 'User tidak ditemukan.' });
      return;
    }
    const targetRole = resolveEffectiveAdminRole(target);
    if (auth.account.role === 'staff' && targetRole !== 'none') {
      res.status(403).json({ error: 'Admin Pegawai hanya dapat memulihkan user reguler.' });
      return;
    }
    target.suspended_at = null;
    target.suspended_reason = '';
    target.suspended_by = '';
    target.updated_at = nowSec();

    writeAdminAuditLog({
      actor_admin_key: auth.account.admin_key,
      actor_label: auth.actorLabel,
      actor_role: auth.account.role,
      action: 'user_unsuspend',
      target_type: 'user',
      target_id: String(target.id),
      reason: String(body.reason || '').trim(),
      details: { email: target.email },
    });
    res.json({ ok: true, user: formatAdminUserRow(target) });
  });

  app.delete('/api/admin/users/:id', (req, res) => {
    if (!isAdminMutationOriginValid(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const auth = requireVerifiedAdmin(req, {
      allowedRoles: ['founder'],
      requireStepUp: true,
      body,
    });
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error, code: auth.code });
      return;
    }
    const id = Number(req.params.id);
    const target = usersStore.get(id);
    if (!target) {
      res.status(404).json({ error: 'User tidak ditemukan.' });
      return;
    }
    if (auth.user?.id === target.id || resolveEffectiveAdminRole(target) === 'founder') {
      res.status(409).json({ error: 'Akun Founder tidak dapat dihapus permanen.' });
      return;
    }
    const ownsTenant = Array.from(tenantsStore.values()).some((t) => t.owner_user_id === target.id);
    if (ownsTenant) {
      res.status(409).json({
        error: 'User masih menjadi owner utama sebuah grup. Hapus atau pindahkan kepemilikan grup terlebih dahulu.',
      });
      return;
    }

    for (const [eid, e] of entriesStore.entries()) {
      if (e.user_id === target.id) entriesStore.delete(eid);
    }
    for (const [k, m] of tenantMembersStore.entries()) {
      if (m.user_id === target.id) tenantMembersStore.delete(k);
    }
    for (const [cid, c] of timelineCardsStore.entries()) {
      if (c.user_id === target.id) timelineCardsStore.delete(cid);
    }
    for (const [cmid, cm] of timelineCommentsStore.entries()) {
      if (cm.author_user_id === target.id || cm.owner_user_id === target.id) {
        timelineCommentsStore.delete(cmid);
      }
    }
    purgeAllUserSessions(target.id);
    purgeAllAdminSessionsForKey(`user:${target.id}`);
    adminAccountsStore.delete(`user:${target.id}`);
    const deletedEmail = target.email;
    usersStore.delete(target.id);

    writeAdminAuditLog({
      actor_admin_key: auth.account.admin_key,
      actor_label: auth.actorLabel,
      actor_role: 'founder',
      action: 'user_delete_permanent',
      target_type: 'user',
      target_id: String(id),
      reason: String(body.reason || '').trim(),
      details: { email: deletedEmail },
    });
    res.json({ ok: true, deleted_user_id: id });
  });

  // ===== Global & Scoped Tenants (Grup) Management =====
  function formatAdminTenantRow(t: TenantRow) {
    const owner = usersStore.get(t.owner_user_id);
    let cardCount = 0;
    for (const c of timelineCardsStore.values()) {
      if (c.tenant_id === t.id && c.status === 'active') cardCount += 1;
    }
    return {
      id: t.id,
      slug: t.slug,
      name: t.name,
      kind: t.kind,
      group_type: t.group_type || inferGroupTypeFromKind(t.kind),
      description: t.description,
      visibility_default: t.visibility_default,
      owner_user_id: t.owner_user_id,
      owner_username: owner ? owner.username : `user_${t.owner_user_id}`,
      owner_email: owner ? owner.email : '',
      active_member_count: countActiveTenantMembers(t.id),
      card_count: cardCount,
      archived_at: t.archived_at,
      created_at: t.created_at,
      updated_at: t.updated_at,
    };
  }

  app.get('/api/admin/tenants', (req, res) => {
    const auth = requireVerifiedAdmin(req, {
      allowedRoles: ['founder', 'staff'],
      requiredPermission: 'view_users_groups',
    });
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error, code: auth.code });
      return;
    }
    const q = String(req.query.q || '').trim().toLowerCase();
    const allowedIds =
      auth.account.role === 'staff' && auth.user
        ? getStaffAccessibleTenantIds(auth.user)
        : null;

    const list = Array.from(tenantsStore.values())
      .filter((t) => {
        if (allowedIds !== null && !allowedIds.has(t.id)) return false;
        if (!q) return true;
        return t.name.toLowerCase().includes(q) || t.slug.toLowerCase().includes(q);
      })
      .sort((a, b) => b.updated_at - a.updated_at || b.id - a.id)
      .map(formatAdminTenantRow);
    res.json({ tenants: list, scoped_for_staff: auth.account.role === 'staff' });
  });

  app.post('/api/admin/tenants', (req, res) => {
    if (!isAdminMutationOriginValid(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const auth = requireVerifiedAdmin(req, {
      allowedRoles: ['founder'],
      requireStepUp: true,
      body,
    });
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error, code: auth.code });
      return;
    }
    const nameCheck = checkSafeText(body.name, 80, false);
    if (!nameCheck.ok) {
      res.status(400).json({ error: `Nama grup: ${nameCheck.reason}` });
      return;
    }
    const slug = sanitizeTenantSlug(body.slug || nameCheck.text);
    if (!isValidTenantSlug(slug)) {
      res.status(400).json({ error: 'Slug grup tidak valid.' });
      return;
    }
    for (const existing of tenantsStore.values()) {
      if (existing.slug === slug) {
        res.status(409).json({ error: 'Slug grup sudah dipakai.' });
        return;
      }
    }
    const ownerUserId = Number(body.owner_user_id);
    const ownerUser = usersStore.get(ownerUserId);
    if (!ownerUser) {
      res.status(404).json({ error: 'Owner user tidak ditemukan.' });
      return;
    }
    const gt = String(body.group_type || 'tim').trim().toLowerCase();
    if (!GROUP_TYPE_SET.has(gt)) {
      res.status(400).json({ error: 'Tipe grup harus tim, grup, kantor, komunitas, atau perusahaan.' });
      return;
    }
    const groupType = gt as GroupType;
    const vis = String(body.visibility_default || 'tenant').trim().toLowerCase();
    if (!TENANT_VISIBILITY_SET.has(vis)) {
      res.status(400).json({ error: 'Visibilitas tidak valid.' });
      return;
    }
    const desc = String(body.description || '').trim().slice(0, 240);
    const ts = nowSec();
    const tenant: TenantRow = {
      id: nextTenantId++,
      slug,
      name: nameCheck.text,
      kind: mapGroupTypeToKind(groupType),
      group_type: groupType,
      description: desc,
      visibility_default: vis as TenantVisibility,
      owner_user_id: ownerUser.id,
      created_at: ts,
      updated_at: ts,
      archived_at: null,
    };
    tenantsStore.set(tenant.id, tenant);
    tenantMembersStore.set(`${tenant.id}:${ownerUser.id}`, {
      id: nextTenantMemberId++,
      tenant_id: tenant.id,
      user_id: ownerUser.id,
      role: 'owner',
      status: 'active',
      invited_by: null,
      joined_at: ts,
      removed_at: null,
      updated_at: ts,
    });
    writeAdminAuditLog({
      actor_admin_key: auth.account.admin_key,
      actor_label: auth.actorLabel,
      actor_role: 'founder',
      action: 'tenant_create',
      target_type: 'tenant',
      target_id: String(tenant.id),
      reason: String(body.reason || '').trim(),
      details: { slug: tenant.slug, owner_user_id: ownerUser.id },
    });
    res.status(201).json({ tenant: formatAdminTenantRow(tenant) });
  });

  app.get('/api/admin/tenants/:id', (req, res) => {
    const auth = requireVerifiedAdmin(req, {
      allowedRoles: ['founder', 'staff'],
      requiredPermission: 'view_users_groups',
    });
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error, code: auth.code });
      return;
    }
    const id = Number(req.params.id);
    const tenant = tenantsStore.get(id);
    if (!tenant) {
      res.status(404).json({ error: 'Grup tidak ditemukan.' });
      return;
    }
    if (auth.account.role === 'staff' && auth.user && !canStaffAccessTenant(auth.user, tenant.id)) {
      res.status(403).json({
        error: 'Admin Pegawai hanya dapat mengakses grup yang menjadi keanggotaan aktifnya atau diberi izin khusus.',
      });
      return;
    }
    const members = Array.from(tenantMembersStore.values())
      .filter((m) => m.tenant_id === tenant.id)
      .map((m) => {
        const u = usersStore.get(m.user_id);
        return {
          user_id: m.user_id,
          username: u?.username || `user_${m.user_id}`,
          email: u?.email || '',
          display_name: u?.display_name || '',
          role: m.role,
          status: m.status,
          joined_at: m.joined_at,
        };
      });
    res.json({ tenant: formatAdminTenantRow(tenant), members });
  });

  function handleAdminUpdateTenant(req: express.Request, res: express.Response) {
    if (!isAdminMutationOriginValid(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const auth = requireVerifiedAdmin(req, {
      allowedRoles: ['founder'],
      requireStepUp: true,
      body,
    });
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error, code: auth.code });
      return;
    }
    const id = Number(req.params.id);
    const tenant = tenantsStore.get(id);
    if (!tenant) {
      res.status(404).json({ error: 'Grup tidak ditemukan.' });
      return;
    }
    if (body.name !== undefined) {
      const nc = checkSafeText(body.name, 80, false);
      if (!nc.ok) {
        res.status(400).json({ error: `Nama grup: ${nc.reason}` });
        return;
      }
      tenant.name = nc.text;
    }
    if (body.group_type !== undefined) {
      const gt = String(body.group_type || '').trim().toLowerCase();
      if (!GROUP_TYPE_SET.has(gt)) {
        res.status(400).json({ error: 'Tipe grup tidak valid.' });
        return;
      }
      tenant.group_type = gt as GroupType;
      tenant.kind = mapGroupTypeToKind(tenant.group_type);
    }
    if (body.description !== undefined) {
      tenant.description = String(body.description || '').trim().slice(0, 240);
    }
    if (body.visibility_default !== undefined) {
      const vis = String(body.visibility_default || '').trim().toLowerCase();
      if (!TENANT_VISIBILITY_SET.has(vis)) {
        res.status(400).json({ error: 'Visibilitas default tidak valid.' });
        return;
      }
      tenant.visibility_default = vis as TenantVisibility;
    }
    if (typeof body.archived === 'boolean') {
      tenant.archived_at = body.archived ? nowSec() : null;
    }
    tenant.updated_at = nowSec();
    writeAdminAuditLog({
      actor_admin_key: auth.account.admin_key,
      actor_label: auth.actorLabel,
      actor_role: 'founder',
      action: typeof body.archived === 'boolean' ? (body.archived ? 'tenant_archive' : 'tenant_unarchive') : 'tenant_update',
      target_type: 'tenant',
      target_id: String(tenant.id),
      reason: String(body.reason || '').trim(),
      details: { slug: tenant.slug, archived_at: tenant.archived_at },
    });
    res.json({ tenant: formatAdminTenantRow(tenant) });
  }

  app.put('/api/admin/tenants/:id', handleAdminUpdateTenant);
  app.patch('/api/admin/tenants/:id', handleAdminUpdateTenant);

  app.delete('/api/admin/tenants/:id', (req, res) => {
    if (!isAdminMutationOriginValid(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const auth = requireVerifiedAdmin(req, {
      allowedRoles: ['founder'],
      requireStepUp: true,
      body,
    });
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error, code: auth.code });
      return;
    }
    const id = Number(req.params.id);
    const tenant = tenantsStore.get(id);
    if (!tenant) {
      res.status(404).json({ error: 'Grup tidak ditemukan.' });
      return;
    }
    const deletedSlug = tenant.slug;
    for (const [k, m] of tenantMembersStore.entries()) {
      if (m.tenant_id === id) tenantMembersStore.delete(k);
    }
    for (const [iid, inv] of tenantInvitesStore.entries()) {
      if (inv.tenant_id === id) tenantInvitesStore.delete(iid);
    }
    for (const [cid, c] of timelineCardsStore.entries()) {
      if (c.tenant_id === id) timelineCardsStore.delete(cid);
    }
    for (const [cmid, cm] of timelineCommentsStore.entries()) {
      if (cm.tenant_id === id) timelineCommentsStore.delete(cmid);
    }
    tenantsStore.delete(id);

    writeAdminAuditLog({
      actor_admin_key: auth.account.admin_key,
      actor_label: auth.actorLabel,
      actor_role: 'founder',
      action: 'tenant_delete_permanent',
      target_type: 'tenant',
      target_id: String(id),
      reason: String(body.reason || '').trim(),
      details: { slug: deletedSlug },
    });
    res.json({ ok: true, deleted_tenant_id: id });
  });

  app.get('/api/admin/audit-logs', (req, res) => {
    const auth = requireVerifiedAdmin(req, { allowedRoles: ['founder', 'staff'] });
    if (!auth.ok) {
      res.status(auth.status).json({ error: auth.error, code: auth.code });
      return;
    }
    const logs = adminAuditLogsStore
      .filter((item) => {
        if (auth.account.role === 'founder') return true;
        return (
          item.actor_admin_key === auth.account.admin_key ||
          item.target_type === 'comment'
        );
      })
      .slice(0, 120);
    res.json({ logs });
  });

  function getActiveMember(tenantId: number, userId: number): TenantMemberRow | undefined {
    const row = tenantMembersStore.get(`${tenantId}:${userId}`);
    return row && row.status === 'active' ? row : undefined;
  }

  function countActiveTenantMembers(tenantId: number): number {
    let cnt = 0;
    for (const m of tenantMembersStore.values()) {
      if (m.tenant_id === tenantId && m.status === 'active') cnt += 1;
    }
    return cnt;
  }

  function countActiveTenantOwners(tenantId: number): number {
    let cnt = 0;
    for (const m of tenantMembersStore.values()) {
      if (m.tenant_id === tenantId && m.status === 'active' && m.role === 'owner') cnt += 1;
    }
    return cnt;
  }

  function getManagedTenantIds(userId: number): Set<number> {
    const ids = new Set<number>();
    for (const m of tenantMembersStore.values()) {
      if (m.user_id === userId && m.status === 'active' && (m.role === 'owner' || m.role === 'admin')) {
        ids.add(m.tenant_id);
      }
    }
    return ids;
  }

  function formatTenantSummary(t: TenantRow, myRole: TenantMemberRole) {
    return {
      id: t.id,
      slug: t.slug,
      name: t.name,
      kind: t.kind,
      group_type: t.group_type || inferGroupTypeFromKind(t.kind),
      description: t.description,
      visibility_default: t.visibility_default,
      owner_user_id: t.owner_user_id,
      my_role: myRole,
      active_member_count: countActiveTenantMembers(t.id),
      created_at: t.created_at,
      updated_at: t.updated_at,
    };
  }

  function canReadTimelineCard(card: TimelineCardRow, viewerId: number | null): { ok: boolean; status: number } {
    if (card.status !== 'active') return { ok: false, status: 404 };
    if (card.visibility_scope === 'public') return { ok: true, status: 200 };
    if (!viewerId) return { ok: false, status: 401 };
    if (card.user_id === viewerId) {
      if (card.visibility_scope === 'tenant' && card.tenant_id !== null) {
        return getActiveMember(card.tenant_id, viewerId)
          ? { ok: true, status: 200 }
          : { ok: false, status: 403 };
      }
      return { ok: true, status: 200 };
    }
    if (card.visibility_scope === 'friends') {
      return userFriendsStore.has(`${viewerId}:${card.user_id}`)
        ? { ok: true, status: 200 }
        : { ok: false, status: 403 };
    }
    if (card.visibility_scope === 'tenant' && card.tenant_id !== null) {
      return getActiveMember(card.tenant_id, viewerId)
        ? { ok: true, status: 200 }
        : { ok: false, status: 403 };
    }
    return { ok: false, status: 403 };
  }

  function countVisibleTimelineComments(cardId: number, tenantId: number | null): number {
    let cnt = 0;
    for (const c of timelineCommentsStore.values()) {
      if (
        c.card_id === cardId &&
        (c.tenant_id ?? null) === (tenantId ?? null) &&
        isCommentVisiblePublicly(c.admin_status, c.owner_status)
      ) {
        cnt += 1;
      }
    }
    return cnt;
  }

  function writeAuditLog(params: {
    comment_id: number;
    tenant_id: number | null;
    card_id: number;
    actor_user_id: number | null;
    actor_label: string;
    actor_scope: ModerationActorScope;
    action: string;
    prev_status: string;
    next_status: string;
  }): void {
    moderationAuditStore.push({
      id: nextAuditId++,
      ...params,
      created_at: nowSec(),
    });
  }

  // =========================================================================
  // BAGIAN A — API TENANT & KEANGGOTAAN
  // =========================================================================
  app.post('/api/tenants', (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
      return;
    }
    const netHash = hashNetwork(req) || `u:${sess.user.id}`;
    if (!checkRateLimit(`tenant_create:${netHash}`, 10, 3600)) {
      res.status(429).json({ error: 'Terlalu banyak pembuatan grup. Coba lagi nanti.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const nameCheck = checkSafeText(body.name, 80, false);
    if (!nameCheck.ok) {
      res.status(400).json({ error: `Nama grup: ${nameCheck.reason}` });
      return;
    }
    const slug = sanitizeTenantSlug(body.slug || nameCheck.text);
    if (!isValidTenantSlug(slug)) {
      res.status(400).json({ error: 'Tautan tidak valid (3–48 karakter, huruf kecil/angka/strip, bukan kata cadangan).' });
      return;
    }
    if (findTenantBySlug(slug)) {
      res.status(409).json({ error: 'Tautan grup sudah digunakan.' });
      return;
    }
    let resolvedGroupType: GroupType;
    let resolvedKind: TenantKind;
    if (body.group_type !== undefined) {
      const gt = String(body.group_type || '').trim().toLowerCase();
      if (!GROUP_TYPE_SET.has(gt)) {
        res.status(400).json({ error: 'Tipe grup harus tim, grup, kantor, komunitas, atau perusahaan.' });
        return;
      }
      resolvedGroupType = gt as GroupType;
      resolvedKind = mapGroupTypeToKind(resolvedGroupType);
    } else {
      const kind = String(body.kind || 'team').trim().toLowerCase();
      if (!TENANT_KIND_SET.has(kind)) {
        res.status(400).json({ error: 'Tipe grup tidak valid.' });
        return;
      }
      resolvedKind = kind as TenantKind;
      resolvedGroupType = inferGroupTypeFromKind(resolvedKind);
    }
    const vis = String(body.visibility_default || 'tenant').trim().toLowerCase();
    if (!TENANT_VISIBILITY_SET.has(vis)) {
      res.status(400).json({ error: 'Visibilitas default tidak valid.' });
      return;
    }
    const rawDesc = String(body.description || '').trim();
    if (rawDesc) {
      const descCheck = checkSafeText(rawDesc, 240, true);
      if (!descCheck.ok) {
        res.status(400).json({ error: `Deskripsi: ${descCheck.reason}` });
        return;
      }
    }

    const ts = nowSec();
    const tenant: TenantRow = {
      id: nextTenantId++,
      slug,
      name: nameCheck.text,
      kind: resolvedKind,
      group_type: resolvedGroupType,
      description: rawDesc.slice(0, 240),
      visibility_default: vis as TenantVisibility,
      owner_user_id: sess.user.id,
      created_at: ts,
      updated_at: ts,
      archived_at: null,
    };
    tenantsStore.set(tenant.id, tenant);
    tenantMembersStore.set(`${tenant.id}:${sess.user.id}`, {
      id: nextTenantMemberId++,
      tenant_id: tenant.id,
      user_id: sess.user.id,
      role: 'owner',
      status: 'active',
      invited_by: null,
      joined_at: ts,
      removed_at: null,
      updated_at: ts,
    });
    res.status(201).json({ tenant: formatTenantSummary(tenant, 'owner') });
  });

  app.get('/api/tenants', (req, res) => {
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }
    const list: ReturnType<typeof formatTenantSummary>[] = [];
    for (const m of tenantMembersStore.values()) {
      if (m.user_id !== sess.user.id || m.status !== 'active') continue;
      const t = tenantsStore.get(m.tenant_id);
      if (!t || t.archived_at !== null) continue;
      list.push(formatTenantSummary(t, m.role));
    }
    list.sort((a, b) => b.updated_at - a.updated_at || b.id - a.id);
    res.json({ tenants: list });
  });

  app.get('/api/tenants/:slug', (req, res) => {
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
      return;
    }
    const tenant = findTenantBySlug(req.params.slug);
    if (!tenant) {
      res.status(404).json({ error: 'Grup tidak ditemukan.' });
      return;
    }
    const myMember = getActiveMember(tenant.id, sess.user.id);
    if (!myMember) {
      res.status(403).json({ error: 'Kamu bukan anggota aktif grup ini.' });
      return;
    }
    const members = Array.from(tenantMembersStore.values())
      .filter((m) => m.tenant_id === tenant.id)
      .sort((a, b) => a.id - b.id)
      .map((m) => {
        const u = usersStore.get(m.user_id);
        return {
          id: m.id,
          tenant_id: m.tenant_id,
          user_id: m.user_id,
          username: u ? u.username : `user_${m.user_id}`,
          display_name: u ? u.display_name : '',
          role: m.role,
          status: m.status,
          joined_at: m.joined_at,
          removed_at: m.removed_at,
          updated_at: m.updated_at,
        };
      });
    const invites = Array.from(tenantInvitesStore.values())
      .filter((inv) => inv.tenant_id === tenant.id && inv.accepted_at === null)
      .map((inv) => ({
        id: inv.id,
        invitee_email_or_user_id: inv.invitee_email_or_user_id,
        role: inv.role,
        expires_at: inv.expires_at,
        accepted_at: inv.accepted_at,
        created_at: inv.created_at,
      }));
    res.json({
      tenant: formatTenantSummary(tenant, myMember.role),
      members,
      invites,
    });
  });

  app.patch('/api/tenants/:slug', (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }
    const tenant = findTenantBySlug(req.params.slug);
    if (!tenant) {
      res.status(404).json({ error: 'Grup tidak ditemukan.' });
      return;
    }
    const myMember = getActiveMember(tenant.id, sess.user.id);
    if (!myMember || (myMember.role !== 'owner' && myMember.role !== 'admin')) {
      res.status(403).json({ error: 'Hanya owner atau admin grup yang dapat mengubah info.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    if (body.name !== undefined) {
      const nc = checkSafeText(body.name, 80, false);
      if (!nc.ok) {
        res.status(400).json({ error: `Nama grup: ${nc.reason}` });
        return;
      }
      tenant.name = nc.text;
    }
    if (body.group_type !== undefined) {
      const gt = String(body.group_type || '').trim().toLowerCase();
      if (!GROUP_TYPE_SET.has(gt)) {
        res.status(400).json({ error: 'Tipe grup harus tim, grup, kantor, komunitas, atau perusahaan.' });
        return;
      }
      tenant.group_type = gt as GroupType;
      tenant.kind = mapGroupTypeToKind(tenant.group_type);
    }
    if (body.description !== undefined) {
      const rawDesc = String(body.description || '').trim();
      if (rawDesc) {
        const dc = checkSafeText(rawDesc, 240, true);
        if (!dc.ok) {
          res.status(400).json({ error: `Deskripsi: ${dc.reason}` });
          return;
        }
        tenant.description = dc.text;
      } else {
        tenant.description = '';
      }
    }
    if (body.visibility_default !== undefined) {
      const vis = String(body.visibility_default || '').trim().toLowerCase();
      if (!TENANT_VISIBILITY_SET.has(vis)) {
        res.status(400).json({ error: 'Visibilitas default tidak valid.' });
        return;
      }
      tenant.visibility_default = vis as TenantVisibility;
    }
    tenant.updated_at = nowSec();
    res.json({ tenant: formatTenantSummary(tenant, myMember.role) });
  });

  app.post('/api/tenants/:slug/members', (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }
    const tenant = findTenantBySlug(req.params.slug);
    if (!tenant) {
      res.status(404).json({ error: 'Grup tidak ditemukan.' });
      return;
    }
    const myMember = getActiveMember(tenant.id, sess.user.id);
    if (!myMember || (myMember.role !== 'owner' && myMember.role !== 'admin')) {
      res.status(403).json({ error: 'Hanya owner atau admin grup yang dapat menambah anggota.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const rawId = stripUnsafeControlChars(body.identifier || body.email || body.username || '', false).slice(0, 120);
    if (!rawId) {
      res.status(400).json({ error: 'Masukkan email, username, atau user ID.' });
      return;
    }
    const idDanger = detectDangerousHtmlOrJs(rawId, { strictNoAngleBrackets: true, blockAllDataUris: true });
    if (!idDanger.safe) {
      res.status(400).json({ error: `Identitas anggota: ${idDanger.reason}` });
      return;
    }
    const rawRole = String(body.role || 'member').trim().toLowerCase();
    const role: TenantMemberRole =
      rawRole === 'admin' && TENANT_ROLE_SET.has(rawRole) ? 'admin' : 'member';

    let targetUser: UserRow | undefined;
    if (/^\d+$/.test(rawId)) {
      targetUser = usersStore.get(Number(rawId));
    } else if (rawId.includes('@')) {
      const lowered = rawId.toLowerCase();
      for (const u of usersStore.values()) {
        if (u.email.toLowerCase() === lowered) {
          targetUser = u;
          break;
        }
      }
    } else {
      targetUser = findUserByUsername(rawId.toLowerCase().replace(/^@/, ''));
    }

    const ts = nowSec();
    if (targetUser) {
      const key = `${tenant.id}:${targetUser.id}`;
      const existing = tenantMembersStore.get(key);
      if (existing && existing.status === 'active') {
        res.status(409).json({ error: 'Pengguna sudah menjadi anggota aktif.' });
        return;
      }
      const next: TenantMemberRow = {
        id: existing ? existing.id : nextTenantMemberId++,
        tenant_id: tenant.id,
        user_id: targetUser.id,
        role: existing && existing.role === 'owner' ? 'member' : role,
        status: 'active',
        invited_by: sess.user.id,
        joined_at: ts,
        removed_at: null,
        updated_at: ts,
      };
      tenantMembersStore.set(key, next);
      tenant.updated_at = ts;
      res.status(201).json({
        ok: true,
        message: `Anggota @${targetUser.username} berhasil ditambahkan.`,
        member: next,
      });
      return;
    }

    // Create minimal token-hashed invite for unregistered email/identifier
    const rawToken = crypto.randomBytes(24).toString('hex');
    const invite: TenantInviteRow = {
      id: nextTenantInviteId++,
      tenant_id: tenant.id,
      invitee_email_or_user_id: rawId.slice(0, 120),
      token_hash: sha256Hex(rawToken),
      role,
      expires_at: ts + 7 * 86400,
      accepted_at: null,
      created_at: ts,
    };
    tenantInvitesStore.set(invite.id, invite);
    res.status(201).json({
      ok: true,
      message: `Pengguna belum terdaftar; undangan dibuat untuk ${invite.invitee_email_or_user_id}.`,
      invite_token: rawToken,
    });
  });

  app.patch('/api/tenants/:slug/members/:userId', (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }
    const tenant = findTenantBySlug(req.params.slug);
    if (!tenant) {
      res.status(404).json({ error: 'Grup tidak ditemukan.' });
      return;
    }
    const myMember = getActiveMember(tenant.id, sess.user.id);
    if (!myMember || (myMember.role !== 'owner' && myMember.role !== 'admin')) {
      res.status(403).json({ error: 'Hanya owner atau admin grup yang dapat mengubah anggota.' });
      return;
    }
    const targetUserId = Number(req.params.userId);
    const key = `${tenant.id}:${targetUserId}`;
    const target = tenantMembersStore.get(key);
    if (!target) {
      res.status(404).json({ error: 'Anggota tidak ditemukan.' });
      return;
    }
    if (target.role === 'owner' && myMember.role !== 'owner') {
      res.status(403).json({ error: 'Admin tidak dapat mengubah atau melepas owner.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const ts = nowSec();
    const activeOwners = countActiveTenantOwners(tenant.id);

    if (body.status === 'removed') {
      if (target.role === 'owner' && target.status === 'active' && activeOwners <= 1) {
        res.status(409).json({ error: 'Tidak dapat melepas owner terakhir tanpa transfer kepemilikan.' });
        return;
      }
      target.status = 'removed';
      target.removed_at = ts;
      target.updated_at = ts;
      tenant.updated_at = ts;
      res.json({ ok: true, message: 'Anggota dilepas; akses grup langsung dicabut.', member: target });
      return;
    }

    if (body.role !== undefined) {
      const nextRole = String(body.role).trim().toLowerCase();
      if (!TENANT_ROLE_SET.has(nextRole)) {
        res.status(400).json({ error: 'Peran tidak valid.' });
        return;
      }
      if (nextRole === 'owner' && myMember.role !== 'owner') {
        res.status(403).json({ error: 'Hanya owner yang dapat menunjuk owner baru.' });
        return;
      }
      if (
        target.role === 'owner' &&
        nextRole !== 'owner' &&
        target.status === 'active' &&
        activeOwners <= 1
      ) {
        res.status(409).json({ error: 'Tidak dapat menurunkan peran owner terakhir.' });
        return;
      }
      target.role = nextRole as TenantMemberRole;
      if (nextRole === 'owner') tenant.owner_user_id = target.user_id;
      target.updated_at = ts;
      tenant.updated_at = ts;
      res.json({ ok: true, message: `Peran diperbarui menjadi ${nextRole}.`, member: target });
      return;
    }

    res.status(400).json({ error: 'Tidak ada perubahan yang dikirim.' });
  });

  app.post('/api/tenants/:slug/leave', (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }
    const tenant = findTenantBySlug(req.params.slug);
    if (!tenant) {
      res.status(404).json({ error: 'Grup tidak ditemukan.' });
      return;
    }
    const myMember = getActiveMember(tenant.id, sess.user.id);
    if (!myMember) {
      res.status(404).json({ error: 'Kamu bukan anggota aktif grup ini.' });
      return;
    }
    if (myMember.role === 'owner' && countActiveTenantOwners(tenant.id) <= 1) {
      res.status(409).json({
        error: 'Kamu adalah owner terakhir. Transfer kepemilikan terlebih dahulu sebelum keluar.',
      });
      return;
    }
    const ts = nowSec();
    myMember.status = 'removed';
    myMember.removed_at = ts;
    myMember.updated_at = ts;
    tenant.updated_at = ts;
    res.json({ ok: true, message: 'Kamu telah keluar dari grup.' });
  });

  // =========================================================================
  // REDIRECT LEGACY /tenant -> /grup & /jejak-harian -> /gariswaktu
  // =========================================================================
  app.get('/tenant', (_req, res) => {
    res.redirect(301, '/grup');
  });

  app.get('/tenant/:slug', (req, res) => {
    const cleanSlug = sanitizeTenantSlug(req.params.slug);
    res.redirect(301, cleanSlug ? `/grup/${encodeURIComponent(cleanSlug)}` : '/grup');
  });

  app.get('/jejak-harian', (_req, res) => {
    res.redirect(301, '/gariswaktu');
  });

  app.get('/api/gariswaktu', (req, res) => {
    const sess = getSessionUser(req);
    const rawScope = String(req.query.scope || 'public').trim().toLowerCase();
    const scope: TenantVisibility = TENANT_VISIBILITY_SET.has(rawScope)
      ? (rawScope as TenantVisibility)
      : 'public';

    let targetTenant: TenantRow | undefined;
    if (scope === 'friends' && !sess) {
      res.status(401).json({ error: 'Silakan login untuk melihat garis waktu teman.' });
      return;
    }
    if (scope === 'tenant') {
      if (!sess) {
        res.status(401).json({ error: 'Silakan login untuk melihat garis waktu grup.' });
        return;
      }
      const slug = sanitizeTenantSlug(req.query.grup || req.query.tenant);
      if (!slug) {
        res.status(400).json({ error: 'Pilih grup terlebih dahulu.' });
        return;
      }
      targetTenant = findTenantBySlug(slug);
      if (!targetTenant) {
        res.status(404).json({ error: 'Grup tidak ditemukan.' });
        return;
      }
      if (!getActiveMember(targetTenant.id, sess.user.id)) {
        res.status(403).json({ error: 'Akses ditolak: kamu bukan anggota aktif grup ini.' });
        return;
      }
    }

    const nowTs = nowSec();
    const cards = Array.from(timelineCardsStore.values())
      .filter((c) => {
        if (c.status !== 'active') return false;
        if (c.visibility_scope !== scope) return false;
        if (c.created_at > nowTs) return false;
        if (scope === 'public') return true;
        if (scope === 'friends' && sess) {
          return c.user_id === sess.user.id || userFriendsStore.has(`${sess.user.id}:${c.user_id}`);
        }
        if (scope === 'tenant' && targetTenant) {
          return c.tenant_id === targetTenant.id;
        }
        return false;
      })
      .sort((a, b) => b.updated_at - a.updated_at || b.created_at - a.created_at || b.id - a.id)
      .slice(0, GARISWAKTU_RULES.MAX_PUBLIC_CARDS)
      .map((c) => {
        const t = c.tenant_id ? tenantsStore.get(c.tenant_id) : undefined;
        const primary = c.entries[0] || {
          time: '00:00',
          category: 'diary',
          category_label: 'Diary',
          text: '',
        };
        // Strictly omit user_id, owner_id, email, username, alias, role, entry_date, amounts, and vanity metrics
        return {
          id: c.id,
          date_label: c.date_label,
          time: primary.time,
          category: primary.category,
          category_label: primary.category_label,
          text: primary.text,
          visibility_scope: c.visibility_scope,
          tenant_slug: t ? t.slug : null,
          tenant_name: t ? t.name : null,
          comment_count: countVisibleTimelineComments(c.id, c.tenant_id),
          created_at: c.created_at,
          updated_at: c.updated_at,
          is_owner: sess ? c.user_id === sess.user.id : false,
          ...(c.entries.length > 1 ? { entries: c.entries } : {}),
        };
      });

    res.json({ cards, scope });
  });

  app.post('/api/gariswaktu/preview', (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const entryDate = String(body.entry_date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)) {
      res.status(400).json({ error: 'Format tanggal tidak valid.' });
      return;
    }
    const role: GarisWaktuRole = isValidGarisWaktuRole(body.role) ? body.role : 'Karyawan';
    const rawScope = String(body.visibility_scope || 'public').trim().toLowerCase();
    const scope: TenantVisibility = TENANT_VISIBILITY_SET.has(rawScope)
      ? (rawScope as TenantVisibility)
      : 'public';

    if (scope === 'tenant') {
      const tenant = findTenantBySlug(String(body.tenant_slug || ''));
      if (!tenant || !getActiveMember(tenant.id, sess.user.id)) {
        res.status(403).json({ error: 'Kamu bukan anggota aktif grup tersebut.' });
        return;
      }
    }

    const dayEntries = Array.from(entriesStore.values()).filter(
      (e) => e.user_id === sess.user.id && e.entry_date === entryDate,
    );
    const filtered = filterDayEntriesForTimeline(dayEntries);
    const canSubmit = filtered.passed.length >= GARISWAKTU_RULES.MIN_ENTRIES_PER_CARD;

    res.json({
      date_label: formatCoarseDateLabel(entryDate),
      sample_alias: `${role} · #27`,
      role,
      passed_entries: filtered.passed,
      skipped_entries: filtered.skipped,
      can_submit: canSubmit,
      reason: canSubmit
        ? ''
        : `Minimal ${GARISWAKTU_RULES.MIN_ENTRIES_PER_CARD} catatan aman diperlukan.`,
    });
  });

  app.post('/api/gariswaktu', (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
      return;
    }
    const netHash = hashNetwork(req) || `u:${sess.user.id}`;
    if (!checkRateLimit(`gw_submit:${netHash}`, 10, 3600)) {
      res.status(429).json({ error: 'Terlalu banyak kiriman. Coba lagi nanti.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const entryDate = String(body.entry_date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)) {
      res.status(400).json({ error: 'Format tanggal tidak valid.' });
      return;
    }
    const role: GarisWaktuRole = isValidGarisWaktuRole(body.role) ? body.role : 'Karyawan';
    if (body.consent !== true) {
      res.status(400).json({ error: 'Harap centang persetujuan terlebih dahulu.' });
      return;
    }
    const rawScope = String(body.visibility_scope || 'public').trim().toLowerCase();
    if (!TENANT_VISIBILITY_SET.has(rawScope)) {
      res.status(400).json({ error: 'Cakupan visibilitas tidak valid.' });
      return;
    }
    const scope = rawScope as TenantVisibility;

    let tenantId: number | null = null;
    let tenantSlug: string | null = null;
    let tenantName: string | null = null;
    if (scope === 'tenant') {
      const tenant = findTenantBySlug(String(body.tenant_slug || ''));
      if (!tenant || !getActiveMember(tenant.id, sess.user.id)) {
        res.status(403).json({ error: 'Kamu bukan anggota aktif grup tersebut.' });
        return;
      }
      tenantId = tenant.id;
      tenantSlug = tenant.slug;
      tenantName = tenant.name;
    }

    const dayEntries = Array.from(entriesStore.values()).filter(
      (e) => e.user_id === sess.user.id && e.entry_date === entryDate,
    );
    const filtered = filterDayEntriesForTimeline(dayEntries);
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
      res.status(400).json({
        error: `Minimal ${GARISWAKTU_RULES.MIN_ENTRIES_PER_CARD} catatan aman diperlukan.`,
      });
      return;
    }

    // Store 1 row per entry so 1 entry = 1 card_id = 1 unambiguous comment target
    const ts = nowSec();
    const dateLabel = formatCoarseDateLabel(entryDate);
    const createdCards = selectedEntries.map((entry, idx) => {
      const cardTs = ts + idx;
      const card: TimelineCardRow = {
        id: nextTimelineCardId++,
        user_id: sess.user.id,
        tenant_id: tenantId,
        visibility_scope: scope,
        entry_date: entryDate,
        role,
        alias: `${entry.category_label} · ${entry.time}`,
        date_label: dateLabel,
        entries: [entry],
        status: 'active',
        report_count: 0,
        hidden_reason: '',
        created_at: cardTs,
        updated_at: cardTs,
      };
      timelineCardsStore.set(card.id, card);
      return {
        id: card.id,
        date_label: card.date_label,
        time: entry.time,
        category: entry.category,
        category_label: entry.category_label,
        text: entry.text,
        visibility_scope: card.visibility_scope,
        tenant_slug: tenantSlug,
        tenant_name: tenantName,
        comment_count: 0,
        created_at: card.created_at,
        updated_at: card.updated_at,
        is_owner: true,
      };
    });

    res.status(201).json({
      cards: createdCards,
      card: createdCards[0],
    });
  });

  app.delete('/api/gariswaktu/:id', (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }
    const cardId = Number(req.params.id);
    const card = timelineCardsStore.get(cardId);
    if (!card || card.user_id !== sess.user.id) {
      res.status(404).json({ error: 'Kartu tidak ditemukan.' });
      return;
    }
    timelineCardsStore.delete(cardId);
    for (const [k, r] of timelineReportsStore.entries()) {
      if (r.card_id === cardId) timelineReportsStore.delete(k);
    }
    for (const [cid, c] of timelineCommentsStore.entries()) {
      if (c.card_id === cardId) timelineCommentsStore.delete(cid);
    }
    res.json({ ok: true });
  });

  app.post('/api/gariswaktu/:id/report', (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const cardId = Number(req.params.id);
    const card = timelineCardsStore.get(cardId);
    const sess = getSessionUser(req);
    const access = card ? canReadTimelineCard(card, sess ? sess.user.id : null) : { ok: false, status: 404 };
    if (!card || !access.ok) {
      res.status(access.status).json({ error: 'Kartu tidak ditemukan atau tidak dapat diakses.' });
      return;
    }
    const reporterHash =
      hashNetwork(req) || `anon:${sha256Hex(String(req.get('user-agent') || 'ua')).slice(0, 16)}`;
    if (!checkRateLimit(`gw_report:${reporterHash}`, 10, 600)) {
      res.status(429).json({ error: 'Terlalu banyak laporan. Coba lagi nanti.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const rawReason = String(body.reason || 'spam').trim();
    const reason = GARISWAKTU_REPORT_REASONS.has(rawReason) ? rawReason : 'spam';
    const key = `${cardId}::${reporterHash}`;
    if (timelineReportsStore.has(key)) {
      res.json({ ok: true, already_reported: true, hidden: false });
      return;
    }
    timelineReportsStore.set(key, { card_id: cardId, reporter_hash: reporterHash, reason, created_at: nowSec() });
    card.report_count += 1;
    card.updated_at = nowSec();
    let hidden = false;
    if (card.report_count >= GARISWAKTU_RULES.AUTO_HIDE_REPORTS) {
      card.status = 'hidden';
      card.hidden_reason = 'auto_reports';
      hidden = true;
      void sendAutoHideAlert({
        cardId: card.id,
        alias: card.alias,
        dateLabel: card.date_label,
        reportCount: card.report_count,
        reason,
      });
    }
    res.json({ ok: true, already_reported: false, hidden });
  });

  // ===== Comments (Login Required + Two-Layer Moderation) =====
  app.get('/api/gariswaktu/:id/comments', (req, res) => {
    const cardId = Number(req.params.id);
    const card = timelineCardsStore.get(cardId);
    const sess = getSessionUser(req);
    const access = card ? canReadTimelineCard(card, sess ? sess.user.id : null) : { ok: false, status: 404 };
    if (!card || !access.ok) {
      res.status(access.status).json({ error: 'Kartu tidak dapat diakses.', comments: [], visible_count: 0 });
      return;
    }
    const visible = Array.from(timelineCommentsStore.values())
      .filter(
        (c) =>
          c.card_id === cardId &&
          (c.tenant_id ?? null) === (card.tenant_id ?? null) &&
          isCommentVisiblePublicly(c.admin_status, c.owner_status),
      )
      .sort((a, b) => a.created_at - b.created_at || a.id - b.id)
      .map((c) => ({
        id: c.id,
        card_id: c.card_id,
        tenant_id: c.tenant_id,
        author_user_id: c.author_user_id,
        body_text: c.body_text,
        admin_status: c.admin_status,
        owner_status: c.owner_status,
        created_at: c.created_at,
        updated_at: c.updated_at,
      }));
    res.json({ comments: visible, visible_count: visible.length });
  });

  app.post('/api/gariswaktu/:id/comments', (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Wajib login atau daftar untuk mengirim komentar.' });
      return;
    }
    const cardId = Number(req.params.id);
    const card = timelineCardsStore.get(cardId);
    if (!card || card.status !== 'active') {
      res.status(404).json({ error: 'Kartu tidak ditemukan.' });
      return;
    }
    const access = canReadTimelineCard(card, sess.user.id);
    if (!access.ok) {
      res.status(403).json({ error: 'Akses ditolak: entry di luar cakupan atau grup yang diizinkan.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    if (body.website) {
      res.status(400).json({ error: 'Permintaan ditolak.' });
      return;
    }
    const netHash = hashNetwork(req) || `u:${sess.user.id}`;
    if (
      !checkRateLimit(`gw_cmt_10m:${netHash}`, 5, 600) ||
      !checkRateLimit(`gw_cmt_24h:${netHash}`, 20, 86400)
    ) {
      res.status(429).json({ error: 'Terlalu banyak komentar. Coba lagi nanti.' });
      return;
    }
    const safe = checkSafeText(body.body_text, GARISWAKTU_RULES.MAX_COMMENT_LENGTH, true);
    if (!safe.ok) {
      res.status(400).json({ error: `Komentar: ${safe.reason}` });
      return;
    }
    const ts = nowSec();
    const comment: TimelineCommentRow = {
      id: nextTimelineCommentId++,
      tenant_id: card.tenant_id,
      card_id: card.id,
      owner_user_id: card.user_id,
      author_user_id: sess.user.id,
      body_text: safe.text,
      admin_status: 'pending',
      owner_status: 'pending',
      created_at: ts,
      updated_at: ts,
      moderated_at: null,
      moderated_by: '',
      published_at: null,
    };
    timelineCommentsStore.set(comment.id, comment);
    res.status(201).json({
      ok: true,
      id: comment.id,
      admin_status: 'pending',
      owner_status: 'pending',
      message: 'Komentar diterima. Komentar ditinjau admin lalu pemilik catatan sebelum tampil; identitas penulis catatan tetap disembunyikan.',
    });
  });

  // Entry Owner Inbox (revoke tenant inbox access if removed from tenant)
  app.get('/api/gariswaktu/my-inbox', (req, res) => {
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
      return;
    }
    const items = Array.from(timelineCommentsStore.values())
      .filter((c) => {
        if (c.owner_user_id !== sess.user.id) return false;
        const card = timelineCardsStore.get(c.card_id);
        if (!card) return false;
        if (c.tenant_id !== null && !getActiveMember(c.tenant_id, sess.user.id)) return false;
        return true;
      })
      .sort((a, b) => b.created_at - a.created_at || b.id - a.id)
      .map((c) => {
        const card = timelineCardsStore.get(c.card_id);
        const tenant = c.tenant_id ? tenantsStore.get(c.tenant_id) : undefined;
        return {
          id: c.id,
          card_id: c.card_id,
          tenant_id: c.tenant_id,
          author_user_id: c.author_user_id,
          body_text: c.body_text,
          admin_status: c.admin_status,
          owner_status: c.owner_status,
          created_at: c.created_at,
          updated_at: c.updated_at,
          moderated_at: c.moderated_at,
          moderated_by: c.moderated_by,
          published_at: c.published_at,
          card_alias:
            card && card.entries[0]
              ? `${card.entries[0].category_label} · ${card.entries[0].time}`
              : `Entri #${c.card_id}`,
          card_date_label: card ? card.date_label : '-',
          visibility_scope: card ? card.visibility_scope : 'public',
          tenant_slug: tenant ? tenant.slug : null,
        };
      });
    res.json({ comments: items });
  });

  app.post('/api/gariswaktu/comments/:commentId/owner-moderate', (req, res) => {
    if (!isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const sess = getSessionUser(req);
    if (!sess) {
      res.status(401).json({ error: 'Belum login.' });
      return;
    }
    const commentId = Number(req.params.commentId);
    const comment = timelineCommentsStore.get(commentId);
    if (!comment || comment.owner_user_id !== sess.user.id) {
      res.status(404).json({ error: 'Komentar tidak ditemukan.' });
      return;
    }
    if (comment.tenant_id !== null && !getActiveMember(comment.tenant_id, sess.user.id)) {
      res.status(403).json({ error: 'Akses moderasi grup telah dicabut.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const action = String(body.action || '').trim().toLowerCase();
    if (!OWNER_MODERATION_ACTIONS.has(action)) {
      res.status(400).json({ error: 'Aksi harus publish atau delete.' });
      return;
    }
    if (action === 'publish') {
      if (comment.admin_status === 'rejected' || comment.admin_status === 'hidden') {
        res.status(403).json({
          error: 'Tidak dapat menerbitkan komentar yang sudah ditolak atau disembunyikan admin.',
        });
        return;
      }
      if (comment.admin_status !== 'approved') {
        res.status(409).json({
          error: 'Menunggu tinjauan admin (Tahap 1) sebelum pemilik entri dapat menerbitkan komentar.',
        });
        return;
      }
    }

    const prevStatus = comment.owner_status;
    const nextStatus: CommentOwnerStatus = action === 'publish' ? 'published' : 'deleted';
    const ts = nowSec();
    comment.owner_status = nextStatus;
    comment.updated_at = ts;
    if (nextStatus === 'published') comment.published_at = ts;

    writeAuditLog({
      comment_id: comment.id,
      tenant_id: comment.tenant_id,
      card_id: comment.card_id,
      actor_user_id: sess.user.id,
      actor_label: `user#${sess.user.id}`,
      actor_scope: 'entry_owner',
      action,
      prev_status: `owner:${prevStatus}`,
      next_status: `owner:${nextStatus}`,
    });

    res.json({
      ok: true,
      id: comment.id,
      owner_status: comment.owner_status,
      actor_scope: 'entry_owner',
    });
  });

  // Founder / Staff Admin (2FA-verified) & Tenant Admin / Owner Moderation
  app.get('/api/admin/gariswaktu/comments', (req, res) => {
    const adminCtx = getAdminSessionContext(req);
    const hasAdminToken = Boolean(getAdminSessionTokenFromReq(req));
    let adminAuth: Extract<AdminAuthResult, { ok: true }> | null = null;
    if (adminCtx || hasAdminToken) {
      const check = requireVerifiedAdmin(req, {
        allowedRoles: ['founder', 'staff'],
        requiredPermission: 'moderate_comments',
      });
      if (!check.ok) {
        res.status(check.status).json({ error: check.error, code: check.code });
        return;
      }
      adminAuth = check;
    }

    const sess = adminAuth ? null : getSessionUser(req);
    const managedIds = sess ? getManagedTenantIds(sess.user.id) : new Set<number>();

    if (!adminAuth && managedIds.size === 0) {
      res.status(403).json({
        error: 'Akses khusus Admin terverifikasi 2FA atau Owner/Admin Grup.',
      });
      return;
    }

    const isFounder = adminAuth?.account.role === 'founder';
    const isStaff = adminAuth?.account.role === 'staff';
    const staffAllowedIds =
      isStaff && adminAuth?.user ? getStaffAccessibleTenantIds(adminAuth.user) : new Set<number>();
    const actorScope: ModerationActorScope = adminAuth ? 'founder_admin' : 'tenant_admin';

    const statusParam = String(req.query.status || 'pending').trim().toLowerCase();
    const targetStatus = COMMENT_ADMIN_STATUS_SET.has(statusParam) ? statusParam : 'pending';
    const tenantFilter = String(req.query.grup || req.query.tenant || 'all').trim().toLowerCase();

    let filterTenantId: number | null | 'all' | 'public' | 'friends' = 'all';
    if (tenantFilter === 'public' || tenantFilter === 'friends') {
      if (!isFounder) {
        res.status(403).json({
          error: 'Hanya Founder Admin yang dapat memoderasi cakupan publik/teman.',
        });
        return;
      }
      filterTenantId = tenantFilter;
    } else if (tenantFilter && tenantFilter !== 'all') {
      const t = findTenantBySlug(tenantFilter);
      if (!t) {
        res.status(404).json({ error: 'Grup tidak ditemukan.' });
        return;
      }
      if (!isFounder) {
        const canMod = isStaff ? staffAllowedIds.has(t.id) : managedIds.has(t.id);
        if (!canMod) {
          res.status(403).json({ error: 'Tidak berwenang memoderasi grup ini.' });
          return;
        }
      }
      filterTenantId = t.id;
    }

    const items = Array.from(timelineCommentsStore.values())
      .filter((c) => {
        if (c.admin_status !== targetStatus) return false;
        const card = timelineCardsStore.get(c.card_id);
        if (!isFounder) {
          const allowedSet = isStaff ? staffAllowedIds : managedIds;
          if (c.tenant_id === null || !allowedSet.has(c.tenant_id)) return false;
        }
        if (filterTenantId === 'public') return card?.visibility_scope === 'public';
        if (filterTenantId === 'friends') return card?.visibility_scope === 'friends';
        if (typeof filterTenantId === 'number') return c.tenant_id === filterTenantId;
        return true;
      })
      .sort((a, b) => b.created_at - a.created_at || b.id - a.id)
      .slice(0, 100)
      .map((c) => {
        const card = timelineCardsStore.get(c.card_id);
        const tenant = c.tenant_id ? tenantsStore.get(c.tenant_id) : undefined;
        const auditLogs = moderationAuditStore
          .filter((a) => a.comment_id === c.id)
          .sort((a, b) => b.created_at - a.created_at || b.id - a.id);
        return {
          id: c.id,
          card_id: c.card_id,
          tenant_id: c.tenant_id,
          author_user_id: c.author_user_id,
          body_text: c.body_text,
          admin_status: c.admin_status,
          owner_status: c.owner_status,
          created_at: c.created_at,
          updated_at: c.updated_at,
          moderated_at: c.moderated_at,
          moderated_by: c.moderated_by,
          published_at: c.published_at,
          card_alias:
            card && card.entries[0]
              ? `${card.entries[0].category_label} · ${card.entries[0].time}`
              : `Entri #${c.card_id}`,
          card_date_label: card ? card.date_label : '-',
          visibility_scope: card ? card.visibility_scope : 'public',
          tenant_slug: tenant ? tenant.slug : null,
          audit_logs: auditLogs,
        };
      });

    res.json({ comments: items, status: targetStatus, actor_scope: actorScope });
  });

  app.post('/api/admin/gariswaktu/comments/:commentId/moderate', (req, res) => {
    const adminCtx = getAdminSessionContext(req);
    const hasAdminToken = Boolean(getAdminSessionTokenFromReq(req));
    let adminAuth: Extract<AdminAuthResult, { ok: true }> | null = null;
    if (adminCtx || hasAdminToken) {
      if (!isAdminMutationOriginValid(req)) {
        res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
        return;
      }
      const check = requireVerifiedAdmin(req, {
        allowedRoles: ['founder', 'staff'],
        requiredPermission: 'moderate_comments',
      });
      if (!check.ok) {
        res.status(check.status).json({ error: check.error, code: check.code });
        return;
      }
      adminAuth = check;
    }

    const sess = adminAuth ? null : getSessionUser(req);
    const managedIds = sess ? getManagedTenantIds(sess.user.id) : new Set<number>();

    if (!adminAuth && managedIds.size === 0) {
      res.status(403).json({
        error: 'Akses khusus Admin terverifikasi 2FA atau Owner/Admin Grup.',
      });
      return;
    }
    if (!adminAuth && !isSameOriginMutation(req)) {
      res.status(403).json({ error: 'Permintaan lintas origin ditolak.' });
      return;
    }
    const commentId = Number(req.params.commentId);
    const comment = timelineCommentsStore.get(commentId);
    if (!Number.isInteger(commentId) || commentId <= 0 || !comment) {
      res.status(404).json({ error: 'Komentar tidak ditemukan.' });
      return;
    }

    const isFounder = adminAuth?.account.role === 'founder';
    const isStaff = adminAuth?.account.role === 'staff';
    if (!isFounder) {
      const allowedSet =
        isStaff && adminAuth?.user ? getStaffAccessibleTenantIds(adminAuth.user) : managedIds;
      const isAllowed = comment.tenant_id !== null && allowedSet.has(comment.tenant_id);
      if (!isAllowed) {
        res.status(403).json({
          error: 'Tidak berwenang memoderasi komentar di luar grup yang diizinkan.',
        });
        return;
      }
    }

    const actorScope: ModerationActorScope = adminAuth ? 'founder_admin' : 'tenant_admin';
    const actorLabel = adminAuth
      ? `${adminAuth.actorLabel} (${adminAuth.account.role})`
      : sess!.user.email.toLowerCase();

    const body = (req.body || {}) as Record<string, unknown>;
    const action = String(body.action || '').trim().toLowerCase();
    if (!ADMIN_MODERATION_ACTIONS.has(action)) {
      res.status(400).json({ error: 'Aksi moderasi harus approve, reject, atau hide.' });
      return;
    }
    const nextMap: Record<string, CommentAdminStatus> = {
      approve: 'approved',
      reject: 'rejected',
      hide: 'hidden',
    };
    const prevStatus = comment.admin_status;
    const nextStatus = nextMap[action];
    const ts = nowSec();
    comment.admin_status = nextStatus;
    comment.moderated_at = ts;
    comment.moderated_by = actorLabel;
    comment.updated_at = ts;

    writeAuditLog({
      comment_id: comment.id,
      tenant_id: comment.tenant_id,
      card_id: comment.card_id,
      actor_user_id: adminAuth ? adminAuth.user?.id || null : sess ? sess.user.id : null,
      actor_label: actorLabel,
      actor_scope: actorScope,
      action,
      prev_status: `admin:${prevStatus}`,
      next_status: `admin:${nextStatus}`,
    });

    if (adminAuth) {
      writeAdminAuditLog({
        actor_admin_key: adminAuth.account.admin_key,
        actor_label: adminAuth.actorLabel,
        actor_role: adminAuth.account.role,
        action: `comment_${action}`,
        target_type: 'comment',
        target_id: String(comment.id),
        reason: `Moderasi komentar ${prevStatus} → ${nextStatus}`,
        details: { card_id: comment.card_id, tenant_id: comment.tenant_id },
      });
    }

    res.json({
      ok: true,
      id: comment.id,
      admin_status: comment.admin_status,
      moderated_at: comment.moderated_at,
      moderated_by: comment.moderated_by,
      actor_scope: actorScope,
    });
  });

  // SEO & AdSense crawler routes tailored strictly to logs.my.id
  app.get('/robots.txt', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin',
        'Disallow: /admin/',
        'Disallow: /api/',
        'Disallow: /setup',
        'Sitemap: https://logs.my.id/sitemap.xml',
      ].join('\n') + '\n',
    );
  });

  app.get('/sitemap.xml', (_req, res) => {
    const urls = [
      { loc: 'https://logs.my.id/', priority: '1.0', changefreq: 'weekly' },
      { loc: 'https://logs.my.id/gariswaktu', priority: '0.9', changefreq: 'daily' },
      { loc: 'https://logs.my.id/grup', priority: '0.8', changefreq: 'weekly' },
      { loc: 'https://logs.my.id/panduan', priority: '0.8', changefreq: 'monthly' },
      { loc: 'https://logs.my.id/faq', priority: '0.8', changefreq: 'monthly' },
      { loc: 'https://logs.my.id/tentang', priority: '0.7', changefreq: 'monthly' },
      { loc: 'https://logs.my.id/kontak', priority: '0.6', changefreq: 'monthly' },
      { loc: 'https://logs.my.id/privasi', priority: '0.5', changefreq: 'monthly' },
      { loc: 'https://logs.my.id/ketentuan', priority: '0.5', changefreq: 'monthly' },
      { loc: 'https://logs.my.id/disclaimer', priority: '0.5', changefreq: 'monthly' },
    ];
    const xml =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      urls
        .map(
          (u) =>
            `  <url>\n    <loc>${u.loc}</loc>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`,
        )
        .join('\n') +
      '\n</urlset>\n';
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  });

  function isHtmlPageRequest(req: express.Request): boolean {
    if (req.method !== 'GET') return false;
    const p = req.path || '/';
    if (
      p.startsWith('/api/') ||
      p.startsWith('/@vite') ||
      p.startsWith('/@fs') ||
      p.startsWith('/@id') ||
      p.startsWith('/@react-refresh') ||
      p.startsWith('/src/') ||
      p.startsWith('/node_modules/') ||
      p.startsWith('/assets/') ||
      p.startsWith('/images/')
    ) {
      return false;
    }
    if (/\.[a-z0-9]{1,8}$/i.test(p)) return false;
    const accept = req.get('Accept') || '';
    if (accept && !accept.includes('text/html') && !accept.includes('*/*')) return false;
    return true;
  }

  function resolveDynamicProfileSeo(reqPath: string) {
    const pubMatch = reqPath.replace(/\/+$/, '').match(/^\/@([a-z0-9][a-z0-9._-]{2,63})$/i);
    if (!pubMatch) return undefined;
    const u = resolveUserByPublicIdentifier(pubMatch[1]);
    if (!u || u.suspended_at !== null) {
      return { username: pubMatch[1].toLowerCase(), displayName: '', bio: '', isPublic: false };
    }
    const isPublic = Boolean(u.calendar_public || u.timeline_public);
    return {
      username: u.username,
      displayName: isPublic ? u.display_name : '',
      bio: isPublic ? u.bio : '',
      isPublic,
    };
  }

  // Frontend serving (Vite middleware in dev, dist/ in production) with crawler-aware HTML injection
  const isProd = process.env.NODE_ENV === 'production';
  let viteClose: (() => Promise<void>) | null = null;
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, host: HOST, port: PORT, allowedHosts: true, hmr: false },
      appType: 'spa',
    });
    viteClose = () => vite.close();
    const indexHtmlPath = path.resolve(process.cwd(), 'index.html');
    app.use(async (req, res, next) => {
      if (!isHtmlPageRequest(req)) return next();
      try {
        const rawHtml = fs.readFileSync(indexHtmlPath, 'utf-8');
        const seoHtml = injectSeoIntoHtml(rawHtml, req.path, {
          dynamicProfile: resolveDynamicProfileSeo(req.path),
        });
        const transformed = await vite.transformIndexHtml(req.originalUrl, seoHtml);
        const cleanReqPath = (req.path || '/').replace(/\/+$/, '') || '/';
        if (cleanReqPath === '/setupLogsMyId' || cleanReqPath.startsWith('/setupLogsMyId/') || cleanReqPath === '/admin' || cleanReqPath.startsWith('/admin/')) {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
          res.setHeader('Cache-Control', 'no-store');
        }
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(transformed);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res) => {
      const rawHtml = fs.readFileSync(distIndexPath, 'utf-8');
      const seoHtml = injectSeoIntoHtml(rawHtml, req.path, {
        dynamicProfile: resolveDynamicProfileSeo(req.path),
      });
      const cleanReqPath = (req.path || '/').replace(/\/+$/, '') || '/';
      if (cleanReqPath === '/setupLogsMyId' || cleanReqPath.startsWith('/setupLogsMyId/') || cleanReqPath === '/admin' || cleanReqPath.startsWith('/admin/')) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
        res.setHeader('Cache-Control', 'no-store');
      }
      res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(seoHtml);
    });
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`logs.my.id server running on http://${HOST}:${PORT}`);
    const startupReport = evaluateEnvReadiness(process.env, {
      isProd: process.env.NODE_ENV === 'production',
      includeKeyDetails: false,
    });
    for (const line of formatReadinessLogLines(startupReport)) {
      console.log(line);
    }
  });

  const shutdown = async () => {
    server.close();
    if (viteClose) await viteClose().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGTERM', () => {
    void shutdown();
  });
  process.on('SIGINT', () => {
    void shutdown();
  });
}

createApp().catch((err) => {
  console.error('Failed to start logs.my.id server:', err);
  process.exit(1);
});
