import { useEffect, useState } from 'react';
import { ArrowLeft, Lock } from 'lucide-react';
import type {
  CustomCategory,
  DiaryCategory,
  DiaryEntry,
  PublicProfileResponse,
  UiLang,
} from '../types';
import {
  DEFAULT_CURRENCY_CODE,
  isSafeHttpsAvatarUrl,
  makeDateKey,
  makeMonthKey,
  sanitizeCurrencyCode,
  sanitizeCustomCategories,
} from '../utils/diaryHelpers';
import { CalendarGrid } from './CalendarGrid';
import { DayDetailPanel } from './DayDetailPanel';
import { SummaryStrip } from './SummaryStrip';
import { usePublicReaderBeacon } from '../utils/readerTracker';
import { buildBreadcrumbSchema, SITE_ORIGIN } from '../seo/routeSeo';

interface PublicProfileViewProps {
  username: string;
  lang: UiLang;
  onBack: () => void;
  onShareEntry: (
    entry: DiaryEntry,
    hideAmount: boolean,
    options?: { currencyCode?: string; customCategories?: CustomCategory[] },
  ) => void;
  onShareDay: (
    dk: string,
    dayEntries: DiaryEntry[],
    hideAmount: boolean,
    options?: { currencyCode?: string; customCategories?: CustomCategory[] },
  ) => void;
}

