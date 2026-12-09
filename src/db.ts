// @ts-nocheck
// Database privat: GitHub Contents API, token hanya di server.
// Format members.json:
//   { "members": [ { "username": "ryykagenou", "addedAt": "2026-12-07T05:00:00.000Z" } ] }
// Boleh juga array string biasa: { "members": ["ryykagenou", "sora"] }
const REPO = process.env.DB_REPO || 'seikaexe/neveryon-db';
const BRANCH = process.env.DB_BRANCH || 'main';
const FILE = process.env.DB_FILE || 'members.json';
const TOKEN = process.env.GITHUB_TOKEN || process.env.DB_TOKEN || '';
const TIMEOUT = Number(process.env.FETCH_TIMEOUT || 12000);

const API_URL = `https://api.github.com/repos/${REPO}/contents/${FILE}`;

export function cleanUsername(value: unknown): string {
  return String(value ?? '').trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 64);
}

function parseDb(text: string): { members: { username: string; addedAt?: string }[] } {
  const json = JSON.parse(text);
  const list = Array.isArray(json) ? json : json?.members;
  if (!Array.isArray(list)) throw new Error('Format database tidak valid.');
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

async function readFromGitHub(): Promise<{ text: string; sha: string }> {
  if (!TOKEN) throw new Error('Token database belum disetel.');
  const res = await fetch(`${API_URL}?ref=${encodeURIComponent(BRANCH)}`, { headers: ghHeaders(), signal: AbortSignal.timeout(TIMEOUT), redirect: 'error' });
  if (!res.ok) throw new Error('Database tidak dapat dibaca.');
  const data = await res.json();
  if (!data.sha || data.encoding !== 'base64' || typeof data.content !== 'string') throw new Error('Respons database tidak valid.');
  return { text: Buffer.from(data.content, 'base64').toString('utf8'), sha: data.sha };
}

export async function readMembers(): Promise<string[]> {
  return parseDb((await readFromGitHub()).text).members.map(m => m.username);
}

/** Tambahkan username ke members.json. 'added' | 'exists' | 'disabled' | 'error' */
export async function registerMember(rawUsername: string): Promise<'added' | 'exists' | 'disabled' | 'error'> {
  const username = cleanUsername(rawUsername);
  if (!username) return 'error';
  if (!TOKEN) return 'disabled';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const file = await readFromGitHub();
      const db = parseDb(file.text);
      if (db.members.some((m) => m.username === username)) return 'exists';
      db.members.push({ username, addedAt: new Date().toISOString() });
      const body = {
        message: `member: tambah @${username}`,
        content: Buffer.from(JSON.stringify({ members: db.members }, null, 2) + '\n', 'utf8').toString('base64'),
        branch: BRANCH,
        sha: file.sha,
      };
      const res = await fetch(API_URL, {
        method: 'PUT',
        redirect: 'error',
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
