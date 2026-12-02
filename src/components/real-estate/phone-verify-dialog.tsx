import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LoaderCircle, LogOut, Phone, ShieldCheck } from 'lucide-react';
import { confirmPhoneCode, formatTurkishMobile, normalizeTurkishMobile, requestPhoneCode } from '@/lib/real-estate/phone-verification';

/** Cep telefonunu SMS koduyla doğrulatan engelleyici pencere. */
export function PhoneVerifyDialog({ initialPhone = '', onVerified, onSignOut }: {
  initialPhone?: string;
  onVerified: (phone: string) => void;
  onSignOut: () => void;
}) {
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phoneInput, setPhoneInput] = useState(initialPhone ? formatTurkishMobile(initialPhone) : '');
  const [phone, setPhone] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => { if (step === 'code') codeRef.current?.focus(); }, [step]);

  async function sendCode(target: string) {
    setBusy(true);
    setError('');
    const result = await requestPhoneCode(target);
    setBusy(false);
    if (!result.ok) { setError(result.error); return false; }
    if (result.data.verified) { onVerified(target); return false; }
    setCooldown(result.data.resendInSeconds ?? 60);
    return true;
  }

  async function submitPhone(event: FormEvent) {
    event.preventDefault();
    const normalized = normalizeTurkishMobile(phoneInput);
    if (!normalized) { setError('Geçerli bir cep telefonu numarası girin (05xx xxx xx xx).'); return; }
    setPhone(normalized);
    if (await sendCode(normalized)) { setStep('code'); setCode(''); }
  }

  async function submitCode(event: FormEvent) {
    event.preventDefault();
    if (!phone) return;
    if (!/^\d{6}$/.test(code)) { setError('6 haneli kodu girin.'); return; }
    setBusy(true);
    setError('');
    const result = await confirmPhoneCode(phone, code);
    setBusy(false);
    if (!result.ok) { setError(result.error); return; }
    if (result.data.verified) onVerified(phone);
  }

  async function resend() {
    if (!phone || cooldown > 0 || busy) return;
    if (await sendCode(phone)) setCode('');
  }

  const inputClass = 'w-full rounded-2xl border border-white/10 bg-[#20202c] px-4 py-3.5 text-center text-lg font-semibold tracking-[.12em] text-white outline-none focus:border-[#d6ae68]';

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center overflow-y-auto bg-[#08080d]/85 p-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Cep telefonu doğrulama">
      <div className="w-full max-w-md rounded-[2rem] border border-white/10 bg-[#14141d] p-7 text-white shadow-[0_30px_100px_rgba(0,0,0,.55)] sm:p-9">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f7d774]/15 text-[#f7d774]"><ShieldCheck size={28} /></span>
        <h2 className="mt-5 text-2xl font-black tracking-tight">Telefonunu doğrula</h2>
        <p className="mt-2 text-sm leading-6 text-[#aaa9b6]">
          {step === 'phone'
            ? 'Hesabını güvende tutmak için cep telefonuna 6 haneli bir doğrulama kodu göndereceğiz.'
            : <>Kodu <strong className="text-white">{phone ? formatTurkishMobile(phone) : ''}</strong> numarasına gönderdik. 5 dakika geçerlidir.</>}
        </p>

        {step === 'phone' ? (
          <form onSubmit={(event) => void submitPhone(event)} className="mt-6 space-y-4">
            <label className="block text-xs font-semibold text-[#aaa9b6]">
              Cep telefonu
              <div className="relative mt-2">
                <Phone size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#d6ae68]" />
                <input
                  value={phoneInput}
                  onChange={(event) => setPhoneInput(event.target.value)}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="05xx xxx xx xx"
                  className={`${inputClass} pl-12 text-left tracking-normal`}
                />
              </div>
            </label>
            {error && <p className="text-xs text-[#ffb5c5]" role="alert">{error}</p>}
            <button type="submit" disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#f7d774] to-[#d6a73a] py-3.5 text-sm font-bold text-[#13264f] transition disabled:opacity-60">
              {busy ? <LoaderCircle size={17} className="animate-spin" /> : null}Kod gönder
            </button>
          </form>
        ) : (
          <form onSubmit={(event) => void submitCode(event)} className="mt-6 space-y-4">
            <input
              ref={codeRef}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="······"
              aria-label="Doğrulama kodu"
              className={inputClass}
            />
            {error && <p className="text-xs text-[#ffb5c5]" role="alert">{error}</p>}
            <button type="submit" disabled={busy || code.length !== 6} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#f7d774] to-[#d6a73a] py-3.5 text-sm font-bold text-[#13264f] transition disabled:opacity-50">
              {busy ? <LoaderCircle size={17} className="animate-spin" /> : null}Doğrula
            </button>
            <div className="flex items-center justify-between text-xs">
              <button type="button" onClick={() => { setStep('phone'); setError(''); }} className="font-semibold text-[#aaa9b6] underline hover:text-white">Numarayı değiştir</button>
              <button type="button" onClick={() => void resend()} disabled={cooldown > 0 || busy} className="font-semibold text-[#f7d774] disabled:text-[#777687]">
                {cooldown > 0 ? `Tekrar gönder (${cooldown} sn)` : 'Kodu tekrar gönder'}
              </button>
            </div>
          </form>
        )}

        <button type="button" onClick={onSignOut} className="mt-7 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 py-3 text-xs font-semibold text-[#aaa9b6] transition hover:text-white">
          <LogOut size={14} /> Çıkış yap
        </button>
      </div>
    </div>
  );
}
