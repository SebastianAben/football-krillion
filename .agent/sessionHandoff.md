# Session Handoff — Football Krillion

| Atribut | Nilai |
| --- | --- |
| Terakhir diperbarui | 12 Desember 2026 |
| Branch aktif | `main` dengan implementasi Opsi A, PB05, dan perbaikan audit Phase 1 di working tree |
| Fase saat ini | Phase 1 — Verifikasi akhir PB05 (Daily, Casual, audio, dan perbaikan audit); perbaikan playtest PB04 (beruang + nomor decal) menunggu tinjauan pengguna |
| PBI berikutnya | Tutup `PB05` setelah verifikasi perangkat fisik dan tinjauan PM |

---

## 0b. Keputusan gaya nomor punggung & visibilitas parsial follow-through (12 Desember 2026)

- PM membuat mockup 3 gaya nomor (A: dengan box/outline penuh seperti sekarang, B: tanpa box dengan outline hanya saat kontras rendah, C: dicetak ke jersey dengan shading). **Pengguna memilih A** — gaya `stampPixelDigits7x9Outlined` + `resolveBackNumberColors` saat ini dipertahankan. Jangan ganti gaya nomor tanpa instruksi pengguna.
- **Keputusan follow-through menyamping (selesai diimplementasikan):** pengguna memilih **menampilkan nomor parsial** (terpotong masker `numberMask`) pada 3 frame follow-through menyamping (`wrap_follow` backDot 0,209, `lean_back_strike` 0,318, `volley_follow` 0,348) untuk striker maupun beruang, dengan gaya A dan posisi `nx`/`ny`/`narrow`/`shear` yang sama.
  - **Aturan 2 tingkat (§H):** ambang `showNumber` diturunkan ke `backDot ≥ 0,15` (dead band `(0,05; 0,19)`), tetap mensyaratkan `|roll| ≤ 90°` (dead band `(75°; 100°)`) dan cakupan masker ≥ 0,35 (dead band `(0,15; 0,45)`). Tingkat penuh tetap `backDot ≥ 0,37` (dead band `(0,355; 0,385)` — 61/75 frame, tiap digit ≥ 0,75 tinta); tingkat parsial `0,15 ≤ backDot < 0,37` (3/75 frame, tiap piksel tetap di jersey punggung dan tiap digit menyisakan tinta terlihat, terukur ≥ 0,60 tanpa mirror).
  - **Hasil:** frame tersembunyi turun dari **14/75 → 11/75** untuk kedua body — tepat `FRONT_FACING_OPTION_A_FRAMES` (8 frame menghadap kamera + 3 frame salto terbalik `bicycle_smear`/`bicycle_smear_clean`/`bicycle_contact`). **0 pop** (muncul→hilang→muncul) di seluruh 18 klip, kedua rig, normal maupun reduced motion, dan 0 perbedaan striker/beruang.
  - **Bake & proof:** bake ulang 3 kali menghasilkan output byte-identik; `striker/bear/keeper-option-a-sheet.png` tetap byte-identik dengan sebelum sesi, dan hanya 6 baris `showNumber` (`false → true`) yang berubah di `atlas-manifest.json`. `docs/pb04-revision-proof/proof-number-human.png` dan `proof-number-bear.png` dibuat ulang dan dicek visual tanpa menimpa proof file lain.
  - **Verifikasi:** `pnpm typecheck && pnpm lint && pnpm test && pnpm build` lulus (lint 0 warning, 31 file tes, 536/536 tes lulus, Next.js build sukses). Verifikasi interaktif browser `/?debug=1` tidak dijalankan ulang pada perubahan ini (tidak ada perubahan kode runtime rendering).

## 0a. Feedback playtest: beruang rusak & nomor punggung hilang (12 Desember 2026, sesi lanjutan)

Pengguna menguji skin **Bear #10** (kit biru) di `/?debug=1` dan melaporkan dua hal: beruang terlihat "rusak", dan nomor 10 kadang hilang di tengah animasi seolah bukan satu kesatuan dengan jersey. Keduanya sudah diperbaiki. Rincian teknis ada di `docs/pb04-animation-revision-spec.md` §H.

