import { useEffect, useRef, useState } from 'react';
import { Check, Moon, Sun, Type } from 'lucide-react';
import type { TextScale } from '../lib/storage';

interface HeaderControlsProps {
  isDark: boolean;
  textScale: TextScale;
  onChangeTextScale: (scale: TextScale) => void;
  onToggleDark: () => void;
}

const SCALE_OPTIONS: Array<{ id: TextScale; label: string; short: string }> = [
  { id: 'normal', label: 'Normal', short: 'A' },
  { id: 'large', label: 'Besar', short: 'A+' },
  { id: 'xlarge', label: 'Ekstra Besar', short: 'A++' },
];

export function HeaderControls({
  isDark,
  textScale,
  onChangeTextScale,
  onToggleDark,
}: HeaderControlsProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const currentOpt = SCALE_OPTIONS.find((o) => o.id === textScale) || SCALE_OPTIONS[1];

  return (
    <div ref={containerRef} className="relative flex items-center gap-1.5 shrink-0">
      {/* Compact square font-size icon button */}
      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        aria-label={`Ukuran tulisan: ${currentOpt.label}`}
        title={`Ukuran tulisan: ${currentOpt.label}`}
        className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border-2 transition-colors shrink-0 ${
          menuOpen
            ? 'border-[#1e40af] dark:border-[#60a5fa] bg-[#eff6ff] dark:bg-[#1e3a8a]/40 text-[#1e40af] dark:text-[#bfdbfe]'
            : 'border-[#cbd5e1] dark:border-[#475569] bg-white dark:bg-[#18202b] text-[#0b0f17] dark:text-[#f8fafc] hover:bg-[#e2e8f0] dark:hover:bg-[#243040]'
        }`}
      >
        <Type className="h-5 w-5" />
      </button>

      {menuOpen && (
        <div
          role="menu"
          aria-label="Pilih ukuran tulisan"
          className="absolute right-12 top-13 z-50 w-48 rounded-2xl border-2 border-[#cbd5e1] dark:border-[#475569] bg-white dark:bg-[#18202b] p-1.5 shadow-xl"
        >
          <p className="px-3 py-1.5 text-xs font-semibold text-[#475569] dark:text-[#94a3b8]">
            Ukuran Tulisan
          </p>
          {SCALE_OPTIONS.map((opt) => {
            const active = textScale === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  onChangeTextScale(opt.id);
                  setMenuOpen(false);
                }}
                className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#1e40af] dark:bg-[#2563eb] text-white'
                    : 'text-[#0b0f17] dark:text-[#f8fafc] hover:bg-[#eef2f6] dark:hover:bg-[#243040]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="w-7 text-left font-mono text-xs opacity-90">{opt.short}</span>
                  <span>{opt.label}</span>
                </span>
                {active && <Check className="h-4 w-4 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}

      {/* Dark / Light theme icon toggle */}
      <button
        type="button"
        onClick={onToggleDark}
        aria-label={isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
        title={isDark ? 'Mode Terang' : 'Mode Gelap'}
        className="inline-flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#cbd5e1] dark:border-[#475569] bg-white dark:bg-[#18202b] text-[#0b0f17] dark:text-[#f8fafc] hover:bg-[#e2e8f0] dark:hover:bg-[#243040] transition-colors shrink-0"
      >
        {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
      </button>
    </div>
  );
}
