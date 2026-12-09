// @ts-nocheck
// Aturan seleksi Neveryon (dipakai /api/members dan /api/join):
//   1. Nickname TikTok mengandung "Neveryon" (termasuk "Neveryone") atau "NV" sebagai kata sendiri.
//   2. Sudah memposting minimal MIN_VIDEOS video.
// Data diambil langsung dari profil TikTok, bukan dari input pengguna.

export const MIN_VIDEOS = 10;

function fold(value: unknown): string {
  // Huruf besar/kecil, aksen, dan variasi Unicode (𝐍𝐕, ＮＶ, dll.) disamakan.
  return String(value || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function nicknameEligible(nickname: unknown): boolean {
  const text = fold(nickname);
  if (!text) return false;
  // "Neveryon" boleh disisipi spasi/simbol: "N e v e r y o n", "Never.yon".
  if (text.replace(/[^a-z0-9]/g, '').includes('neveryon')) return true;
  // "NV" harus berdiri sendiri (tidak dihitung di dalam kata seperti "Canvas" atau "Envy").
  return /(?<![a-z])nv(?![a-z])/.test(text);
}

export type Eligibility = { ok: boolean; reason?: 'nickname' | 'videos' | 'unreadable'; videos: number };

/** Pengecekan nyata terhadap profil TikTok hasil getProfile(). */
export function checkEligibility(profile: any): Eligibility {
  const nickname = String(profile?.user?.nickname || '').trim();
  // HTML profil bisa tidak memuat statistik yang diperlukan untuk seleksi.
  if (!nickname || profile?.partial) return { ok: false, reason: 'unreadable', videos: 0 };
  const videos = Number(profile?.stats?.videoCount || 0);
  if (!nicknameEligible(nickname)) return { ok: false, reason: 'nickname', videos };
  if (!(videos >= MIN_VIDEOS)) return { ok: false, reason: 'videos', videos };
  return { ok: true, videos };
}

export function getGeneration(followers: number): string {
  if (!Number.isSafeInteger(followers)) return '';
  if (followers >= 1000) return 'Gen 1';
  if (followers >= 300 && followers <= 500) return 'Gen 2';
  if (followers >= 100 && followers <= 200) return 'Gen 3';
  return '';
}
