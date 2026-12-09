// @ts-nocheck
// Pengambil data TikTok untuk endpoint /api/tiktok-profile dan /api/tiktok-video.
//
// Strategi berlapis (provider chain):
//   1. TikWM     — API publik, tanpa key.
//   2. Scrape    — ambil HTML TikTok + baca __UNIVERSAL_DATA_FOR_REHYDRATION__.
//   3. oEmbed    — fallback data minimal (judul, penulis, thumbnail).
//   4. RapidAPI  — opsional, hanya kalau RAPIDAPI_KEY diisi.
//
// Hasil akhirnya diseragamkan supaya bentuknya sama dengan response asli
// yang dibaca oleh join.js.

const config = { rapidApiKey: process.env.RAPIDAPI_KEY || '', rapidApiHost: process.env.RAPIDAPI_HOST || 'tiktok-scraper7.p.rapidapi.com', fetchTimeout: Number(process.env.FETCH_TIMEOUT || 12000) };

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function request(url, opts = {}) {
  const res = await fetch(url, {
    redirect: 'follow',
    ...opts,
    headers: {
      'user-agent': UA,
      'accept-language': 'id-ID,id;q=0.9,en;q=0.8',
      accept: '*/*',
      ...(opts.headers || {}),
    },
    signal: AbortSignal.timeout(config.fetchTimeout),
  });
  return res;
}

async function getJson(url, opts) {
  const res = await request(url, opts);
  if (!res.ok) throw new Error(`HTTP ${res.status} dari ${new URL(url).host}`);
  return res.json();
}

async function getText(url, opts) {
  const res = await request(url, opts);
  if (!res.ok) throw new Error(`HTTP ${res.status} dari ${new URL(url).host}`);
  return res.text();
}

