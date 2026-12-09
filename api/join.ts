// @ts-nocheck
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getProfile, normalizeUsername } from '../src/tiktok';
import { registerMember } from '../src/db';
import { checkEligibility, getGeneration, MIN_VIDEOS } from '../src/eligibility';
export default async function handler(req: VercelRequest,res: VercelResponse) {
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST') return res.status(405).json({success:false,error:'Method tidak diizinkan.'});
 if(req.headers['sec-fetch-site']==='cross-site') return res.status(403).json({success:false,error:'Permintaan lintas situs ditolak.'});
 const username=normalizeUsername(String(req.query.username||''));
 if(!/^[a-z0-9._]{1,24}$/.test(username)) return res.status(400).json({success:false,error:'Username TikTok tidak valid.'});
 try {
  const profile=await getProfile(username); const nickname=String(profile?.user?.nickname||'').trim();
  if(!nickname) return res.status(422).json({success:false,error:'Nickname TikTok tidak terbaca. Coba lagi nanti.'});
  const check=checkEligibility(profile);
  const stats=profile.stats || {};
  const followers=stats.followerCount;
  const generation=getGeneration(followers);
  const eligible=check.ok && Boolean(generation);
  const registered=eligible ? await registerMember(username) : null;
  if (eligible && registered!=='added' && registered!=='exists') return res.status(503).json({success:false,error:'Database tidak tersedia. Coba lagi nanti.'});
  const message=check.reason==='unreadable'?'Statistik TikTok belum terbaca lengkap. Coba lagi nanti.':check.reason==='nickname'?'Nickname harus mengandung Neveryon atau NV.':check.reason==='videos'?`Minimal ${MIN_VIDEOS} video.`:!generation?'Pengikut di luar rentang Gen.':'Akun memenuhi kriteria seleksi.';
  const groups={
   'Gen 1':'https://chat.whatsapp.com/DBiMHjP7Hid6SB0gm1fax3?s=cl&p=a&iam=2',
   'Gen 2':'https://chat.whatsapp.com/EL6V596EmLdFkw6DolQMaT?s=cl&p=a&iam=2',
   'Gen 3':'https://chat.whatsapp.com/EL6V596EmLdFkw6DolQMaT?s=cl&p=a&iam=2'
  };
  return res.status(200).json({success:true,username,nickname,eligible,message,videos:stats.videoCount,registered,
   profile:{avatar:profile.user.avatarLarger||profile.user.avatarMedium||'',followers,friends:stats.friendCount,likes:stats.heartCount,generation,groupUrl:eligible ? groups[generation] : ''}});
 } catch { return res.status(502).json({success:false,error:'Profil TikTok tidak ditemukan atau sedang tidak dapat diakses.'}); }
}
