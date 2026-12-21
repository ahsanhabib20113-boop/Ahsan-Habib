export type MemeRingId = 'viral' | 'funny' | 'laugh';

export interface MemeSound {
  id: string;
  label: string;
  emoji: string;
  ring: MemeRingId;
  file: string;
  accent: string;
}

export const MEME_RINGS: ReadonlyArray<{ id: MemeRingId; title: string; badge: string }> = [
  { id: 'viral', title: 'VIRAL', badge: '🔥' },
  { id: 'funny', title: 'FUNNY', badge: '😏' },
  { id: 'laugh', title: 'LAUGH', badge: '😂' },
];

export const MEME_KEY_PATTERN = /^[a-z0-9_]{2,32}$/;
export const MEME_SEND_COOLDOWN_MS = 1400;

export const MEME_SOUNDS: ReadonlyArray<MemeSound> = [
  // Ring 1 — VIRAL (8 iconic roasting & trolling sounds)
  { id: 'ruko_zara',     label: 'Ruko Zara',     emoji: '⏳', ring: 'viral', file: '/sfx/memes/ruko_zara.mp3',     accent: '#B91C1C' },
  { id: 'gajab_bezzati', label: 'Gajab Bezzati', emoji: '💀', ring: 'viral', file: '/sfx/memes/gajab_bezzati.mp3', accent: '#6D28D9' },
  { id: 'khatam_tata',   label: 'Khatam Tata',   emoji: '👋', ring: 'viral', file: '/sfx/memes/khatam_tata.mp3',   accent: '#9A3412' },
  { id: 'jaldi_bol',     label: 'Jaldi Bol',     emoji: '🏃', ring: 'viral', file: '/sfx/memes/jaldi_bol.mp3',     accent: '#0369A1' },
  { id: 'cheating',      label: 'Cheating!',     emoji: '😤', ring: 'viral', file: '/sfx/memes/cheating.mp3',      accent: '#BE123C' },
  { id: 'na_ho_payega',  label: 'Na Ho Payega',  emoji: '🙅', ring: 'viral', file: '/sfx/memes/na_ho_payega.mp3',  accent: '#4338CA' },
  { id: 'overacting',    label: 'Overacting',    emoji: '🎭', ring: 'viral', file: '/sfx/memes/overacting.mp3',    accent: '#C2410C' },
  { id: 'depression',    label: 'Depression',    emoji: '😔', ring: 'viral', file: '/sfx/memes/depression.mp3',    accent: '#334155' },

  // Ring 2 — FUNNY (8 savage comedy reactions)
  { id: 'badhiya_guru',  label: 'Badhiya Guru',  emoji: '👌', ring: 'funny', file: '/sfx/memes/badhiya_guru.mp3',  accent: '#047857' },
  { id: 'samajh_rahe',   label: 'Samajh Rahe?',  emoji: '😏', ring: 'funny', file: '/sfx/memes/samajh_rahe.mp3',   accent: '#A21CAF' },
  { id: 'aa_gaye_swaad', label: 'Aa Gaye Swaad', emoji: '😋', ring: 'funny', file: '/sfx/memes/aa_gaye_swaad.mp3', accent: '#B45309' },
  { id: 'maza_aayega',   label: 'Maza Aayega',   emoji: '🔥', ring: 'funny', file: '/sfx/memes/maza_aayega.mp3',   accent: '#DC2626' },
  { id: 'tak_se_wapas',  label: 'Tak Se Wapas',  emoji: '⚡', ring: 'funny', file: '/sfx/memes/tak_se_wapas.mp3',  accent: '#0F766E' },
  { id: 'ye_dukh',       label: 'Ye Dukh',       emoji: '😭', ring: 'funny', file: '/sfx/memes/ye_dukh.mp3',       accent: '#1D4ED8' },
  { id: 'itna_sukoon',   label: 'Itna Sukoon',   emoji: '😌', ring: 'funny', file: '/sfx/memes/itna_sukoon.mp3',   accent: '#15803D' },
  { id: 'utha_le_deva',  label: 'Utha Le Deva',  emoji: '🙏', ring: 'funny', file: '/sfx/memes/utha_le_deva.mp3',  accent: '#7C2D12' },

  // Ring 3 — LAUGH & SFX (8 iconic laughs & classic memes)
  { id: 'pagal_hasi',    label: 'Pagal Hasi',    emoji: '🤪', ring: 'laugh', file: '/sfx/memes/pagal_hasi.mp3',    accent: '#CA8A04' },
  { id: 'hasi_attack',   label: 'Hasi Attack',   emoji: '😂', ring: 'laugh', file: '/sfx/memes/hasi_attack.mp3',   accent: '#EA580C' },
  { id: 'wheeze_laugh',  label: 'Wheeze Laugh',  emoji: '🤣', ring: 'laugh', file: '/sfx/memes/wheeze_laugh.mp3',  accent: '#D97706' },
  { id: 'oh_no_laugh',   label: 'Oh No Laugh',   emoji: '😆', ring: 'laugh', file: '/sfx/memes/oh_no_laugh.mp3',   accent: '#65A30D' },
  { id: 'hehe_boi',      label: 'Hehe Boi',      emoji: '😈', ring: 'laugh', file: '/sfx/memes/hehe_boi.mp3',      accent: '#7E22CE' },
  { id: 'nice',          label: 'Nice!',         emoji: '✨', ring: 'laugh', file: '/sfx/memes/nice.mp3',          accent: '#0284C7' },
  { id: 'nani',          label: 'Nani!',         emoji: '❗', ring: 'laugh', file: '/sfx/memes/nani.mp3',          accent: '#991B1B' },
  { id: 'baat_sahi',     label: 'Baat Sahi',     emoji: '💯', ring: 'laugh', file: '/sfx/memes/baat_sahi.mp3',     accent: '#0D9488' },
];

const MEME_MAP = new Map<string, MemeSound>(MEME_SOUNDS.map((m) => [m.id, m]));

export function getMemeById(id: string): MemeSound | undefined {
  return MEME_MAP.get(id);
}

export function getMemesByRing(ring: MemeRingId): MemeSound[] {
  return MEME_SOUNDS.filter((m) => m.ring === ring);
}

const audioCache = new Map<string, HTMLAudioElement>();
let activeAudio: HTMLAudioElement | null = null;
let activeMemeId: string | null = null;

function getOrCreateAudio(meme: MemeSound): HTMLAudioElement {
  const cached = audioCache.get(meme.id);
  if (cached) return cached;
  const el = new Audio(meme.file);
  el.preload = 'none';
  el.volume = 0.92;
  audioCache.set(meme.id, el);
  return el;
}

export function stopMemeSound(): void {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // Ignore audio pause errors in WebView
    }
    activeAudio = null;
    activeMemeId = null;
  }
}

export function playMemeSound(id: string, soundEnabled: boolean): boolean {
  if (!soundEnabled) return false;
  const meme = getMemeById(id);
  if (!meme) return false;
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return false;

  try {
    // Stop any previous clip so rapid taps don't mash into noise
    stopMemeSound();
    const audio = getOrCreateAudio(meme);
    audio.currentTime = 0;
    audio.volume = 0.92;
    activeAudio = audio;
    activeMemeId = meme.id;

    const p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Autoplay may be blocked until first gesture on some browsers
      });
    }
    audio.onended = () => {
      if (activeMemeId === meme.id) {
        activeAudio = null;
        activeMemeId = null;
      }
    };
    return true;
  } catch {
    return false;
  }
}
