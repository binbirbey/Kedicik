import { useEffect, useMemo, useState } from 'react';

const matrixSymbols = '01アカサタナハマヤラワABCDEFGHIJKLMNOPQRSTUVWXYZ<>[]{}/*+-=';

function createMatrixColumn(index: number): string {
  return Array.from({ length: 18 }, (_, row) => matrixSymbols[(index * 11 + row * 7) % matrixSymbols.length]).join('\n');
}

export function BootScreen({ onComplete }: { onComplete: () => void }) {
  const [progress, setProgress] = useState(0);
  const columns = useMemo(() => Array.from({ length: 24 }, (_, index) => createMatrixColumn(index)), []);

  useEffect(() => {
    const startedAt = performance.now();
    const duration = 1400;
    let frame = 0;

    const update = (now: number) => {
      const nextProgress = Math.min(100, Math.round(((now - startedAt) / duration) * 100));
      setProgress(nextProgress);
      if (nextProgress < 100) frame = window.requestAnimationFrame(update);
      else onComplete();
    };

    frame = window.requestAnimationFrame(update);
    return () => window.cancelAnimationFrame(frame);
  }, [onComplete]);

  return (
    <div className="boot-screen fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-[#020b06] text-white">
      <div className="boot-matrix absolute inset-0 opacity-70" aria-hidden="true">
        {columns.map((column, index) => (
          <span key={index} className="boot-matrix-column" style={{ left: `${(index / columns.length) * 100}%`, animationDelay: `${(index % 8) * -0.35}s` }}>{column}</span>
        ))}
      </div>
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(16,185,129,.18),transparent_42%),linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.78))]" />
      <div className="relative z-10 flex w-[min(86vw,420px)] flex-col items-center text-center">
        <img src="/images/IMG_3723.jpeg" alt="EMLAKTAKAZAN" className="h-32 w-32 rounded-[2rem] object-cover shadow-[0_0_55px_rgba(245,190,85,.35)] ring-1 ring-[#d6ae68]/60 sm:h-40 sm:w-40" />
        <p className="mt-6 text-xs font-bold uppercase tracking-[.32em] text-[#d6ae68]">EMLAKTAKAZAN</p>
        <div className="mt-10 w-full">
          <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[.18em] text-[#86efac]"><span>Sistem hazırlanıyor</span><span>{progress}%</span></div>
          <div className="h-2 overflow-hidden rounded-full border border-[#22c55e]/30 bg-[#052e16]/80 p-[2px]"><div className="boot-progress h-full rounded-full bg-gradient-to-r from-[#15803d] via-[#4ade80] to-[#d6ae68] shadow-[0_0_18px_rgba(74,222,128,.7)]" style={{ width: `${progress}%` }} /></div>
        </div>
        <p className="mt-4 text-xs tracking-[.12em] text-[#86efac]/70">Güvenle keşfet, doğru yatırım yap.</p>
      </div>
    </div>
  );
}
