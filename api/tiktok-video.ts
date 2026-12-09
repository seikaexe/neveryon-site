// @ts-nocheck
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getVideo } from '../src/tiktok.js';
import { encryptJson } from '../src/crypto.js';
export default async function handler(req: VercelRequest, res: VercelResponse) {
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET') return res.status(405).json({success:false,error:'Method tidak diizinkan.'});
 const url=String(req.query.url||'').trim();
 if(!url) return res.status(400).json({success:false,error:'Parameter url wajib diisi.'});
 try { const data=await getVideo(url); return res.status(200).json({result:encryptJson(data)}); }
 catch { return res.status(502).json({success:false,error:'Gagal memproses data video TikTok.'}); }
}
