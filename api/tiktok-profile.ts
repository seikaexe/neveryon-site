// @ts-nocheck
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getProfile } from '../src/tiktok.js';
import { encryptJson } from '../src/crypto.js';
export default async function handler(req: VercelRequest, res: VercelResponse) {
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET') return res.status(405).json({success:false,error:'Method tidak diizinkan.'});
 const user=String(req.query.user||'').trim();
 if(!user) return res.status(400).json({success:false,error:'Parameter user wajib diisi.'});
 try { const data=await getProfile(user); return res.status(200).json({result:encryptJson(data)}); }
 catch { return res.status(502).json({success:false,error:'Gagal mengambil profil TikTok. Coba lagi nanti.'}); }
}
