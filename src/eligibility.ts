// @ts-nocheck
// Aturan seleksi Neveryon (dipakai /api/members dan /api/join):
//   1. Nickname TikTok mengandung "Neveryon" (termasuk "Neveryone") atau "NV" sebagai kata sendiri.
//      Huruf bergaya juga dihitung: 𝙉𝙚𝙫𝙚𝙧𝙮𝙤𝙣, 𝙉𝙑, 𝐍𝐕, ＮＶ, ɴᴠ, 🅝🅥, dst.
//   2. Jumlah pengikut masuk rentang Gen (lihat INTRUCTION.md).
// Data diambil langsung dari profil TikTok, bukan dari input pengguna.

// Karakter tak terlihat yang sering disisipkan di nickname (zero-width, variation selector, dll.).
const INVISIBLE = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff]/;

// Huruf mirip yang tidak punya dekomposisi Unicode (NFKD tidak mengubahnya).
const CONFUSABLE: Record<string, string> = {
  // small caps (ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡʏᴢ)
  'ᴀ': 'a', 'ʙ': 'b', 'ᴄ': 'c', 'ᴅ': 'd', 'ᴇ': 'e', 'ꜰ': 'f', 'ɢ': 'g', 'ʜ': 'h', 'ɪ': 'i',
  'ᴊ': 'j', 'ᴋ': 'k', 'ʟ': 'l', 'ᴍ': 'm', 'ɴ': 'n', 'ᴏ': 'o', 'ᴘ': 'p', 'ǫ': 'q', 'ʀ': 'r',
  'ꜱ': 's', 'ᴛ': 't', 'ᴜ': 'u', 'ᴠ': 'v', 'ᴡ': 'w', 'ʏ': 'y', 'ᴢ': 'z',
  'Ν': 'n', 'ν': 'v',        // Yunani
  'Ѵ': 'v', 'ѵ': 'v',        // Cyrillic Izhitsa
};

// Small caps dan huruf kapital bergaya dianggap huruf BESAR.
const CONFUSABLE_UPPER = new Set([...'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡʏᴢ', 'Ν', 'Ѵ']);

function foldChar(ch: string): { s: string; upper: boolean } {
  if (CONFUSABLE[ch]) return { s: CONFUSABLE[ch], upper: CONFUSABLE_UPPER.has(ch) };
  const cp = ch.codePointAt(0) as number;
  // 🅐-🅩 (negative circled) dan 🅰-🆉 (negative squared) tidak punya dekomposisi (selalu kapital).
  if (cp >= 0x1f150 && cp <= 0x1f169) return { s: String.fromCharCode(97 + cp - 0x1f150), upper: true };
  if (cp >= 0x1f170 && cp <= 0x1f189) return { s: String.fromCharCode(97 + cp - 0x1f170), upper: true };
  // NFKD menyamakan 𝙉𝙑, 𝐍𝐕, ＮＶ, ⓝⓥ, ᴺᵛ, dll. ke huruf biasa; aksen/coretan dibuang.
  const n = ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  return { s: n.toLowerCase(), upper: n !== n.toLowerCase() };
}

// Hasil lipatan per karakter, plus penanda apakah karakter aslinya huruf bergaya (bukan ASCII).
function fold(value: unknown): { c: string; styled: boolean; upper: boolean }[] {
  const out: { c: string; styled: boolean; upper: boolean }[] = [];
  for (const ch of String(value || '')) {
    if (INVISIBLE.test(ch)) continue;
    const styled = (ch.codePointAt(0) as number) > 0x7f;
    const f = foldChar(ch);
    for (const c of f.s) out.push({ c, styled, upper: f.upper });
  }
  return out;
}

export function nicknameEligible(nickname: unknown): boolean {
  const chars = fold(nickname);
  if (!chars.length) return false;
  const text = chars.map((x) => x.c).join('');
  // "Neveryon" boleh disisipi spasi/simbol: "N e v e r y o n", "Never.yon".
  if (text.replace(/[^a-z0-9]/g, '').includes('neveryon')) return true;
  // "NV" harus berdiri sendiri (tidak dihitung di dalam kata seperti "Canvas" atau "Envy").
  if (/(?<![a-z])nv(?![a-z])/.test(text)) return true;
  // "NV" huruf kapital boleh menempel di akhir kata: "IkyyNV", "𝙄𝙠𝙮𝙮𝙉𝙑", "SeikaNV".
  // Syarat: tidak didahului huruf kapital lain dan tidak diikuti huruf lain (tolak "CANVAS", "ENVY", "NVidia").
  for (let i = 0; i < chars.length - 1; i++) {
    if (chars[i].c !== 'n' || chars[i + 1].c !== 'v' || !chars[i].upper || !chars[i + 1].upper) continue;
    const prev = chars[i - 1], next = chars[i + 2];
    if (prev && /[a-z]/.test(prev.c) && prev.upper) continue;
    if (next && /[a-z]/.test(next.c)) continue; // harus di akhir kata ("𝙉𝙑𝙓", "NVidia" ditolak)
    return true;
  }
  // NV bergaya (𝙉𝙑, 𝐍𝐕, ...) sengaja ditulis sebagai logo, jadi boleh menempel pada teks biasa:
  // "Seika𝙉𝙑". Syaratnya satu rangkaian huruf bergaya itu persis "NV" ("𝙉𝙑𝙓" tidak lolos).
  let run = '';
  for (const { c, styled } of [...chars, { c: ' ', styled: false, upper: false }]) {
    if (styled && /[a-z]/.test(c)) { run += c; continue; }
    if (run === 'nv') return true;
    run = '';
  }
  return false;
}

export function getGeneration(followers: number): string {
  if (!Number.isSafeInteger(followers)) return '';
  if (followers >= 1000) return 'Gen 1';
  if (followers >= 300 && followers <= 500) return 'Gen 2';
  if (followers >= 100 && followers <= 200) return 'Gen 3';
  return '';
}
