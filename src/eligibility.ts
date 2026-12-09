// @ts-nocheck
// Aturan seleksi Neveryon (dipakai /api/members dan /api/join):
//   1. Nickname TikTok mengandung "Neveryon" (termasuk "Neveryone") atau "NV" sebagai kata sendiri.
//   2. Jumlah pengikut masuk rentang Gen (lihat INTRUCTION.md).
// Data diambil langsung dari profil TikTok, bukan dari input pengguna.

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

export function getGeneration(followers: number): string {
  if (!Number.isSafeInteger(followers)) return '';
  if (followers >= 1000) return 'Gen 1';
  if (followers >= 300 && followers <= 500) return 'Gen 2';
  if (followers >= 100 && followers <= 200) return 'Gen 3';
  return '';
}
