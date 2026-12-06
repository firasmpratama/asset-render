# <img src="docs/logo.svg" alt="" width="28" height="28"> asset-render

[English](README.md) | Bahasa Indonesia

[![demo](https://github.com/firasmpratama/asset-render/actions/workflows/demo.yml/badge.svg)](https://github.com/firasmpratama/asset-render/actions/workflows/demo.yml)

Ubah HTML menjadi PNG, JPEG, WebP, atau PDF berukuran tepat. Rangkai gambar diam menjadi MP4 H.264.

Dibuat untuk developer dan pembuat agent AI yang sudah punya layout HTML atau gambar slide, lalu butuh file jadi di disk. Chrome yang merender teksnya. ffmpeg yang mengubahnya jadi video. Tanpa dependency npm.

```bash
node bin/render-asset.mjs examples/poster.id.html out/poster.png --width 1080 --height 1080
node bin/render-video.mjs --images out/slides --out out/reel.mp4 --seconds 2.5
```

![Contoh hasil](docs/preview.id.png)

Kebutuhan: Node.js 18+, Google Chrome atau Chromium, ffmpeg dan ffprobe.

## Kenapa alat ini ada

Agen bisa menulis HTML dan menjalankan perintah, tapi tidak bisa memakai Figma atau Canva. Generator gambar tidak bisa mengeja. Alat ini membagi pekerjaan di titik yang benar: agen menulis layout, Chrome merendernya, jadi setiap huruf benar.

Video memakai logika yang sama: agen menulis slide, ffmpeg merangkainya secara deterministik. Input yang sama menghasilkan file yang sama.

## Cara pasang

Pasang dari npm:

```bash
npm install -g asset-render
asset-render --help
asset-render-video --help
```

Atau jalankan tanpa memasang:

```bash
npx asset-render --help
npx -p asset-render asset-render-video --help
```

Bisa juga menjalankan commit terbaru langsung dari GitHub:

```bash
npx github:firasmpratama/asset-render --help
```

Atau clone repo:

```bash
git clone https://github.com/firasmpratama/asset-render.git
cd asset-render
node bin/render-asset.mjs examples/poster.id.html out/poster.png
```

Kalau Chrome tidak ada di lokasi standar, set `CHROME_BIN` atau pakai `--chrome`.

Di container atau CI runner tanpa sesi desktop, set `CHROME_NO_SANDBOX=1`. Baca catatan keamanannya di bagian Batasan.

## Coba demo lengkap

```bash
node examples/demo/demo.mjs
```

Perintah itu merender tiga slide vertikal lalu merangkainya menjadi `out/demo/reel.mp4`.

## Pakai dari agen

Salin prompt di [examples/agent-prompt.md](examples/agent-prompt.md) ke model mana pun yang bisa menjalankan perintah shell. Tidak butuh plugin khusus alat tertentu.

## render-asset

```
node bin/render-asset.mjs <input.html> <output> [opsi]
node bin/render-asset.mjs --batch <folder> --out-dir <folder> [opsi]
```

Format keluaran mengikuti ekstensi: `.png`, `.jpg`, `.webp`, atau `.pdf`. Mode batch memakai `--format`.

| Opsi | Default | Arti |
| --- | --- | --- |
| `--width` | 1080 | Lebar viewport dalam piksel |
| `--height` | 1080 | Tinggi viewport dalam piksel |
| `--scale` | 1 | Kepadatan piksel. Pakai 2 untuk hasil retina |
| `--transparent` | mati | Latar transparan. Hanya PNG |
| `--background` | putih | Warna latar, format hex |
| `--data` | tidak ada | File JSON. Mengganti placeholder `{{key}}` |
| `--format` | png | Format keluaran untuk mode batch |
| `--batch` | tidak ada | Render semua file `.html` dalam folder |
| `--out-dir` | tidak ada | Folder keluaran untuk mode batch |
| `--allow-network` | mati | Izinkan request eksternal. Default diblokir |
| `--timeout` | 120000 | Batas waktu Chrome dalam milidetik |
| `--chrome` | otomatis | Path Chrome |
| `-h, --help` | | Tampilkan bantuan |

Perintah mencetak ukuran piksel asli yang dibaca dari header file. Kalau tidak ada tulisan `rendered`, file tidak dibuat.

## render-video

```
node bin/render-video.mjs --images <folder> --out <file.mp4> [opsi]
```

| Opsi | Default | Arti |
| --- | --- | --- |
| `--seconds` | 3 | Durasi tiap gambar |
| `--size` | 1080x1920 | Ukuran keluaran. Harus angka genap |
| `--fps` | 30 | Frame per detik |
| `--fit` | contain | `contain` memberi bingkai, `cover` memotong agar penuh |
| `--audio` | tidak ada | Trek audio. Video dipotong mengikuti yang lebih pendek |
| `--srt` | tidak ada | Subtitle. Memakai libass, atau overlay transparan kalau libass tidak ada |
| `--cover` | tidak ada | Ambil cover frame sebagai `.jpg` atau `.png` |
| `--timeout` | 600000 | Batas waktu ffmpeg dalam milidetik |
| `-h, --help` | | Tampilkan bantuan |

Perintah memeriksa durasi akhir terhadap jumlah slide. Kalau tidak cocok, perintahnya gagal dan file rusaknya dihapus.

## Ukuran umum

| Penempatan | Ukuran |
| --- | --- |
| Feed Instagram | 1080 x 1080 |
| Story, Reels, TikTok | 1080 x 1920 |
| Pratinjau tautan | 1200 x 628 |
| Slide presentasi | 1920 x 1080 |
| Thumbnail YouTube | 1280 x 720 |

## Batasan

- Gambar: setiap file input dan output maksimal **8 MB**.
- Video: setiap input dan output video maksimal **50 MB**. Cover tetap **8 MB**.
- File di atas batas ditolak dengan pesan jelas dan dihapus.
- `render-asset` tidak mendesain apa pun. HTML harus sudah ada.
- Teks tidak pernah dibuat oleh model gambar, karena model gambar sering salah eja.
- Akses jaringan diblokir secara default. Pakai `--allow-network` kalau HTML butuh font atau gambar dari internet.
- WebP butuh ffmpeg dengan encoder `libwebp`. Kalau tidak ada, perintah gagal dengan pesan jelas.
- Fallback subtitle merender satu PNG transparan per cue, jadi subtitle panjang lebih lambat daripada libass.
- `render-video` tidak bisa merekam, mengedit footage nyata secara kreatif, atau membuat video AI.
- Sandbox tetap aktif secara default. Set `CHROME_NO_SANDBOX=1` hanya di CI atau container.

## Cara kerjanya

![Arsitektur](docs/diagrams/architecture.id.png)

![Alur](docs/diagrams/flow.id.png)

Panduan lengkap: [docs/id/panduan.md](docs/id/panduan.md).

## Lisensi

MIT. Lihat [LICENSE](LICENSE).
