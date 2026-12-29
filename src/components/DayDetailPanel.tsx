import { useEffect, useRef, useState } from 'react';
import { Eye, Lock, Pencil, Share2, Trash2 } from 'lucide-react';
import type {
  CustomCategory,
  DiaryCategory,
  DiaryEntry,
  PublicDaySummary,
  UiLang,
} from '../types';
import {
  catLabel,
  DEFAULT_CURRENCY_CODE,
  DEFAULT_ENABLED_CATEGORIES,
  formatCurrency,
  formatDayMonth,
  formatLongDate,
  formatShortDate,
  getCategoryAmountType,
  getCategoryMeta,
  getCurrencySymbol,
  isZeroDecimalCurrency,
  nowTimeHHMM,
  sanitizeCurrencyCode,
} from '../utils/diaryHelpers';

interface DayDetailPanelProps {
  selectedDate: string;
  entries: DiaryEntry[];
  filterCat: 'all' | DiaryCategory;
  lang: UiLang;
  readOnly?: boolean;
  hideTimeline?: boolean;
  sticky?: boolean;
  daySummary?: PublicDaySummary;
  hideAmounts?: boolean;
  enabledCategories?: DiaryCategory[];
  customCategories?: CustomCategory[];
  currencyCode?: string;
  defaultCategory?: DiaryCategory;
  defaultCategoryReason?: string;
  turnstileSiteKey?: string;
  submitting?: boolean;
  formNotice?: string;
  formError?: string;
  onManageCategories?: () => void;
  onAddEntry?: (payload: {
    entry_date: string;
    entry_time: string;
    category: DiaryCategory;
    amount: number;
    note: string;
    is_public: boolean;
    website: string;
    turnstileToken: string;
  }) => Promise<boolean>;
  onUpdateEntry?: (
    id: number | string,
    payload: {
      entry_time: string;
      category: DiaryCategory;
      amount: number;
      note: string;
      is_public: boolean;
    },
  ) => Promise<boolean>;
  onDeleteEntry?: (id: number | string) => Promise<void> | void;
  onShareEntry: (entry: DiaryEntry) => void;
  onShareDay: (dateKey: string, dayEntries: DiaryEntry[]) => void;
  onOpenGarisWaktu?: (dateKey: string) => void;
}

