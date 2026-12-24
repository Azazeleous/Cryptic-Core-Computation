import { GoogleAuthProvider, signOut } from 'firebase/auth';
import { auth, signInWithPopupSafe } from './firebase';
import {
  YouTubeTrack,
  YouTubePlaylist,
  YouTubePlayerState,
  GoogleUserProfile,
  YouTubeCategory,
} from '../types';
const synthwaveArt = '/assets/media-synthwave.jpg';
const spaceSolfeggioArt = '/assets/media-space-solfeggio.jpg';
const lofiClassicalArt = '/assets/media-lofi-classical.jpg';

export const FALLBACK_THUMBNAIL_DATA_URI =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" fill="#07090e"/><path d="M16 90 Q80 30 160 90 T304 90" fill="none" stroke="#00f2ff" stroke-width="3"/><circle cx="160" cy="90" r="22" fill="none" stroke="#a855f7" stroke-width="2"/><polygon points="154,80 174,90 154,100" fill="#00f2ff"/></svg>'
  );

export const CATEGORY_LOCAL_ART: Record<string, string> = {
  synthwave: synthwaveArt,
  cyberpunk: synthwaveArt,
  space: spaceSolfeggioArt,
  solfeggio: spaceSolfeggioArt,
  ambient: spaceSolfeggioArt,
  lofi: lofiClassicalArt,
  classical: lofiClassicalArt,
  custom: synthwaveArt,
};

export interface ThumbnailVerificationResult {
  url: string;
  ok: boolean;
  status: number;
  contentType: string;
}

export interface InAppYouTubeChannelInfo {
  id: string;
  title: string;
  customUrl?: string;
  thumbnail?: string;
  subscriberCount?: string;
  videoCount?: string;
}

// Strict in-memory only OAuth token (never written to localStorage/sessionStorage)
let inMemoryYouTubeToken: string | null = null;

export const YOUTUBE_PRESET_TRACKS: YouTubeTrack[] = [
  {
    id: '5qap5aO4i9A',
    title: 'Synthwave Radio: Chill Retro Beats',
    artist: 'Lofi Girl',
    category: 'synthwave',
    duration: '24/7 Live',
    thumbnail: synthwaveArt,
    description: 'Chill synthwave & retro cyberpunk stream for coding and deep space navigation.',
  },
  {
    id: 'DWcJFNfaw9c',
    title: 'Lofi Hip Hop Radio: Beats to Relax/Study',
    artist: 'Lofi Girl',
    category: 'lofi',
    duration: '24/7 Live',
    thumbnail: 'https://img.youtube.com/vi/DWcJFNfaw9c/hqdefault.jpg',
    description: 'Iconic mellow lofi beats with warm vinyl crackle and soothing chords.',
  },
  {
    id: 'MVPTGNGiI-4',
    title: 'Synthwave Nightcall: Night City Ambient',
    artist: 'Cyberwave Records',
    category: 'cyberpunk',
    duration: '1:45:00',
    thumbnail: 'https://img.youtube.com/vi/MVPTGNGiI-4/hqdefault.jpg',
    description: 'Rain drenched neon skyscrapers, holographic billboards, and synthetic analog drones.',
  },
  {
    id: 'sUtS52lqL5w',
    title: 'Deep Cosmos Space Ambient Journey',
    artist: 'NASA JPL Archive',
    category: 'space',
    duration: '1:30:00',
    thumbnail: spaceSolfeggioArt,
    description: '4K orbital perspective with drifting nebulas and deep sub-bass cosmic frequencies.',
  },
  {
    id: 'UDVtMYqUAyw',
    title: 'Interstellar: Main Theme Organ Suite',
    artist: 'Hans Zimmer',
    category: 'classical',
    duration: '4:35',
    thumbnail: 'https://img.youtube.com/vi/UDVtMYqUAyw/hqdefault.jpg',
    description: 'Epic cathedral pipe organ resonance reflecting gravitational time dilation and singularity horizons.',
  },
  {
    id: 'v1K4EAXe2oo',
    title: '432 Hz Miracle Tone Harmonic Drone',
    artist: 'Harmonic Resonator',
    category: 'solfeggio',
    duration: '3:33:33',
    thumbnail: 'https://img.youtube.com/vi/v1K4EAXe2oo/hqdefault.jpg',
    description: 'Verdi tuning fundamental frequency calibrated for tranquility and biological cellular alignment.',
  },
  {
    id: 'bP9gMpl1gyQ',
    title: '963 Hz Pure Crown Solfeggio Frequency',
    artist: 'Neural Synthesis',
    category: 'solfeggio',
    duration: '2:22:22',
    thumbnail: 'https://img.youtube.com/vi/bP9gMpl1gyQ/hqdefault.jpg',
    description: 'High-frequency pure sine matrix resonant with the polymorphic neural core.',
  },
  {
    id: '4xDzrJKXOOY',
    title: 'Night City Underbelly: Industrial Synth',
    artist: 'Cybercore Dynamics',
    category: 'cyberpunk',
    duration: '1:45:00',
    thumbnail: 'https://img.youtube.com/vi/4xDzrJKXOOY/hqdefault.jpg',
    description: 'Heavy basslines, arpeggiated synths, and futuristic industrial percussion.',
  },
  {
    id: 'mIYzp5rcTvU',
    title: 'Classical Focus: Piano & Strings Suite',
    artist: 'Bach & Chopin Enclave',
    category: 'classical',
    duration: '2:15:00',
    thumbnail: lofiClassicalArt,
    description: 'Pristine acoustic piano movements engineered for hyper-focused terminal execution.',
  },
  {
    id: '21qNxnCS8WU',
    title: 'ISS Orbital Station: Deep Cosmic Hum',
    artist: 'AeroAcoustic Lab',
    category: 'ambient',
    duration: '8:00:00',
    thumbnail: 'https://img.youtube.com/vi/21qNxnCS8WU/hqdefault.jpg',
    description: 'Authentic pressurization rumble, ventilation hum, and low frequency telemetry from low Earth orbit.',
  },
];

