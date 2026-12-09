// @ts-nocheck
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getProfile, normalizeUsername } from '../src/tiktok.js';
import { registerMember } from '../src/db.js';
import { nicknameEligible, getGeneration } from '../src/eligibility.js';
export default async function handler(req: VercelRequest,res: VercelResponse) {
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST') return res.status(405).json({success:false,error:'Method tidak diizinkan.'});
 if(req.headers['sec-fetch-site']==='cross-site') return res.status(403).json({success:false,error:'Permintaan lintas situs ditolak.'});
 const username=normalizeUsername(String(req.query.username||''));
 if(!/^[a-z0-9._]{1,24}$/.test(username)) return res.status(400).json({success:false,error:'Username TikTok tidak valid.'});
 try {
  const profile=await getProfile(username,{parallel:true}); const nickname=String(profile?.user?.nickname||'').trim();
  if(!nickname) return res.status(422).json({success:false,error:'Nickname TikTok tidak terbaca. Coba lagi nanti.'});
  const stats=profile.stats || {};
  const followers=stats.followerCount;
  if(!Number.isSafeInteger(followers)) return res.status(502).json({success:false,code:'TIKTOK_UNREADABLE',error:'Jumlah pengikut tidak terbaca dari TikTok. Coba lagi sebentar lagi.'});
  const generation=getGeneration(followers);
  const eligible=nicknameEligible(nickname) && Boolean(generation);
  // Database bersifat best-effort: kegagalan mencatat tidak boleh menahan tautan grup.
  const registered=eligible ? await registerMember(username) : null;
  const message=!nicknameEligible(nickname)?'Nickname harus mengandung Neveryon atau NV.':!generation?'Pengikut di luar rentang Gen.':'Akun memenuhi kriteria seleksi.';
  const groups={
   'Gen 1':'https://chat.whatsapp.com/DBiMHjP7Hid6SB0gm1fax3?s=cl&p=a&iam=2',
   'Gen 2':'https://chat.whatsapp.com/EL6V596EmLdFkw6DolQMaT?s=cl&p=a&iam=2',
   'Gen 3':'https://chat.whatsapp.com/EL6V596EmLdFkw6DolQMaT?s=cl&p=a&iam=2'
  };
  return res.status(200).json({success:true,username,nickname,eligible,message,videos:stats.videoCount,registered,
   profile:{avatar:profile.user.avatarLarger||profile.user.avatarMedium||'',followers,friends:stats.friendCount,likes:stats.heartCount,generation,groupUrl:eligible ? groups[generation] : ''}});
 } catch (error) {
  if (error?.code==='TIKTOK_NOT_FOUND') return res.status(404).json({success:false,code:error.code,error:'Akun TikTok tidak ditemukan. Periksa username.'});
  if (error?.code==='TIKTOK_BLOCKED' || error?.code==='TIKTOK_UNREADABLE') return res.status(502).json({success:false,code:error.code,error:error.message});
  return res.status(502).json({success:false,error:'Profil TikTok tidak ditemukan atau sedang tidak dapat diakses.'});
 }
}
