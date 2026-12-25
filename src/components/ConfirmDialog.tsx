import { useEffect } from 'react';
import { X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  details?: string[];
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  details,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  tone = 'primary',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#18202b] border border-[#cbd5e1] dark:border-[#334155] p-6 sm:p-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h3
            id="confirm-dialog-title"
            className="font-serif text-xl font-semibold text-[#0b0f17] dark:text-[#f8fafc]"
          >
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#334155] dark:text-[#cbd5e1] hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
            aria-label="Tutup dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-base leading-relaxed text-[#334155] dark:text-[#cbd5e1]">
          {description}
        </p>

        {details && details.length > 0 && (
          <ul className="mt-4 space-y-2 rounded-xl bg-[#f4f5f7] dark:bg-[#0f141b] border border-[#cbd5e1] dark:border-[#334155] p-4 text-sm text-[#1e293b] dark:text-[#e2e8f0]">
            {details.map((item, idx) => (
              <li key={idx}>· {item}</li>
            ))}
          </ul>
        )}

        <div className="mt-7 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[46px] px-5 py-2.5 text-sm font-semibold rounded-xl border-2 border-[#cbd5e1] dark:border-[#475569] text-[#0b0f17] dark:text-[#f8fafc] hover:bg-[#f1f5f9] dark:hover:bg-[#243040] transition-colors whitespace-nowrap"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`min-h-[46px] px-5 py-2.5 text-sm font-semibold rounded-xl text-white transition-colors whitespace-nowrap disabled:opacity-60 ${
              tone === 'danger'
                ? 'bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#b91c1c]'
                : 'bg-[#1e40af] hover:bg-[#1e3a8a] dark:bg-[#2563eb] dark:hover:bg-[#1d4ed8]'
            }`}
          >
            {busy ? 'Memproses...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
