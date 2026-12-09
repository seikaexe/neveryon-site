// @ts-nocheck
// Pengambil data TikTok untuk endpoint /api/tiktok-profile dan /api/tiktok-video.
//
//   Profil/video: HTML TikTok langsung. Tidak memakai API key atau layanan pihak ketiga.
//
// Hasil akhirnya diseragamkan supaya bentuknya sama dengan response asli
// yang dibaca oleh join.js.

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const TIKTOK_HOSTS = ['www.tiktok.com', 'tiktok.com', 'm.tiktok.com', 'vt.tiktok.com', 'vm.tiktok.com'];
const WAF_PATTERN = /SlardarWAF|_wafchallengeid|captcha-verify-container|wafchallenge/i;

function tiktokError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

// Mengambil halaman HTML TikTok seperti browser biasa. Redirect diikuti secara manual
// (maks. 4 kali) dan hanya boleh menuju host TikTok, sehingga tetap aman dari SSRF.
// Cookie yang diberikan TikTok di tengah redirect ikut diteruskan.
async function fetchPage(rawUrl, { headers = {}, hops = 4 } = {}) {
  let url = new URL(rawUrl);
  const jar = new Map();
  for (let hop = 0; hop <= hops; hop++) {
    if (url.protocol !== 'https:' || !TIKTOK_HOSTS.includes(url.hostname) || url.username || url.password || url.port) {
      throw new Error('Link TikTok tidak valid.');
    }
    const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    const res = await fetch(url, {
      redirect: 'manual',
      headers: {
        'user-agent': UA,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        'upgrade-insecure-requests': '1',
        'sec-fetch-dest': 'document',
        'sec-fetch-mode': 'navigate',
        'sec-fetch-site': 'none',
        'sec-fetch-user': '?1',
        ...(cookie ? { cookie } : {}),
        ...headers,
      },
      signal: AbortSignal.timeout(Number(process.env.FETCH_TIMEOUT || 8000)),
    });
    for (const line of res.headers.getSetCookie?.() || []) {
      const [pair] = String(line).split(';');
      const eq = pair.indexOf('=');
      if (eq > 0) jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
    const location = res.headers.get('location');
    if ([301, 302, 303, 307, 308].includes(res.status) && location) {
      url = new URL(location, url);
      continue;
    }
    return { status: res.status, text: await res.text(), url };
  }
  throw tiktokError('TIKTOK_UNREADABLE', 'Terlalu banyak pengalihan dari TikTok.');
}

// Satu kali coba ulang untuk gangguan sesaat (timeout, jaringan, 5xx/429).
async function fetchPageRetry(url, opts) {
  let last;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const page = await fetchPage(url, opts);
      if (page.status < 500 && page.status !== 429) return page;
      last = tiktokError('TIKTOK_UNREADABLE', `HTTP ${page.status} dari TikTok.`);
    } catch (error) {
      if (error?.code || /tidak valid/.test(error?.message || '')) throw error;
      last = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw last;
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
    avatarThumb: u.avatarThumb || u.avatar_thumb || u.avatarThumbUrl || u.avatar || '',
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

function scriptJson(html, id) {
  const m = html.match(new RegExp(`<script\\b[^>]*\\sid\\s*=\\s*["']${id}["'][^>]*>([\\s\\S]*?)<\\/script>`));
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
}

function extractHydration(html, key) {
  return scriptJson(html, '__UNIVERSAL_DATA_FOR_REHYDRATION__')?.__DEFAULT_SCOPE__?.[key] || null;
}

// TikTok memberi angka di `stats` (number) dan/atau `statsV2` (string). Pakai yang terbaca.
function mergeStats(...sources) {
  const out = {};
  for (const source of sources) {
    for (const [key, value] of Object.entries(source || {})) if (out[key] === undefined || out[key] === null) out[key] = value;
  }
  return out;
}

function isBlocked(page) {
  return page.status === 403 || page.status === 405 || WAF_PATTERN.test(page.text);
}

async function profileViaScrape(username) {
  const page = await fetchPageRetry(`https://www.tiktok.com/@${encodeURIComponent(username)}`);
  if (isBlocked(page)) {
    throw tiktokError('TIKTOK_BLOCKED', 'TikTok memblokir akses otomatis dari server. Profil dan syarat masuk belum dapat diverifikasi.');
  }
  if (page.status === 404) throw tiktokError('TIKTOK_NOT_FOUND', 'Akun TikTok tidak ditemukan.');

  // Format terbaru: __UNIVERSAL_DATA_FOR_REHYDRATION__ → webapp.user-detail
  const info = extractHydration(page.text, 'webapp.user-detail')?.userInfo;
  if (info?.user) {
    return { success: true, user: pickUser(info.user), stats: pickStats(mergeStats(info.stats, info.statsV2)) };
  }
  // Format lama: SIGI_STATE → UserModule
  const sigi = scriptJson(page.text, 'SIGI_STATE')?.UserModule;
  const legacy = sigi?.users && Object.values(sigi.users).find((u) => String(u?.uniqueId || '').toLowerCase() === username);
  if (legacy) {
    const stats = sigi.stats?.[legacy.uniqueId] || sigi.stats?.[username] || {};
    return { success: true, user: pickUser(legacy), stats: pickStats(stats) };
  }
  throw tiktokError('TIKTOK_UNREADABLE', 'Data profil tidak tersedia dalam HTML TikTok. Coba lagi nanti atau pastikan akun dapat diakses publik.');
}

// Halaman embed TikTok biasanya lolos WAF dan memuat foto, nickname, pengikut, mengikuti,
// dan like (jumlah video/teman ada bila TikTok menyertakannya). Bentuk datanya bisa
// `userInfo.user + userInfo.stats` maupun datar, jadi keduanya dibaca.
async function profileViaEmbed(username) {
  const page = await fetchPageRetry(`https://www.tiktok.com/embed/@${encodeURIComponent(username)}`);
  if (WAF_PATTERN.test(page.text)) {
    throw tiktokError('TIKTOK_BLOCKED', 'TikTok memblokir akses otomatis dari server. Profil dan syarat masuk belum dapat diverifikasi.');
  }
  const state = scriptJson(page.text, '__FRONTITY_CONNECT_STATE__');
  const userInfo = Object.values(state?.source?.data || {}).find((entry) => entry?.userInfo)?.userInfo;
  const user = userInfo?.user && typeof userInfo.user === 'object' ? userInfo.user : userInfo;
  if (!user?.uniqueId || !user.nickname) {
    throw tiktokError('TIKTOK_UNREADABLE', 'Profil TikTok tidak dapat dibaca dari halaman publik TikTok.');
  }
  const stats = mergeStats(userInfo.stats, userInfo.statsV2, userInfo, user);
  return {
    success: true,
    partial: true,
    user: pickUser({ ...user, avatarLarger: user.avatarLarger || user.avatarThumbUrl, avatarMedium: user.avatarMedium || user.avatarThumbUrl }),
    stats: pickStats(stats),
  };
}

// parallel: true → halaman profil dan embed diminta bersamaan (dipakai /api/join supaya
// tidak menunggu dua timeout berurutan). Tanpa itu, embed hanya dicoba setelah profil gagal.
export async function getProfile(rawUsername, { parallel = false } = {}) {
  const username = normalizeUsername(rawUsername);
  if (!/^[a-z0-9._]{1,24}$/.test(username)) throw new Error('Username TikTok tidak valid.');

  const embed = parallel ? profileViaEmbed(username).then((value) => ({ value }), (error) => ({ error })) : null;
  let out, scrapeError;
  try {
    out = await profileViaScrape(username);
    // Halaman penuh tanpa jumlah pengikut tidak berguna → coba embed.
    if (out.stats.followerCount === null) throw tiktokError('TIKTOK_UNREADABLE', 'Jumlah pengikut tidak terbaca.');
  } catch (error) {
    scrapeError = error;
    if (error?.code === 'TIKTOK_NOT_FOUND') throw error;
    const result = embed ? await embed : await profileViaEmbed(username).then((value) => ({ value }), (e) => ({ error: e }));
    if (result.error) {
      // Utamakan pesan "diblokir" bila itu penyebab aslinya, supaya pengguna tahu bukan salah akunnya.
      const blocked = [scrapeError, result.error].find((e) => e?.code === 'TIKTOK_BLOCKED');
      throw blocked || result.error;
    }
    out = result.value;
  }
  if (out.user.uniqueId.toLowerCase() !== username || !out.user.nickname) throw tiktokError('TIKTOK_UNREADABLE', 'Profil TikTok tidak terbaca.');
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
  const page = await fetchPageRetry(/^https:\/\//i.test(input) ? input : `https://${input}`);
  const item = page.status === 200 ? extractItemStruct(page.text) : null;
  if (item?.id) return pickVideo(item);
  throw new Error('Gagal membaca data video TikTok!');
}
