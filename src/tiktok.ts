// @ts-nocheck
// Pengambil data TikTok untuk endpoint /api/tiktok-profile dan /api/tiktok-video.
//
//   Profil/video: HTML TikTok langsung. Tidak memakai API key atau layanan pihak ketiga.
//
// Hasil akhirnya diseragamkan supaya bentuknya sama dengan response asli
// yang dibaca oleh join.js.

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function request(url, opts = {}) {
  const res = await fetch(url, {
    redirect: 'error',
    ...opts,
    headers: {
      'user-agent': UA,
      'accept-language': 'id-ID,id;q=0.9,en;q=0.8',
      accept: '*/*',
      ...(opts.headers || {}),
    },
    signal: AbortSignal.timeout(Number(process.env.FETCH_TIMEOUT || 12000)),
  });
  return res;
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

function count(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/.test(value))) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

function pickStats(s = {}) {
  return {
    followerCount: count(s.followerCount ?? s.follower_count),
    followingCount: count(s.followingCount ?? s.following_count),
    heart: count(s.heart ?? s.heartCount ?? s.heart_count),
    heartCount: count(s.heartCount ?? s.heart ?? s.heart_count),
    videoCount: count(s.videoCount ?? s.video_count),
    diggCount: count(s.diggCount ?? s.digg_count),
    friendCount: count(s.friendCount ?? s.friend_count),
  };
}

// ---------- Profil ----------

function extractHydration(html, key) {
  const m = html.match(
    /<script\b[^>]*\sid\s*=\s*["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>([\s\S]*?)<\/script>/,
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
  if (/SlardarWAF|_wafchallengeid|captcha-verify-container/i.test(html)) {
    const error = new Error('TikTok memblokir akses otomatis dari server. Profil dan syarat masuk belum dapat diverifikasi.');
    error.code = 'TIKTOK_BLOCKED';
    throw error;
  }
  const detail = extractHydration(html, 'webapp.user-detail');
  const info = detail?.userInfo;
  if (!info?.user) {
    const error = new Error('Data profil tidak tersedia dalam HTML TikTok. Coba lagi nanti atau pastikan akun dapat diakses publik.');
    error.code = 'TIKTOK_UNREADABLE';
    throw error;
  }
  const u = pickUser({ ...info.user, createTime: info.user.createTime });
  return { success: true, user: u, stats: pickStats(info.stats) };
}

// Halaman embed TikTok tidak memakai WAF, tetapi hanya memuat foto, nickname, pengikut,
// mengikuti, dan like. Jumlah video/teman tidak tersedia di sana.
async function profileViaEmbed(username) {
  const html = await getText(`https://www.tiktok.com/embed/@${encodeURIComponent(username)}`);
  const script = html.match(/<script\b[^>]*\sid\s*=\s*["']__FRONTITY_CONNECT_STATE__["'][^>]*>([\s\S]*?)<\/script>/);
  let state = null;
  try { state = script ? JSON.parse(script[1]) : null; } catch { /* HTML berubah */ }
  const userInfo = Object.values(state?.source?.data || {}).find((page) => page?.userInfo)?.userInfo;
  if (!userInfo?.uniqueId || !userInfo.nickname) {
    const error = new Error('Profil TikTok tidak dapat dibaca dari halaman publik TikTok.');
    error.code = 'TIKTOK_UNREADABLE';
    throw error;
  }
  return {
    success: true,
    partial: true,
    user: pickUser({ ...userInfo, avatarLarger: userInfo.avatarThumbUrl, avatarMedium: userInfo.avatarThumbUrl }),
    stats: pickStats(userInfo),
  };
}

export async function getProfile(rawUsername) {
  const username = normalizeUsername(rawUsername);
  if (!/^[a-z0-9._]{1,24}$/.test(username)) throw new Error('Username TikTok tidak valid.');

  // shortcut: membaca HTML publik TikTok; sesuaikan parser jika format halaman berubah.
  let out;
  try {
    out = await profileViaScrape(username);
  } catch {
    out = await profileViaEmbed(username);
  }
  if (out.user.uniqueId.toLowerCase() !== username || !out.user.nickname) throw new Error('Profil TikTok tidak terbaca.');
  return { ...out, partial: out.partial || out.stats.followerCount === null };
}

// ---------- Video ----------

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

function extractItemStruct(html) {
  const detail = extractHydration(html, 'webapp.video-detail');
  return detail?.itemInfo?.itemStruct || null;
}

export async function getVideo(rawUrl) {
  const input = String(rawUrl || '').trim();
  const target = new URL(/^https:\/\//i.test(input) ? input : `https://${input}`);
  const hosts = ['www.tiktok.com', 'tiktok.com', 'm.tiktok.com', 'vt.tiktok.com', 'vm.tiktok.com'];
  let url = target;
  for (let hop = 0; hop < 4; hop++) {
    if (url.protocol !== 'https:' || !hosts.includes(url.hostname) || url.username || url.password || url.port) throw new Error('Link TikTok tidak valid.');
    const res = await request(url, { redirect: 'manual' });
    if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.get('location')) {
      url = new URL(res.headers.get('location'), url);
      continue;
    }
    if (!res.ok) break;
    const item = extractItemStruct(await res.text());
    if (item?.id) return pickVideo(item);
    break;
  }
  throw new Error('Gagal membaca data video TikTok!');
}