export const CURATED_DYNAMIC_PLAYLISTS: YouTubePlaylist[] = [
  {
    id: 'pl_synthwave',
    title: '🌌 Synthwave & Retro Cyberpunk Chill Odyssey',
    description: 'Futuristic neon synth streams, deep basslines, and retro-futuristic spatial coding sounds.',
    category: 'synthwave',
    thumbnail: synthwaveArt,
    youtubePlaylistId: 'PLrAl6sUv6n_3xWq3fJ7Dk2H_qN4V8tK_z',
    tracks: [
      YOUTUBE_PRESET_TRACKS[0],
      YOUTUBE_PRESET_TRACKS[2],
      YOUTUBE_PRESET_TRACKS[7],
      {
        id: 'n61ULEU7CO0',
        title: 'Best of Lofi Synthwave Coding Mix',
        artist: 'Lofi Girl Archive',
        category: 'synthwave',
        duration: '1:00:00',
        thumbnail: 'https://img.youtube.com/vi/n61ULEU7CO0/hqdefault.jpg',
      },
    ],
  },
  {
    id: 'pl_lofi',
    title: '🎧 Lofi Girl Chill Hop Beats 24/7',
    description: 'Mellow vinyl crackles, relaxing rhodes keys, and serene lo-fi study hip hop rhythms.',
    category: 'lofi',
    thumbnail: lofiClassicalArt,
    youtubePlaylistId: 'PLofht4PTcKYnaH8w5gkDCtd842ma8562Z',
    tracks: [
      YOUTUBE_PRESET_TRACKS[1],
      {
        id: '7NOSDKb0HlU',
        title: 'Chillhop Yearmix - Best of Lofi Beats',
        artist: 'Chillhop Music',
        category: 'lofi',
        duration: '1:02:15',
        thumbnail: 'https://img.youtube.com/vi/7NOSDKb0HlU/hqdefault.jpg',
      },
      {
        id: 'MCkTebktHVc',
        title: 'Warm Coffee & Rainy Window Lofi',
        artist: 'Mellow Dreamers',
        category: 'lofi',
        duration: '45:00',
        thumbnail: 'https://img.youtube.com/vi/MCkTebktHVc/hqdefault.jpg',
      },
    ],
  },
  {
    id: 'pl_space',
    title: '🛸 Deep Space & Orbital Station Ambient',
    description: 'Astral synthesizers, deep cosmic drones, and low-frequency orbital telemetry.',
    category: 'space',
    thumbnail: spaceSolfeggioArt,
    youtubePlaylistId: 'PLk8e_b7wXU2f9W9RzU1M4k6vG7a2B4n8',
    tracks: [
      YOUTUBE_PRESET_TRACKS[3],
      YOUTUBE_PRESET_TRACKS[9],
      YOUTUBE_PRESET_TRACKS[4],
      {
        id: 'lTRiuFIWV54',
        title: '1 A.M Orbital Study & Deep Horizon Mix',
        artist: 'Orbital Sound Archive',
        category: 'space',
        duration: '1:10:00',
        thumbnail: 'https://img.youtube.com/vi/lTRiuFIWV54/hqdefault.jpg',
      },
    ],
  },
  {
    id: 'pl_solfeggio',
    title: '🧘 432Hz & 963Hz Solfeggio Harmonic Resonance',
    description: 'Cellular alignment frequencies, third-eye activation tones, and pure sine harmonics.',
    category: 'solfeggio',
    thumbnail: 'https://img.youtube.com/vi/bP9gMpl1gyQ/hqdefault.jpg',
    youtubePlaylistId: 'PLvXyT384T3n8N9w0fG4E2b8N9w0fG4E2b',
    tracks: [
      YOUTUBE_PRESET_TRACKS[5],
      YOUTUBE_PRESET_TRACKS[6],
      {
        id: 'kgx4WGK0oNU',
        title: 'Deep Focus Harmonic Resonance Stream',
        artist: 'Harmonic Miracle Matrix',
        category: 'solfeggio',
        duration: '2:00:00',
        thumbnail: 'https://img.youtube.com/vi/kgx4WGK0oNU/hqdefault.jpg',
      },
    ],
  },
  {
    id: 'pl_classical',
    title: '🎻 Classical Masterworks & Piano Focus',
    description: 'Deep focus acoustic compositions by Bach, Chopin, Satie, and Beethoven for mental clarity.',
    category: 'classical',
    thumbnail: 'https://img.youtube.com/vi/4Tr0otuiQuU/hqdefault.jpg',
    youtubePlaylistId: 'PLfOs1ZtjYFMsDqIom_QdF7m7nK4h5nL3k',
    tracks: [
      YOUTUBE_PRESET_TRACKS[8],
      YOUTUBE_PRESET_TRACKS[4],
      {
        id: '4Tr0otuiQuU',
        title: 'Erik Satie - Gymnopedie No.1 & Gnossiennes Suite',
        artist: 'Acoustic Classical',
        category: 'classical',
        duration: '1:12:00',
        thumbnail: 'https://img.youtube.com/vi/4Tr0otuiQuU/hqdefault.jpg',
      },
    ],
  },
];

