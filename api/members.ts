// @ts-nocheck
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getProfile } from '../src/tiktok.js';
import { readMembers } from '../src/db.js';
import { nicknameEligible, getGeneration } from '../src/eligibility.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') return res.status(405).json({ success: false, error: 'Method tidak diizinkan.' });
  // Daftar member dibaca dari database GitHub (seikaexe/neveryon-db → members.json).
  // shortcut: halaman menampilkan hingga 100 anggota; tambahkan pagination bila daftar melebihi kapasitas ini.
  let usernames;
  try { usernames = (await readMembers()).slice(0, 100); }
  catch { return res.status(503).json({ success: false, error: 'Database tidak tersedia.' }); }
  res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
  if (!usernames.length) return res.status(200).json({ success: true, members: [] });
  const results = await Promise.allSettled(usernames.map(username => getProfile(username)));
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
