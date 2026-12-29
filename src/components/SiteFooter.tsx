import type { MouseEvent } from 'react';
import type { UiLang, UserProfile } from '../types';
import { BrandLogo } from './BrandLogo';

interface SiteFooterProps {
  lang: UiLang;
  user: UserProfile | null;
  onNavigate: (path: string) => void;
  onToggleLang: () => void;
  onOpenSettings?: () => void;
}

export function SiteFooter({
  lang,
  user,
  onNavigate,
  onToggleLang,
  onOpenSettings,
}: SiteFooterProps) {
  const isEn = lang === 'en';

  const handleLink = (path: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <footer
      role="contentinfo"
      className="w-full mt-auto border-t border-slate-800 text-slate-400 text-[15px] leading-relaxed pt-12 pb-7"
      style={{ background: 'linear-gradient(180deg, #0b1120 0%, #070b14 100%)' }}
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-5">
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-[1.45fr_1fr_1fr_1fr] gap-8 lg:gap-9 items-start mb-9">
          {/* Brand Column */}
          <div className="flex flex-col gap-3 min-w-0 md:col-span-3 lg:col-span-1">
            <BrandLogo variant="dark" size="footer" href="/" onNavigate={onNavigate} />
            <p className="text-[14.5px] leading-[1.65] text-slate-400 max-w-[360px] lg:max-w-[340px] mt-1">
              {isEn
                ? 'Personal 31-day calendar diary with hour-by-minute timelines and 7 core + custom categories. Private by default with no likes, view counts, or clickable public profiles.'
                : 'Catatan harian kalender 31 hari dengan timeline jam:menit dan 7 kategori inti + kategori kustom. Privat bawaan, tanpa like, view count, atau profil publik yang bisa diklik.'}
            </p>
          </div>

          {/* Column 1: Produk & Fitur */}
          <div className="flex flex-col gap-3 min-w-0">
            <h3 className="text-[13px] font-bold uppercase tracking-[0.08em] text-slate-50 mb-0.5">
              {isEn ? 'Product & Features' : 'Produk & Fitur'}
            </h3>
            <ul className="space-y-2 text-[14.5px]">
              <li>
                <a
                  href="/"
                  onClick={handleLink('/')}
                  className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                >
                  {isEn ? 'Calendar Diary' : 'Kalender Diary'}
                </a>
              </li>
              <li>
                <a
                  href="/#live-demo"
                  onClick={handleLink('/#live-demo')}
                  className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                >
                  {isEn ? 'Interactive Demo' : 'Demo Interaktif'}
                </a>
              </li>
              <li>
                <a
                  href="/#cara-mulai"
                  onClick={handleLink('/#cara-mulai')}
                  className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                >
                  {isEn ? 'How to Start' : 'Cara Mulai'}
                </a>
              </li>
              <li>
                <a
                  href="/gariswaktu"
                  onClick={handleLink('/gariswaktu')}
                  className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                >
                  {isEn ? 'Timeline' : 'Garis Waktu'}
                </a>
              </li>
              <li>
                <a
                  href="/grup"
                  onClick={handleLink('/grup')}
                  className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                >
                  {isEn ? 'Groups' : 'Grup'}
                </a>
              </li>
              <li>
                <a
                  href="/panduan"
                  onClick={handleLink('/panduan')}
                  className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                >
                  {isEn ? 'User Guide' : 'Panduan Penggunaan'}
                </a>
              </li>
              <li>
                <a
                  href="/faq"
                  onClick={handleLink('/faq')}
                  className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                >
                  FAQ
                </a>
              </li>
            </ul>
          </div>

          {/* Column 2: Akun & Privasi */}
          <div className="flex flex-col gap-3 min-w-0">
            <h3 className="text-[13px] font-bold uppercase tracking-[0.08em] text-slate-50 mb-0.5">
              {isEn ? 'Account & Privacy' : 'Akun & Privasi'}
            </h3>
            <ul className="space-y-2 text-[14.5px]">
              <li>
                <a
                  href="/#gratis-privasi"
                  onClick={handleLink('/#gratis-privasi')}
                  className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                >
                  {isEn ? 'Free & Privacy' : 'Gratis & Privasi'}
                </a>
              </li>
              {user ? (
                <>
                  <li>
                    <a
                      href={`/@${user.username}`}
                      onClick={handleLink(`/@${user.username}`)}
                      className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                    >
                      {isEn ? 'My Public Page' : 'Halaman Publik Saya'}
                    </a>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => onOpenSettings?.()}
                      className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px] cursor-pointer"
                    >
                      {isEn ? 'Privacy Settings' : 'Pengaturan Privasi'}
                    </button>
                  </li>
                </>
              ) : (
                <li>
                  <a
                    href="/#hero-top"
                    onClick={handleLink('/#hero-top')}
                    className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                  >
                    {isEn ? 'Sign in with Google' : 'Masuk dengan Google'}
                  </a>
                </li>
              )}
              <li>
                <a
                  href="/sitemap.xml"
                  className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                >
                  Sitemap (XML)
                </a>
              </li>
            </ul>
          </div>

          {/* Column 3: Legal & Info */}
          <div className="flex flex-col gap-3 min-w-0">
            <h3 className="text-[13px] font-bold uppercase tracking-[0.08em] text-slate-50 mb-0.5">
              Legal &amp; Info
            </h3>
            <ul className="space-y-2 text-[14.5px]">
              <li>
                <a
                  href="/tentang"
                  onClick={handleLink('/tentang')}
                  className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                >
                  {isEn ? 'About Us' : 'Tentang Kami'}
                </a>
              </li>
              <li>
                <a
                  href="/kontak"
                  onClick={handleLink('/kontak')}
                  className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                >
                  {isEn ? 'Contact' : 'Kontak'}
                </a>
              </li>
              <li>
                <a
                  href="/privasi"
                  onClick={handleLink('/privasi')}
                  className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                >
                  {isEn ? 'Privacy Policy' : 'Kebijakan Privasi'}
                </a>
              </li>
              <li>
                <a
                  href="/ketentuan"
                  onClick={handleLink('/ketentuan')}
                  className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                >
                  {isEn ? 'Terms of Service' : 'Syarat & Ketentuan'}
                </a>
              </li>
              <li>
                <a
                  href="/disclaimer"
                  onClick={handleLink('/disclaimer')}
                  className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                >
                  Disclaimer
                </a>
              </li>
              <li>
                <a
                  href="/admin"
                  onClick={handleLink('/admin')}
                  className="text-slate-300 hover:text-emerald-400 hover:underline transition-colors inline-flex items-center min-h-[28px]"
                >
                  {isEn ? 'Admin Panel (2FA)' : 'Panel Admin (2FA)'}
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="border-t border-slate-800 pt-5 flex flex-wrap items-center justify-between gap-3 sm:gap-6 text-[13.5px] text-slate-400">
          <span>
            &copy; 2026 logs.my.id &bull;{' '}
            {isEn ? 'All rights reserved.' : 'Hak cipta dilindungi.'}
          </span>
          <div className="inline-flex flex-wrap items-center gap-2 sm:gap-3.5">
            <span>
              {isEn
                ? 'Lightweight, private, and calm daily journal.'
                : 'Catatan harian ringan, cepat, dan terkendali privasinya.'}
            </span>
            <span className="text-slate-600" aria-hidden="true">
              &bull;
            </span>
            <button
              type="button"
              onClick={onToggleLang}
              className="text-slate-200 font-semibold hover:text-emerald-400 hover:underline transition-colors cursor-pointer"
            >
              {isEn ? 'Versi Indonesia' : 'English Version'}
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