export const DEFAULT_GOOGLE_USER: GoogleUserProfile = {
  email: '',
  name: 'Local YouTube Player',
  picture: '',
  isAuthenticated: false,
  lastLogin: '',
  accountType: 'guest',
  preferences: {
    defaultVideoMode: 'background',
    defaultOpacity: 0.85,
    defaultBlendWith3D: true,
    autoPlayOnLoad: true,
    harmonicFrequency: '432',
    preferredCategory: 'synthwave',
  },
};

export const DEFAULT_YOUTUBE_STATE: YouTubePlayerState = {
  active: false,
  currentTrack: YOUTUBE_PRESET_TRACKS[0],
  displayMode: 'background',
  isPlaying: false,
  volume: 75,
  isMuted: false,
  backgroundOpacity: 0.85,
  blendWith3D: true,
  showModal: false,
  activePlaylistId: 'pl_synthwave',
  currentTrackIndex: 0,
  shuffle: false,
  repeat: true,
  lastCommand: 'idle',
  userProfile: DEFAULT_GOOGLE_USER,
  customPlaylists: [],
};

class YouTubeService {
  /**
   * Returns in-memory Google YouTube OAuth token (never stored in browser storage).
   */
  public getInMemoryAccessToken(): string | null {
    return inMemoryYouTubeToken;
  }