- **Diagnosis nomor.** `showNumber` bersifat semua-atau-tidak per frame. Syaratnya `backDot ≥ 0,6` dan persegi 17×11 harus 100 % piksel jersey, sehingga satu piksel lengan, kepala, atau ghost smear sudah menghapus seluruh nomor. Sebelumnya 32/75 frame striker dan 31/75 frame beruang menyembunyikan nomor. Dari jumlah itu hanya 9 frame yang benar-benar menghadap kamera (`swagger_*`, `dejected_*`, `celebrate_point`, `bicycle_shift/load/land`, backDot ≤ −0,55). Hasil sampling per tick di 18 klip (dua rig, normal dan reduced motion): **32 kali nomor muncul-hilang-muncul di 7 klip**, 3 frame (`windup_34`, `sidefoot_contact`, `trivela_windup`) berbeda antara striker dan beruang, dan 100/5088 tick tidak sepakat.
- **Diagnosis beruang.** Masalahnya ada di geometri rig, bukan recolor. Hex bulu dan kit berbeda dan dicocokkan secara exact, dan tes OA-4 memastikan bulu tidak tersentuh. Penyebabnya: bola "punuk" bulu di bahu yang menutupi kerah (baji cokelat, tanpa leher), bola ekor yang menonjol 0,075 m dari celana, kerucut jumbai bulu dan cakar (paku 1 px dan benjolan), radius bawah dada lebih kecil dari atas spine (alur bayangan bertumpuk), dan permukaan 10 segmen yang bersudut.
- **Perbaikan beruang** (`cleanBearSilhouette`, hanya dipakai baker; beruang Opsi B di lab tidak berubah): ekor disembunyikan di celana, tanpa punuk, jumbai, atau cakar, ada leher bulu yang menembus kerah dengan kepala 0,03 m lebih tinggi, lengan baju menutup sendi bahu, siku tidak lebih besar dari lengan, torso satu tong mulus, dan permukaan 20 segmen. Tinggi idle 116 px (spec 118 ± 4) dan `ny` idle = `ay − 83`. Sheet striker dan kiper tetap byte-identik.
- **Nomor sebagai decal jersey.** Per frame baker menulis `backDot`, `torsoRollDeg`, `numberWidthScale`, `numberShear`, `numberNarrow`, dan `numberMask`. `numberMask` adalah masker punggung baju dari pass ID torso (mesh spine/chest diganti ID cadangan, mesh lain tetap menutupi) yang dipotong dengan piksel jersey final. Frame tegak (Task 2) tidak berubah. Frame lain memakai landmark yang sama, tetapi diukur pada masker sehingga lengan baju tidak dianggap tepi atas baju. Posisinya lalu digeser maksimal 6 px ke samping (dan 0/+1 px ke bawah) untuk memaksimalkan kotak digit yang paling tertutup, sehingga "10" tidak terbaca "1". Saat runtime, `recolorOptionAFrameBuffer` mencap digit dengan clip ke masker (tinta dan outline), sehingga lengan menutupi nomor secara alami. Pada frame mirror maskernya ikut dibalik, digit tidak terbalik, dan shear dinegasikan. Digit ringkas 6×9 dipakai saat punggung terfore-shortening, dan shear 1 px saat torso miring 26–90°.
- **Aturan visibilitas** (sama untuk striker dan beruang): `backDot ≥ 0,37` (punggung dalam ±68° dari kamera), `|roll| ≤ 90°`, dan cakupan masker ≥ 0,35. Ada dead band yang tidak boleh berisi frame: backDot (0,355; 0,385), roll (75°; 100°), cakupan (0,15; 0,45). Baker gagal keras jika aturan ini dilanggar, sehingga tidak ada kedipan. Hasilnya: tersembunyi di 14/75 frame untuk kedua body, yaitu 9 frame menghadap kamera, `bicycle_smear`/`bicycle_contact` yang terbalik, dan 3 follow-through menyamping (`wrap_follow` 0,21, `lean_back_strike` 0,32, `volley_follow` 0,35). Pada tiga frame terakhir punggung yang terlihat terlalu sempit, dan saat masih ditampilkan digit terburuknya hanya 0,60–0,68 tinta ("10" terbaca "1" atau acak). Striker dan beruang tidak pernah berbeda. Satu-satunya pola muncul-hilang-muncul adalah follow-through curler (`contact_instep → wrap_follow → celebrate_jump`) dan half-volley (`volley_smear_clean → volley_follow → celebrate_jump`), keduanya karena aturan backDot.
- **Tes.** Di `tests/engine/pb04AnimationRevision.test.ts` ditambahkan describe §H (aturan, dead band, kesepakatan body, semua frame menghadap belakang terlihat, tanpa pop di semua klip/rig/RM, setiap piksel nomor jatuh di jersey mentah untuk #10/#7/#19 normal dan mirror, setiap digit #10/#19 menyisakan ≥ 0,75 tinta di setiap frame terlihat (mirror untuk frame rabona; terukur ≥ 0,79), dan glyph ringkas yang unik) serta "Bear silhouette sanity" (tanpa ekor, tanpa bulu terjepit di baju, paku ≤ manusia, kerah terlihat, leher lebih sempit dari kepala). Cek Task 2 "frame lain ±1 px" kini membaca landmark dari masker. Tes ini ditulis setelah implementasi, lalu dijalankan terhadap atlas lama: 10 gagal. Tes siluet gagal karena alasan nyata (ekor 520 px, bulu terjepit 87, paku 77 vs manusia 67, kerah tertutup). Tes decal gagal karena field baru belum ada.
- **Verifikasi.** Tiga kali bake dengan baker final menghasilkan file byte-identik, dan sheet striker/kiper tetap identik dengan sebelum sesi. `pnpm typecheck && pnpm lint && pnpm test && pnpm build` lulus dalam satu rantai (31 file, 536/536, lint 0 warning). Pada rantai pertama sesi ini terjadi timeout 5 s di tes OA-2 palet kiper (tesnya tidak diubah): 5377 ms, versus 2,3 s saat dijalankan sendiri. Kemungkinan besar diperparah oleh tes decal baru yang berat CPU (sekitar 1 s) yang berjalan paralel, ditambah dev server. Rantai berikutnya lulus tanpa mengubah timeout. Recolor dan cap nomor sekitar 30 ms per sheet, dengan atau tanpa nomor.
- **Browser (Playwright, dev server :3000 yang sudah berjalan, tidak dimatikan).** Di `/?debug=1` dengan Bear #10 dipasang lewat Locker Room, lalu Playmaker #10, seluruh 18 klip diputar dengan shim gerak lambat 0,3× (`performance.now` dan timestamp rAF diskalakan). Canvas WebGL diambil 16 sampel per klip tepat setelah render Pixi. Pemeriksaan diulang pada atlas final untuk kedua skin dan semua 18 klip. Beruang terlihat bersih. Nomor menempel di punggung saat windup, smear, dan kontak, lalu hilang hanya saat follow-through menyamping (curler, half-volley, skied) dan saat badan berbalik (celebrate_point, swagger, dejected, bicycle). Hasilnya 0 error dan 0 warning konsol. File `.playwright-mcp/` milik sesi ini sudah dihapus. Tangkapan disimpan di scratchpad, tidak di repo.
- **Proof sheet.** `docs/pb04-revision-proof/proof-number-human.png`, `proof-number-bear.png` (strip per klip lewat jalur runtime asli), `proof-number-variants.png` (#10 biru, #7 merah, #19 garis, mirror), dan `proof-bear-before-after.png` dibuat dengan `scripts/option-a-number-proof.mjs`. `proof-human/bear/keeper.png` dibuat ulang dengan `scripts/option-a-proof-sheet.py` memakai atlas pra-sesi ini sebagai "lama". **Perhatian:** `proof-human.png` dan `proof-keeper.png` adalah proof §E.5 yang masih menunggu persetujuan pengguna. Kini kolom "lama"-nya adalah atlas pagi ini, sehingga pasangan jog yang ditulis ulang serta `set`/`dive_low_l` kiper menampilkan gambar yang identik. Versi pra-revisi aslinya hilang karena file tidak terlacak git dan tidak ada salinan lain.
- **Belum diverifikasi atau catatan:**
  - Persetujuan pengguna atas tampilan beruang baru dan aturan nomor belum ada.
  - Pada follow-through menyamping curler (`wrap_follow`, sekitar 730 ms) dan half-volley (`volley_follow`, sekitar 630 ms), nomor sengaja disembunyikan karena aturan backDot. Alternatifnya menampilkan nomor yang hanya terbaca sebagian, tetapi itu perlu keputusan pengguna.
  - Frame `bicycle_contact` (punggung ke kamera tetapi terbalik −140°) tetap tanpa nomor. Digit tegak tidak bisa mengikuti torso terbalik.
  - Viewport mobile dan perangkat fisik tidak dicek ulang di sesi ini.
  - Proof sheet per klip berukuran besar (4792×6160).

## 0. Revisi animasi PB04 dan nomor punggung (12 Desember 2026)

Spesifikasi `docs/pb04-animation-revision-spec.md` §B–§G sudah diimplementasikan penuh dengan keputusan pengguna Q1–Q5. Bug nomor punggung yang tidak ikut naik-turun badan juga sudah diperbaiki.

- **Data tunggal.** `src/engine/stage/optionAFrameIds.ts` kini menjadi satu-satunya daftar ID frame (75 striker/beruang, 32 kiper, 24 untuk bucket kecil) beserta kelas LOCO/AIR/HOLD dan kelas orientasi kiper. `src/engine/stage/optionABeats.ts` memuat beat list 18 klip (§C.3–§C.4), jalur ancang-ancang relatif terhadap `strikerContact`, dan jadwal sentuhan bola (`touch`).
- **Ancang-ancang berbasis jarak (§C).** Posisi striker di `backViewTimeline.ts` dihitung dari jarak beat, sehingga frame HOLD tidak bergeser dan tidak ada lari di tempat. `strikerStart` berasal dari offset tabel, ukuran bola sebelum kontak mengikuti skala proyeksi, lift header dimulai di `c − 300`, dan TAIL hanya dipakai pada tembakan melengkung: finesse, curler, trivela, rabona, dan woodwork.
- **Walk-in (§B).** Kontak berpindah dari 600 ke 1100 ms (toe-tap terakhir), sedangkan impact 1300 ms dan durasi klip tidak berubah. Alurnya: feint, sentuhan luar kaki, jalan santai, sol menahan bola, toe-tap, lalu berbalik menunjuk kamera sebelum bola melewati garis. Klip ini tidak memakai `celebrate_jump` maupun lari lateral, dan framing solver dilewati (`fixedFraming`).
- **Kiper (§D).** Model fase baru: set → track → push → udara balistik → aftermath. Kiper beku saat hit-stop dan freeze, dan transisi kelas orientasi terlarang tidak pernah muncul di semua bucket. Thunderbastard, knuckleball, dan lob kini lompat vertikal lalu mendarat berdiri (Q4). Untuk dive, aftermath-nya berbaring sampai klip selesai. Pemilihan frame dilakukan oleh `selectOptionAKeeperFrame(fase, bucket)`, dan sisi kiper ditentukan dari arah gerak fase.
- **SFX sentuhan (Q2).** Event stage baru `touch` dikirim dari sim clock (`stadiumStageController.ts`), diteruskan lewat `PixelStadiumStage` dan `useMatchFlow` sebagai `{ type: "ball_touch" }`, lalu ke cue prosedural `ball_touch` di `soundEngine.ts` (prioritas 1, cooldown 150 ms). Tidak ada fallback wall-clock untuk sentuhan. Watchdog kontak, impact, dan complete tidak berubah. Di `?debug=1`, klip pratinjau memutar SFX sentuhan dan kick serta mencatat `window.__fkStageEventLog`.
- **Pose dan bake.** `scripts/option-a-baker/poseTables.ts` menambah 36 frame striker/beruang baru, 2 frame jog yang ditulis ulang, 17 frame kiper baru, serta `set` dan `dive_low_l` yang ditulis ulang. Baker menapakkan frame darat ke telapak `idle_0` dan menapakkan kiper ke baris kaki `ready_0`. Ukuran sheet: striker dan beruang `1408×1760`, kiper `1152×1272`. Tiga kali bake menghasilkan file byte-identik (F8). Proof sheet tersimpan di `docs/pb04-revision-proof/proof-{human,bear,keeper}.png` dan dibuat dengan `scripts/option-a-proof-sheet.py`.
- **Nomor punggung (Task 2).** `ny` sekarang diturunkan dari landmark piksel final, yaitu baris jersey teratas di kolom nomor setelah squash, ditambah satu offset konstan per body (3 px untuk manusia maupun beruang). Untuk frame tegak tidak ada lagi nudge vertikal. Baker gagal keras bila offset tidak konstan atau panel 17×11 tidak penuh. Tes `pb04AnimationRevision.test.ts` mengukur landmark langsung dari PNG. Di browser, kerah, nomor, dan celana bergeser tepat 2 px bersamaan antara `idle_0` dan `idle_1`.
- **Lab.** `/animation-lab` kini memiliki "Production Clips": scrubber PixiJS untuk 18 klip dengan atlas asli (manusia/beruang, reduced motion, step per tick, lompat ke sentuhan/kontak/impact) serta galeri seluruh frame.
- **Penyimpangan dari spec (beserta alasan):**
  - Tinggi sheet kiper 1272 px, bukan 1260. Bucket 20 dinaikkan menjadi 28 px per baris agar `jump_reach` dan frame push/recover tetap menjaga clip guard 2 px.
  - Arah `jump_reach` diubah dari 160° ke 150° demi clip guard bucket 44.
  - Crescent `laces_smear` dinaikkan 8 px dengan r18.
  - Target lunge back-post +0.3, bukan +0.5, agar framing solver tidak menggeser striker.
  - Pendaratan smother walk-in di −0.95, sesuai fallback spec untuk beruang.
  - F6f diuji sejak striker melewati kedalaman kiper. Sebelum itu kotak boleh bersentuhan karena striker masih di depan, sehingga urutan layer tetap benar.
  - Lima klip dengan frame kontak baru (stab, laces, knuckle, chip, toe-tap) kini menaruh bola di sepatu Option A. Offset-nya disematkan di `OPTION_A_CONTACT_BOOT_DX`, dan tes T4 cutout lama dilewati untuk klip tersebut.
  - Waktu fase kiper ditulis sebagai ms timeline sebelum impact lalu dipetakan ke anim clock. Hasilnya sesuai dengan contoh "u = 0.33" pada spec.
  - Waktu tes `articulatedPixelRig` (palet striker) dinaikkan ke 20 s karena tes CPU itu berbagi core dengan cek sheet 75 frame. Assertion tidak diubah.
- **Verifikasi.** `pnpm typecheck && pnpm lint && pnpm test && pnpm build` lulus dalam satu rantai (31 file, 525/525). Hasil pemeriksaan Playwright Chrome (dev server):
  - `/?debug=1`, skin manusia: 18 klip selesai dengan 0 pageerror. Sentuhan tercatat pada sim 150/550 ms (walk-in) dan 50 ms (woodwork). Kontak walk-in jatuh pada tick pertama ≥ 1100 ms (1117).
  - Web Audio: oscillator mulai 0,1–4,4 ms setelah event stage. Satu oscillator untuk sentuhan dan `kick_tap`, dua untuk `kick_power`. Lead umumnya 5 ms, tetapi sentuhan pertama walk-in terjadwal 0,3 ms di masa lalu saat konteks baru dibuka. Frekuensi cue tidak bisa dibaca dari hook karena recipe memakai automation, dan suaranya tidak didengar.
  - Desktop 1440 px dan mobile 390 px tanpa scroll horizontal. Nomor punggung saat idle bergeser tepat 2 px bersama kerah dan celana.
  - `/animation-lab` "Production Clips": seluruh 18 klip untuk manusia dan beruang ditinjau pada 5 beat (t=0, ancang-ancang, kontak, impact, impact+300), ditambah cek reduced motion `laces_smear → laces_smear_clean`. Inspector memakai atlas, timeline, dan cache recolor yang sama dengan stage, tetapi bukan `StadiumStageController`.
- **Belum diverifikasi atau catatan:**
  - Persetujuan pengguna atas proof sheet belum ada; pengguna meminta implementasi penuh dalam satu putaran.
  - Beruang belum dirender lewat stage controller produksi; percobaan memasang skin beruang lewat localStorage tidak berhasil. Beruang hanya dicek lewat tes dan inspector.
  - Bola pada frame kontak baru hanya sejajar sumbu x dengan sepatu Opsi A (±3 px). Secara vertikal, pusat bola 11–15 px di atas titik sepatu stab/laces, karena bola 0,5 m di depan striker sementara sepatu dekat rumput. Tes membatasi selisih ini maksimal satu diameter bola.
  - Posisi horizontal nomor mengikuti probe dada. Saat idle tidak bergeser. Relatif terhadap tengah panel jersey, posisinya berubah ±2 px pada lari/sprint dan ±4 px pada chop, simetris pada pasangan mirror. Ini tidak disematkan tes.
  - Di mobile, pelat striker kiri-bawah menutupi sebagian kiper walk-in yang berbaring di kiri (650–1000 ms).
  - `?debug=1` kini memutar SFX sentuhan dan kick untuk klip pratinjau dan menambah entri ke `window.__fkStageEventLog` tanpa pernah dikosongkan (khusus debug).
  - `scripts/option-a-proof-sheet.py` butuh Pillow.
  - 404 `/art/lab/option-a-curler-human_10.png` di lab sudah ada sebelum sesi ini.
  - Uji perangkat fisik iOS/Android masih terbuka.

## 1. Perbaikan audit Phase 1 (11 Desember 2026)

- Playback menggunakan callback kontak/impact dan cadangan waktu dari timeline klip. Stage menjalankan animasi terakhir yang menunggu inisialisasi dan menerapkan tema baru setelah klip selesai atau di-reset. Controller melepas resource milik instansinya saat boot gagal atau komponen dilepas. Lihat `src/engine/stage/stadiumStageController.ts` dan `src/components/match/useMatchFlow.ts`.
- Tampilan stage menyesuaikan bezel pada skala di bawah 1× dan mengulang fit setelah input blur atau viewport berubah. Timer pelat kickoff mengikuti visibilitas pelat. Tombol dan kontrol interaktif mempertahankan perilaku tombol Space. Lihat `PixelStadiumStage.tsx`, `fitStage.ts`, `MatchScreen.tsx`, dan `timing.ts`.
- Token sesi menjaga UI dari hasil start, submit, hint, dan advance yang sudah ditinggalkan. Jam Daily memakai waktu yang diserialisasi dari server saat SSR serta tanggal dan header HTTP `Date` dari daily-status. Respons rollover mengoreksi tanggal percobaan berikutnya. Forfeit tanpa jawaban tercatat dengan 0 Krill Coins dan 0 tambahan streak. Lihat `src/app/page.tsx`, `FootballKrillionShell.tsx`, `useUtcDayClock.ts`, `dailyHelpers.ts`, `apiClient.ts`, dan `apiTriviaRepository.ts`.
- Desain (Opus): pelat striker (`EquippedStrikerPlate.tsx`) dibatasi ke separuh kiri stage agar tidak menutupi sprite striker di tengah. Di mobile tampil satu baris ringkas (rarity + nama); badge Sample dan baris bonus disembunyikan karena sudah tampil di kartu mode. Dicek visual di 390×844 dan 1280×800.
- Audio menunggu preferensi mute, mendengarkan `touchstart` untuk unlock, dan membuat ulang konteks yang sudah ditutup. Lihat `src/engine/audio/soundEngine.ts`.
- `pnpm typecheck && pnpm lint && pnpm test && pnpm build` lulus dengan 30 file tes dan 494/494 tes. Regresi ada di `pb05UiAndAudio.test.tsx`, `stadiumStageLifecycle.test.tsx`, `fitStage.test.ts`, dan `soundEngine.test.ts`.
- Smoke test Chrome via Playwright lulus pada desktop WebGL dan viewport mobile 360 px dengan DPR 1. Klip selesai sesudah pergantian tema, pelat kickoff hilang saat waktu jawab masih berjalan, stage muat di bezel, dan Daily mulai dengan tanggal server saat jam perangkat maju 25 jam. Pemeriksaan terakhir menghasilkan 0 error halaman atau konsol.
- Uji audio pada perangkat iOS Safari dan Android Chrome serta pemeriksaan stabilitas 60 FPS masih terbuka sebelum penutupan PB05.

### Sinkronisasi SFX, banner, dan animasi tembakan

- Timer berbasis waktu nyata mengirim SFX sebelum klip mencapai kontak atau impact setelah jeda frame. Simulasi PixiJS tetap dibatasi 50 ms per frame. Selama klip bergerak, callback kontak, impact, dan complete menentukan waktu SFX, banner, dan reveal.
- `StadiumStageController` menyediakan waktu simulasi melalui `PixelStadiumStage` dan `FootballKrillionShell`. `useMatchFlow` memakai timeline cadangan saat renderer gagal, menunggu satu durasi klip saat boot, dan memeriksa kemajuan tiap 1 detik. Klip yang macet, tidak mulai, atau terjeda akibat tab tersembunyi dibersihkan sebelum reveal dituntaskan. Saat tab tersembunyi, jeda baca hasil baru diteruskan setelah tab kembali terlihat.
- Regresi di `pb05UiAndAudio.test.tsx` dan `stadiumStageLifecycle.test.tsx` mencakup gol dan miss dengan jeda 300 ms, fallback tanpa renderer, kegagalan boot, klip macet, dan tab tersembunyi. `pnpm typecheck && pnpm lint && pnpm test && pnpm build` lulus dengan 30 file dan 500/500 tes pada pengulangan. Percobaan pertama terkena timeout 5 detik pada tes palet rig yang sudah ada.
- Chrome lokal dengan jeda frame terukur 283–285 ms memverifikasi gol di desktop dan miss pada viewport 390 px. Cue diterima audio engine dalam 0,6 ms dari callback stage, dan banner masuk ke DOM dalam 9–18 ms dari impact. Web Audio melaporkan `baseLatency` 5,3 ms dan `outputLatency` 24 ms. Cue tetap dijadwalkan dari callback stage karena penjadwalan lebih awal memerlukan prediksi frame. Latensi yang terdengar pada iOS, Android, dan Bluetooth masih perlu diukur pada perangkat fisik.

## 2. Ringkasan Sesi Sebelumnya (10 Desember 2026)

### Tujuan Sesi
1. Merespons seluruh feedback uji browser pengguna terhadap PB04:
   - Memperbaiki dropdown autocomplete desktop yang terpotong oleh container kartu kanan.
   - Menghilangkan kotak `Era ·` yang redundan & terpecah baris (hanya menampilkan `Rules` 1 baris bila ada aturan tambahan yang belum disebut di pertanyaan).
   - Merombak panggung 64-bit `640×360` ke **sudut kamera Back View** (belakang punggung striker menghadap lurus ke gawang & kiper, nomor punggung bold `7×9`, gawang 100% pas di garis gawang horizontal, dan 5 jarak tier gol benar-benar berbeda dari dalam kotak 6 yard hingga lingkaran tengah).
   - Membuat aset **Beruang asli ber-jersey pemain** (`bear-backview.png`, bukan manusia bertelinga beruang) dan mencatatnya di `.agent/PRD.md`.

### Yang Sudah Selesai
1. **Perbaikan UI (`codex/gpt-6.2-sol`, `medium`):**
   - `src/components/match/AnswerCombobox.tsx`: dropdown desktop kini berkembang rapi di dalam kartu di bawah input (seluruh 6 saran terlihat & dapat diklik penuh tanpa terpotong `clip-path`, sementara sheet mobile tetap membuka ke atas).
   - `src/components/match/PromptCard.tsx`: menyembunyikan catatan era yang sudah jelas di teks pertanyaan dan menampilkan aturan tambahan khusus dalam label **`Rules`** 1 baris rapi.
2. **Spec Matematis Back View (`claudeAgent/claude-opus-5-5`, `high`):**
   - `docs/pb04-backview-stage-spec.md`: kamera perspektif 3D Back View (`camY = 2.9m`, `f = 400`, `horizonY = 176`), 1 fungsi `projectPitch()` untuk seluruh garis lapangan, gawang, kiper, striker, dan bola, serta 5 jarak tier gol tegas (*Tap In* `<5.5m` → *Inside Box* `10.5–13.5m` → *Outside Box* `19.5–22.5m` → *Screamer* `27–32m` → *Half Field* `50–52.5m`).
3. **5 Aset PNG 64-Bit Back View Nyata (`public/art/`):**
   - `public/art/stadiums/matchday-backview-backdrop.png` (`640×176`), `christmas-backview-backdrop.png` (`640×176`)
   - `public/art/sprites/striker-backview.png` (`96×128`), **`bear-backview.png`** (`112×128`, beruang grizzly asli ber-jersey & berekor!), `keeper-frontview.png` (`96×96`)
4. **Proyeksi 3D, Kamera & 18 Timeline Back View (`codex/gpt-6.2-sol`, `high`):**
   - `src/engine/stage/pitchProjection.ts`, `backViewCamera.ts`, `backViewTimeline.ts`, `assetManifest.ts`, dan 96 test matematis di `tests/engine/backViewProjectionAndTimeline.test.ts` (0 piksel drift tiang-garis di 1.302 posisi kamera).
5. **Integrasi Inti PixiJS v8 Back View + Articulated Fluid Limb Rig + Animation Polish `F1`–`F9` (`claudeAgent/claude-opus-5-5` + `antigravity/gemini-4-neon` + Playwright QA `codex/gpt-6.2-sol` `low`):**
   - `docs/pb04-animation-polish-spec.md`: diagnosis 9 akar masalah gerak dari 58 frame Playwright dan spesifikasi perbaikan penuh (`F1`–`F9`).
   - `articulatedPixelRig.ts`, `pixelArtFactory.ts`, `backViewTimeline.ts`, `stadiumStageController.ts`, `src/app/icon.svg`: penghapusan *double-swing* di 16/18 klip, *sagittal depth foreshortening*, pemindahan celana ke torso (bebas robek di paha Beruang & manusia), *auto-grounding* sepatu & *padded canvas*, tendangan salto *side-on* (≤84°), kontak sepatu-bola + *kick swoosh* & percikan, lengkungan tinggi diving kiper (`launch→rise→fall→land→slide→recover`), framing `camX` per aktor (kiper ≥70% terlihat di samping Beruang), serta favicon pixel krill `/icon.svg`.
6. **Prototipe Perbandingan Animasi `/animation-lab` — Opsi A vs Opsi B (`claudeAgent/claude-opus-5-5` + `antigravity/gemini-4-neon` + `codex/gpt-6.2-sol`):**
   - Halaman terisolasi `src/app/animation-lab/page.tsx` dan `src/prototypes/animation-lab/*` (memakai `three@0.187.0`) yang menampilkan perbandingan berdampingan (**Opsi A:** 2D multi-pose keyframe + 2D smear/squash vs **Opsi B:** 3D cel-shaded rig → grid pixel `640×360` dengan *1px outline*, *indexed palette*, toggle **12 FPS Stepped / 60 FPS Smooth**, dan toggle **Human `#10` ↔ Grizzly Bear `#9`**) untuk **Curler Kick** dan **Bicycle Kick** lengkap dengan *Play/Pause*, *Slow Motion*, *Scrubber*, dan *A/B Blink*.
   - `next.config.ts`: menambahkan `allowedDevOrigins` untuk akses Tailscale & LAN lokal.

### Verifikasi Nyata (PM)
| Pemeriksaan | Hasil | Detail |
| --- | :---: | --- |
| `pnpm typecheck` | **PASS** | 0 errors |
| `pnpm lint` | **PASS** | 0 errors, 0 warnings |
| `pnpm test` | **PASS** | **23 test files, 333/333 tests passed** (termasuk `T1`–`T8` PNG asli & `labCameraSync.test.ts`) |
| `pnpm build` | **PASS** | Next.js `16.5.1` standalone sukses (`/icon.svg` & `/animation-lab` ter-build bersih) |
| `git diff --check` | **PASS** | Bersih |
| Playwright WebGL Visual QA (`/`, `/?debug=1`, `/animation-lab`) | **PASS** | 0 `pageerror`, 0 error kompilasi shader WebGL; 16 timestamp perbandingan Opsi A vs B diverifikasi visual |

---

## 3. Blocker & Catatan Sesi 10 Desember
- Menunggu keputusan pengguna atas hasil perbandingan **Opsi A (2D Keyframe Sprite Sheet)** vs **Opsi B (3D Cel-Shaded → Pixel Grid)** di `/animation-lab` sebelum menerapkan upgrade rig ke 18 animasi utama PB04 (atau langsung lanjut ke PB05).

---

## 4. Langkah yang Direncanakan pada 10 Desember
1. Konfirmasi keputusan **Opsi A vs Opsi B** dari pengguna berdasarkan uji `/animation-lab`.
2. Jika dipilih Opsi B/A untuk PB04, terapkan ke 18 animasi + kiper; lalu lanjut ke **`PB05` (Daily Challenge & Casual Mode Dasar + Procedural Audio SFX)**.
3. Setelah **`PB05`** selesai (menutup **Phase 1**), jalankan **3-agent bug search paralel** (`claudeAgent/claude-opus-5-5`, `antigravity/gemini-4-neon`, `codex/gpt-6.2-astra`)!
