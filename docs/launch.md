# Launch

Prepared copy and a checklist. Nothing here is posted automatically.

## Before posting

- [x] CI green on Ubuntu and Windows
- [x] Release `v0.1.0`
- [ ] npm package published
- [ ] Social preview uploaded in GitHub settings
- [ ] Post published

## Social preview

GitHub repositories do not have their own avatar. What shows in a link preview is the
social preview image.

1. Open `https://github.com/firasmpratama/asset-render/settings`
2. Find **Social preview**
3. Upload `docs/social-preview.png` (1280x640)

## LinkedIn (Bahasa Indonesia)

> Saya membuat dua CLI kecil untuk alur kerja agent.
>
> `render-asset` mengubah HTML menjadi PNG, JPEG, WebP, atau PDF dengan ukuran tepat.
> `render-video` merangkai gambar diam menjadi MP4 H.264, dengan audio dan subtitle.
>
> Bagian yang paling berguna: teks dirender oleh browser, bukan generator gambar. Jadi
> tidak ada salah eja. ffmpeg yang mengurus video, jadi hasilnya bisa diulang.
>
> Tanpa dependency npm. Tetap butuh Node, Chrome, dan ffmpeg. Batasnya gambar 8 MB dan
> video 50 MB.
>
> Repo: https://github.com/firasmpratama/asset-render
>
> Saya ingin tahu bagian mana yang menghambat kamu untuk mencoba alat seperti ini.

## X / Twitter (English)

> Two CLIs for agent workflows: HTML -> exact-size PNG/JPEG/WebP/PDF, and stills -> H.264
> MP4. Chrome renders the text, ffmpeg encodes the video. No npm dependencies. Images
> 8 MB, video 50 MB.
>
> https://github.com/firasmpratama/asset-render

## Demo that proves the point

Record one screen capture:

1. Open an HTML file with a headline and a number.
2. Run `node bin/render-asset.mjs page.html out.png --width 1080 --height 1080`.
3. Show the PNG, with the text spelled correctly.
4. Run `node examples/demo/demo.mjs` and show the MP4.

Keep it under 15 seconds. Do not claim design quality; claim correctness and repeatability.

## What not to say

- No "revolutionary", "game-changing", or "AI-powered".
- Do not claim it replaces a designer.
- Do not claim platform upload limits; they change.
