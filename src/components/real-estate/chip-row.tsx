import { useEffect, useRef } from 'react';

export interface ChipOption { value: string; label: string }

/** Her zaman yatay kaydırmalı çip menüsü (arayış tipi, kimden vb.). */
export function ChipRow({ label, options, value, onChange }: { label: string; options: ChipOption[]; value: string; onChange: (value: string) => void }) {
  const refs = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    refs.current.get(value)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [value]);

  return (
    <div role="group" aria-label={label} className="scrollbar-hide -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            ref={(el) => { if (el) refs.current.set(option.value, el); else refs.current.delete(option.value); }}
            onClick={() => onChange(option.value)}
            aria-pressed={active}
            className={`shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition ${active ? 'border-[#f7d774] bg-gradient-to-b from-[#f7d774] to-[#d6a73a] text-[#13264f] shadow-[0_4px_14px_rgba(214,167,58,.35)]' : 'border-white/15 bg-white/5 text-[#c8d0e6] hover:border-[#d6ae68]/60 hover:text-white'}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
