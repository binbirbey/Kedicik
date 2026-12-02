import { useEffect, useState, useRef, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { fetchActiveStories, markStoryViewed, type StoryWithUser } from '@/lib/real-estate/stories';
import { supabase } from '@/lib/supabase/client';

interface StoryBarProps {
  onViewStory: (stories: StoryWithUser[], startIndex: number) => void;
  onCreateStory: () => void;
}

export function StoryBar({ onViewStory, onCreateStory }: StoryBarProps) {
  const [groupedStories, setGroupedStories] = useState<Map<string, StoryWithUser[]>>(new Map());
  const currentUserId = useRef<string>('');

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => { currentUserId.current = data.user?.id ?? ''; });
    let mounted = true;
    function load() {
      fetchActiveStories().then((stories) => {
        if (!mounted) return;
        const grouped = new Map<string, StoryWithUser[]>();
        for (const s of stories) {
          const existing = grouped.get(s.user_id) ?? [];
          existing.push(s);
          grouped.set(s.user_id, existing);
        }
        setGroupedStories(grouped);
      }).catch(() => {});
    }
    load();
    const channel = supabase.channel('stories_feed').on('postgres_changes', { event: '*', schema: 'public', table: 'stories' }, () => load()).subscribe();
    return () => { mounted = false; supabase.removeChannel(channel); };
  }, []);

  const entries = Array.from(groupedStories.entries());
  if (entries.length === 0 && !currentUserId.current) return null;

  return (
    <div className="mb-8 overflow-x-auto scrollbar-hide">
      <div className="flex gap-4 px-1 py-2">
        <button onClick={onCreateStory} className="flex min-w-[72px] flex-col items-center gap-2">
          <div className="relative h-16 w-16">
            <div className="flex h-full w-full items-center justify-center rounded-full border-2 border-dashed border-white/20 bg-[#20202c] text-[#f43f68]">
              <Plus size={22} />
            </div>
          </div>
          <span className="text-[11px] font-medium text-[#aaa9b6]">Hikaye</span>
        </button>
        {entries.map(([userId, stories]) => {
          const first = stories[0];
          const allViewed = stories.every((s) => s.viewed);
          return (
            <button key={userId} onClick={() => onViewStory(stories, 0)} className="flex min-w-[72px] flex-col items-center gap-2">
              <div className={`relative h-16 w-16 rounded-full p-[2.5px] ${allViewed ? 'bg-white/15' : 'bg-gradient-to-tr from-[#f43f68] via-[#ffb21a] to-[#f43f68]'}`}>
                {first.avatar_url ? (
                  <img src={first.avatar_url} alt={first.display_name} className="h-full w-full rounded-full object-cover ring-2 ring-[#14141d]" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center rounded-full bg-[#20202c] text-sm font-bold text-white ring-2 ring-[#14141d]">{first.display_name.slice(0, 2).toUpperCase()}</div>
                )}
              </div>
              <span className="max-w-[70px] truncate text-[11px] font-medium text-[#c2ccc3]">{first.display_name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface StoryViewerProps {
  stories: StoryWithUser[];
  startIndex: number;
  onClose: () => void;
}

export function StoryViewer({ stories, startIndex, onClose }: StoryViewerProps) {
  const [index, setIndex] = useState(startIndex);
  const [progress, setProgress] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const story = stories[index];

  const goNext = useCallback(() => {
    if (index < stories.length - 1) { setIndex(index + 1); setProgress(0); }
    else onClose();
  }, [index, stories.length, onClose]);

  const goPrev = useCallback(() => {
    if (index > 0) { setIndex(index - 1); setProgress(0); }
  }, [index]);

  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    setProgress(0);
    void markStoryViewed(story.id).catch(() => {});
    timerRef.current = setInterval(() => {
      setProgress((p) => {
        if (p >= 100) { return 100; }
        return p + 2;
      });
    }, 100);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [story.id]);

  useEffect(() => {
    if (progress >= 100) goNext();
  }, [progress, goNext]);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/95 backdrop-blur-md">
      <button onClick={onClose} className="absolute right-5 top-5 z-30 rounded-full bg-white/10 p-2.5 text-white transition hover:bg-white/20"><X size={20} /></button>
      {index > 0 && <button onClick={goPrev} className="absolute left-4 z-20 rounded-full bg-white/10 p-2.5 text-white transition hover:bg-white/20"><ChevronLeft size={24} /></button>}
      <button onClick={goNext} className="absolute right-4 z-20 rounded-full bg-white/10 p-2.5 text-white transition hover:bg-white/20"><ChevronRight size={24} /></button>

      <div className="relative h-full w-full max-w-md">
        <img src={story.image_url} alt="Story" className="h-full w-full object-contain" />
        <div className="absolute inset-x-0 top-0 z-10 p-4">
          <div className="mb-3 flex gap-1">
            {stories.map((_, i) => (
              <div key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-white/20">
                <div className="h-full rounded-full bg-white transition-all" style={{ width: i < index ? '100%' : i === index ? `${progress}%` : '0%' }} />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {story.avatar_url ? <img src={story.avatar_url} alt={story.display_name} className="h-8 w-8 rounded-full object-cover" /> : <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-xs font-bold text-white">{story.display_name.slice(0, 2).toUpperCase()}</div>}
            <span className="text-sm font-semibold text-white">{story.display_name}</span>
          </div>
        </div>
        {story.caption && (
          <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/70 to-transparent p-6 pt-12">
            <p className="text-sm leading-6 text-white">{story.caption}</p>
          </div>
        )}
      </div>
    </div>
  );
}
