import { useEffect, useState } from 'react';
import { ArrowLeft, BadgeCheck, Building2, Calendar, Clock, Mail, MapPin, MessageCircle, Phone, Play, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { fetchProfile, fetchUserListings, fetchUserActiveStories, type SocialProfile } from '@/lib/real-estate/social';
import { fetchFollowStatus, sendFollowRequest, cancelFollowRequest, unfollowUser, fetchFollowerCount, fetchFollowingCount, fetchFollowers, fetchFollowing } from '@/lib/real-estate/follows';
import { getOrCreateConversation } from '@/lib/real-estate/dms';
import { formatPrice } from '@/lib/real-estate/format-price';
import { supabase } from '@/lib/supabase/client';
import { ProfileBuyRequests } from '@/components/real-estate/profile-buy-requests';
import { fetchLastSeen, fetchMemberContact, formatLastSeen, isOnline, type MemberContact } from '@/lib/real-estate/member-map';
import type { StoryWithUser } from '@/lib/real-estate/stories';

interface UserProfilePageProps {
  userId: string;
  currentUserId: string;
  onClose: () => void;
  onOpenDM: (conversationId: string, otherUserName: string) => void;
}

interface StoryRow {
  id: string;
  user_id: string;
  image_url: string;
  caption: string | null;
  created_at: string;
  expires_at: string;
}

interface FollowRow {
  follower_id?: string;
  followed_id?: string;
  created_at: string;
}

function formatDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function UserProfilePage({ userId, currentUserId, onClose, onOpenDM }: UserProfilePageProps) {
  const [profile, setProfile] = useState<SocialProfile | null>(null);
  const [listings, setListings] = useState<Array<{ id: string; title: string; city: string; district: string; price: number; area: number; image_urls: string[]; property_type: string; rooms: string; status: string; approval_status: string; created_at: string }>>([]);
  const [stories, setStories] = useState<StoryRow[]>([]);
  const [followStatus, setFollowStatus] = useState<string | null>(null);
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [followers, setFollowers] = useState<Array<{ id: string; name: string; avatar: string | null }>>([]);
  const [following, setFollowing] = useState<Array<{ id: string; name: string; avatar: string | null }>>([]);
  const [showFollowers, setShowFollowers] = useState(false);
  const [showFollowing, setShowFollowing] = useState(false);
  const [storyViewer, setStoryViewer] = useState<StoryRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [contact, setContact] = useState<MemberContact | null>(null);
  const [lastSeen, setLastSeen] = useState<string | null>(null);
  const isSelf = userId === currentUserId;

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    Promise.all([
      fetchProfile(userId),
      fetchFollowStatus(userId),
      fetchFollowerCount(userId),
      fetchFollowingCount(userId),
      fetchUserListings(userId),
      fetchUserActiveStories(userId),
    ]).then(async ([p, fs, fc, fic, ls, st]) => {
      if (!mounted) return;
      setProfile(p);
      setFollowStatus(fs.status);
      setFollowerCount(fc);
      setFollowingCount(fic);
      setListings(ls);
      setStories(st as StoryRow[]);

      const [followerRows, followingRows] = await Promise.all([fetchFollowers(userId), fetchFollowing(userId)]);
      if (!mounted) return;
      const followerIds = (followerRows as FollowRow[]).map((r) => r.follower_id!).filter(Boolean);
      const followingIds = (followingRows as FollowRow[]).map((r) => r.followed_id!).filter(Boolean);
      const allIds = Array.from(new Set([...followerIds, ...followingIds]));
      if (allIds.length) {
        const { data: profileRows } = await supabase.from('profiles').select('id, display_name, avatar_url').in('id', allIds);
        const map = new Map<string, { name: string; avatar: string | null }>();
        for (const row of (profileRows ?? []) as Array<{ id: string; display_name: string; avatar_url: string | null }>) {
          map.set(row.id, { name: row.display_name, avatar: row.avatar_url });
        }
        setFollowers(followerIds.map((id) => map.get(id)).filter(Boolean) as Array<{ id: string; name: string; avatar: string | null }>);
        setFollowing(followingIds.map((id) => map.get(id)).filter(Boolean) as Array<{ id: string; name: string; avatar: string | null }>);
      }
    }).catch(() => {}).finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [userId]);

  useEffect(() => {
    let mounted = true;
    setContact(null);
    setLastSeen(null);
    fetchMemberContact(userId).then((value) => { if (mounted) setContact(value); }).catch(() => {});
    fetchLastSeen(userId).then((value) => { if (mounted) setLastSeen(value); }).catch(() => {});
    return () => { mounted = false; };
  }, [userId]);

  async function handleFollow() {
    setBusy(true);
    try {
      if (followStatus === 'pending') {
        await cancelFollowRequest(userId);
        setFollowStatus(null);
      } else if (followStatus === 'accepted') {
        await unfollowUser(userId);
        setFollowStatus(null);
        setFollowerCount((c) => Math.max(0, c - 1));
      } else {
        await sendFollowRequest(userId);
        setFollowStatus('pending');
      }
    } catch { } finally { setBusy(false); }
  }

  async function handleDM() {
    setBusy(true);
    try {
      const convId = await getOrCreateConversation(userId);
      onOpenDM(convId, profile?.display_name ?? 'Kullanıcı');
    } catch { } finally { setBusy(false); }
  }

  if (loading) {
    return <div className="flex min-h-[60vh] items-center justify-center text-[#aaa9b6]">Yükleniyor...</div>;
  }

  if (!profile) {
    return <div className="flex min-h-[60vh] items-center justify-center text-[#aaa9b6]">Kullanıcı bulunamadı.</div>;
  }

  const initials = profile.display_name.slice(0, 2).toUpperCase();
  const isAgent = profile.role === 'agent';
  const activeListings = listings.filter((l) => l.approval_status === 'approved' && l.status === 'active');
  const expertiseRegions = [
    { city: profile.expertise_city_1, district: profile.expertise_district_1, neighborhood: profile.expertise_neighborhood_1 },
    { city: profile.expertise_city_2, district: profile.expertise_district_2, neighborhood: profile.expertise_neighborhood_2 },
    { city: profile.expertise_city_3, district: profile.expertise_district_3, neighborhood: profile.expertise_neighborhood_3 },
  ].filter((r) => r.city || r.district || r.neighborhood);

  return (
    <div className="mx-auto max-w-[920px] px-1 pt-6 pb-20">
      <button onClick={onClose} className="mb-6 flex items-center gap-2 text-sm text-[#aaa9b6] transition hover:text-white">
        <ArrowLeft size={18} /> Geri
      </button>

      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
        <div className="relative">
          {profile.avatar_url ? (
            <img src={profile.avatar_url} alt={profile.display_name} className="h-28 w-28 rounded-full object-cover ring-4 ring-[#f43f68]/20 sm:h-36 sm:w-36" />
          ) : (
            <div className="flex h-28 w-28 items-center justify-center rounded-full bg-[#20202c] text-3xl font-bold text-[#f43f68] ring-4 ring-[#f43f68]/20 sm:h-36 sm:w-36">{initials}</div>
          )}
        </div>

        <div className="flex-1 text-center sm:text-left">
          <h1 className="flex items-center justify-center gap-2 text-2xl font-bold text-white sm:justify-start sm:text-3xl">
            {profile.display_name}
            {isAgent && <BadgeCheck size={20} className="text-[#ffb21a]" />}
          </h1>
          {isAgent && (profile.office_brand || profile.office_sub_name) && (
            <p className="mt-1 flex items-center justify-center gap-1.5 text-sm text-[#ffb21a] sm:justify-start">
              <Building2 size={15} /> {profile.office_brand} {profile.office_sub_name ? `· ${profile.office_sub_name}` : ''}
            </p>
          )}
          {profile.city && (
            <p className="mt-1 flex items-center justify-center gap-1.5 text-sm text-[#aaa9b6] sm:justify-start">
              <MapPin size={14} /> {profile.city}
            </p>
          )}

          <div className="mt-5 flex items-center justify-center gap-8 sm:justify-start">
            <button onClick={() => setShowFollowers(true)} className="text-center transition hover:opacity-80"><strong className="block text-xl font-bold text-white">{followerCount}</strong><span className="text-xs text-[#aaa9b6]">Takipçi</span></button>
            <button onClick={() => setShowFollowing(true)} className="text-center transition hover:opacity-80"><strong className="block text-xl font-bold text-white">{followingCount}</strong><span className="text-xs text-[#aaa9b6]">Takip</span></button>
            <div className="text-center"><strong className="block text-xl font-bold text-white">{activeListings.length}</strong><span className="text-xs text-[#aaa9b6]">İlan</span></div>
          </div>

          {!isSelf && (
            <div className="mt-5 flex items-center justify-center gap-3 sm:justify-start">
              <button
                onClick={handleFollow}
                disabled={busy}
                className={`flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
                  followStatus === 'accepted'
                    ? 'border border-white/15 bg-transparent text-white hover:border-[#f43f68]'
                    : followStatus === 'pending'
                    ? 'border border-white/15 bg-transparent text-[#aaa9b6]'
                    : 'bg-[#f43f68] text-white hover:bg-[#d82e57]'
                }`}
              >
                {followStatus === 'accepted' ? <><UserMinus size={15} /> Takibi Bırak</>
                  : followStatus === 'pending' ? 'Takip İsteği Gönderildi'
                  : <><UserPlus size={15} /> Takip Et</>}
              </button>
              <button
                onClick={handleDM}
                disabled={busy}
                className="flex items-center gap-2 rounded-full border border-white/15 bg-transparent px-6 py-2.5 text-sm font-semibold text-white transition hover:border-[#f43f68] disabled:opacity-50"
              >
                <MessageCircle size={15} /> Mesaj
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="mt-6 grid gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm sm:grid-cols-2">
        <p className="flex items-start gap-2.5 text-[#c2ccc3]"><MapPin size={16} className="mt-0.5 shrink-0 text-[#ffb21a]" /><span><span className="block text-[11px] font-semibold uppercase tracking-wider text-[#777687]">Kayıt yeri</span>{[contact?.neighborhood, contact?.district, profile.city].filter(Boolean).join(' / ') || 'Belirtilmemiş'}</span></p>
        <p className="flex items-start gap-2.5 text-[#c2ccc3]"><Clock size={16} className="mt-0.5 shrink-0 text-[#ffb21a]" /><span><span className="block text-[11px] font-semibold uppercase tracking-wider text-[#777687]">Son giriş</span><span className={isOnline(lastSeen) ? 'font-semibold text-[#4ade80]' : ''}>{formatLastSeen(lastSeen)}</span></span></p>
        {(profile.office_brand || profile.office_name) && <p className="flex items-start gap-2.5 text-[#c2ccc3]"><Building2 size={16} className="mt-0.5 shrink-0 text-[#ffb21a]" /><span><span className="block text-[11px] font-semibold uppercase tracking-wider text-[#777687]">Şirket / ofis</span>{[profile.office_brand || profile.office_name, profile.office_sub_name].filter(Boolean).join(' · ')}</span></p>}
        {contact?.phone && <p className="flex items-start gap-2.5 text-[#c2ccc3]"><Phone size={16} className="mt-0.5 shrink-0 text-[#ffb21a]" /><span><span className="block text-[11px] font-semibold uppercase tracking-wider text-[#777687]">Telefon{contact.phoneVerified ? ' · SMS ile doğrulandı' : ''}</span><a href={`tel:${contact.phone}`} className="underline decoration-white/20 hover:text-white">{contact.phone}</a></span></p>}
        {contact?.email && <p className="flex items-start gap-2.5 break-all text-[#c2ccc3]"><Mail size={16} className="mt-0.5 shrink-0 text-[#ffb21a]" /><span><span className="block text-[11px] font-semibold uppercase tracking-wider text-[#777687]">E-posta</span><a href={`mailto:${contact.email}`} className="underline decoration-white/20 hover:text-white">{contact.email}</a></span></p>}
      </div>

      {profile.bio && (
        <p className="mt-6 max-w-2xl text-sm leading-6 text-[#c2ccc3]">{profile.bio}</p>
      )}

      {!isAgent && profile.bio && (
        <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="text-sm leading-6 text-[#c2ccc3]">{profile.bio}</p>
        </div>
      )}

      {isAgent && (
        <div className="mt-6 rounded-2xl border border-[#ffb21a]/20 bg-[#ffb21a]/5 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-[#ffb21a]"><Building2 size={16} /> Emlak Ofisi</p>
          <p className="mt-2 text-sm text-[#c2ccc3]">
            {profile.office_brand || profile.office_name || 'Ofis'} {profile.office_sub_name ? `· ${profile.office_sub_name}` : ''}
          </p>
          {profile.agent_cv && (
            <p className="mt-3 text-sm leading-6 text-[#c2ccc3]">{profile.agent_cv}</p>
          )}
          {expertiseRegions.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#ffb21a]">Uzmanlık Bölgeleri</p>
              <div className="flex flex-wrap gap-2">
                {expertiseRegions.map((region, idx) => (
                  <span key={idx} className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs text-white">
                    <MapPin size={12} className="text-[#ffb21a]" />
                    {[region.city, region.district, region.neighborhood].filter(Boolean).join(' / ')}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {stories.length > 0 && (
        <div className="mt-8">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-white">
            <Play size={18} className="text-[#f43f68]" /> Hikayeleri
          </h2>
          <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
            {stories.map((story) => (
              <button
                key={story.id}
                onClick={() => setStoryViewer(stories)}
                className="group relative h-44 w-28 shrink-0 overflow-hidden rounded-2xl border-2 border-[#f43f68]/40 transition hover:border-[#f43f68]"
              >
                <img src={story.image_url} alt={story.caption ?? 'Hikaye'} className="h-full w-full object-cover transition group-hover:scale-105" />
                {story.caption && <span className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-2 text-[10px] text-white">{story.caption}</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-10">
        <h2 className="mb-5 flex items-center gap-2 text-lg font-bold text-white">
          <Users size={18} className="text-[#f43f68]" /> İlanları
        </h2>
        {activeListings.length === 0 ? (
          <p className="text-sm text-[#89938c]">Henüz yayımlanmış ilan bulunmuyor.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {activeListings.map((l) => (
              <div key={l.id} className="overflow-hidden rounded-2xl border border-white/10 bg-[#171720]">
                <div className="aspect-[1.3] overflow-hidden">
                  {l.image_urls?.[0] ? (
                    <img src={l.image_urls[0]} alt={l.title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-[#20202c] text-[#555]">Görsel yok</div>
                  )}
                </div>
                <div className="p-3">
                  <p className="truncate text-sm font-semibold text-white">{l.title}</p>
                  <p className="mt-1 text-xs text-[#aaa9b6]">{l.city} / {l.district}</p>
                  <p className="mt-2 text-sm font-bold text-[#f43f68]">{formatPrice(l.price)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <ProfileBuyRequests userId={userId} />

      {showFollowers && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setShowFollowers(false)}>
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#14141d] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Takipçiler ({followers.length})</h3>
              <button onClick={() => setShowFollowers(false)} className="text-[#aaa9b6] hover:text-white"><X size={18} /></button>
            </div>
            <div className="max-h-80 space-y-3 overflow-y-auto">
              {followers.length === 0 ? <p className="text-sm text-[#89938c]">Henüz takipçi yok.</p> : followers.map((f) => (
                <div key={f.id} className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-[#20202c]">
                    {f.avatar ? <img src={f.avatar} alt="" className="h-full w-full object-cover" /> : <span className="text-xs font-bold text-[#ffb21a]">{f.name.slice(0, 2).toUpperCase()}</span>}
                  </div>
                  <span className="text-sm text-white">{f.name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {showFollowing && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setShowFollowing(false)}>
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#14141d] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Takip Edilenler ({following.length})</h3>
              <button onClick={() => setShowFollowing(false)} className="text-[#aaa9b6] hover:text-white"><X size={18} /></button>
            </div>
            <div className="max-h-80 space-y-3 overflow-y-auto">
              {following.length === 0 ? <p className="text-sm text-[#89938c]">Henüz kimseyi takip etmiyor.</p> : following.map((f) => (
                <div key={f.id} className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-[#20202c]">
                    {f.avatar ? <img src={f.avatar} alt="" className="h-full w-full object-cover" /> : <span className="text-xs font-bold text-[#ffb21a]">{f.name.slice(0, 2).toUpperCase()}</span>}
                  </div>
                  <span className="text-sm text-white">{f.name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {storyViewer && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90" onClick={() => setStoryViewer(null)}>
          <button className="absolute right-5 top-5 text-white/70 hover:text-white" onClick={() => setStoryViewer(null)}><X size={24} /></button>
          <img src={storyViewer[0].image_url} alt={storyViewer[0].caption ?? 'Hikaye'} className="max-h-[85vh] max-w-full object-contain" />
        </div>
      )}
    </div>
  );
}
