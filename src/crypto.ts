import { createCipheriv, createHash, randomBytes } from 'node:crypto';
export function encryptJson(value: unknown): string {
 const secret = process.env.API_SECRET || 'SK_2627';
 const key = createHash('sha256').update(secret).digest();
 const iv = randomBytes(16);
 const cipher = createCipheriv('aes-256-cbc', key, iv);
 const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
 return `${iv.toString('hex')}:${encrypted.toString('hex')}`;
}
