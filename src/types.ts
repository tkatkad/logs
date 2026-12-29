export type BuiltInCategory =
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

export type CategoryColorKey =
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

export type CategoryAmountType = 'expense' | 'income' | 'none';

export interface CustomCategory {
  id: string;
  label: string;
  color: CategoryColorKey;
  amount_type: CategoryAmountType;
}

export type DiaryCategory = BuiltInCategory | (string & {});

export type DefaultCategoryMode = 'last_used' | 'most_used' | 'fixed';

export type UiLang = 'id' | 'en';

export interface CategoryPrefs {
  enabled_categories: DiaryCategory[];
  custom_categories: CustomCategory[];
  currency_code: string;
  default_category_mode: DefaultCategoryMode;
  default_category: DiaryCategory;
  last_used_category: DiaryCategory | null;
}

export interface DiaryEntry {
  id: number | string;
  user_id?: number;
  entry_date: string; // YYYY-MM-DD
  entry_time: string; // HH:mm
  category: DiaryCategory;
  amount: number;
  note: string;
  is_public: boolean;
  reader_count?: number;
  created_at?: number;
  updated_at?: number;
  isSeed?: boolean;
}

export type AdminRole = 'none' | 'staff' | 'founder';
export type StaffPermission = 'moderate_comments' | 'suspend_users' | 'view_users_groups';

export interface UserProfile {
  id: number;
  email: string;
  username: string;
  phone: string;
  alias_email_public: boolean;
  alias_phone_public: boolean;
  display_name: string;
  bio: string;
  avatar_url: string;
  lang: UiLang;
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
  created_at: number;
  admin_role?: AdminRole;
  staff_permissions?: StaffPermission[];
  allowed_tenant_ids?: number[];
  suspended?: boolean;
  is_admin?: boolean;
}

export interface PublicDaySummary {
  date: string;
  count: number;
  categories: DiaryCategory[];
  spend: number;
  income: number;
  first_time: string;
  last_time: string;
}

export interface PublicProfileResponse {
  profile: {
    username: string;
    display_name: string;
    bio: string;
    avatar_url: string;
    lang: UiLang;
    currency_code?: string;
    custom_categories?: CustomCategory[];
    calendar_public: boolean;
    timeline_public: boolean;
    hide_amounts_public: boolean;
    hide_menstrual_public: boolean;
    hidden_categories_public?: DiaryCategory[];
    aliases?: string[];
  };
  access: 'full' | 'calendar_only' | 'timeline_only' | 'private';
  month: string;
  entries?: DiaryEntry[];
  calendar_days?: PublicDaySummary[];
}

export interface PublicConfig {
  domain: string;
  databaseName: string;
  databaseId: string;
  googleClientId: string;
  turnstileSiteKey: string;
  demoLoginEnabled?: boolean;
  antiSpam: {
    turnstile: boolean;
    rateLimit: boolean;
    honeypot: boolean;
    linkGuard: boolean;
  };
}

export interface GoogleIdCredential {
  credential: string;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: GoogleIdCredential) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
            context?: 'signin' | 'signup' | 'use';
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              locale?: string;
              width?: number;
            },
          ) => void;
          disableAutoSelect?: () => void;
        };
      };
    };
    turnstile?: {
      render: (
        container: HTMLElement | string,
        options: {
          sitekey: string;
          callback?: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
          theme?: 'light' | 'dark' | 'auto';
          size?: 'normal' | 'compact' | 'flexible';
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}
