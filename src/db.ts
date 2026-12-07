// @ts-nocheck
// "Database" Neveryon = file members.json di repo GitHub publik seikaexe/neveryon-db.
//
//  - Baca  : tanpa token (raw.githubusercontent.com). Kalau GITHUB_TOKEN ada, dibaca lewat
//            GitHub API supaya selalu terbaru (raw punya cache ±5 menit).
//  - Tulis : butuh GITHUB_TOKEN (fine-grained PAT, izin Contents: Read and write, hanya repo neveryon-db).
//            Tanpa token, pendaftaran otomatis dilewati dan halaman tetap berjalan.
//
// Format members.json:
//   { "members": [ { "username": "ryykagenou", "addedAt": "2026-12-07T05:00:00.000Z" } ] }
// Boleh juga array string biasa: { "members": ["ryykagenou", "sora"] }
import { VERIFIED_MEMBER_USERNAMES } from './members';

const REPO = process.env.DB_REPO || 'seikaexe/neveryon-db';
const BRANCH = process.env.DB_BRANCH || 'main';
const FILE = process.env.DB_FILE || 'members.json';
const TOKEN = process.env.GITHUB_TOKEN || process.env.DB_TOKEN || '';
const TIMEOUT = Number(process.env.FETCH_TIMEOUT || 12000);

const API_URL = `https://api.github.com/repos/${REPO}/contents/${FILE}`;
const RAW_URL = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/${FILE}`;

export function cleanUsername(value: unknown): string {
  return String(value ?? '').trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 64);
}

function parseDb(text: string): { members: { username: string; addedAt?: string }[] } {
  let json: any = {};
  try { json = JSON.parse(text); } catch { json = {}; }
  const list = Array.isArray(json) ? json : Array.isArray(json?.members) ? json.members : [];
  const seen = new Set<string>();
  const members = [];
  for (const item of list) {
    const username = cleanUsername(typeof item === 'string' ? item : item?.username);
    if (!username || seen.has(username)) continue;
    seen.add(username);
    members.push({ username, addedAt: typeof item === 'object' ? item?.addedAt : undefined });
  }
  return { members };
}

function ghHeaders(extra = {}) {
  return {
    accept: 'application/vnd.github+json',
    'user-agent': 'neveryon-site',
    'x-github-api-version': '2022-11-28',
    ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}),
    ...extra,
  };
}

async function readFromGitHub(): Promise<{ text: string; sha?: string } | null> {
  if (TOKEN) {
    const res = await fetch(`${API_URL}?ref=${encodeURIComponent(BRANCH)}`, { headers: ghHeaders(), signal: AbortSignal.timeout(TIMEOUT) });
    if (res.status === 404) return { text: '{"members":[]}' };
    if (!res.ok) return null;
    const data: any = await res.json();
    return { text: Buffer.from(String(data.content || ''), 'base64').toString('utf8'), sha: data.sha };
  }
  const res = await fetch(RAW_URL, { signal: AbortSignal.timeout(TIMEOUT) });
  if (res.status === 404) return { text: '{"members":[]}' };
  if (!res.ok) return null;
  return { text: await res.text() };
}

/** Daftar username member (huruf kecil, tanpa duplikat). Jatuh ke src/members.ts bila GitHub tak terjangkau. */
export async function readMembers(): Promise<string[]> {
  let names: string[] = [];
  try {
    const file = await readFromGitHub();
    if (file) names = parseDb(file.text).members.map((m) => m.username);
  } catch { /* pakai cadangan */ }
  const fallback = VERIFIED_MEMBER_USERNAMES.map(cleanUsername).filter(Boolean);
  return [...new Set([...names, ...fallback])];
}

export const canWrite = (): boolean => Boolean(TOKEN);

/** Tambahkan username ke members.json. 'added' | 'exists' | 'disabled' | 'error' */
export async function registerMember(rawUsername: string): Promise<'added' | 'exists' | 'disabled' | 'error'> {
  const username = cleanUsername(rawUsername);
  if (!username) return 'error';
  if (!TOKEN) return 'disabled';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const file = await readFromGitHub();
      if (!file) return 'error';
      const db = parseDb(file.text);
      if (db.members.some((m) => m.username === username)) return 'exists';
      db.members.push({ username, addedAt: new Date().toISOString() });
      const body = {
        message: `member: tambah @${username}`,
        content: Buffer.from(JSON.stringify({ members: db.members }, null, 2) + '\n', 'utf8').toString('base64'),
        branch: BRANCH,
        ...(file.sha ? { sha: file.sha } : {}),
      };
      const res = await fetch(API_URL, {
        method: 'PUT',
        headers: ghHeaders({ 'content-type': 'application/json' }),
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT),
      });
      if (res.ok) return 'added';
      if (res.status !== 409 && res.status !== 422) return 'error'; // 409/422 = file berubah, ulangi sekali
    } catch { return 'error'; }
  }
  return 'error';
}
