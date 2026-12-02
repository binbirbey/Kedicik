import { useState } from 'react';
import { LocateFixed, Loader2 } from 'lucide-react';

interface LocateMeButtonProps {
  onLocation: (lat: number, lng: number) => void;
  variant?: 'dark' | 'light';
  label?: string;
}

export function LocateMeButton({ onLocation, variant = 'dark', label = 'Konumumu bul' }: LocateMeButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function handleLocate() {
    setError('');
    if (!navigator.geolocation) {
      setError('Tarayiciniz konum destegi sunmuyor.');
      return;
    }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLoading(false);
        onLocation(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        setLoading(false);
        if (err.code === err.PERMISSION_DENIED) setError('Konum izni reddedildi.');
        else if (err.code === err.POSITION_UNAVAILABLE) setError('Konum alinamadi.');
        else if (err.code === err.TIMEOUT) setError('Konum istegi zaman asimina ugradi.');
        else setError('Konum alinamadi.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }

  const baseClass = variant === 'dark'
    ? 'border-white/10 bg-[#20202c] text-[#c8c6d0] hover:border-[#f43f68] hover:text-white'
    : 'border-black/10 bg-white text-[#53645a] hover:border-[#f43f68] hover:text-[#f43f68]';

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={handleLocate}
        disabled={loading}
        className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold transition ${baseClass} disabled:opacity-50`}
      >
        {loading ? <Loader2 size={16} className="animate-spin" /> : <LocateFixed size={16} />}
        {loading ? 'Bulunuyor...' : label}
      </button>
      {error && <p className="text-xs text-[#f43f68]">{error}</p>}
    </div>
  );
}
