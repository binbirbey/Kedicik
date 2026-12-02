import { useState, useRef } from 'react';
import { Camera, Image as ImageIcon, X } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { createStory } from '@/lib/real-estate/stories';

interface StoryCreatorProps {
  onClose: () => void;
  onCreated: () => void;
}

export function StoryCreator({ onClose, onCreated }: StoryCreatorProps) {
  const [imageUrl, setImageUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    setUploading(true);
    setError('');
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Giris gerekli');
      const ext = file.name.split('.').pop()?.toLowerCase() ?? 'jpg';
      const path = `${user.id}/story-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from('listing-photos').upload(path, file, { upsert: false });
      if (upErr) throw upErr;
      const { data: { publicUrl } } = supabase.storage.from('listing-photos').getPublicUrl(path);
      setImageUrl(publicUrl);
    } catch {
      setError('Gorsel yuklenemedi. Tekrar dene.');
    } finally { setUploading(false); }
  }

  async function handleSave() {
    if (!imageUrl) return;
    setSaving(true);
    try {
      await createStory(imageUrl, caption.trim() || undefined);
      onCreated();
      onClose();
    } catch {
      setError('Hikaye paylasilamadi. Tekrar dene.');
    } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-[#08080d]/85 backdrop-blur-md">
      <div className="relative w-full max-w-lg rounded-3xl border border-white/10 bg-[#14141d] p-6">
        <button onClick={onClose} className="absolute right-4 top-4 rounded-full border border-white/15 bg-black/20 p-2 text-[#c2c1cc] transition hover:border-[#f43f68] hover:text-white"><X size={17} /></button>
        <h2 className="mb-1 text-lg font-bold text-white">Hikaye Paylas</h2>
        <p className="mb-5 text-xs text-[#aaa9b6]">Hikayen 24 saat sonra otomatik silinir.</p>

        {imageUrl ? (
          <div className="relative mb-4 overflow-hidden rounded-2xl">
            <img src={imageUrl} alt="Preview" className="max-h-80 w-full object-contain rounded-2xl" />
            <button onClick={() => setImageUrl('')} className="absolute right-3 top-3 rounded-full bg-black/50 p-2 text-white"><X size={16} /></button>
          </div>
        ) : (
          <div
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) void handleFile(f); }}
            className="mb-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-white/15 bg-[#20202c] py-12 transition hover:border-[#f43f68]"
          >
            {uploading ? <p className="text-sm text-[#aaa9b6]">Yukleniyor...</p> : <><ImageIcon size={32} className="mb-3 text-[#f43f68]" /><p className="text-sm text-[#aaa9b6]">Gorsel sec veya surukle</p></>}
          </div>
        )}
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); }} />

        {imageUrl && (
          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Aciklama ekle (istege bagli)"
            rows={2}
            className="mb-4 w-full rounded-2xl border border-white/10 bg-[#20202c] px-4 py-3 text-sm text-white outline-none placeholder:text-[#6f6e7b] focus:border-[#f43f68]"
          />
        )}

        {error && <p className="mb-3 rounded-xl border border-[#f43f68]/30 bg-[#f43f68]/10 px-4 py-2.5 text-xs text-[#ffb5c5]">{error}</p>}

        <button
          onClick={handleSave}
          disabled={!imageUrl || saving || uploading}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#f43f68] py-3.5 text-sm font-bold text-white transition hover:bg-[#d82e57] disabled:opacity-50"
        >
          <Camera size={17} /> {saving ? 'Paylasiliyor...' : 'Hikayeyi Paylas'}
        </button>
      </div>
    </div>
  );
}
