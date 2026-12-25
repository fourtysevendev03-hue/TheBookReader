import { GENERATED_COVERS } from '../types/book';
import type { TextScale } from '../lib/storage';
import { HeaderControls } from './HeaderControls';

interface SignedOutLandingProps {
  isDark: boolean;
  textScale: TextScale;
  onChangeTextScale: (scale: TextScale) => void;
  onToggleDark: () => void;
  onSignIn: () => void;
  onContinueLocal: () => void;
  isNativeApp?: boolean;
  isSigningIn: boolean;
  notice: string | null;
}

export function SignedOutLanding({
  isDark,
  textScale,
  onChangeTextScale,
  onToggleDark,
  onSignIn,
  onContinueLocal,
  isNativeApp = false,
  isSigningIn,
  notice,
}: SignedOutLandingProps) {
  return (
    <div className="min-h-screen bg-[#f4f5f7] dark:bg-[#0f141b] text-[#0b0f17] dark:text-[#f8fafc] transition-colors">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-5 sm:px-6 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-5 border-b border-[#cbd5e1] dark:border-[#334155]">
        <span className="font-serif text-xl sm:text-2xl font-bold tracking-tight whitespace-nowrap shrink-0">
          TheBookReader
        </span>

        <HeaderControls
          isDark={isDark}
          textScale={textScale}
          onChangeTextScale={onChangeTextScale}
          onToggleDark={onToggleDark}
        />
      </header>

      <main className="mx-auto max-w-6xl px-5 sm:px-6 py-10 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.15] text-balance text-[#0b0f17] dark:text-[#f8fafc]">
              Baca buku PDF dengan tulisan jelas, nyaman di mata, dan bersuara.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#334155] dark:text-[#cbd5e1]">
              Dirancang sederhana agar mudah digunakan semua usia. Perbesar huruf sesuka hati,
              aktifkan mode gelap, tandai halaman terakhir, dan dengarkan isi buku saat bepergian.
            </p>

            <div className="mt-7 space-y-3.5 text-base text-[#1e293b] dark:text-[#e2e8f0]">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-sm font-semibold text-[#1e40af] dark:text-[#93c5fd] tabular-nums">
                  1.
                </span>
                <span>Simpan halaman terakhir dan penanda buku ke Google Drive Anda.</span>
              </div>
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-sm font-semibold text-[#1e40af] dark:text-[#93c5fd] tabular-nums">
                  2.
                </span>
                <span>Ganti ukuran huruf, mode gelap, atau dengarkan suara dengan satu sentuhan.</span>
              </div>
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-sm font-semibold text-[#1e40af] dark:text-[#93c5fd] tabular-nums">
                  3.
                </span>
                <span>Tambahkan file PDF sendiri atau cari buku gratis domain publik.</span>
              </div>
            </div>

            <div className="mt-8 flex flex-col items-start gap-3.5">
              <div className="flex flex-wrap items-center gap-3">
                {!isNativeApp && (
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={isSigningIn}
                    className="gsi-material-button min-h-[50px] px-6 text-base"
                  >
                    <span className="gsi-material-button-content-wrapper">
                      <span className="gsi-material-button-icon">
                        <svg
                          version="1.1"
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 48 48"
                          style={{ display: 'block' }}
                        >
                          <path
                            fill="#EA4335"
                            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                          />
                          <path
                            fill="#4285F4"
                            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                          />
                          <path
                            fill="#34A853"
                            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                          />
                          <path fill="none" d="M0 0h48v48H0z" />
                        </svg>
                      </span>
                      <span>{isSigningIn ? 'Menghubungkan...' : 'Masuk dengan Google'}</span>
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onContinueLocal}
                  className={`inline-flex min-h-[50px] items-center justify-center rounded-xl px-6 py-2.5 text-base font-semibold transition-colors whitespace-nowrap ${
                    isNativeApp
                      ? 'bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] dark:hover:bg-[#1d4ed8] text-white'
                      : 'border-2 border-[#cbd5e1] dark:border-[#475569] bg-white dark:bg-[#18202b] text-[#0b0f17] dark:text-[#f8fafc] hover:bg-[#eef2f6] dark:hover:bg-[#243040]'
                  }`}
                >
                  {isNativeApp ? 'Mulai Baca PDF (Lokal)' : 'Lanjut Tanpa Login'}
                </button>
              </div>

              <p className="text-sm text-[#334155] dark:text-[#cbd5e1] max-w-md leading-relaxed">
                {isNativeApp
                  ? 'Pada aplikasi Android standalone, buku PDF, penanda halaman, dan progres membaca tersimpan aman di penyimpanan lokal HP.'
                  : 'Masuk Google opsional hanya untuk sinkronisasi Google Drive. Anda tetap bisa membaca PDF lokal tanpa login.'}
              </p>

              {notice && (
                <p
                  role="alert"
                  className="rounded-xl border-2 border-[#f87171] bg-[#fef2f2] dark:bg-[#450a0a]/60 px-4 py-3 text-sm font-medium text-[#991b1b] dark:text-[#fecaca]"
                >
                  {notice}
                </p>
              )}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[280px] sm:min-h-[380px] overflow-hidden rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-[#e2e8f0] dark:bg-[#18202b]">
              <img
                src={GENERATED_COVERS.heroDesk}
                alt="Meja baca nyaman dengan tablet, buku catatan, dan headphone"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-6">
                <p className="text-sm font-medium text-white">
                  Tulisan Besar · Mode Gelap · Suara Baca · Google Drive
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
