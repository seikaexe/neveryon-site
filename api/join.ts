// @ts-nocheck
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getProfile, normalizeUsername } from '../src/tiktok';
import { registerMember } from '../src/db';
function normalizeNickname(value: string): string { return String(value||'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,''); }
function eligible(nickname: string): boolean { const n=normalizeNickname(nickname); return n.includes('neveryone') || n.includes('nv'); }
export default async function handler(req: VercelRequest,res: VercelResponse) {
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET') return res.status(405).json({success:false,error:'Method tidak diizinkan.'});
 const username=normalizeUsername(String(req.query.username||''));
 if(!username||username.length>64) return res.status(400).json({success:false,error:'Username TikTok tidak valid.'});
 try {
  const profile=await getProfile(username); const nickname=String(profile?.user?.nickname||'').trim();
  if(!nickname) return res.status(422).json({success:false,error:'Nickname TikTok tidak berhasil dibaca.'});
  if(!eligible(nickname)) return res.status(403).json({success:false,error:'Seleksi belum lolos. Nickname harus mengandung Neveryone atau NV.',username,nickname});
  // Lolos seleksi → catat ke database GitHub (dilewati otomatis bila GITHUB_TOKEN belum diisi).
  const registered=await registerMember(profile?.user?.uniqueId||username);
  return res.status(200).json({success:true,username,nickname,eligible:true,registered});
 } catch { return res.status(502).json({success:false,error:'Profil TikTok tidak ditemukan atau sedang tidak dapat diakses.'}); }
}
