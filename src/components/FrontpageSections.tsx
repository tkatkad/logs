import { Check } from 'lucide-react';
import type { UiLang } from '../types';

interface FrontpageSectionsProps {
  lang: UiLang;
  onStartClick: () => void;
  onNavigate?: (path: string) => void;
}

export function FrontpageSections({ lang, onStartClick, onNavigate }: FrontpageSectionsProps) {
  const isEn = lang === 'en';

  const guarantees = isEn
    ? [
        {
          title: 'Private by Default',
          desc: 'Every account and new note starts private. No likes, view counts, or clickable public profiles on /gariswaktu.',
        },
        {
          title: 'No Hidden Quotas',
          desc: 'Record meals, spending, income, and diary notes every day with zero monthly note caps or paywalls.',
        },
        {
          title: 'Export JSON / CSV',
          desc: 'Download a full backup of your personal records in JSON or CSV format anytime from settings.',
        },
      ]
    : [
        {
          title: 'Privat Bawaan',
          desc: 'Akun dan catatan baru bersifat privat secara default. Tanpa like, view count, atau profil publik yang bisa diklik di /gariswaktu.',
        },
        {
          title: 'Tanpa Kuota Tersembunyi',
          desc: 'Catat makan, belanja, pemasukan, dan diary setiap hari tanpa batas jumlah catatan bulanan atau biaya langganan tersembunyi.',
        },
        {
          title: 'Ekspor JSON / CSV',
          desc: 'Unduh cadangan seluruh catatan Anda ke format JSON atau CSV kapan saja langsung dari menu pengaturan.',
        },
      ];

  const handleLink = (path: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!onNavigate) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-5 py-12 sm:py-16">
      <section
        id="cara-mulai"
        className="bg-white border border-slate-200 rounded-[18px] p-6 sm:p-9 scroll-mt-20"
        aria-label={isEn ? 'Privacy and Backup Guarantee' : 'Jaminan Privasi dan Kepemilikan Data'}
      >
        <div
          id="gratis-privasi"
          className="flex items-end justify-between gap-4 flex-wrap pb-6 border-b border-slate-200 scroll-mt-20"
        >
          <div className="max-w-[680px]">
            <h2 className="text-[clamp(22px,2.4vw,30px)] font-extrabold tracking-tight text-slate-900">
              {isEn ? 'Calm Daily Logging, Under Your Control' : 'Tenang untuk Dipakai Setiap Hari'}
            </h2>
            <p className="text-[15px] text-slate-600 mt-1.5 leading-relaxed">
              {isEn
                ? 'Choose from 7 core + custom categories (up to 18+ options). Read the '
                : 'Pilih dari 7 kategori inti + kategori kustom (hingga 18+ opsi). Baca '}
              <a
                href="/panduan"
                onClick={handleLink('/panduan')}
                className="font-semibold text-emerald-700 hover:underline"
              >
                {isEn ? 'Practical Guide' : 'Panduan'}
              </a>
              {', '}
              <a
                href="/faq"
                onClick={handleLink('/faq')}
                className="font-semibold text-emerald-700 hover:underline"
              >
                FAQ
              </a>
              {', '}
              <a
                href="/grup"
                onClick={handleLink('/grup')}
                className="font-semibold text-emerald-700 hover:underline"
              >
                /grup
              </a>
              {isEn ? ' or ' : ' atau '}
              <a
                href="/gariswaktu"
                onClick={handleLink('/gariswaktu')}
                className="font-semibold text-emerald-700 hover:underline"
              >
                /gariswaktu
              </a>
              {'.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onStartClick}
            className="px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isEn ? 'Start Logging Now' : 'Mulai Catatan Sekarang'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-7">
          {guarantees.map((item) => (
            <div key={item.title} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="mt-0.5 h-6 w-6 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 inline-flex items-center justify-center shrink-0"
              >
                <Check className="h-3.5 w-3.5 stroke-[2.5]" />
              </span>
              <div className="min-w-0">
                <h3 className="text-[16px] font-bold text-slate-900 leading-snug">
                  {item.title}
                </h3>
                <p className="text-[14px] text-slate-600 mt-1.5 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