export function PublicProfileView({
  username,
  lang,
  onBack,
  onShareEntry,
  onShareDay,
}: PublicProfileViewProps) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [monthIdx, setMonthIdx] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(
    makeDateKey(now.getFullYear(), now.getMonth(), now.getDate()),
  );
  const [filterCat, setFilterCat] = useState<'all' | DiaryCategory>('all');
  const [data, setData] = useState<PublicProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    const monthKey = makeMonthKey(year, monthIdx);
    fetch(`/api/public/${encodeURIComponent(username)}?month=${encodeURIComponent(monthKey)}`)
      .then(async (r) => {
        if (!active) return;
        if (r.status === 404) {
          setNotFound(true);
          setData(null);
          return;
        }
        if (r.ok) {
          const json = (await r.json()) as PublicProfileResponse;
          setData(json);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [username, year, monthIdx]);

  const canReadTimeline = Boolean(
    data && (data.access === 'full' || data.access === 'timeline_only'),
  );
  const visibleEntryIds =
    canReadTimeline && data?.entries
      ? data.entries
          .filter(
            (e) =>
              e.entry_date === selectedDate &&
              e.is_public &&
              (filterCat === 'all' || e.category === filterCat),
          )
          .map((e) => e.id)
      : [];
  usePublicReaderBeacon(visibleEntryIds, canReadTimeline && !loading && !notFound);

  // Sync dynamic ProfilePage metadata & robots rules once profile state resolves
  useEffect(() => {
    if (loading) return;
    const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
      let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.content = content;
    };

    const isEn = lang === 'en';
    const cleanHandle = username.toLowerCase();

    if (notFound || !data) {
      const title = isEn
        ? `@${cleanHandle} — Profile Not Found | logs.my.id`
        : `@${cleanHandle} — Profil Tidak Ditemukan | logs.my.id`;
      const desc = isEn
        ? `No public diary found at logs.my.id/@${cleanHandle}.`
        : `Tidak ada catatan harian publik di logs.my.id/@${cleanHandle}.`;
      document.title = title;
      upsertMeta('name', 'description', desc);
      upsertMeta('name', 'robots', 'noindex, nofollow');
      upsertMeta('property', 'og:title', title);
      upsertMeta('property', 'og:description', desc);
      upsertMeta('name', 'twitter:title', title);
      upsertMeta('name', 'twitter:description', desc);
      return;
    }

    const { profile, access } = data;
    const profilePath = `/@${profile.username}`;
    const canonicalUrl = `${SITE_ORIGIN}${profilePath}`;

    if (access === 'private') {
      const title = isEn
        ? `@${profile.username} — Private Profile | logs.my.id`
        : `@${profile.username} — Profil Privat | logs.my.id`;
      const desc = isEn
        ? 'This calendar and journal page is set to private by its owner.'
        : 'Halaman kalender dan catatan akun ini diatur privat oleh pemiliknya.';
      document.title = title;
      upsertMeta('name', 'description', desc);
      upsertMeta('name', 'robots', 'noindex, nofollow');
      upsertMeta('property', 'og:title', title);
      upsertMeta('property', 'og:description', desc);
      upsertMeta('name', 'twitter:title', title);
      upsertMeta('name', 'twitter:description', desc);
      document.head
        .querySelectorAll('script[type="application/ld+json"]')
        .forEach((node) => node.remove());
      return;
    }

    const displayName = profile.display_name || `@${profile.username}`;
    const title = `${displayName} (@${profile.username}) — logs.my.id`;
    const desc = profile.bio
      ? isEn
        ? `${profile.bio.slice(0, 115)} — Public calendar logs of @${profile.username} on logs.my.id.`
        : `${profile.bio.slice(0, 115)} — Catatan kalender publik @${profile.username} di logs.my.id.`
      : isEn
        ? `Public calendar & activity page for ${displayName} (@${profile.username}) on logs.my.id.`
        : `Halaman kalender & aktivitas publik milik ${displayName} (@${profile.username}) di logs.my.id.`;

    document.title = title;
    upsertMeta('name', 'description', desc);
    upsertMeta('name', 'robots', 'index, follow');
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', desc);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', desc);

    const profileSchema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      name: title,
      url: canonicalUrl,
      inLanguage: isEn ? 'en-US' : 'id-ID',
      mainEntity: {
        '@type': 'Person',
        name: displayName,
        alternateName: `@${profile.username}`,
        ...(profile.bio ? { description: profile.bio } : {}),
        ...(isSafeHttpsAvatarUrl(profile.avatar_url) ? { image: profile.avatar_url } : {}),
      },
    };
    const breadcrumbSchema = buildBreadcrumbSchema([
      { name: isEn ? 'Home' : 'Beranda', path: '/' },
      { name: `@${profile.username}`, path: profilePath },
    ]);

    document.head
      .querySelectorAll('script[type="application/ld+json"]')
      .forEach((node) => node.remove());
    [profileSchema, breadcrumbSchema].forEach((schema, idx) => {
      const script = document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-seo-jsonld', String(idx));
      script.textContent = JSON.stringify(schema);
      document.head.appendChild(script);
    });
  }, [data, lang, loading, notFound, username]);

  const handlePrevMonth = () => {
    const nextMonth = monthIdx - 1;
    const ny = nextMonth < 0 ? year - 1 : year;
    const nm = nextMonth < 0 ? 11 : nextMonth;
    setYear(ny);
    setMonthIdx(nm);
    setSelectedDate(makeDateKey(ny, nm, 1));
  };

  const handleNextMonth = () => {
    const nextMonth = monthIdx + 1;
    const ny = nextMonth > 11 ? year + 1 : year;
    const nm = nextMonth > 11 ? 0 : nextMonth;
    setYear(ny);
    setMonthIdx(nm);
    setSelectedDate(makeDateKey(ny, nm, 1));
  };

  const handleToday = () => {
    const t = new Date();
    setYear(t.getFullYear());
    setMonthIdx(t.getMonth());
    setSelectedDate(makeDateKey(t.getFullYear(), t.getMonth(), t.getDate()));
  };

  if (loading) {
    return (
      <main className="max-w-[1280px] mx-auto px-4 sm:px-5 py-10">
        <div className="h-24 bg-white border border-slate-200 rounded-[14px] animate-pulse" />
      </main>
    );
  }

  if (notFound || !data) {
    return (
      <main className="max-w-[680px] mx-auto px-4 sm:px-5 py-16 text-center">
        <h1 className="text-2xl font-bold text-slate-900">
          {lang === 'en' ? 'Profile not found' : 'Profil tidak ditemukan'}
        </h1>
        <p className="text-sm text-slate-600 mt-2">
          {lang === 'en'
            ? `No diary found at logs.my.id/@${username}.`
            : `Tidak ada catatan harian di logs.my.id/@${username}.`}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-6 inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          {lang === 'en' ? 'Back to Home' : 'Kembali ke Beranda'}
        </button>
      </main>
    );
  }

  const { profile, access, entries = [], calendar_days = [] } = data;
  const hideAmounts = profile.hide_amounts_public;
  const hideMenstrual = profile.hide_menstrual_public;
  const currencyCode = sanitizeCurrencyCode(profile.currency_code || DEFAULT_CURRENCY_CODE);
  const customCategories = sanitizeCustomCategories(profile.custom_categories);
  const hiddenCategories: DiaryCategory[] = Array.isArray(profile.hidden_categories_public)
    ? profile.hidden_categories_public
    : hideMenstrual
      ? ['menstrual']
      : [];
  const daySummary = calendar_days.find((d) => d.date === selectedDate);
  const shareOpts = { currencyCode, customCategories };

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-5 py-6 pb-16">
      <button
        type="button"
        data-nosnippet=""
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-4 cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        {lang === 'en' ? 'Back to logs.my.id' : 'Kembali ke logs.my.id'}
      </button>

      <header className="mb-5 flex items-center gap-4">
        {isSafeHttpsAvatarUrl(profile.avatar_url) ? (
          <img
            src={profile.avatar_url}
            alt={profile.display_name || profile.username}
            referrerPolicy="no-referrer"
            className="h-12 w-12 rounded-full object-cover border border-slate-200 shrink-0"
          />
        ) : (
          <div className="h-12 w-12 rounded-full bg-emerald-100 text-emerald-800 font-bold text-lg flex items-center justify-center shrink-0">
            {(profile.display_name || profile.username).slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 truncate">
            {profile.display_name || `@${profile.username}`}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 truncate">
            @{profile.username}
            {profile.bio ? ` · ${profile.bio}` : ''}
          </p>
          {profile.aliases && profile.aliases.length > 1 ? (
            <p className="text-[11.5px] font-mono text-slate-400 mt-0.5 truncate">
              {lang === 'en' ? 'Aliases: ' : 'Alias: '}
              {profile.aliases
                .filter((a) => a !== profile.username)
                .map((a) => `@${a}`)
                .join(' · ')}
            </p>
          ) : null}
        </div>
      </header>

      {access === 'private' ? (
        <div
          data-nosnippet=""
          className="bg-white border border-slate-200 rounded-[14px] p-10 text-center max-w-lg"
        >
          <div className="mx-auto mb-3 h-11 w-11 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
            <Lock className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900">
            {lang === 'en' ? 'This diary is private' : 'Catatan harian ini bersifat privat'}
          </h2>
          <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
            {lang === 'en'
              ? 'The owner has turned off public access for both calendar and timeline.'
              : 'Pemilik menutup akses publik untuk kalender maupun timeline.'}
          </p>
        </div>
      ) : (
        <>
          <SummaryStrip
            year={year}
            monthIdx={monthIdx}
            selectedDate={selectedDate}
            lang={lang}
            entries={access === 'calendar_only' ? undefined : entries}
            summaries={access === 'calendar_only' ? calendar_days : undefined}
            hideAmounts={hideAmounts}
            currencyCode={currencyCode}
            customCategories={customCategories}
          />

          {access === 'timeline_only' ? (
            <div className="max-w-2xl">
              <DayDetailPanel
                selectedDate={selectedDate}
                entries={entries}
                filterCat={filterCat}
                lang={lang}
                readOnly
                hideAmounts={hideAmounts}
                currencyCode={currencyCode}
                customCategories={customCategories}
                onShareEntry={(e) => onShareEntry(e, hideAmounts, shareOpts)}
                onShareDay={(dk, list) => onShareDay(dk, list, hideAmounts, shareOpts)}
              />
            </div>
          ) : (
            <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.42fr)_minmax(340px,0.98fr)] gap-5 items-start">
              <CalendarGrid
                year={year}
                monthIdx={monthIdx}
                selectedDate={selectedDate}
                filterCat={filterCat}
                lang={lang}
                entries={access === 'full' ? entries : undefined}
                summaries={access === 'calendar_only' ? calendar_days : undefined}
                customCategories={customCategories}
                currencyCode={currencyCode}
                hideAmounts={hideAmounts}
                hideMenstrual={hideMenstrual}
                hiddenCategories={hiddenCategories}
                sourceNote={
                  access === 'calendar_only'
                    ? lang === 'en'
                      ? 'Public summary only'
                      : 'Ringkasan publik saja'
                    : lang === 'en'
                      ? 'Public view'
                      : 'Tampilan publik'
                }
                onSelectDate={setSelectedDate}
                onPrevMonth={handlePrevMonth}
                onNextMonth={handleNextMonth}
                onToday={handleToday}
                onFilterChange={setFilterCat}
              />

              <DayDetailPanel
                selectedDate={selectedDate}
                entries={entries}
                filterCat={filterCat}
                lang={lang}
                readOnly
                hideTimeline={access === 'calendar_only'}
                daySummary={daySummary}
                hideAmounts={hideAmounts}
                currencyCode={currencyCode}
                customCategories={customCategories}
                onShareEntry={(e) => onShareEntry(e, hideAmounts, shareOpts)}
                onShareDay={(dk, list) => onShareDay(dk, list, hideAmounts, shareOpts)}
              />
            </section>
          )}
        </>
      )}
    </main>
  );
}