export function normalizeUsername(input) {
  let s = String(input || '').trim();
  if (!s) return '';
  s = s.replace(/^@+/, '');
  const m = s.match(/tiktok\.com\/@([^/?#]+)/i);
  if (m) s = m[1];
  return s.split(/[/?#]/)[0].toLowerCase();
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

// "18.9M" -> 18900000, "1.2K" -> 1200, "520" -> 520
function parseCount(v) {
  const s = String(v || '').trim().replace(/,/g, '');
  const m = s.match(/^([\d.]+)\s*([KMB]?)$/i);
  if (!m) return 0;
  const mult = { '': 1, K: 1e3, M: 1e6, B: 1e9 }[m[2].toUpperCase()];
  return Math.round(parseFloat(m[1]) * mult);
}

function pickUser(u = {}) {
  return {
    id: String(u.id || u.uid || ''),
    uniqueId: u.uniqueId || u.unique_id || '',
    shortId: u.shortId || '',
    nickname: u.nickname || u.nick_name || '',
    avatarLarger: u.avatarLarger || u.avatar_larger || u.avatar || '',
    avatarMedium: u.avatarMedium || u.avatar_medium || u.avatar || '',
    avatarThumb: u.avatarThumb || u.avatar_thumb || u.avatar || '',
    signature: u.signature || u.signature || '',
    createTime: num(u.createTime || u.create_time),
    verified: Boolean(u.verified),
    secUid: u.secUid || u.sec_uid || '',
    privateAccount: Boolean(u.privateAccount || u.private_account),
  };
}

function pickStats(s = {}) {
  return {
    followerCount: num(s.followerCount ?? s.follower_count),
    followingCount: num(s.followingCount ?? s.following_count),
    heart: num(s.heart ?? s.heartCount ?? s.heart_count),
    heartCount: num(s.heartCount ?? s.heart ?? s.heart_count),
    videoCount: num(s.videoCount ?? s.video_count),
    diggCount: num(s.diggCount ?? s.digg_count),
    friendCount: num(s.friendCount ?? s.friend_count),
  };
}

// ---------- Profil ----------

async function profileViaTikwm(username) {
  const json = await getJson(
    `https://www.tikwm.com/api/user/info?unique_id=${encodeURIComponent(username)}`,
  );
  if (!json || json.code !== 0 || !json.data) throw new Error(json?.msg || 'Akun TikTok tidak ditemukan!');
  const { user = {}, stats = {} } = json.data;
  const u = pickUser({ ...user, createTime: user.createTime });
  if (!u.uniqueId) u.uniqueId = username;
  return { success: true, user: u, stats: pickStats(stats) };
}

function extractHydration(html, key) {
  const m = html.match(
    /<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/,
  );
  if (!m) return null;
  try {
    const json = JSON.parse(m[1]);
    return json?.__DEFAULT_SCOPE__?.[key] || null;
  } catch {
    return null;
  }
}

async function profileViaScrape(username) {
  const html = await getText(`https://www.tiktok.com/@${encodeURIComponent(username)}`);
  const detail = extractHydration(html, 'webapp.user-detail');
  const info = detail?.userInfo;
  if (!info?.user) throw new Error('Gagal membaca data akun TikTok!');
  const u = pickUser({ ...info.user, createTime: info.user.createTime });
  if (!u.uniqueId) u.uniqueId = username;
  return { success: true, user: u, stats: pickStats(info.stats) };
}

async function profileViaOembed(username) {
  const json = await getJson(
    `https://www.tiktok.com/oembed?url=${encodeURIComponent(`https://www.tiktok.com/@${username}`)}`,
  );
  const authorUrl = json.author_url || '';
  const uid = (authorUrl.match(/@([^/?#]+)/) || [])[1] || username;
  const user = pickUser({ uniqueId: uid, nickname: json.author_name });
  return { success: true, partial: true, user, stats: pickStats({}) };
}

// r.jina.ai membaca halaman lewat server mereka, jadi tidak kena blokir IP datacenter.
async function profileViaJina(username) {
  const text = await getText(`https://r.jina.ai/https://www.tiktok.com/@${encodeURIComponent(username)}`);
  const followers = parseCount((text.match(/\*\*([\d.,KMB]+)\*\*\s*Followers/i) || [])[1]);
  const likes = parseCount((text.match(/\*\*([\d.,KMB]+)\*\*\s*Likes/i) || [])[1]);
  const following = parseCount((text.match(/\*\*([\d.,KMB]+)\*\*\s*Following/i) || [])[1]);
  const headings = [...text.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1].trim());
  const avatar = (text.match(/!\[[^\]]*\]\((https:\/\/[^)]+)\)/) || [])[1] || '';
  const nickname = headings[0] || '';
  const signature = headings[1] || '';
  if (!nickname && !followers) throw new Error('Profil tidak terbaca');
  const user = pickUser({ uniqueId: username, nickname, avatar, signature, avatarLarger: avatar, avatarMedium: avatar });
  return {
    success: true,
    user,
    stats: pickStats({ followerCount: followers, followingCount: following, heart: likes, heartCount: likes }),
  };
}

async function profileViaRapidApi(username) {
  const json = await getJson(
    `https://${config.rapidApiHost}/user/info?unique_id=${encodeURIComponent(username)}`,
    {
      headers: {
        'x-rapidapi-key': config.rapidApiKey,
        'x-rapidapi-host': config.rapidApiHost,
      },
    },
  );
  const data = json?.data;
  if (!data?.user) throw new Error(json?.msg || 'Akun TikTok tidak ditemukan!');
  return {
    success: true,
    user: pickUser({ ...data.user, uniqueId: data.user.uniqueId || data.user.unique_id }),
    stats: pickStats(data.stats),
  };
}

export async function getProfile(rawUsername) {
  const username = normalizeUsername(rawUsername);
  if (!username) throw new Error('Username TikTok wajib diisi!');

  const providers = [
    ['tikwm', () => profileViaTikwm(username)],
    ['scrape', () => profileViaScrape(username)],
    ['jina', () => profileViaJina(username)],
    ['oembed', () => profileViaOembed(username)],
  ];
  if (config.rapidApiKey) providers.unshift(['rapidapi', () => profileViaRapidApi(username)]);

  const errors = [];
  for (const [name, fn] of providers) {
    try {
      const out = await fn();
      if (out?.success && out.user?.uniqueId) return out;
    } catch (err) {
      errors.push(`${name}: ${err.message}`);
    }
  }
  throw new Error('Gagal menghubungi Server API TikTok.');
}

// ---------- Video ----------

export async function expandUrl(url) {
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  if (/vt\.tiktok\.com|vm\.tiktok\.com/i.test(url)) {
    const res = await request(url, { method: 'GET' });
    return res.url || url;
  }
  return url;
}

function pickVideo(d = {}) {
  const author = d.author || {};
  const stats = d.stats || {
    playCount: d.play_count,
    diggCount: d.digg_count,
    commentCount: d.comment_count,
    shareCount: d.share_count,
    downloadCount: d.download_count,
  };
  return {
    success: true,
    id: String(d.id || ''),
    desc: d.desc || d.title || '',
    title: d.title || d.desc || '',
    cover: d.cover || d.origin_cover || d.originCover || '',
    duration: num(d.duration),
    createTime: num(d.createTime ?? d.create_time),
    author: {
      id: String(author.id || ''),
      uniqueId: author.uniqueId || author.unique_id || '',
      nickname: author.nickname || '',
      avatar: author.avatar || author.avatar_thumb || '',
    },
    stats: {
      playCount: num(stats.playCount ?? stats.play_count),
      diggCount: num(stats.diggCount ?? stats.digg_count),
      commentCount: num(stats.commentCount ?? stats.comment_count),
      shareCount: num(stats.shareCount ?? stats.share_count),
      downloadCount: num(stats.downloadCount ?? stats.download_count),
    },
  };
}

async function videoViaTikwm(url) {
  const json = await getJson(`https://www.tikwm.com/api/?url=${encodeURIComponent(url)}`);
  if (!json || json.code !== 0 || !json.data) throw new Error(json?.msg || 'Url parsing is failed! Please check url.');
  return pickVideo(json.data);
}

function extractItemStruct(html) {
  const detail = extractHydration(html, 'webapp.video-detail');
  return detail?.itemInfo?.itemStruct || null;
}

async function videoViaScrape(url) {
  const html = await getText(url);
  const item = extractItemStruct(html);
  if (!item) throw new Error('Gagal membaca data video TikTok!');
  return pickVideo(item);
}

async function videoViaRapidApi(url) {
  const json = await getJson(
    `https://${config.rapidApiHost}/?url=${encodeURIComponent(url)}`,
    {
      headers: {
        'x-rapidapi-key': config.rapidApiKey,
        'x-rapidapi-host': config.rapidApiHost,
      },
    },
  );
  if (!json?.data) throw new Error(json?.msg || 'Url parsing is failed! Please check url.');
  return pickVideo(json.data);
}

export async function getVideo(rawUrl) {
  let url = String(rawUrl || '').trim();
  if (!url) throw new Error('Url parsing is failed! Please check url.');
  try {
    url = await expandUrl(url);
  } catch {
    /* pakai url apa adanya */
  }

  const providers = [
    ['tikwm', () => videoViaTikwm(url)],
    ['scrape', () => videoViaScrape(url)],
  ];
  if (config.rapidApiKey) providers.unshift(['rapidapi', () => videoViaRapidApi(url)]);

  const errors = [];
  for (const [name, fn] of providers) {
    try {
      const out = await fn();
      if (out?.success) return out;
    } catch (err) {
      errors.push(`${name}: ${err.message}`);
    }
  }
  throw new Error('Gagal memproses data link video!');
}
