# Tema Kagenou Family

Hasil ekstraksi tema dari `https://kageen.my.id` (file `assets/css/index.css`, `join.css`, `tools.css`).
Tema yang dipakai adalah **dark mode / "anime creator"**: hitam pekat, motif grid halus, dan aksen neon.

## Palet warna

| Peran | Nilai | Keterangan |
|---|---|---|
| Latar utama | `#0d0d0d` | body |
| Latar lembut | `#141414` | gradient tengah |
| Latar naik | `#1c1c1c` | gradient atas / panel |
| Surface | `#161616` | tombol & kartu |
| Surface hover | `#222222` | hover tombol |
| Teks utama | `#eeeeee` | body text |
| Teks tebal | `#ffffff` | heading/putih |
| Teks redup | `#a0a0a0` / `#888888` | paragraf, footer |
| Border | `rgba(255,255,255,0.10)` | garis kartu |
| Border lembut | `rgba(255,255,255,0.05)` | garis halus |
| Kaca / glass | `rgba(35,35,38,0.70)` | tombol pill join |
| Aksen ungu | `#a855f7` | highlight |
| Aksen amber | `#ffb703` | timer / step |
| Danger | `#ef4444` | error |
| Success | `#22c55e` | sukses |

## Latar khas (signature background)

```css
background-color: #0d0d0d;
background-image:
    linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px),
    linear-gradient(to bottom, #1c1c1c 0%, #141414 40%, #0d0d0d 100%);
background-size: 80px 80px, 80px 80px, 100% 100%;
```

Grid 80px + gradient vertikal gelap. Ini ciri visual utama situs.

## Tipografi

| Font | Dipakai untuk | Sumber |
|---|---|---|
| Product Sans / Google Sans | teks utama landing page | fonts.cdnfonts.com |
| Satoshi | teks utama halaman join/tools | fonts.cdnfonts.com |
| JetBrains Mono | input, timer, angka | Google Fonts |
| Noto Sans | fallback | Google Fonts |

## Komponen

- **Kartu**: radius 20px, border `rgba(255,255,255,0.1)`, shadow `0 20px 50px rgba(0,0,0,.7)`, backdrop blur.
- **Tombol landing**: radius 12px, background `#161616`, border `#262626`, hover `#222` / `#444`.
- **Tombol join**: pill (radius 999px), kaca `rgba(35,35,38,.7)`, blur 18px, border putih 35%.
- **Stepper join**: 5 langkah, dot aktif beraksen amber `#ffb703`, garis progres.
- **Input**: radius 10px, background putih 4%, font mono.

## Cara pakai

`theme.css` sudah berisi token (`--kgn-*`) + komponen dasar. Cukup tambahkan:

```html
<link rel="stylesheet" href="assets/css/theme.css">
<body class="kgn-theme">
```

Warna/font bisa diubah lewat variabel di `:root` tanpa menyentuh komponen.
