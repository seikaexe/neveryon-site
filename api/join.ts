// @ts-nocheck
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getProfile, normalizeUsername } from '../src/tiktok';
import { registerMember } from '../src/db';
import { checkEligibility, MIN_VIDEOS } from '../src/eligibility';
export default async function handler(req: VercelRequest,res: VercelResponse) {
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET') return res.status(405).json({success:false,error:'Method tidak diizinkan.'});
 const username=normalizeUsername(String(req.query.username||''));
 if(!username||username.length>64) return res.status(400).json({success:false,error:'Username TikTok tidak valid.'});
 try {
  const profile=await getProfile(username); const nickname=String(profile?.user?.nickname||'').trim();
  if(!nickname||profile?.partial) return res.status(422).json({success:false,error:'Data profil TikTok tidak berhasil dibaca lengkap. Coba lagi nanti.'});
  const check=checkEligibility(profile);
  if(check.reason==='nickname') return res.status(403).json({success:false,error:'Seleksi belum lolos. Nickname harus mengandung Neveryon atau NV.',username,nickname});
  if(check.reason==='videos') return res.status(403).json({success:false,error:`Seleksi belum lolos. Minimal sudah memposting ${MIN_VIDEOS} video (saat ini ${check.videos}).`,username,nickname,videos:check.videos});
  // Lolos seleksi → catat ke database GitHub (dilewati otomatis bila GITHUB_TOKEN belum diisi).
  const registered=await registerMember(profile?.user?.uniqueId||username);
  return res.status(200).json({success:true,username,nickname,eligible:true,videos:check.videos,registered});
 } catch { return res.status(502).json({success:false,error:'Profil TikTok tidak ditemukan atau sedang tidak dapat diakses.'}); }
}