export function DayDetailPanel({
  selectedDate,
  entries,
  filterCat,
  lang,
  readOnly = false,
  hideTimeline = false,
  sticky = true,
  daySummary,
  hideAmounts = false,
  enabledCategories,
  customCategories = [],
  currencyCode = DEFAULT_CURRENCY_CODE,
  defaultCategory,
  defaultCategoryReason,
  turnstileSiteKey = '',
  submitting = false,
  formNotice = '',
  formError = '',
  onManageCategories,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onShareEntry,
  onShareDay,
  onOpenGarisWaktu,
}: DayDetailPanelProps) {
  const activeCategories = enabledCategories?.length
    ? enabledCategories
    : DEFAULT_ENABLED_CATEGORIES;
  const resolvedInitialCat: DiaryCategory =
    defaultCategory && activeCategories.includes(defaultCategory)
      ? defaultCategory
      : activeCategories[0];

  const [sortAsc, setSortAsc] = useState(true);
  const [category, setCategory] = useState<DiaryCategory>(resolvedInitialCat);
  const [entryTime, setEntryTime] = useState(nowTimeHHMM);
  const [amountStr, setAmountStr] = useState('');
  const [note, setNote] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [editingId, setEditingId] = useState<number | string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');
  const turnstileRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    setEditingId(null);
    setEntryTime(nowTimeHHMM());
  }, [selectedDate]);

  useEffect(() => {
    if (editingId !== null) return;
    setCategory(resolvedInitialCat);
  }, [resolvedInitialCat, editingId]);

  useEffect(() => {
    if (readOnly || !turnstileSiteKey || !turnstileRef.current) return;
    let cancelled = false;

    const mount = () => {
      if (cancelled || !turnstileRef.current || !window.turnstile) return;
      if (widgetIdRef.current) return;
      widgetIdRef.current = window.turnstile.render(turnstileRef.current, {
        sitekey: turnstileSiteKey,
        theme: 'light',
        size: 'flexible',
        callback: (token) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => setTurnstileToken(''),
      });
    };

    if (window.turnstile) {
      mount();
    } else {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.onload = mount;
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore
        }
        widgetIdRef.current = null;
      }
    };
  }, [readOnly, turnstileSiteKey]);

  const dayAll = entries.filter((e) => e.entry_date === selectedDate);
  const dayFiltered = (filterCat === 'all' ? dayAll : dayAll.filter((e) => e.category === filterCat))
    .slice()
    .sort((a, b) =>
      sortAsc
        ? a.entry_time.localeCompare(b.entry_time)
        : b.entry_time.localeCompare(a.entry_time),
    );

  const normCurrency = sanitizeCurrencyCode(currencyCode);
  const currencySym = getCurrencySymbol(normCurrency);
  const zeroDec = isZeroDecimalCurrency(normCurrency);
  const selectedAmtType = getCategoryAmountType(category, customCategories);

  const daySpend = daySummary
    ? daySummary.spend
    : dayFiltered.reduce((sum, it) => {
        return getCategoryAmountType(it.category, customCategories) === 'expense'
          ? sum + (it.amount || 0)
          : sum;
      }, 0);
  const dayIncome = daySummary
    ? daySummary.income
    : dayFiltered.reduce((sum, it) => {
        return getCategoryAmountType(it.category, customCategories) === 'income'
          ? sum + (it.amount || 0)
          : sum;
      }, 0);

  const startEdit = (it: DiaryEntry) => {
    setEditingId(it.id);
    setCategory(it.category);
    setEntryTime(it.entry_time);
    setAmountStr(it.amount > 0 ? String(it.amount) : '');
    setNote(it.note);
    setIsPublic(it.is_public);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setNote('');
    setAmountStr('');
    setEntryTime(nowTimeHHMM());
    setIsPublic(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = note.trim();
    if (!trimmed) return;
    const rawNum = Number(amountStr);
    const parsedAmount =
      selectedAmtType === 'none' || !Number.isFinite(rawNum) || rawNum <= 0
        ? 0
        : zeroDec
          ? Math.round(rawNum)
          : Math.round(rawNum * 100) / 100;

    if (editingId !== null && onUpdateEntry) {
      const ok = await onUpdateEntry(editingId, {
        entry_time: entryTime || '12:00',
        category,
        amount: parsedAmount,
        note: trimmed,
        is_public: isPublic,
      });
      if (ok) cancelEdit();
      return;
    }

    if (!onAddEntry) return;
    const ok = await onAddEntry({
      entry_date: selectedDate,
      entry_time: entryTime || nowTimeHHMM(),
      category,
      amount: parsedAmount,
      note: trimmed,
      is_public: isPublic,
      website: honeypot,
      turnstileToken,
    });
    if (ok) {
      setNote('');
      setAmountStr('');
      setHoneypot('');
      setTurnstileToken('');
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.reset(widgetIdRef.current);
        } catch {
          // ignore
        }
      }
    }
  };

  return (
    <aside
      className={`bg-white border border-slate-200 rounded-[14px] overflow-hidden min-w-0 ${
        sticky ? 'lg:sticky lg:top-[72px]' : ''
      }`}
      aria-label={lang === 'en' ? 'Selected date logs' : 'Catatan tanggal terpilih'}
    >
      {/* Date Header */}
      <div className="p-4 border-b border-slate-200">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <h2 className="text-[18px] font-bold tracking-tight text-slate-900 leading-snug">
              {formatLongDate(selectedDate, lang)}
            </h2>
            <p className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
              {selectedDate}
              {!hideAmounts && (daySpend > 0 || dayIncome > 0) ? (
                <>
                  {' · '}
                  <span className="text-amber-800 font-semibold">
                    {lang === 'en' ? 'Out' : 'Keluar'} {formatCurrency(daySpend, normCurrency)}
                  </span>
                  {dayIncome > 0 ? (
                    <>
                      {' · '}
                      <span className="text-green-700 font-semibold">
                        {lang === 'en' ? 'In' : 'Masuk'} +{formatCurrency(dayIncome, normCurrency)}
                      </span>
                    </>
                  ) : null}
                </>
              ) : null}
            </p>
          </div>
          {!hideTimeline ? (
            <div className="flex items-center gap-1.5 flex-wrap shrink-0">
              {!readOnly && onOpenGarisWaktu ? (
                <button
                  type="button"
                  onClick={() => onOpenGarisWaktu(selectedDate)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {lang === 'en' ? 'To /gariswaktu' : 'Ke /gariswaktu'}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onShareDay(selectedDate, dayFiltered)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                {lang === 'en' ? 'Share Day' : 'Bagikan Hari'}
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Calendar-only public privacy state */}
      {hideTimeline ? (
        <div className="p-6 text-center">
          <div className="mx-auto mb-3 h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-500">
            <Lock className="h-4 w-4" />
          </div>
          <p className="text-sm font-semibold text-slate-800">
            {lang === 'en' ? 'Timeline is private' : 'Timeline bersifat privat'}
          </p>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed max-w-xs mx-auto">
            {daySummary && daySummary.count > 0
              ? lang === 'en'
                ? `${daySummary.count} logs recorded on this day (${daySummary.first_time}–${daySummary.last_time}). The owner keeps detailed notes private.`
                : `${daySummary.count} catatan tercatat pada tanggal ini (${daySummary.first_time}–${daySummary.last_time}). Pemilik menyembunyikan isi detail catatan.`
              : lang === 'en'
                ? 'No public activity count for this date.'
                : 'Tidak ada ringkasan aktivitas pada tanggal ini.'}
          </p>
        </div>
      ) : (
        <>
          {/* Timeline Toolbar */}
          <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 text-xs text-slate-500">
            <span className="tabular-nums font-medium">
              {dayFiltered.length} {lang === 'en' ? 'entries' : 'catatan'}
              {filterCat !== 'all' ? ` · ${catLabel(filterCat, lang, customCategories)}` : ''}
            </span>
            <button
              type="button"
              onClick={() => setSortAsc((prev) => !prev)}
              className="px-2 py-1 text-[11.5px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {sortAsc
                ? lang === 'en'
                  ? 'Order: Morning → Night'
                  : 'Urut: Pagi → Malam'
                : lang === 'en'
                  ? 'Order: Night → Morning'
                  : 'Urut: Malam → Pagi'}
            </button>
          </div>

          {/* Timeline List */}
          <ul className="divide-y divide-slate-200 max-h-[420px] overflow-y-auto">
            {dayFiltered.length === 0 ? (
              <li className="px-4 py-8 text-center text-sm text-slate-500">
                {readOnly
                  ? lang === 'en'
                    ? 'No public entries on this date.'
                    : 'Belum ada catatan publik pada tanggal ini.'
                  : lang === 'en'
                    ? 'No entries yet on this date. Use the form below to log your activity with hour and minute.'
                    : 'Belum ada catatan pada tanggal ini. Isi form di bawah untuk menambahkan catatan lengkap dengan jam & menit.'}
              </li>
            ) : (
              dayFiltered.map((it) => {
                const amtType = getCategoryAmountType(it.category, customCategories);
                const isIncome = amtType === 'income';
                const meta = getCategoryMeta(it.category, customCategories);
                const readerCount = Math.max(0, it.reader_count ?? 0);
                const isoDateTime = `${it.entry_date}T${it.entry_time}:00`;
                return (
                  <li key={it.id}>
                    <article className="px-4 py-3.5 grid grid-cols-1 sm:grid-cols-[54px_minmax(0,1fr)] gap-1.5 sm:gap-3 items-start hover:bg-slate-50/50 transition-colors">
                      <div
                        data-nosnippet=""
                        className="flex sm:block items-baseline gap-2 font-mono text-[13px] font-bold text-slate-900 tabular-nums pt-0.5"
                      >
                        <time dateTime={isoDateTime}>{it.entry_time}</time>
                        <span className="font-sans text-[10.5px] font-medium text-slate-500 sm:block sm:mt-0.5">
                          {formatDayMonth(it.entry_date, lang)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                          <div className="inline-flex items-center gap-1.5 text-xs">
                            <span
                              aria-hidden="true"
                              className={`h-1.5 w-1.5 rounded-full ${meta.dot}`}
                            />
                            <span className={`font-semibold ${meta.text}`}>
                              {catLabel(it.category, lang, customCategories)}
                            </span>
                            {!readOnly && !it.is_public ? (
                              <span
                                data-nosnippet=""
                                className="inline-flex items-center gap-1 text-[11px] text-slate-400"
                              >
                                · <Lock className="h-3 w-3" /> {lang === 'en' ? 'Private' : 'Privat'}
                              </span>
                            ) : null}
                          </div>
                          {!hideAmounts && amtType !== 'none' && it.amount > 0 ? (
                            <span
                              data-nosnippet=""
                              className={`font-mono text-xs font-semibold tabular-nums ${
                                isIncome ? 'text-green-700' : 'text-amber-800'
                              }`}
                            >
                              {isIncome ? '+' : '-'}
                              {formatCurrency(it.amount, normCurrency)}
                            </span>
                          ) : null}
                        </div>

                        <p className="text-[13.5px] text-slate-700 leading-relaxed break-words">
                          {it.note}
                        </p>

                        <div
                          data-nosnippet=""
                          className="mt-2 flex items-center justify-between gap-2 flex-wrap text-[11.5px] text-slate-500"
                        >
                          <div className="inline-flex items-center gap-2.5 flex-wrap">
                            <time dateTime={isoDateTime} className="tabular-nums">
                              {formatShortDate(it.entry_date, lang)}, {it.entry_time}
                            </time>
                            {it.is_public && readerCount > 0 ? (
                              <span
                                data-nosnippet=""
                                className="inline-flex items-center gap-1 text-[11px] tabular-nums text-slate-400"
                                title={
                                  lang === 'en'
                                    ? `${readerCount} real human ${readerCount === 1 ? 'reader' : 'readers'}`
                                    : `${readerCount} pembaca manusia`
                                }
                                aria-label={
                                  lang === 'en'
                                    ? `${readerCount} ${readerCount === 1 ? 'reader' : 'readers'}`
                                    : `${readerCount} pembaca`
                                }
                              >
                                <Eye className="h-3 w-3" aria-hidden="true" />
                                <span>
                                  {readerCount.toLocaleString(lang === 'en' ? 'en-US' : 'id-ID')}
                                </span>
                              </span>
                            ) : null}
                          </div>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onShareEntry(it)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11.5px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                            >
                              <Share2 className="h-3 w-3" />
                              {lang === 'en' ? 'Share' : 'Bagikan'}
                            </button>
                            {!readOnly && onUpdateEntry ? (
                              <button
                                type="button"
                                onClick={() => startEdit(it)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11.5px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" />
                                {lang === 'en' ? 'Edit' : 'Edit'}
                              </button>
                            ) : null}
                            {!readOnly && onDeleteEntry ? (
                              <button
                                type="button"
                                onClick={() => onDeleteEntry(it.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11.5px] font-semibold text-rose-700 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                                {lang === 'en' ? 'Delete' : 'Hapus'}
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </article>
                  </li>
                );
              })
            )}
          </ul>

          {/* Quick Log Form (Owner / Demo only) */}
          {!readOnly && onAddEntry ? (
            <form onSubmit={handleSubmit} className="p-4 border-t border-slate-200 bg-slate-50/70">
              <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
                <p className="text-xs font-bold text-slate-900">
                  {editingId !== null
                    ? lang === 'en'
                      ? 'Edit Selected Entry'
                      : 'Edit Catatan Terpilih'
                    : lang === 'en'
                      ? 'Add Log on This Date'
                      : 'Tambah Catatan di Tanggal Ini'}
                </p>
                {editingId !== null ? (
                  <button
                    type="button"
                    onClick={cancelEdit}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {lang === 'en' ? 'Cancel' : 'Batal'}
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1" role="group" aria-label={lang === 'en' ? 'Quick presets' : 'Preset cepat'}>
                    {(['makan', 'belanja', 'diary'] as DiaryCategory[]).map((presetCat) => {
                      const activePreset = category === presetCat;
                      return (
                        <button
                          key={presetCat}
                          type="button"
                          onClick={() => setCategory(presetCat)}
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            activePreset
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          {catLabel(presetCat, lang, customCategories)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Honeypot anti-spam trap */}
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
                className="sr-only"
                aria-hidden="true"
              />

              <div className="grid grid-cols-2 sm:grid-cols-[1.2fr_0.85fr_0.95fr] gap-2 mb-2">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label htmlFor="log-cat" className="text-[11px] font-semibold text-slate-600">
                      {lang === 'en' ? 'Category' : 'Kategori'}
                    </label>
                    {onManageCategories ? (
                      <button
                        type="button"
                        onClick={onManageCategories}
                        className="text-[10.5px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                      >
                        {lang === 'en' ? 'Edit' : 'Atur'}
                      </button>
                    ) : null}
                  </div>
                  <select
                    id="log-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as DiaryCategory)}
                    className="w-full h-9 px-2.5 text-[13px] rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                  >
                    {(activeCategories.includes(category)
                      ? activeCategories
                      : [category, ...activeCategories]
                    ).map((c) => (
                      <option key={c} value={c}>
                        {catLabel(c, lang, customCategories)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="log-time" className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {lang === 'en' ? 'Time (HH:mm)' : 'Jam:Menit'}
                  </label>
                  <input
                    id="log-time"
                    type="time"
                    required
                    value={entryTime}
                    onChange={(e) => setEntryTime(e.target.value)}
                    className="w-full h-9 px-2.5 text-[13px] font-mono rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label htmlFor="log-amount" className="block text-[11px] font-semibold text-slate-600 mb-1 truncate">
                    {selectedAmtType === 'none'
                      ? lang === 'en'
                        ? 'Amount (Off)'
                        : 'Nominal (Nonaktif)'
                      : selectedAmtType === 'income'
                        ? lang === 'en'
                          ? `Income (${currencySym}, opt.)`
                          : `Pemasukan (${currencySym}, ops.)`
                        : lang === 'en'
                          ? `Amount (${currencySym}, opt.)`
                          : `Nominal (${currencySym}, ops.)`}
                  </label>
                  <input
                    id="log-amount"
                    type="number"
                    min={0}
                    step={zeroDec ? 100 : '0.01'}
                    disabled={selectedAmtType === 'none'}
                    placeholder={
                      selectedAmtType === 'none'
                        ? '—'
                        : normCurrency === 'IDR'
                          ? '18000'
                          : '18.50'
                    }
                    value={selectedAmtType === 'none' ? '' : amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                    className="w-full h-9 px-2.5 text-[13px] font-mono tabular-nums rounded-lg border border-slate-300 bg-white text-slate-900 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                  />
                </div>
              </div>

              {editingId === null && defaultCategoryReason ? (
                <p className="text-[11px] text-slate-500 mb-2">
                  {lang === 'en' ? 'Default category:' : 'Default otomatis:'}{' '}
                  <span className="font-semibold text-slate-700">
                    {catLabel(resolvedInitialCat, lang, customCategories)}
                  </span>{' '}
                  ({defaultCategoryReason})
                </p>
              ) : null}

              <div className="mb-2">
                <label htmlFor="log-note" className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {lang === 'en' ? 'Note' : 'Isi Catatan'}
                </label>
                <textarea
                  id="log-note"
                  required
                  maxLength={500}
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    lang === 'en'
                      ? 'Example: Finished monthly report / Lunch with team'
                      : 'Contoh: Selesai revisi laporan bulanan / Makan siang soto ayam'
                  }
                  className="w-full px-3 py-2 text-[13.5px] rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600 resize-y"
                />
              </div>

              {turnstileSiteKey ? <div ref={turnstileRef} className="my-2 min-h-[32px]" /> : null}

              <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={!isPublic}
                    onChange={(e) => setIsPublic(!e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  />
                  {lang === 'en' ? 'Private entry only' : 'Simpan privat saja'}
                </label>

                <button
                  type="submit"
                  disabled={submitting || !note.trim()}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {submitting
                    ? lang === 'en'
                      ? 'Saving...'
                      : 'Menyimpan...'
                    : editingId !== null
                      ? lang === 'en'
                        ? 'Save Changes'
                        : 'Simpan Perubahan'
                      : lang === 'en'
                        ? 'Save Entry'
                        : 'Simpan Catatan'}
                </button>
              </div>

              {formError ? (
                <p className="mt-2 text-xs font-medium text-rose-700">{formError}</p>
              ) : formNotice ? (
                <p className="mt-2 text-xs font-medium text-emerald-700">{formNotice}</p>
              ) : null}
            </form>
          ) : null}
        </>
      )}
    </aside>
  );
}
