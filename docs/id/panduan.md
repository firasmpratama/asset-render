# Panduan asset-render

Alat baris perintah untuk mengubah HTML menjadi gambar, dan folder gambar menjadi video. Dibuat supaya agen AI bisa menghasilkan file aset sungguhan tanpa Canva, Figma, atau API berbayar.

![Contoh hasil render](../preview.id.png)

## Untuk apa

| Kebutuhan | Perintah |
| --- | --- |
| Poster, banner, ad creative, thumbnail | `render-asset` |
| Video dari rangkaian slide | `render-video` |
| Gambar ukuran persis untuk suatu platform | `render-asset` dengan `--width` dan `--height` |
| Video vertikal untuk Reels atau Status | `render-video` dengan `--size 1080x1920` |

## Kebutuhan sistem

| Alat | Fungsi | Cek |
| --- | --- | --- |
| Google Chrome atau Chromium | Merender HTML | `ls "/Applications/Google Chrome.app"` |
| ffmpeg dan ffprobe | Membuat MP4 | `which ffmpeg ffprobe` |
| Node.js 18 atau lebih baru | Menjalankan skrip gambar | `node -v` |

Tidak ada paket npm yang perlu dipasang.

## Arsitektur

![Arsitektur asset-render](../diagrams/architecture.id.png)

Dua perintah, dua mesin lokal, tanpa dependency npm. Tidak ada state tersembunyi: input berupa file, output berupa file.

## Alur kerja

![Alur asset-render](../diagrams/flow.id.png)

Setiap langkah punya pemeriksaan. Kalau Chrome atau ffmpeg gagal, perintah berhenti dan tidak melaporkan file yang tidak ada.

## Render gambar

```bash
node bin/render-asset.mjs examples/poster.id.html out/poster.png \
  --width 1080 --height 1080
```

Keluaran:

```
rendered /path/out/poster.png (1080x1080)
```

Kalau baris itu tidak muncul, file tidak dibuat.

### Opsi

| Opsi | Default | Arti |
| --- | --- | --- |
| `--width` | 1080 | Lebar viewport, piksel |
| `--height` | 1080 | Tinggi viewport, piksel |
| `--scale` | 1 | Kepadatan piksel. Pakai 2 untuk hasil retina |
| `--transparent` | mati | Latar transparan |
| `--background` | putih | Warna latar, format hex |
| `--data` | tidak ada | File JSON. Mengganti placeholder `{{key}}` |
| `--format` | png | Format keluaran untuk mode batch |
| `--batch` | tidak ada | Render semua file `.html` dalam folder |
| `--out-dir` | tidak ada | Folder keluaran untuk mode batch |
| `--allow-network` | mati | Izinkan request eksternal |
| `--timeout` | 120000 | Batas waktu Chrome, milidetik |
| `--chrome` | otomatis | Path Chrome kalau tidak terdeteksi |

### Alur kerja yang benar

1. Tulis file HTML dengan ukuran yang sama seperti `--width` dan `--height`.
2. Tulis semua teks di HTML. Jangan pernah minta generator gambar menulis teks.
3. Jalankan `render-asset`.
4. Periksa ukuran yang dicetak.
5. Buka hasilnya dengan mata sebelum dikirim ke siapa pun.

## Render video

```bash
node bin/render-video.mjs --images out/slides --out out/reel.mp4 \
  --seconds 2.5 --size 1080x1920
```

Keluaran:

```
rendered /path/out/reel.mp4 (1080x1920, 7.500000s)
```

### Opsi

| Opsi | Default | Arti |
| --- | --- | --- |
| `--seconds` | 3 | Durasi tiap gambar |
| `--size` | 1080x1920 | Ukuran keluaran |
| `--fps` | 30 | Frame per detik |
| `--fit` | contain | `contain` memberi bingkai, `cover` memotong agar penuh |
| `--audio` | tidak ada | Trek audio. Video dipotong mengikuti yang lebih pendek |
| `--srt` | tidak ada | Subtitle. Libass, atau overlay transparan kalau libass tidak ada |
| `--cover` | tidak ada | Ambil cover frame sebagai `.jpg` atau `.png` |
| `--timeout` | 600000 | Batas waktu ffmpeg, milidetik |

