// @ts-nocheck
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getProfile } from '../src/tiktok';
import { readMembers } from '../src/db';

function normalizeNickname(value: string): string {
  return String(value || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
}
function isVerifiedNickname(value: string): boolean {
  const nickname = normalizeNickname(value);
  return nickname.includes('neveryone') || nickname.includes('nv');
}
function getGeneration(followers: number): string {
  if (followers >= 1000) return 'Gen 1';
  if (followers >= 300 && followers <= 500) return 'Gen 2';
  if (followers >= 100 && followers < 300) return 'Gen 3';
  return 'Belum masuk rentang gen';
}
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') return res.status(405).json({ success: false, error: 'Method tidak diizinkan.' });
  // Daftar member dibaca dari database GitHub (seikaexe/neveryon-db → members.json).
  const usernames = (await readMembers()).slice(0, 100);
  res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=600');
  if (!usernames.length) return res.status(200).json({ success: true, members: [] });
  const results = await Promise.allSettled(usernames.map(username => getProfile(username)));
  const members = results.flatMap((result, index) => {
    if (result.status !== 'fulfilled') return [];
    const profile = result.value;
    const nickname = String(profile?.user?.nickname || '').trim();
    if (!isVerifiedNickname(nickname)) return [];
    const stats = profile?.stats || {};
    const followers = Number(stats.followerCount || 0);
    return [{
      username: String(profile.user.uniqueId || usernames[index]),
      nickname,
      avatar: String(profile.user.avatarLarger || profile.user.avatarMedium || ''),
      followers,
      likes: Number(stats.heartCount || stats.heart || 0),
      videos: Number(stats.videoCount || 0),
      generation: getGeneration(followers)
    }];
  });
  return res.status(200).json({ success: true, members });
}
