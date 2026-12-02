import { supabase } from '@/lib/supabase/client';

/** Bu tarihten sonra açılan hesaplar için cep telefonu doğrulaması zorunludur. */
export const PHONE_VERIFICATION_START = new Date('2026-11-29T00:00:00Z');
export const PENDING_PHONE_KEY = 'emlaktakazan-pending-phone';

/** 0532..., 532..., +90532... -> +90532XXXXXXX; geçersizse null (yalnızca Türkiye cep numaraları). */
export function normalizeTurkishMobile(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('90') && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
  return /^5\d{9}$/.test(digits) ? `+90${digits}` : null;
}

export function formatTurkishMobile(e164: string): string {
  const d = e164.replace(/^\+90/, '');
  return `0${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 8)} ${d.slice(8, 10)}`;
}

type CallResult<T> = { ok: true; data: T } | { ok: false; error: string };

async function callPhoneVerify<T>(body: Record<string, unknown>): Promise<CallResult<T>> {
  const { data, error } = await supabase.functions.invoke('phone-verify', { body });
  if (!error) return { ok: true, data: data as T };
  let message = 'İşlem tamamlanamadı. Lütfen tekrar deneyin.';
  try {
    const response = (error as unknown as { context?: Response }).context;
    if (response) {
      const payload = (await response.json()) as { error?: string };
      if (typeof payload.error === 'string') message = payload.error;
    }
  } catch {
    /* gövde okunamadı: genel mesaj kalır */
  }
  return { ok: false, error: message };
}

export function requestPhoneCode(phone: string) {
  return callPhoneVerify<{ sent?: boolean; verified?: boolean; resendInSeconds?: number }>({ action: 'send', phone });
}

export function confirmPhoneCode(phone: string, code: string) {
  return callPhoneVerify<{ verified?: boolean }>({ action: 'confirm', phone, code });
}

/** Kullanıcının doğrulanmış numarası; yoksa null. Tablo okunamazsa hata fırlatır. */
export async function fetchVerifiedPhone(userId: string): Promise<string | null> {
  const { data, error } = await supabase.from('user_phones').select('phone').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return (data as { phone: string } | null)?.phone ?? null;
}
