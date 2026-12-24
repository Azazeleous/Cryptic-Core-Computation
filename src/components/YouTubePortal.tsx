import React, { useMemo, useState } from 'react';
import {
  X,
  Tv,
  Lock,
  Search,
  RefreshCw,
  LogIn,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  ListMusic,
  Film,
  ShieldCheck,
  Loader2,
  Play,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { EnvironmentState, YouTubePlaylist, YouTubeTrack } from '../types';
import {
  youtubeService,
  YOUTUBE_PRESET_TRACKS,
  CURATED_DYNAMIC_PLAYLISTS,
  FALLBACK_THUMBNAIL_DATA_URI,
  InAppYouTubeChannelInfo,
  ThumbnailVerificationResult,
} from '../services/youtubeService';
import { TV_GUIDE_CATALOG } from '../services/dynamicListeningService';
import { getTvGuidePosterForTitle } from '../services/tvGuideService';

interface YouTubePortalProps {
  isOpen: boolean;
  onClose: () => void;
  envState?: EnvironmentState;
  setEnvState?: React.Dispatch<React.SetStateAction<EnvironmentState>>;
}

export const YouTubePortal: React.FC<YouTubePortalProps> = ({
  isOpen,
  onClose,
  envState,
  setEnvState,
}) => {
  const [activeTab, setActiveTab] = useState<'player' | 'verifier'>('player');
  const [searchInput, setSearchInput] = useState('');
  const [activeTrack, setActiveTrack] = useState<YouTubeTrack>(
    () => envState?.youtube?.currentTrack || YOUTUBE_PRESET_TRACKS[0]
  );
  const [activePlaylistId, setActivePlaylistId] = useState<string | undefined>(undefined);
  const [iframeKey, setIframeKey] = useState(0);

  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [channelInfo, setChannelInfo] = useState<InAppYouTubeChannelInfo | null>(null);
  const [userPlaylists, setUserPlaylists] = useState<YouTubePlaylist[]>([]);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verificationMap, setVerificationMap] = useState<Record<string, ThumbnailVerificationResult>>({});

  const isAuthenticated = Boolean(envState?.youtube?.userProfile?.isAuthenticated);
  const userProfile = envState?.youtube?.userProfile;

  const embedUrl = useMemo(() => {
    return youtubeService.buildEmbedUrl(
      activePlaylistId
        ? { playlistId: activePlaylistId, videoId: activeTrack.id }
        : { videoId: activeTrack.id },
      true,
      false
    );
  }, [activeTrack.id, activePlaylistId]);

  const handleResolveAndPlay = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) return;

    const plId = youtubeService.extractPlaylistId(q);
    if (plId) {
      setActivePlaylistId(plId);
      setActiveTrack({
        id: YOUTUBE_PRESET_TRACKS[0].id,
        title: `YouTube Playlist [${plId}]`,
        artist: 'In-App Playlist Embed',
        category: 'custom',
        duration: 'Playlist',
        thumbnail: YOUTUBE_PRESET_TRACKS[0].thumbnail,
      });
      setStatusBanner(`Loaded playlist [${plId}] inside the embedded workspace.`);
      return;
    }

    const resolved = await youtubeService.resolveOEmbed(q);
    if (resolved) {
      setActivePlaylistId(undefined);
      setActiveTrack(resolved);
      setStatusBanner(`Loaded "${resolved.title}" (${resolved.artist}) inside workspace.`);
    }
  };

  const handleSignInInApp = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const { profile, channel, playlists } = await youtubeService.signInWithYouTubeInApp();
      setChannelInfo(channel);
      setUserPlaylists(playlists);
      if (setEnvState) {
        setEnvState((prev) => ({
          ...prev,
          youtube: {
            ...prev.youtube,
            userProfile: profile,
            customPlaylists: [
              ...playlists,
              ...(prev.youtube.customPlaylists || []).filter(
                (existing) => !playlists.some((p) => p.id === existing.id)
              ),
            ],
          },
        }));
      }
      setStatusBanner(
        `Signed in in-app as ${profile.name} (${playlists.length} YouTube playlists synced).`
      );
    } catch (err: any) {
      setAuthError(err?.message || 'In-app YouTube sign-in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOutInApp = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const guestProfile = await youtubeService.signOutYouTubeInApp();
      setChannelInfo(null);
      setUserPlaylists([]);
      if (setEnvState) {
        setEnvState((prev) => ({
          ...prev,
          youtube: {
            ...prev.youtube,
            userProfile: guestProfile,
          },
        }));
      }
      setStatusBanner('Signed out cleanly from in-app YouTube session.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePushToBackground = () => {
    if (!setEnvState) return;
    setEnvState((prev) => ({
      ...prev,
      youtube: {
        ...prev.youtube,
        active: true,
        isPlaying: true,
        displayMode: 'background',
        currentTrack: activeTrack,
      },
    }));
    setStatusBanner(`Pushed "${activeTrack.title}" to 100% Background Renderer.`);
  };

  const handleVerifyAllThumbnails = async () => {
    setIsVerifying(true);
    setVerifyError(null);
    try {
      const movieUrls = TV_GUIDE_CATALOG.map((prog) => getTvGuidePosterForTitle(prog.title) || '');
      const trackUrls = YOUTUBE_PRESET_TRACKS.map((t) => t.thumbnail || '');
      const playlistUrls = CURATED_DYNAMIC_PLAYLISTS.map((p) => p.thumbnail || '');
      const allUrls = [...movieUrls, ...trackUrls, ...playlistUrls].filter((u): u is string => Boolean(u));

      const results = await youtubeService.verifyThumbnailsBatch(allUrls);
      const nextMap: Record<string, ThumbnailVerificationResult> = {};
      for (const item of results) {
        nextMap[item.url] = item;
      }
      setVerificationMap(nextMap);
      const okCount = results.filter((r) => r.ok).length;
      setStatusBanner(`Verified ${okCount}/${results.length} media thumbnails across catalog.`);
    } catch (err: any) {
      setVerifyError(err?.message || 'Thumbnail verification failed');
    } finally {
      setIsVerifying(false);
    }
  };

  const renderVerifyBadge = (url?: string) => {
    if (!url) {
      return (
        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[9px] font-bold">
          ▲ NO ARTWORK
        </span>
      );
    }
    const probe = verificationMap[url];
    if (url.startsWith('data:') || url.startsWith('/')) {
      return (
        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[9px] font-bold inline-flex items-center gap-1">
          <CheckCircle2 className="w-2.5 h-2.5" />
          <span>● LOCAL ASSET</span>
        </span>
      );
    }
    if (!probe) {
      return (
        <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-400 text-[9px]">
          UNCHECKED
        </span>
      );
    }
    if (probe.ok) {
      return (
        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[9px] font-bold inline-flex items-center gap-1 tabular-nums">
          <CheckCircle2 className="w-2.5 h-2.5" />
          <span>● {probe.status} OK</span>
        </span>
      );
    }
    return (
      <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[9px] font-bold inline-flex items-center gap-1 tabular-nums">
        <AlertTriangle className="w-2.5 h-2.5" />
        <span>▲ HTTP {probe.status || 'ERR'}</span>
      </span>
    );
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 16 }}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 md:p-8 pointer-events-none font-mono"
        >
          <div className="w-full h-full max-w-6xl bg-[#07090e]/95 border border-cyan-500/40 rounded-3xl shadow-[0_0_60px_rgba(0,242,255,0.2)] flex flex-col overflow-hidden pointer-events-auto backdrop-blur-2xl">
            {/* Header / In-Environment Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 bg-black/70 border-b border-cyan-500/20">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                  <Tv className="w-4 h-4 text-red-400" />
                  <span className="text-xs font-bold text-white tracking-widest uppercase">
                    YouTube In-Environment Workspace
                  </span>
                </div>

                <div className="hidden lg:flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900/80 border border-slate-800">
                  <Lock className="w-3 h-3 text-emerald-400" />
                  <span className="text-[10px] text-slate-300 truncate max-w-[300px]">
                    youtube-nocookie.com · In-App OAuth Session (Zero External Tabs)
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isAuthenticated ? (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleSignOutInApp}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 border border-emerald-500/40 text-emerald-300 hover:border-rose-500/50 hover:text-rose-300 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out ({userProfile?.name || userProfile?.email || 'Operator'})</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleSignInInApp}
                    className="px-3 py-1.5 rounded-xl bg-red-600/25 border border-red-500/50 text-red-200 hover:bg-red-600/40 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition"
                  >
                    {authBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogIn className="w-3.5 h-3.5" />}
                    <span>Sign In to YouTube (In-App)</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setIframeKey((k) => k + 1)}
                  className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-cyan-300 hover:border-cyan-500/40 transition cursor-pointer"
                  title="Reload Embed Stream"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close YouTube Workspace"
                  className="p-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500 hover:text-white transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Sub-Navigation & Search Bar */}
            <div className="px-6 py-2.5 bg-slate-950/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('player')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition ${
                    activeTab === 'player'
                      ? 'bg-cyan-500/20 border border-cyan-400/50 text-cyan-300'
                      : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>EMBEDDED STREAM & PLAYLISTS</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('verifier')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition ${
                    activeTab === 'verifier'
                      ? 'bg-cyan-500/20 border border-cyan-400/50 text-cyan-300'
                      : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>CONTENT & THUMBNAIL VERIFIER</span>
                </button>
              </div>

              <form onSubmit={handleResolveAndPlay} className="flex items-center gap-2 flex-1 max-w-xl">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-cyan-400" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Enter YouTube URL, video ID, playlist ID, or keyword..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-black/70 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-[11px] cursor-pointer transition"
                >
                  LOAD
                </button>
                {setEnvState && (
                  <button
                    type="button"
                    onClick={handlePushToBackground}
                    className="px-3 py-1.5 rounded-lg bg-purple-500/25 border border-purple-400/50 text-purple-200 hover:bg-purple-500/40 font-bold text-[11px] flex items-center gap-1 cursor-pointer transition shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>BG RENDERER</span>
                  </button>
                )}
              </form>
            </div>

            {/* Inline Status & Error Banners */}
            {(statusBanner || authError || verifyError) && (
              <div className="px-6 py-2 bg-black/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                {statusBanner && <span className="text-emerald-300">{statusBanner}</span>}
                {(authError || verifyError) && (
                  <span className="text-rose-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>{authError || verifyError}</span>
                  </span>
                )}
              </div>
            )}

            {/* Main Content */}
            {activeTab === 'player' ? (
              <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 overflow-hidden">
                <div className="lg:col-span-2 relative bg-black flex flex-col">
                  <iframe
                    key={`${iframeKey}-${embedUrl}`}
                    src={embedUrl}
                    title={activeTrack.title}
                    className="w-full flex-1 border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                  <div className="px-4 py-2.5 bg-slate-950/90 border-t border-slate-800 flex items-center justify-between text-[11px]">
                    <div className="truncate pr-3">
                      <span className="font-bold text-white">{activeTrack.title}</span>
                      <span className="text-slate-400 ml-2">· {activeTrack.artist}</span>
                    </div>
                    <span className="text-[10px] text-cyan-300 font-bold shrink-0">
                      EMBEDDED NOCOOOKIE STREAM
                    </span>
                  </div>
                </div>

                {/* Right Sidebar: Channel Sync & Preset Streams */}
                <div className="border-l border-slate-800 bg-slate-950/70 p-4 overflow-y-auto space-y-4">
                  {/* Channel Card */}
                  <div className="p-3 rounded-xl bg-black/60 border border-slate-800 space-y-2">
                    <div className="flex items-center gap-2.5">
                      <img
                        src={channelInfo?.thumbnail || userProfile?.picture || FALLBACK_THUMBNAIL_DATA_URI}
                        alt={channelInfo?.title || userProfile?.name || 'YouTube'}
                        onError={(e) => {
                          e.currentTarget.src = FALLBACK_THUMBNAIL_DATA_URI;
                        }}
                        className="w-9 h-9 rounded-lg object-cover border border-slate-700"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white truncate">
                          {channelInfo?.title || userProfile?.name || 'Guest Workspace Session'}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">
                          {isAuthenticated
                            ? channelInfo?.customUrl || userProfile?.email || 'Authenticated In-App'
                            : 'Sign in above for personal playlists'}
                        </p>
                      </div>
                    </div>
                    {channelInfo && (
                      <div className="grid grid-cols-2 gap-2 text-[10px] pt-1 border-t border-slate-800 tabular-nums">
                        <div className="text-slate-400">
                          Subs: <span className="text-cyan-300 font-bold">{channelInfo.subscriberCount || 'N/A'}</span>
                        </div>
                        <div className="text-slate-400">
                          Videos: <span className="text-cyan-300 font-bold">{channelInfo.videoCount || 'N/A'}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Account Playlists */}
                  {userPlaylists.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-bold uppercase text-emerald-300 flex items-center gap-1.5">
                        <ListMusic className="w-3.5 h-3.5" />
                        <span>Your Account Playlists ({userPlaylists.length})</span>
                      </p>
                      <div className="space-y-1.5">
                        {userPlaylists.map((pl) => (
                          <button
                            key={pl.id}
                            type="button"
                            onClick={() => {
                              setActivePlaylistId(pl.youtubePlaylistId);
                              setActiveTrack(pl.tracks[0] || YOUTUBE_PRESET_TRACKS[0]);
                            }}
                            className="w-full text-left p-2 rounded-lg bg-slate-900/90 border border-slate-800 hover:border-cyan-400/50 flex items-center gap-2 cursor-pointer transition"
                          >
                            <img
                              src={pl.thumbnail}
                              alt={pl.title}
                              onError={(e) => {
                                e.currentTarget.src = FALLBACK_THUMBNAIL_DATA_URI;
                              }}
                              className="w-12 h-8 rounded object-cover shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-bold text-white truncate">{pl.title}</p>
                              <p className="text-[9px] text-slate-400 truncate">{pl.tracks[0]?.duration}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Preset Streams */}
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-bold uppercase text-cyan-300">Verified Streams</p>
                    <div className="space-y-1.5">
                      {YOUTUBE_PRESET_TRACKS.map((track) => (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => {
                            setActivePlaylistId(undefined);
                            setActiveTrack(track);
                          }}
                          className={`w-full text-left p-2 rounded-lg border flex items-center gap-2.5 cursor-pointer transition ${
                            activeTrack.id === track.id && !activePlaylistId
                              ? 'bg-cyan-500/15 border-cyan-400 text-white'
                              : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 text-slate-300'
                          }`}
                        >
                          <img
                            src={track.thumbnail}
                            alt={track.title}
                            onError={(e) => {
                              e.currentTarget.src = FALLBACK_THUMBNAIL_DATA_URI;
                            }}
                            className="w-14 h-9 rounded object-cover shrink-0 border border-slate-800"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-bold truncate">{track.title}</p>
                            <p className="text-[9px] text-slate-400 truncate">
                              {track.artist} · {track.duration}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900/80 border border-cyan-500/30">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Film className="w-4 h-4 text-cyan-400" />
                      <span>Catalog Content & Live Thumbnail Inspector</span>
                    </h3>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Inspect every movie poster in the TV Guide catalog and every YouTube audio/video stream thumbnail, then probe live reachability via the server verifier.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleVerifyAllThumbnails}
                    disabled={isVerifying}
                    className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-2 cursor-pointer transition"
                  >
                    {isVerifying ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    <span>{isVerifying ? 'VERIFYING...' : 'VERIFY ALL THUMBNAILS'}</span>
                  </button>
                </div>

                {/* Movies & TV Series Section */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-purple-300">
                    Movies & Shows in TV Guide Catalog ({TV_GUIDE_CATALOG.length})
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {TV_GUIDE_CATALOG.map((prog) => {
                      const posterUrl = getTvGuidePosterForTitle(prog.title) || FALLBACK_THUMBNAIL_DATA_URI;
                      return (
                        <div
                          key={prog.title}
                          className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 flex gap-3"
                        >
                          <img
                            src={posterUrl}
                            alt={prog.title}
                            onError={(e) => {
                              e.currentTarget.src = FALLBACK_THUMBNAIL_DATA_URI;
                            }}
                            className="w-16 h-24 rounded-lg object-cover border border-slate-700 shrink-0 bg-black"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-start justify-between gap-1">
                              <p className="text-xs font-bold text-white leading-tight">{prog.title}</p>
                            </div>
                            <p className="text-[10px] text-cyan-300">
                              CH {prog.channelNumber} · {prog.directorOrCreator} ({prog.year})
                            </p>
                            <p className="text-[10px] text-slate-400 line-clamp-2">{prog.synopsis}</p>
                            <div className="pt-1">{renderVerifyBadge(posterUrl)}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* YouTube Streams Section */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                    YouTube Stream Thumbnails ({YOUTUBE_PRESET_TRACKS.length})
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {YOUTUBE_PRESET_TRACKS.map((track) => (
                      <div
                        key={track.id}
                        className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center gap-3"
                      >
                        <img
                          src={track.thumbnail}
                          alt={track.title}
                          onError={(e) => {
                            e.currentTarget.src = FALLBACK_THUMBNAIL_DATA_URI;
                          }}
                          className="w-24 h-14 rounded-lg object-cover border border-slate-700 shrink-0 bg-black"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-xs font-bold text-white truncate">{track.title}</p>
                          <p className="text-[10px] text-slate-400 truncate">
                            {track.artist} · ID: {track.id} · {track.category.toUpperCase()}
                          </p>
                          <div>{renderVerifyBadge(track.thumbnail)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Footer */}
            <div className="px-6 py-2 bg-black/60 border-t border-cyan-500/10 flex items-center justify-between text-[10px] text-slate-500">
              <div className="flex items-center gap-4">
                <span>IN-ENVIRONMENT SESSION · NO POPOUT BROWSER WINDOWS</span>
                <span>STATUS: {isAuthenticated ? 'AUTHENTICATED' : 'READY'}</span>
              </div>
              <span className="text-cyan-400/70">HOST: youtube-nocookie.com</span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
