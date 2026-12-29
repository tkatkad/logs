import type { CustomCategory, DiaryEntry, PublicDaySummary, UiLang } from '../types';
import {
  DEFAULT_CURRENCY_CODE,
  formatCurrency,
  formatShortDate,
  getCategoryAmountType,
  getMonthTitle,
} from '../utils/diaryHelpers';

interface SummaryStripProps {
  year: number;
  monthIdx: number;
  selectedDate: string;
  lang: UiLang;
  entries?: DiaryEntry[];
  summaries?: PublicDaySummary[];
  hideAmounts?: boolean;
  currencyCode?: string;
  customCategories?: CustomCategory[];
}

export function SummaryStrip({
  year,
  monthIdx,
  selectedDate,
  lang,
  entries = [],
  summaries,
  hideAmounts = false,
  currencyCode = DEFAULT_CURRENCY_CODE,
  customCategories = [],
}: SummaryStripProps) {
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

  let totalEntries = 0;
  let activeDays = 0;
  let totalSpend = 0;
  let totalIncome = 0;
  let selectedCount = 0;

  if (summaries) {
    activeDays = summaries.length;
    for (const s of summaries) {
      totalEntries += s.count;
      totalSpend += s.spend;
      totalIncome += s.income;
      if (s.date === selectedDate) selectedCount = s.count;
    }
  } else {
    const daySet = new Set<string>();
    for (const it of entries) {
      totalEntries += 1;
      daySet.add(it.entry_date);
      if (it.entry_date === selectedDate) selectedCount += 1;
      const amtType = getCategoryAmountType(it.category, customCategories);
      if (amtType === 'income') totalIncome += it.amount || 0;
      else if (amtType === 'expense') totalSpend += it.amount || 0;
    }
    activeDays = daySet.size;
  }

  return (
    <section
      data-nosnippet=""
      className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-[14px] overflow-hidden mb-5"
      aria-label={lang === 'en' ? 'Monthly summary' : 'Ringkasan bulan ini'}
    >
      <div className="p-3.5 sm:px-4.5 border-r border-b lg:border-b-0 border-slate-200 min-w-0">
        <div className="text-[11px] sm:text-xs font-semibold text-slate-500 mb-1">
          {lang === 'en' ? 'Total Logs' : 'Total Catatan'}
        </div>
        <div className="text-[17px] sm:text-[21px] font-extrabold tracking-tight text-slate-900 tabular-nums">
          {totalEntries} {lang === 'en' ? 'logs' : 'catatan'}
        </div>
        <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5 truncate">
          {getMonthTitle(year, monthIdx, lang)}
        </div>
      </div>

      <div className="p-3.5 sm:px-4.5 lg:border-r border-b lg:border-b-0 border-slate-200 min-w-0">
        <div className="text-[11px] sm:text-xs font-semibold text-slate-500 mb-1">
          {lang === 'en' ? 'Active Days' : 'Hari Terisi'}
        </div>
        <div className="text-[17px] sm:text-[21px] font-extrabold tracking-tight text-slate-900 tabular-nums">
          {activeDays} / {daysInMonth}
        </div>
        <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5 truncate">
          {lang === 'en' ? 'Logging consistency' : 'Konsistensi pencatatan'}
        </div>
      </div>

      <div className="p-3.5 sm:px-4.5 border-r border-slate-200 min-w-0">
        <div className="text-[11px] sm:text-xs font-semibold text-slate-500 mb-1">
          {lang === 'en' ? 'Monthly Spending' : 'Pengeluaran Bulan Ini'}
        </div>
        <div className="text-[17px] sm:text-[21px] font-extrabold tracking-tight text-amber-800 tabular-nums truncate">
          {hideAmounts ? '••••' : formatCurrency(totalSpend, currencyCode)}
        </div>
        <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5 tabular-nums truncate">
          {lang === 'en' ? 'Income: ' : 'Uang masuk: '}
          <span className="font-semibold text-green-700">
            {hideAmounts ? '••••' : `+${formatCurrency(totalIncome, currencyCode)}`}
          </span>
        </div>
      </div>

      <div className="p-3.5 sm:px-4.5 min-w-0">
        <div className="text-[11px] sm:text-xs font-semibold text-slate-500 mb-1">
          {lang === 'en' ? 'Selected Date' : 'Tanggal Dipilih'}
        </div>
        <div className="text-[17px] sm:text-[21px] font-extrabold tracking-tight text-slate-900 tabular-nums">
          {selectedCount} {lang === 'en' ? 'logs' : 'catatan'}
        </div>
        <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5 tabular-nums truncate">
          {formatShortDate(selectedDate, lang)}
        </div>
      </div>
    </section>
  );
}
