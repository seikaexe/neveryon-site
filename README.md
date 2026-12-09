# Neveryon Clan — site

Situs Neveryon: beranda + daftar member, nickname generator, dan seleksi join.
Front-end statis di `public/`, backend serverless TypeScript di `api/` (Vercel Functions), database member di repo GitHub terpisah (`neveryon-db`).

## Struktur

```
public/            ← semua file yang tampil di web (Vercel outputDirectory)
  index.html  tools.html  join.html  robots.txt  sitemap.xml
  css/   main.css (beranda + dasar) · tools.css · join.css · polish.css (font, animasi blur, logo)
  js/    index.js · tools.js · join.js · sound.js (suara glass)
  images/
api/               ← endpoint Vercel Functions
  members.ts  join.ts  tiktok-profile.ts  tiktok-video.ts  health.ts
src/               ← kode bersama backend
  db.ts (baca/tulis database GitHub) · tiktok.ts · crypto.ts · members.ts (daftar cadangan)
docs/              ← catatan tema
vercel.json  package.json  tsconfig.json  .env.example
```

## Database (GitHub)

Daftar member = `members.json` di <https://github.com/seikaexe/neveryon-db>.
`/api/members` membacanya, mengambil profil TikTok tiap username, lalu hanya menampilkan akun dengan nickname berisi `Neveryone` / `NV`.

Env (Vercel → Settings → Environment Variables):

| Nama | Wajib | Keterangan |
|---|---|---|
| `GITHUB_TOKEN` | wajib | Fine-grained PAT khusus repo `neveryon-db`, izin **Contents: Read and write**. Simpan hanya di pengaturan server Vercel. |
| `DB_REPO` / `DB_BRANCH` / `DB_FILE` | tidak | Default `seikaexe/neveryon-db` / `main` / `members.json` |
| `API_SECRET` | disarankan | Kunci enkripsi response TikTok |

## Deploy

1. Push repo ini ke `github.com/seikaexe/neveryon-site`.
2. Vercel → Add New Project → import repo itu. Framework Preset: **Other**. Build Command kosong. Output Directory `public` (sudah di `vercel.json`).
3. Isi env di atas, Deploy.

Lokal: `npm install && npx vercel dev`.

## Endpoints

- `GET /api/health`
- `GET /api/members`
- `POST /api/join?username=…`
- `GET /api/tiktok-profile?user=…`
- `GET /api/tiktok-video?url=…`

URL bersih: `/`, `/tools`, `/join`.

Repo website dan database dapat sama-sama privat. Beri instalasi GitHub Vercel akses ke repo website; token runtime hanya perlu akses ke repo database.

### Sumber data TikTok

Profil dan video diambil langsung dari HTML publik TikTok, tanpa API key dan tanpa layanan pihak ketiga. Jika TikTok menampilkan tantangan WAF, profil dibaca dari halaman `/embed/@user` milik TikTok. Halaman embed tidak memuat jumlah video total dan jumlah teman, jadi keduanya tampil sebagai `—`.

Seleksi: nickname mengandung `Neveryon`/`NV` dan jumlah pengikut masuk rentang Gen. Pengujian: `npm test` (butuh Node 22).

Seleksi memeriksa profil publik, bukan kepemilikan akun TikTok. Tautan undangan dapat dibagikan kembali oleh penerimanya. Aktifkan rate limiting untuk `/api/join` di Vercel sebelum membuka trafik publik.
