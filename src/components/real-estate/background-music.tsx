import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

const PREF_KEY = 'emlaktakazan-music';
const VOLUME = 0.35;

/**
 * Site açılışında müzik çalar. Tarayıcılar sesli otomatik oynatmayı engellediği için,
 * engellenirse müzik sayfadaki ilk dokunuş/tıklamada başlar. Küçük düğmeyle kapatılabilir;
 * kapatma tercihi hatırlanır.
 */
export function BackgroundMusic() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [enabled, setEnabled] = useState(() => {
    try { return localStorage.getItem(PREF_KEY) !== 'off'; } catch { return true; }
  });
  const [playing, setPlaying] = useState(false);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const tryPlay = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !enabledRef.current) return false;
    audio.volume = VOLUME;
    try {
      await audio.play();
      return true;
    } catch {
      return false; // tarayıcı engelledi: ilk etkileşimi bekle
    }
  }, []);

  // Açılışta dene; engellenirse ilk dokunuşta başlat.
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const start = (event?: Event) => {
      if ((event?.target as HTMLElement | null)?.closest?.('[data-music-toggle]')) return;
      void tryPlay().then((ok) => { if (ok && !cancelled) cleanup(); });
    };
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'touchstart'];
    const cleanup = () => events.forEach((name) => window.removeEventListener(name, start));
    void tryPlay().then((ok) => {
      if (ok || cancelled) return;
      events.forEach((name) => window.addEventListener(name, start, { passive: true }));
    });
    return () => { cancelled = true; cleanup(); };
  }, [enabled, tryPlay]);

  // Sekme arka plana geçince duraklat, dönünce devam et.
  useEffect(() => {
    const onVisibility = () => {
      const audio = audioRef.current;
      if (!audio) return;
      if (document.visibilityState === 'hidden') audio.pause();
      else if (enabledRef.current) void tryPlay();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [tryPlay]);

  function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setEnabled(false);
      try { localStorage.setItem(PREF_KEY, 'off'); } catch { /* tercih kaydedilemedi */ }
    } else {
      setEnabled(true);
      try { localStorage.setItem(PREF_KEY, 'on'); } catch { /* tercih kaydedilemedi */ }
      audio.volume = VOLUME;
      void audio.play().catch(() => {});
    }
  }

  const waiting = enabled && !playing;

  return (
    <>
      <audio
        ref={audioRef}
        src="/audio/dogru-adres.mp3"
        loop
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <button
        type="button"
        data-music-toggle
        onClick={toggle}
        aria-label={playing ? 'Müziği kapat' : 'Müziği aç'}
        aria-pressed={playing}
        title={playing ? 'Müziği kapat' : waiting ? 'Müziği başlatmak için dokun' : 'Müziği aç'}
        className={`fixed bottom-[164px] left-4 z-40 flex h-11 w-11 items-center justify-center rounded-full border shadow-lg backdrop-blur transition ${playing ? 'border-[#d6ae68]/60 bg-[#0a1634]/90 text-[#f7d774]' : 'border-white/15 bg-[#0a1634]/90 text-white/70'} ${waiting ? 'animate-pulse' : ''}`}
      >
        {playing ? <Volume2 size={19} /> : <VolumeX size={19} />}
      </button>
    </>
  );
}
