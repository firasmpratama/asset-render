# <img src="docs/logo.svg" alt="" width="28" height="28"> asset-render

[English](README.md) | Bahasa Indonesia

Ubah HTML menjadi PNG berukuran tepat. Rangkai gambar diam menjadi MP4 H.264.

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

Tidak ada langkah instalasi. Clone repo lalu jalankan skripnya.

```bash
git clone https://github.com/firasmpratama/asset-render.git
cd asset-render
node bin/render-asset.mjs examples/poster.id.html out/poster.png
```

Kalau Chrome tidak ada di lokasi standar, set `CHROME_BIN` atau pakai `--chrome`.

Di container atau CI runner tanpa sesi desktop, set `CHROME_NO_SANDBOX=1`. Baca catatan keamanannya di bagian Batasan sebelum memakainya di mesin bersama.

## Coba demo lengkap

```bash
node examples/demo/demo.mjs
```

Perintah itu merender tiga slide vertikal lalu merangkainya menjadi `out/demo/reel.mp4`. Sekitar 10 detik.

## Pakai dari agen

Salin prompt di [examples/agent-prompt.md](examples/agent-prompt.md) ke model mana pun yang bisa menjalankan perintah shell. Tidak butuh plugin khusus alat tertentu.

## render-asset

```
node bin/render-asset.mjs <input.html> <output.png> [opsi]
```

| Opsi | Default | Arti |
| --- | --- | --- |
| `--width` | 1080 | Lebar viewport dalam piksel |
| `--height` | 1080 | Tinggi viewport dalam piksel |
| `--scale` | 1 | Kepadatan piksel. Pakai 2 untuk hasil retina |
| `--transparent` | mati | Latar transparan |
| `--background` | putih | Warna latar, format hex |
| `--chrome` | otomatis | Path Chrome |

Perintah mencetak ukuran piksel asli yang dibaca dari header PNG. Kalau tidak ada tulisan `rendered`, file tidak dibuat.

## render-video

```
node bin/render-video.mjs --images <folder> --out <file.mp4> [opsi]
```

| Opsi | Default | Arti |
| --- | --- | --- |
| `--seconds` | 3 | Durasi tiap gambar |
| `--size` | 1080x1920 | Ukuran keluaran |
| `--fps` | 30 | Frame per detik |
| `--audio` | tidak ada | Trek audio. Video dipotong mengikuti yang lebih pendek |
| `--srt` | tidak ada | Subtitle yang dibakar ke video. Butuh libass |

Perintah memeriksa durasi akhir terhadap jumlah slide. Kalau tidak cocok, perintahnya gagal, bukan melaporkan file rusak.

## Ukuran umum

| Penempatan | Ukuran |
| --- | --- |
| Feed Instagram | 1080 x 1080 |
| Story, Reels, TikTok | 1080 x 1920 |
| Pratinjau tautan | 1200 x 628 |
| Slide presentasi | 1920 x 1080 |
| Thumbnail YouTube | 1280 x 720 |

## Batasan

- `render-asset` tidak mendesain apa pun. HTML harus sudah ada.
- Teks tidak pernah dibuat oleh model gambar, karena model gambar sering salah eja.
- `render-video` tidak bisa merekam, mengedit footage nyata secara kreatif, atau membuat video AI.
- Subtitle butuh ffmpeg dengan `libass`. Cek dengan `ffmpeg -hide_banner -filters | grep ' subtitles '`. Kalau tidak ada, taruh teks caption di dalam tiap slide.
- Sandbox tetap aktif secara default. Set `CHROME_NO_SANDBOX=1` hanya di CI atau container, tempat sandbox desktop tidak tersedia.

## Cara kerjanya

![Arsitektur](docs/diagrams/architecture.id.png)

![Alur](docs/diagrams/flow.id.png)

Panduan lengkap, termasuk troubleshooting dan cara kerja di baliknya: [docs/id/panduan.md](docs/id/panduan.md).

## Lisensi

MIT. Lihat [LICENSE](LICENSE).