  /**
   * Full in-environment Google/YouTube OAuth sign-in via Firebase GoogleAuthProvider
   * with youtube.readonly scope. Zero external browser windows opened.
   */
  public async signInWithYouTubeInApp(): Promise<{
    profile: GoogleUserProfile;
    channel: InAppYouTubeChannelInfo | null;
    playlists: YouTubePlaylist[];
  }> {
    const provider = new GoogleAuthProvider();
    provider.addScope('https://www.googleapis.com/auth/youtube.readonly');
    provider.setCustomParameters({ prompt: 'select_account' });

    const result = await signInWithPopupSafe(provider);
    const cred = GoogleAuthProvider.credentialFromResult(result);
    if (!cred?.accessToken) {
      throw new Error('Google sign-in completed but no YouTube OAuth access token was issued.');
    }

    inMemoryYouTubeToken = cred.accessToken;

    let channel: InAppYouTubeChannelInfo | null = null;
    let playlists: YouTubePlaylist[] = [];

    try {
      const chData = await this.fetchChannelInApp();
      channel = chData;
    } catch {
      // User may not have an active YouTube channel created on the Google account
    }

    try {
      playlists = await this.fetchUserPlaylistsInApp();
    } catch {
      playlists = [];
    }

    const basePrefs = this.getStoredProfile().preferences;
    const profile: GoogleUserProfile = {
      email: result.user.email || '',
      name: channel?.title || result.user.displayName || 'YouTube Operator',
      picture: channel?.thumbnail || result.user.photoURL || '',
      isAuthenticated: true,
      lastLogin: new Date().toISOString(),
      accountType: 'sovereign_operator',
      preferences: basePrefs,
    };

    this.saveStoredProfile(profile);
    return { profile, channel, playlists };
  }

  public async signOutYouTubeInApp(): Promise<GoogleUserProfile> {
    inMemoryYouTubeToken = null;
    try {
      await signOut(auth);
    } catch {
      // Ignore Firebase sign-out error in isolated offline tests
    }
    const basePrefs = this.getStoredProfile().preferences;
    return {
      ...DEFAULT_GOOGLE_USER,
      preferences: basePrefs,
    };
  }

  public async fetchChannelInApp(): Promise<InAppYouTubeChannelInfo | null> {
    if (!inMemoryYouTubeToken) return null;
    const res = await fetch('/api/youtube/resolve', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${inMemoryYouTubeToken}`,
      },
      body: JSON.stringify({ mode: 'channel' }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const item = data?.items?.[0];
    if (!item) return null;
    return {
      id: item.id,
      title: item.snippet?.title || 'YouTube Channel',
      customUrl: item.snippet?.customUrl,
      thumbnail: item.snippet?.thumbnails?.default?.url || '',
      subscriberCount: item.statistics?.subscriberCount,
      videoCount: item.statistics?.videoCount,
    };
  }

  public async fetchUserPlaylistsInApp(): Promise<YouTubePlaylist[]> {
    if (!inMemoryYouTubeToken) return [];
    const res = await fetch('/api/youtube/resolve', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${inMemoryYouTubeToken}`,
      },
      body: JSON.stringify({ mode: 'playlists' }),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const items = Array.isArray(data?.items) ? data.items : [];
    return items.map((pl: any) => ({
      id: `yt_pl_${pl.id}`,
      title: pl.snippet?.title || `Playlist ${pl.id}`,
      description: pl.snippet?.description || 'Imported in-app from authenticated YouTube account.',
      category: 'custom' as YouTubeCategory,
      thumbnail: pl.snippet?.thumbnails?.medium?.url || synthwaveArt,
      youtubePlaylistId: pl.id,
      isCustom: true,
      tracks: [
        {
          id: pl.id,
          title: `${pl.snippet?.title || 'YouTube Playlist'} (${pl.contentDetails?.itemCount || 0} videos)`,
          artist: pl.snippet?.channelTitle || 'Your YouTube Channel',
          category: 'custom',
          duration: `${pl.contentDetails?.itemCount || 0} items`,
          thumbnail: pl.snippet?.thumbnails?.medium?.url || synthwaveArt,
        },
      ],
    }));
  }