### Alur kerja yang benar

1. Buat tiap slide sebagai gambar terpisah, berurutan namanya: `01.png`, `02.png`, `03.png`.
2. Semua slide sebaiknya ukuran yang sama.
3. Sediakan audio kalau perlu. Alat ini tidak bisa membuat musik atau suara.
4. Jalankan `render-video`.
5. Periksa durasi yang dicetak. Kalau tidak sesuai jumlah slide dikali `--seconds`, perintahnya akan gagal.

## Ukuran yang umum

| Penempatan | Ukuran |
| --- | --- |
| Feed Instagram | 1080 x 1080 |
| Story, Reels, TikTok | 1080 x 1920 |
| Pratinjau tautan | 1200 x 628 |
| Slide presentasi | 1920 x 1080 |
| Thumbnail YouTube | 1280 x 720 |
| Poster A4 cetak | 210 x 297 mm pada 300 dpi |

## Batasan

- Gambar: setiap file input dan output maksimal **8 MB**.
- Video: setiap input dan output video maksimal **50 MB**. Cover tetap **8 MB**.
- File di atas batas ditolak dengan pesan jelas dan dihapus.
- `render-asset` tidak mendesain apa pun. HTML harus sudah ada.
- Generator gambar tidak dipakai untuk teks, karena teksnya sering salah eja.
- `render-video` tidak bisa merekam, mengedit footage nyata secara kreatif, atau membuat video AI.
- Video berasal dari gambar diam, audio, dan subtitle.
- Subtitle memakai `libass` kalau tersedia. Kalau tidak, setiap cue dirender sebagai PNG transparan lalu ditempel, jadi subtitle panjang lebih lambat.
- Akses jaringan diblokir secara default. Pakai `--allow-network` kalau HTML butuh font atau gambar dari internet.
- WebP butuh ffmpeg dengan encoder `libwebp`.
- Di Linux tanpa sesi desktop, Chrome mungkin butuh `--no-sandbox`. Alat ini tidak menambahkannya secara default; set `CHROME_NO_SANDBOX=1` hanya di CI atau container.

## Kalau ada masalah

| Gejala | Penyebab | Perbaikan |
| --- | --- | --- |
| `Chrome not found` | Chrome tidak ada atau di lokasi tidak umum | Set `CHROME_BIN` atau pakai `--chrome` |
| Gambar kosong | HTML tidak punya latar atau konten | Periksa `width` dan `height` di CSS |
| Font tidak sesuai | Font tidak terpasang | Pakai font sistem atau sematkan file font |
| `ffmpeg not found` | ffmpeg belum terpasang | Pasang ffmpeg |
| Video hanya satu frame | Hanya satu gambar, atau durasi nol | Periksa `--seconds` dan isi folder |
| `no 'subtitles' filter` | ffmpeg tanpa libass | Pakai teks di HTML, atau ganti build ffmpeg |

## Cara kerjanya

**Gambar.** Chrome dijalankan dalam mode headless, membuka file HTML, lalu mengambil screenshot pada ukuran yang ditentukan. Skrip memeriksa header PNG untuk memastikan ukuran hasilnya benar.

**Video.** Gambar dimuat sebagai input berulang dengan durasi tetap, digabung lewat filter concat ffmpeg, lalu di-encode H.264. Setelah selesai, `ffprobe` memeriksa durasi. Kalau selisihnya lebih dari 5 persen atau 2 frame (mana yang lebih besar), perintah dianggap gagal dan file hasilnya dihapus.

## Untuk model atau alat lain

Repo ini tidak terikat ke satu alat AI. Aturannya ada di `AGENTS.md`: perintahnya biasa, keluarannya file nyata, dan semua batasan tertulis. Model apa pun yang bisa menjalankan shell bisa memakainya.

## Paket resmi

Paket npm resminya `puppeteer`, dikelola tim Google Chrome: <https://github.com/puppeteer/puppeteer>.

Jangan tertukar dengan `pupeteer` (satu p, satu t). Paket itu hanya meniru nama, tanpa kode dan tanpa repo.
