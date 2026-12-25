import type { User } from 'firebase/auth';
import {
  CloudDownload,
  CloudUpload,
  FileText,
  LogOut,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { DriveFileSummary } from '../lib/googleDrive';
import { formatBytes, formatRelativeDate } from '../types/book';

interface CloudDriveViewProps {
  user: User | null;
  driveFiles: DriveFileSummary[];
  isLoadingFiles: boolean;
  isSyncing: boolean;
  lastSyncedAt: string | null;
  error: string | null;
  isNativeApp?: boolean;
  onRefresh: () => void;
  onPushProgress: () => void;
  onPullProgress: () => void;
  onImportDrivePdf: (file: DriveFileSummary) => void;
  onDeleteDriveFile: (file: DriveFileSummary) => void;
  onReauth: () => void;
  onSignOut: () => void;
}

export function CloudDriveView({
  user,
  driveFiles,
  isLoadingFiles,
  isSyncing,
  lastSyncedAt,
  error,
  isNativeApp = false,
  onRefresh,
  onPushProgress,
  onPullProgress,
  onImportDrivePdf,
  onDeleteDriveFile,
  onReauth,
  onSignOut,
}: CloudDriveViewProps) {
  if (!user) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-serif text-3xl font-bold tracking-tight text-[#0b0f17] dark:text-[#f8fafc]">
            Google Drive
          </h1>
          <p className="mt-1.5 text-base text-[#334155] dark:text-[#cbd5e1] max-w-2xl">
            Saat ini Anda membaca dalam <strong>Mode Lokal</strong>. Semua buku PDF, penanda halaman,
            dan progres tersimpan aman di perangkat ini.
          </p>
        </div>

        <div className="rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] p-6 sm:p-8 space-y-4">
          <h2 className="font-serif text-xl font-bold text-[#0b0f17] dark:text-[#f8fafc]">
            {isNativeApp
              ? 'Sinkronisasi Google Drive di APK Standalone'
              : 'Hubungkan Akun Google Drive'}
          </h2>
          <p className="text-base text-[#334155] dark:text-[#cbd5e1] leading-relaxed max-w-2xl">
            {isNativeApp
              ? 'Login Google lewat pop-up browser tidak berjalan di dalam APK Android standalone (itu penyebab munculnya pesan "The requested action is invalid" di Chrome). Anda tetap dapat membaca seluruh buku PDF lokal secara offline di HP, atau buka versi web TheBookReader di Chrome untuk sinkronisasi Google Drive.'
              : 'Masuk dengan akun Google untuk mencadangkan PDF serta menyinkronkan halaman terakhir dan penanda buku antar perangkat.'}
          </p>

          {!isNativeApp && (
            <button
              type="button"
              onClick={onReauth}
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] dark:hover:bg-[#1d4ed8] px-6 py-2.5 text-base font-semibold text-white transition-colors"
            >
              Masuk dengan Google
            </button>
          )}

          {error && (
            <p className="rounded-xl border-2 border-[#f87171] bg-[#fef2f2] dark:bg-[#450a0a]/50 px-4 py-3 text-sm font-semibold text-[#991b1b] dark:text-[#fecaca]">
              {error}
            </p>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold tracking-tight text-[#0b0f17] dark:text-[#f8fafc]">
            Google Drive
          </h1>
          <p className="mt-1.5 text-base text-[#334155] dark:text-[#cbd5e1] max-w-2xl">
            Simpan dan pulihkan progres membaca, penanda halaman, serta cadangan buku PDF di folder{' '}
            <strong className="text-[#0b0f17] dark:text-[#f8fafc]">TheBookReader</strong>.
          </p>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border-2 border-[#cbd5e1] dark:border-[#475569] bg-white dark:bg-[#18202b] px-5 py-2.5 text-sm font-semibold text-[#0b0f17] dark:text-[#f8fafc] hover:bg-[#f1f5f9] dark:hover:bg-[#243040] self-start sm:self-auto whitespace-nowrap"
        >
          <LogOut className="h-4 w-4" />
          <span>Keluar Akun</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] p-6">
          <p className="text-sm font-semibold text-[#475569] dark:text-[#cbd5e1]">
            Akun Google Terhubung
          </p>
          <p className="mt-2 font-serif text-xl font-bold text-[#0b0f17] dark:text-[#f8fafc]">
            {user.displayName || 'Pengguna Google'}
          </p>
          <p className="mt-1 text-base text-[#334155] dark:text-[#cbd5e1] truncate">{user.email}</p>

          <div className="mt-5 pt-4 border-t border-[#e2e8f0] dark:border-[#334155] text-sm text-[#334155] dark:text-[#cbd5e1]">
            {lastSyncedAt
              ? `Terakhir disimpan: ${formatRelativeDate(lastSyncedAt)}`
              : 'Belum ada sinkronisasi pada sesi ini.'}
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#0b0f17] dark:text-[#f8fafc]">
              Sinkronisasi Progres Membaca
            </h2>
            <p className="mt-2 text-base text-[#334155] dark:text-[#cbd5e1] leading-relaxed">
              Simpan halaman terakhir dan semua penanda buku agar Anda bisa melanjutkan membaca dari
              HP atau komputer lain.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onPushProgress}
              disabled={isSyncing}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] dark:hover:bg-[#1d4ed8] px-5 py-2.5 text-base font-semibold text-white whitespace-nowrap disabled:opacity-60"
            >
              <CloudUpload className="h-5 w-5" />
              <span>{isSyncing ? 'Menyimpan...' : 'Simpan Progres ke Drive'}</span>
            </button>

            <button
              type="button"
              onClick={onPullProgress}
              disabled={isSyncing}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-[#cbd5e1] dark:border-[#475569] bg-white dark:bg-[#0f141b] px-5 py-2.5 text-base font-semibold text-[#0b0f17] dark:text-[#f8fafc] hover:bg-[#f1f5f9] dark:hover:bg-[#243040] whitespace-nowrap disabled:opacity-60"
            >
              <CloudDownload className="h-5 w-5" />
              <span>Muat Progres dari Drive</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border-2 border-[#f87171] bg-[#fef2f2] dark:bg-[#450a0a]/50 px-5 py-4 text-sm font-semibold text-[#991b1b] dark:text-[#fecaca]">
          <span>{error}</span>
          <button
            type="button"
            onClick={onReauth}
            className="min-h-[42px] rounded-xl bg-[#b91c1c] px-4 py-2 text-sm font-semibold text-white self-start sm:self-auto whitespace-nowrap"
          >
            Masuk Ulang
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-[#cbd5e1] dark:border-[#334155] bg-white dark:bg-[#18202b] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#e2e8f0] dark:border-[#334155]">
          <h2 className="font-serif text-xl font-bold text-[#0b0f17] dark:text-[#f8fafc]">
            Daftar File di Google Drive
          </h2>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoadingFiles}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-[#cbd5e1] dark:border-[#475569] px-4 py-2 text-sm font-semibold text-[#0b0f17] dark:text-[#f8fafc] hover:bg-[#f1f5f9] dark:hover:bg-[#243040] disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${isLoadingFiles ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>
        </div>

        {isLoadingFiles ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 rounded-xl bg-[#e2e8f0] dark:bg-[#243040]" />
            ))}
          </div>
        ) : driveFiles.length === 0 ? (
          <div className="px-6 py-12 text-center text-base text-[#334155] dark:text-[#cbd5e1]">
            Belum ada file cadangan di folder TheBookReader Google Drive Anda.
          </div>
        ) : (
          <ul className="divide-y divide-[#e2e8f0] dark:divide-[#334155]">
            {driveFiles.map((file) => {
              const isPdf =
                file.mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
              const sizeNum = file.size ? Number(file.size) : 0;

              return (
                <li
                  key={file.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <FileText className="h-5 w-5 shrink-0 mt-0.5 text-[#1e40af] dark:text-[#93c5fd]" />
                    <div className="min-w-0">
                      <p className="text-base font-semibold text-[#0b0f17] dark:text-[#f8fafc] truncate">
                        {file.name}
                      </p>
                      <p className="text-sm text-[#475569] dark:text-[#cbd5e1] tabular-nums">
                        {isPdf ? 'Buku PDF' : 'Data Progres'}
                        {sizeNum > 0 ? ` · ${formatBytes(sizeNum)}` : ''}
                        {file.modifiedTime ? ` · ${formatRelativeDate(file.modifiedTime)}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {isPdf && (
                      <button
                        type="button"
                        onClick={() => onImportDrivePdf(file)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] px-4 py-2 text-sm font-semibold text-white whitespace-nowrap"
                      >
                        <CloudDownload className="h-4 w-4" />
                        <span>Buka ke Pustaka</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteDriveFile(file)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border-2 border-[#fca5a5] dark:border-[#7f1d1d] px-4 py-2 text-sm font-semibold text-[#b91c1c] dark:text-[#fca5a5] hover:bg-[#fef2f2] dark:hover:bg-[#450a0a]/40 whitespace-nowrap"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