  public async resolveOEmbed(urlOrId: string): Promise<YouTubeTrack | null> {
    const targetUrl = /^https?:\/\//i.test(urlOrId)
      ? urlOrId
      : `https://www.youtube.com/watch?v=${encodeURIComponent(this.extractVideoId(urlOrId) || urlOrId)}`;
    const extractedId = this.extractVideoId(targetUrl);
    try {
      const res = await fetch('/api/youtube/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl }),
      });
      if (res.ok) {
        const meta = await res.json();
        return {
          id: extractedId || YOUTUBE_PRESET_TRACKS[0].id,
          title: meta.title || `YouTube Stream [${extractedId || 'live'}]`,
          artist: meta.authorName || meta.author_name || 'YouTube Creator',
          category: 'custom',
          duration: 'Stream',
          thumbnail:
            meta.thumbnailUrl ||
            meta.thumbnail_url ||
            (extractedId ? `https://img.youtube.com/vi/${extractedId}/hqdefault.jpg` : synthwaveArt),
          description: 'Resolved cleanly in-environment via YouTube oEmbed.',
        };
      }
    } catch {
      // Fallback to deterministic track builder
    }
    return this.resolveTrack(urlOrId);
  }

  public async verifyThumbnailsBatch(urls: Array<string | undefined | null>): Promise<ThumbnailVerificationResult[]> {
    const cleanUrls = Array.from(new Set(urls.filter((u): u is string => typeof u === 'string' && u.length > 0)));
    if (cleanUrls.length === 0) return [];
    const res = await fetch('/api/media/verify-thumbnails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ urls: cleanUrls }),
    });
    if (!res.ok) {
      throw new Error(`Thumbnail verification request failed (${res.status})`);
    }
    const data = await res.json();
    if (Array.isArray(data?.results)) {
      return data.results;
    }
    if (data?.results && typeof data.results === 'object') {
      return cleanUrls.map((url) => {
        const entry = data.results[url];
        if (!entry) {
          return { url, ok: false, status: 0, contentType: 'unverified' };
        }
        return {
          url,
          ok: Boolean(entry.ok),
          status: Number(entry.status || 0),
          contentType: String(entry.contentType || entry.reason || 'unknown'),
        };
      });
    }
    return [];
  }

  /**
   * Extracts an 11-character YouTube video ID from any standard URL or raw string
   */
  public extractVideoId(input: string): string | null {
    if (!input) return null;
    const clean = input.trim();

    if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) {
      return clean;
    }

    const watchMatch = clean.match(/(?:youtube\.com|music\.youtube\.com)\/watch\?(?:.*&)?v=([a-zA-Z0-9_-]{11})/i);
    if (watchMatch) return watchMatch[1];

    const shortMatch = clean.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/i);
    if (shortMatch) return shortMatch[1];

    const embedMatch = clean.match(/youtube(?:-nocookie)?\.com\/embed\/([a-zA-Z0-9_-]{11})/i);
    if (embedMatch) return embedMatch[1];

    const liveMatch = clean.match(/youtube\.com\/live\/([a-zA-Z0-9_-]{11})/i);
    if (liveMatch) return liveMatch[1];

    return null;
  }

  /**
   * Extracts a YouTube Playlist ID from a URL or raw string
   */
  public extractPlaylistId(input: string): string | null {
    if (!input) return null;
    const clean = input.trim();

    const listMatch = clean.match(/[?&]list=([a-zA-Z0-9_-]+)/i);
    if (listMatch) return listMatch[1];

    if (/^(PL|RD|UU|FL)[a-zA-Z0-9_-]{10,}$/i.test(clean)) {
      return clean;
    }

    return null;
  }

  /**
   * Search through presets or create a custom track if a direct URL/ID was supplied
   */
  public resolveTrack(queryOrUrl: string): YouTubeTrack {
    const extractedId = this.extractVideoId(queryOrUrl);
    if (extractedId) {
      const existing = YOUTUBE_PRESET_TRACKS.find((t) => t.id === extractedId);
      if (existing) return existing;

      return {
        id: extractedId,
        title: `YouTube Stream [${extractedId}]`,
        artist: 'User Selected Stream',
        category: 'custom',
        duration: 'Dynamic',
        thumbnail: `https://img.youtube.com/vi/${extractedId}/hqdefault.jpg`,
        description: 'Custom YouTube stream piped directly into the HyperTerminal visual environment.',
      };
    }

    const q = queryOrUrl.toLowerCase().trim();
    const matched = YOUTUBE_PRESET_TRACKS.find(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description?.toLowerCase().includes(q)
    );

    if (matched) return matched;
    return YOUTUBE_PRESET_TRACKS[0];
  }

  public sendIframeCommand(iframe: HTMLIFrameElement | null, func: string, args: any[] = []): void {
    if (!iframe || !iframe.contentWindow) return;
    try {
      iframe.contentWindow.postMessage(
        JSON.stringify({
          event: 'command',
          func,
          args,
        }),
        'https://www.youtube-nocookie.com'
      );
    } catch {
      // Ignored for cross-origin security
    }
  }

  public buildEmbedUrl(
    target: { videoId?: string; playlistId?: string },
    autoplay = true,
    mute = false
  ): string {
    const params = new URLSearchParams({
      enablejsapi: '1',
      autoplay: autoplay ? '1' : '0',
      mute: mute ? '1' : '0',
      controls: '1',
      rel: '0',
      modestbranding: '1',
      iv_load_policy: '3',
      loop: '1',
      playsinline: '1',
    });

    if (target.playlistId) {
      params.set('listType', 'playlist');
      params.set('list', target.playlistId);
      if (target.videoId && /^[A-Za-z0-9_-]{11}$/.test(target.videoId)) {
        return `https://www.youtube-nocookie.com/embed/${target.videoId}?${params.toString()}`;
      }
      return `https://www.youtube-nocookie.com/embed?${params.toString()}`;
    }

    if (target.videoId) {
      params.set('playlist', target.videoId);
      return `https://www.youtube-nocookie.com/embed/${target.videoId}?${params.toString()}`;
    }

    return `https://www.youtube-nocookie.com/embed/${YOUTUBE_PRESET_TRACKS[0].id}?${params.toString()}`;
  }

  public getStoredProfile(): GoogleUserProfile {
    let saved: any = null;
    try {
      const raw = localStorage.getItem('hyperterminal_google_profile');
      if (raw) saved = JSON.parse(raw);
    } catch {}
    const prefs =
      saved?.preferences && typeof saved.preferences === 'object' ? saved.preferences : {};
    return {
      ...DEFAULT_GOOGLE_USER,
      isAuthenticated: false,
      email: '',
      name: 'Local YouTube Player',
      lastLogin: '',
      accountType: 'guest',
      preferences: { ...DEFAULT_GOOGLE_USER.preferences, ...prefs },
    };
  }

  public saveStoredProfile(profile: GoogleUserProfile): void {
    try {
      localStorage.setItem(
        'hyperterminal_google_profile',
        JSON.stringify({ preferences: profile.preferences })
      );
    } catch {}
  }

  public getStoredCustomPlaylists(): YouTubePlaylist[] {
    try {
      const stored = localStorage.getItem('hyperterminal_custom_playlists');
      if (stored) {
        return JSON.parse(stored);
      }
    } catch {}
    return [];
  }

  public saveStoredCustomPlaylists(playlists: YouTubePlaylist[]): void {
    try {
      localStorage.setItem('hyperterminal_custom_playlists', JSON.stringify(playlists));
    } catch {}
  }
}

export const youtubeService = new YouTubeService();

