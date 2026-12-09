// @ts-nocheck
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getProfile } from '../src/tiktok.js';
import { readMembers } from '../src/db.js';
import { nicknameEligible, getGeneration } from '../src/eligibility.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') return res.status(405).json({ success: false, error: 'Method tidak diizinkan.' });
  // Daftar member dibaca dari database GitHub (seikaexe/neveryon-db → members.json).
  // Front-end membagi daftar jadi halaman (12/halaman). Batas ini menjaga fungsi serverless tetap di bawah maxDuration.
  const MAX_MEMBERS = 240;
  const CONCURRENCY = 12;
  let usernames;
  try { usernames = (await readMembers()).slice(0, MAX_MEMBERS); }
  catch { return res.status(503).json({ success: false, error: 'Database tidak tersedia.' }); }
  res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
  if (!usernames.length) return res.status(200).json({ success: true, members: [] });
  // Ambil profil TikTok bertahap (CONCURRENCY sekaligus) supaya tidak menembak ratusan request bersamaan.
  const results = new Array(usernames.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, usernames.length) }, async () => {
    while (cursor < usernames.length) {
      const i = cursor++;
      try { results[i] = { status: 'fulfilled', value: await getProfile(usernames[i]) }; }
      catch (reason) { results[i] = { status: 'rejected', reason }; }
    }
  }));
  const members = results.flatMap((result, index) => {
    if (result.status !== 'fulfilled') return [];
    const profile = result.value;
    const nickname = String(profile?.user?.nickname || '').trim();
    const stats = profile?.stats || {};
    const followers = stats.followerCount;
    if (!nicknameEligible(nickname) || !getGeneration(followers)) return [];
    return [{
      username: String(profile.user.uniqueId || usernames[index]),
      nickname,
      avatar: String(profile.user.avatarLarger || profile.user.avatarMedium || ''),
      followers,
      likes: Number(stats.heartCount || stats.heart || 0),
      videos: stats.videoCount,
      generation: getGeneration(followers) || 'Belum masuk rentang gen'
    }];
  });
  return res.status(200).json({ success: true, members });
}
