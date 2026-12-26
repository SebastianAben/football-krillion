# Session Handoff — Football Krillion

| Atribut | Nilai |
| --- | --- |
| Terakhir diperbarui | 26 Desember 2026 |
| Branch aktif | `main` |
| Fase saat ini | Phase 1 — `PB05c` S0–S12 selesai; bug hunt selesai, diperbaiki, dan di-commit (§0t); temuan visual A3–A5, A10–A12 sudah diperbaiki dan di-commit |
| PBI berikutnya | Phase 2: `PB06` selesai, `PB07` selesai (§0v), `PB08` selesai (§0w), `PB09` selesai (§0x); bug search 3 agent Phase 2 selesai (§0y); berikutnya `PB10`. Uji perangkat fisik `PB05` ditunda pemilik (24 Desember 2026), belum dijalankan |

---

## 0y. Bug hunt Phase 2, 3 agent (26 Desember 2026)

- **Agent:** server (`codex/gpt-6.3-astra`), layar (`claude-opus-5-6`), mesin animasi (`gemini-4-neon`, thought level high). 31 temuan: 9 server, 14 layar, 8 mesin. Semua diperiksa ulang PM; 30 diperbaiki.
- **Sengaja tidak diubah:** Daily tetap membayar koin walau semua jawaban terlambat, karena sesuai aturan tertulis.
- **Server:** koin Daily dibayar sekali per tanggal; match yang sudah dijawab penuh dibayar walau pemain keluar sebelum Full Time (`settlePlayedMatches`, dipanggil saat dompet dibaca); match disimpan sebagai `coinsPending` sebelum koin dibayar; hint yang diminta ulang di soal yang sama memberi teks yang sama; hint tidak lagi membocorkan jawaban lewat inisial yang diterima; pull ditolak kalau semua skin sudah dimiliki. `SERVICE_VERSION` 11, `WALLET_SERVICE_VERSION` 3.
- **Layar:** pull yang terputus diulang dengan id permintaan yang sama, jadi tidak membayar dua kali (`src/components/tabs/openPull.ts`, sessionStorage); hasil pull yang belum terlihat diputar saat kembali ke Gacha; skin tidak berubah di tengah match; keluar dari Casual atau Ranked mengirim `forfeit`; tombol Play terlihat penuh di HP pendek; fokus keyboard dan ketuk ganda di toko.
- **Mesin:** klip yang diminta saat skin baru masih menunggu sekarang menunggu kepala dan selebrasi skin itu; Reduced Motion di tengah klip tidak lagi menyisakan tekstur yang sudah dihapus atau layar kosong saat pause; kepala mascot tergambar saat stadion di-pause; tiap stadion punya jejak pelangi sendiri (`createSkinFx`).
- **Klip aktif yang berubah, disetujui pemilik (26 Desember 2026):** #15 tidak lagi menggambar mulut manusia di atas paruh Penguin dan Red Heron; #15 tidak lagi memutar suara Signature Celebration saat selfie, dan penutupnya 100 ms lebih pendek untuk skin yang signature-nya 1.500 ms; debu di #12 (Dino Blast, Boxer Imp) menghilang, tidak lagi macet sampai penutup selesai. Gambar: `docs/pb09-proof/bughunt-selfie-dust.png`.
- **Tes baru:** `tests/server/phase2BugHunt.test.ts`, `tests/engine/phase2BugHunt.test.ts`, dan tambahan di `tests/components` dan `tests/match`. Tidak ada golden yang berubah.
- **Pemeriksaan:** 104 file, 2.054 tes lulus; typecheck dan lint bersih; build lulus di salinan. Di Chrome pada build itu: skrip agent untuk layar diulang (tombol Play di 8 ukuran, pull terputus, hint hilang, keluar saat pull), dan dua match penuh dengan Wildcat (390×844 dan 1280×800) sambil Reduced Motion diganti-ganti, tanpa error.
- **Belum dijalankan:** Safari dan HP fisik. Skin yang diganti dari tab lain saat match hanya diperiksa di kode.
- **Git:** di-commit di branch `feat/pb09-casual-skin-bonuses`, di-push, dan di-merge ke `main` atas permintaan pemilik.
- **Berikutnya:** Phase 3 (`PB10`).

---

## 0x. PB09 selesai: bonus skin Casual dan jejak pelangi Mythic (26 Desember 2026)

- **Keputusan pemilik:** D1, D2, D4, D5, D6, D7 disetujui; D3 ditolak (Common tetap +0 untuk Tap In). Hint tanpa penalti dan tanpa inisial negara. Rincian dan hasil: `docs/pb09-casual-bonus-spec.md` §3 dan §6.
- **Dibangun:** hint baru (`src/engine/match/matchHint.ts`), poin upgrade sebagai Skin bonus, +10% koin untuk Legendary dan Mythic, Cool Blue +3% dan +2 detik, banner "RARITY UPGRADE", keterangan koin dari skin di Full Time, baris bonus di lobby HP. `SERVICE_VERSION` naik ke 10.
- **Bug yang diperbaiki:** hint Legendary terpakai tetapi tidak pernah tampil (ada sejak `27a0d34`).
- **Jejak pelangi Wildcat:** disetujui pemilik (26 Desember 2026) dan dinyalakan di `createSkinFx` (`src/engine/stage/skinFx.ts`), di semua mode. Bukti: `docs/pb09-proof/rainbow-desktop.png` dan `rainbow-phone.png`.
- **Pemeriksaan:** 102 file, 2.028 tes lulus; typecheck dan lint bersih; build lulus di salinan. Di Chrome: match penuh Mythic di 390×844, 844×390, 768×1024, 1280×800; lobby, soal pertama, dan hasil pertama di 320×568 dan 390×520; hint di enam ukuran. Tidak ada golden yang berubah.
- **Belum dijalankan:** Safari dan HP fisik.
- **Git:** di-commit di branch `feat/pb09-casual-skin-bonuses` atas permintaan pemilik, lalu di-merge bersama §0y.
- **Berikutnya:** bug search 3 agent Phase 2, selesai di §0y.

---

## 0w. PB08 selesai: dompet server, gacha, Shard Shop, Locker Room (25 Desember 2026)

- **Disetujui pemilik:** D1–D8 di `docs/pb08-gacha-spec.md`. Pemilik mencoba hasilnya, memberi satu temuan (suara, di bawah), lalu meminta commit. Gambar dan rekaman: `docs/pb08-proof/game-*`.
- **Dompet:** `src/server/wallet/`, file `.data/wallets.json` (cadangan `.bak`), satu dompet per id perangkat. File yang tidak terbaca tidak pernah ditimpa; semua perubahan ditolak dengan 503. Server juga menyimpan id perangkat di cookie `fk_device_id`.
- **Koin match dibayar server** saat match selesai, sekali per match. Kalau gagal, match ditandai `coinsPending` dan dibayar saat dompet dibaca lagi. `localSkinInventoryRepository` dihapus; koin lamanya dipindah sekali lewat `/api/wallet/import`.
- **Celah yang ditutup:** skin yang tidak dimiliki diganti server saat match dibuat; keluar lebih awal tidak memberi 20 koin.
- **Gambar lorong:** `src/engine/tunnel/` (`art.ts` melukis, `cast.ts` memuat pemain, `reveal.ts` jadwal, `player.ts` memutar). Tidak ada sheet baru di `public/`, dan klip lama tidak disentuh.
- **Halaman:** `GachaPage`, `GachaReveal`, `LockerRoomPreview` di `src/components/tabs/`. Tombol selebrasi di Locker Room memutar klip #12 di stadion.
- **Alat uji:** `?debug=1` di lobby punya "Unlock all skins", "+1,000 coins, +500 shards", dan "Reset wallet" (hanya development, atau server dengan `FK_DEV_TOOLS=1`).
- **Pemeriksaan:** 99 file, 1.989 tes lulus; typecheck dan lint bersih; build lulus di salinan. Di build itu: 4 pull pertama, id permintaan yang sama tiga kali (dibayar sekali), hapus data browser (koleksi kembali lewat cookie), pemain lama dengan 5.000 koin (jadi 2.000), satu Daily dan satu Casual penuh (100 dan 20 koin). Ukuran layar 320×568, 375×667, 390×844, 768×1024, 844×390, 1280×800, 1920×1080 di Chrome.
- **Nilai tes yang berubah karena aturan koin:** `casualBonus.test.ts` (Daily +80) dan `phase1BugFixes.test.ts` (keluar setelah satu jawaban salah: 0 koin). Tidak ada golden yang berubah.
- **Temuan pemilik (suara terlalu cepat):** melodi reveal dulu berbunyi saat rarity muncul, 0,2–0,65 s sebelum pemainnya terlihat, dan sorakan mendahului puncak selebrasi. Sekarang melodi berbunyi saat pemain keluar, dan sorakan mengikuti jadwal selebrasi. Build di salinan diulang setelah perubahan ini: alur penuh lolos dan waktu suara diukur lagi di ukuran desktop dan HP.
- **Belum dijalankan:** Safari dan HP fisik.
- **Batas yang diketahui:** pindah browser atau HP berarti dompet baru sampai `PB10`; beberapa server yang berbagi satu file tetap ditunda (B11, B12, B14).
- **Berikutnya:** `PB09` (bonus skin di Casual).
- **Catatan Gomes** di `data/trivia-drafts/audit-B04-B07-B08-B09.md` dihapus atas permintaan pemilik di thread PB07; keputusannya tetap: Gomes tidak termasuk jawaban.
- **Git:** di-commit di branch `feat/pb08-locker-room-gacha` atas permintaan pemilik. Di-merge ke `main` atas permintaan pemilik.

---

## 0v. PB07 selesai: 14 skin dan 14 Signature Celebration (25 Desember 2026)

- **Disetujui pemilik:** semua usulan di `docs/pb07-roster-signature-spec.md` dan semua gambar (percontohan, kelompok 1, kelompok 2). Bukti di `docs/pb07-proof/`; `roster-14.png` menunjukkan semua skin.
- **Terpasang:** 14 skin di klip dan Locker Room, masing-masing dengan selebrasi sendiri di #10–#14. #15 tidak berubah.
- **Data skin:** `src/repositories/local/skinRoster.ts` (`SKIN_ROSTER`, pengganti `SYNTHETIC_FIXTURE_SKINS`). Empat skin pertama tetap memakai id `fixture-skin-*` karena tersimpan di perangkat pemain dan server. Label "Sample" dan `SYNTHETIC_FIXTURE` untuk skin sudah dihapus.
- **Locker Room:** hanya daftar skin yang digulir (`.locker__list`); pemain dan teks bonus selalu terlihat di HP tegak, tablet, dan desktop. Di HP mendatar panel kanan digulir utuh seperti sebelumnya.
- **Tombol Back di Locker Room (permintaan pemilik):** pojok kiri atas gambar ruangan, kembali ke menu utama. Tombol DEBUG (`?debug=1`) disembunyikan di Locker Room, Gacha, dan Leaderboard karena menutupi tombol itu.
- **Kotak "Rules" di soal:** label sejajar tengah saat aturannya lebih dari satu baris (temuan pemilik saat uji HP).
- **Uji di HP lewat Wi-Fi:** server dev di port 3000 menolak skrip karena IP Wi-Fi saat ini tidak ada di `allowedDevOrigins`; pakai build di salinan (port 3919, sekarang mati).
- **Cara kerja signature:** pose di `scripts/option-a-baker/signaturePoses.ts` (awalan `sig_`), jadwal di `signatureRegistry.ts`, pemuatan di `signatureSheet.ts`. Tanpa sheet, skin memakai selebrasi biasa. #13 dan #14 mulai dari shot penutup.
- **Menambah skin:** kepala di `scripts/option-a-baker/mascotHeads.ts`, `bake-option-a.mjs --head <kepala>` (atau `--signature` untuk pose saja), `scripts/locker/bake.mjs <kepala>`, warna wajah di `faceOverlay.ts`, lapisan di `skinAppearance.ts`, daftar `SHIPPED_MASCOT_HEADS` dan `SHIPPED_SIGNATURES`, lalu `SKIN_ROSTER`.
- **Pemeriksaan:** 92 file, 1.924 tes lulus; typecheck dan lint bersih; build lulus di salinan. Ke-14 skin dibuka di Locker Room build itu (1280×800 dan 390×844) tanpa error. Bake ulang semua 134 file sheet sama persis dengan `public/`. Nomor striker tidak pernah kembar dengan rekan setimnya untuk semua nomor di roster. C1–C12 lolos tanpa pengecualian baru (tetap hanya Imp di #9).
- **Klip lama sebelum/sesudah** (4 skin lama, 18 klip, selebrasi biasa): 33 dari 4.104 frame di HP dan 6 dari 4.104 di desktop ditandai berbeda. Pengulangan 11 frame HP menunjukkan variasi acak (fase napas pemain diam, goyangan jaring) yang juga muncul antar putaran versi lama. Frame desktop tidak diulang satu per satu.
- **Ekor keluar dari siluet manusia di dua pose:** Dino Blast 10 px, Blue Lion 6 px (batas khusus di `mascotSheets.test.ts`).
- **Belum diperiksa:** pemilik mencoba build ini di HP-nya dan menyatakan sudah oke; model HP dan browser tidak dicatat, jadi Safari dan daftar uji perangkat `PB05` belum dianggap lulus.
- **Git:** branch `feat/pb07-skin-roster-signatures`, di-merge ke `main` atas permintaan pemilik.
- **Langkah berikutnya:** PB08 (gacha, shard, filter kategori). Nilai shard Common (10) masih sementara.

---

## 0u. PB06 selesai (25 Desember 2026)

- **Spec:** `docs/pb06-modular-skin-rig-spec.md` (§10 = hasil akhir); gambar bukti di `docs/pb06-proof/`. Pemilik menyetujui semua 5 rekomendasi (§9).
- **Aktif di klip:** nomor NPC di semua klip (3×5 di `b44`, 4×7 di `b68`, angka penuh di `b96`; PRD §5.1a disesuaikan).
- **Terpasang tanpa perubahan tampilan:** `skinAppearance.ts`, hook signature (`signatureRegistry.ts` kosong, isi di PB07), hook efek (`skinFx.ts` kosong).
- **Kepala Imp dan Wildcat aktif** di klip dan Locker Room (disetujui pemilik): sheet di `public/art/sprites/option-a/{imp,wildcat}/` dan `public/art/locker/seated-{imp,wildcat}.png`, sakelar `SHIPPED_MASCOT_HEADS`. Nomor tidak pernah tergambar di kepala (`keepNumbersClear.mjs`). Aturan C1–C12 lolos, kecuali satu pengecualian baru: Imp di #9 menutup 25,1% gawang di awal klip, batas 25,0% (`imp-clip9-exception.png`, dikunci di `mascotSheets.test.ts`).
- **Mata melayang saat lari dan menendang dihapus** (#1, #2, #4–#12, #16–#18, disetujui pemilik): `floating-eye-before-after.png`. Pose tampak belakang kini tanpa wajah.
- **Diperbaiki atas persetujuan pemilik:** wajah kosong pada pose tangan ke atas (`celebrate_point`; #1, #4–#6, #10–#12) dan potongan wajah melayang di awal selebrasi (#4, #7, #10, #11). Tes `raisedArmFace` dan `faceOnHead`. Dibanding versi sebelumnya, 62 dari 2.052 frame sampel berubah, sama di 1280×800 dan 390×844, semuanya di klip tersebut.
- **Pemeriksaan repo:** 90 file, 1.801 tes lulus; typecheck dan lint bersih.
- **Belum diperiksa:** bake Option A default belum dibandingkan ulang setelah perubahan baker (sheet yang dipakai game tidak berubah). HP fisik dan Safari ditunda pemilik. Build lulus di salinan, tidak dijalankan di folder repo.
- **Langkah berikutnya:** PB07 (roster skin dan isi signature).

---

## 0t. Bug hunt 4 agent (24 Desember 2026)

Agent: opus 5.6 xhigh (A: stage, animasi, UI), astra (B: server, alur match), sol (C: data, penyimpanan), neon (D: performa, efek). Tes regresi: `tests/match/bugHuntFlow.test.tsx`, `tests/server/bugHuntServer.test.ts`, `tests/components/bugHuntUi.test.tsx`, `tests/engine/pb05c/stageLoading.test.ts`.

- **Keputusan pemilik:** Daily yang terputus bisa dilanjutkan (`POST /api/matches/[matchId]/resume`, tombol "Resume Daily", waktu tetap berjalan di server; spec PB05 §1.2). Kembang api selebrasi cold shrug dimunculkan (#13–#15): tiga cincin, di bawah HUD dan di atas papan iklan.
- **Server dan alur:** `/complete` selalu gagal 400 karena body kosong (jawaban langka tidak pernah muncul); request tanpa batas waktu; match yang selesai di tab lain membuat layar macet; waktu jawab bertambah setelah retry; hint, jawaban kosong, stage error, dan "Play again" yang berkedip ke lobi.
- **Data dan penyimpanan:** dua alias stadion yang bisa dipilih tetapi ditolak; pengaturan saling menimpa; koin/suara antar tab; riwayat lokal rusak; batas memori.
- **UI:** lobi HP landscape tidak menampilkan tombol Play; nama hasil terpotong di HP; Enter mengirim saran yang tidak dipilih; Enter ditahan melewati hasil; tombol Retry WebGL tertutup lobi; dua navigasi sekaligus di tablet; fokus keyboard hilang setelah keluar; target sentuh kecil; laporan jawaban gagal tanpa pesan.
- **Stage:** lapangan kosong satu frame saat resize; reduced motion di tengah klip/selebrasi; kilat kontak hilang di 30 fps; status "error" setelah pulih.
- **Temuan visual, diperbaiki dan disetujui pemilik (tes `tests/engine/pb05c/effectsInView.test.ts`):**
  - A3: papan LED selalu di `npcBehindGoalLayer`, jadi di belakang gawang dan pemain di semua klip.
  - A4: lapangan, tribun, dan LED punya 8 kolom cermin di kiri dan kanan (`STAGE_EDGE_PAD`, digeser dengan `pivot.x`). Pengukuran di 1280×720, 1920×1080, 844×390, dan 390×844: tidak ada tepi kosong lagi.
  - A5: kembang api Screamer Natal memakai penempatan yang sama dengan selebrasi. Santa digambar ulang berwarna (disetujui pemilik, PRD §7 disesuaikan), melintas sekali saat selebrasi Half Field tepat di bawah HUD; di HP sebagian lewat di belakang papan hasil, dan di HP landscape #13 dan #15 ia tidak muncul karena di sana hanya terlihat rumput. Kilat aurora kini cahaya di atas tribun, di belakang pemain.
  - A10/A11: satu pembuat papan LED (`buildLedPulseBanner`) dengan huruf 3×5 yang berulang sampai penuh.
  - A12: salinan confetti beku dihapus; kembang api #14 berjalan sampai selesai.
  - Perbandingan 8.172 frame per ukuran dengan `27a0d34` (390×844 dan 1280×800): yang berbeda hanya frame LED, efek Natal, confetti akhir, dan guncangan kamera.
- **Sengaja ditunda ke fase database:** B11, B12, B14 (beberapa server berbagi satu file JSON) dan masa simpan laporan. Tidak diperbaiki: B8 (jalur lokal yang tidak dipakai aplikasi), B20 (teoretis), D8 (koin bila `/complete` Casual gagal).
- **Tes:** 80 file, 1.669 tes lulus (tes opsi blend Q10 dihapus). Sebelum perbaikan visual: 1.654 lulus, termasuk dua kali saat CPU sengaja dibebani. Tes palet striker di `articulatedPixelRig` sempat melewati batas 20 s saat mesin sibuk; batasnya kini 60 s, asersi tidak berubah.

## PB03a Tahap 1 — Persiapan kurasi (18 Desember 2026)

- Pengguna mengonfirmasi ≥120 soal English dan ≥8 per kategori untuk setiap mode inti. Tahap 2 (200) masih usulan. Status di `.agent/implementationPhases.md` menjadi `in_progress`.
- `docs/trivia-curation-guide.md` dan `docs/pb03a-batch-plan.md` berisi alur audit serta 9 batch × 10 topik DRAFT. Belum ada jawaban baru. JSON, loader, dan seed tetap v1.0.0 untuk bank 35 soal, 434 jawaban dan 449 entitas.
- `tests/server/curatedDatasetIntegrity.test.ts` memeriksa sumber, tanggal, penanda draft, ID, seed, entitas, alias per kategori jawaban dan cakupan per mode. Batas aktif 35/2. Aktifkan `ENFORCE_PB03A_STAGE_ONE` (120/8) saat batch terakhir masuk.
- Regresi awal 938/939. Tes Natal di `tests/server/serverTriviaService.test.ts` gagal terpisah karena pengecualian Daily tanggal berjalan. Fixture kini menyisihkan tiga soal Natal untuk Casual dan Ranked. Hasil akhir `pnpm typecheck && pnpm lint && pnpm test` lulus (43 file, 940/940). Build, seed DB dan uji tiga match belum dijalankan dalam tahap persiapan.
- Berikutnya kumpulkan sumber per topik, audit independen dengan model berbeda, catat hasil per soal, lalu masukkan hanya yang lulus dan naikkan versi dataset.

## 0r. PB05c S5 & Audit Transfer B09 (19 Desember 2026, sore)

- **PB05c S5 selesai** (Opus). Pipeline produksi hybrid PixiJS ada di `src/engine/stage/hybridPixi/` (renderer, director, pitch variable-horizon, FX, debug overlay, hook nomor punggung placeholder untuk PB06), plus `hybrid/clipDirector.ts` & `hybrid/hybridRollout.ts`. Controller produksi punya seam `ClipDirector`; `HYBRID_CLIPS` masih kosong sehingga game tidak berubah. `/?debug=1&hybrid=all` memaksa semua klip ke jalur hybrid. Tab lab keempat "Hybrid Production" (`src/prototypes/animation-lab/HybridProductionTab.tsx`).
- Verifikasi PM: typecheck/lint PASS, 54 file / 1156 tes. Golden/hash tidak diregenerasi. Screenshot: `/private/tmp/fk-pb05c-s5/` (59 file). Tabel per-klip S4: `/private/tmp/fk-pb05c-s4/per-clip-table.md`.
- **Belum dikerjakan:** atlas tekstur, prewarm GPU, eviksi cache per klip (S11; sementara cap 128 key + LRU). Belum di-QA: beruang lewat Locker Room (S10), reduced motion in-game, profil CPU throttle 4×.
- **Ketidaksesuaian spec:** bentuk `ClipDirector` = `sample()` + `apply()` (host memancarkan event, skip lewat `end()`); modul Pixi di `hybridPixi/` bukan `hybrid/`; idle frame tidak memakai marking hybrid (aturan produksi tidak berubah menang atas §2.4); turf dari scanline produksi; baseline 940 tes di §0 basi.
- **Yang perlu direview pemilik di tab lab:** #7 kedalaman tembok & framing striker (margin striker 0 px pada #7/#8-beruang belum ditelusuri); #10 dolly & near miss (skala badan 1,24 vs cap 1,25 — cek shimmer); klip tanpa squad (T5/miss, keeper T5 kecil di wide; #9/#14/#15 hanya figur gimmick); margin tipis (keeper header-chip 0,6 px, keeper banana 0,4 px saat RM, #3 headroom gawang 0 px); toggle Q10 potong vs blend 200 ms, RM, Natal.
- **Audit B09:** Newcastle & Tottenham PASS; Chelsea PASS setelah re-audit koreksi (codex/gpt-6.3-astra); Everton HOLD (status Hewelt/Virgínia: U23 atau kiper senior?); Liverpool (Awoniyi) & Brighton (Sima, Adingra) HOLD — semuanya menunggu keputusan pemilik soal pemain berstatus ambigu; Man City & West Ham masih hold lama. Jika 3 yang bersih digabung: 120 soal, transfer 7 (gate butuh ≥8). Belum digabung.
- **20 Desember 2026 — keputusan pemilik:** framing selebrasi #10 dibiarkan; **D2a** lintasan curl khusus hybrid untuk #7 (override di `hybrid/ballTrack.ts` `sampleHybridBallFlight`; tinggi/kedalaman/waktu tidak berubah, golden aman; versi pertama (lewat kiri tembok, tekuk ke kanan) DITOLAK pemilik karena terlihat seperti trivela; versi kedua = curl kaki-dalam kaki kanan: meluncur ke kanan melebar di luar tiang jauh (839–1071 ms), hook-back 1,46 m ke kiri masuk pojok kanan atas, lewat sisi kanan tembok; ada tes regresi anti-trivela; #12 tetap jalur produksi). Bukti: `/private/tmp/fk-pb05c-curl2/`. Verifikasi PM: 55 file / 1167 tes. **Keterbacaan bola jauh (hybrid saja):** trail tidak lagi digambar di atas bola; sprite bola jauh baru (outline gelap, inti putih, highlight, footprint sama 6×6/8×8); trail makin tipis/pucat dengan jarak dan hilang di ukuran terjauh (`HYBRID_TRAIL_POINTS_BY_SIZE[5]` bisa diaktifkan lagi). File baru `src/engine/stage/hybridBallLook.ts` (di root stage, belum tercakup tes boundary modul murni — pertimbangkan pindah ke `hybrid/`). Verifikasi PM: 56 file / 1197 tes. Bukti: `/private/tmp/fk-pb05c-ballread/`. **Lanjutan 20 Des (codex/gpt-6.3-astra):** trail 5 titik pucat 1 px saat bola melengkung (#7, #12); backflip #10 jadi salto penuh 360° monotonik (16 pose baru per skin, legacy + hybrid, durasi/cue sama); banner tipe gol (`StageBanner`) dipindah ke tengah atas, ringkas, 8 px di bawah HUD. Verifikasi PM: 56 file / 1204 tes, golden & hash legacy tidak berubah. Bukti: `/private/tmp/fk-pb05c-trail-flip/`. **Knee slide T3 (#7/#8/#9, opsi A pemilik, codex/gpt-6.3-astra):** 10 pose baru per skin (lari → jatuh ke lutut → seluncur condong ke belakang tangan terbuka → berhenti → berdiri → tangan ke atas), percikan rumput/salju dari lutut, laju melambat; `bicycle_land` tidak dipakai lagi; LED #8 kini lewat di belakang striker. Hanya literal `legacyFingerprint` berubah (spray #7/#8), golden C12 tetap. Verifikasi PM: 56 file / 1211 tes. Bukti: `/private/tmp/fk-pb05c-kneeslide/`. Menunggu review pemilik sebelum commit. **Menunggu review pemilik di lab sebelum commit.**
- QA Playwright S5 (codex/gpt-6.2-sol): 54 kasus, 0 error console, 0 WebGL hilang; laporan `/private/tmp/fk-pb05c-s5-qa/report.md`. Laci debug mobile menutupi tombol Play Casual (hanya `?debug=1`).
- Trivia: aturan pemilik baru — pemain berstatus ambigu skuad muda/senior DIHITUNG (dicatat di curation guide). Everton (+Virgínia) & Brighton (+Sima, +Adingra) dikoreksi dan lolos re-audit Astra. **Merge v1.1.2:** 122 soal / 1468 jawaban / 945 entitas, transfer 9; `ENFORCE_PB03A_STAGE_ONE = true` dan lulus (diverifikasi PM, 1166 tes). Masih HOLD: Liverpool (jam registrasi Allan 1 Sep 2015 tidak diketahui), Man City, West Ham.
- **Commit fdd189a (20 Desember 2026)** atas persetujuan pemilik: S0–S5, curl #7, bola jauh + trail, backflip, knee slide, banner atas, bank v1.1.2, alias kontekstual. Berikutnya: S6 (Wave A: #8, #9, #11, #12) dan S10 paralel.

## 0s. PB05c S6 Wave A & S7 Wave B — selesai dan aktif (22 Desember 2026)

- **Status terkini:** pemilik menyetujui Wave B 22 Des (visual #4–#6 & #16–#18, plus pengecualian C1: tiga pemain pendukung per klip #4–#6 hanya terlihat di layar lebar). S7 mengaktifkan 12 klip: #4–#12, #16–#18. Sejak S9 (di bawah) seluruh 18 klip aktif. Catatan "menunggu review" di bawah adalah riwayat.
- **Q10 diputuskan pemilik (24 Desember 2026):** kamera potong langsung ke lensa klip, tanpa blend. Opsi blend dihapus dari kode dan lab.
- **Keputusan pemilik (24 Desember 2026):** uji perangkat fisik PB05 **ditunda** (belum lulus, belum dijalankan). Kurasi trivia: pemain pinjaman **dihitung**; halaman skuad/profil di situs resmi klub sah sebagai bukti; HOLD hanya untuk sengketa tanggal/jendela transfer. Dicatat di `docs/trivia-curation-guide.md`.
- **Trivia v1.1.3 (audit independen Gemini Neon high: 7/7 PASS, satu koreksi koma):** tujuh soal transfer kini "permanent or loan signing". Sepuluh jawaban pinjaman ditambahkan: Raya; Falcao; Bale, Carlos Vinícius, Gollini, Lenglet; Zouma, Sidibé; Colwill, Fati. Man United dan Newcastle tidak punya pinjaman tim utama baru di jendelanya. `hintEra` Romero, Gomes, Hall pindah ke tahun pinjaman. Donkor (U23) dan Ighalo (di luar jendela) tidak dihitung. 122 soal / 1.478 jawaban / 954 entitas.
- **Bocoran jawaban diperbaiki:** `cutoffNote` tampil sebagai baris "Rules" saat pemain menjawab, dan sembilan soal menyebut nama jawabannya sendiri (lima transfer, Piala Kaisar, Liga Champions, Libertadores 2019, stadion 1998). Sisa: empat soal negara masih memuat "Germany includes West Germany". Nama dipindah ke akhir `sourceNote` ("Curation decisions"), yang tidak dikirim ke client. Tes baru di `curatedDatasetIntegrity.test.ts` menjaga soal pemain, pelatih, dan klub.
- **Trivia v1.1.4 (25 Desember 2026, audit Gemini Neon high, koreksi diterapkan):** atas persetujuan pemilik, Liverpool dipersempit ke 2016–2017 (10 jawaban) dan West Ham ke 2018–2019 (15), sehingga sengketa Allan dan Souček hilang. Man City 2016–2018 (22) masuk setelah riset per pemain lewat laporan tahunan klub dan daftar retained Premier League. Ivan Ilić dikeluarkan (baru terdaftar 2019/20). Claudio Gomes dan Bernabé dikeluarkan berdasarkan halaman klub yang hanya terbaca lewat kutipan pencarian (situs mancity.com menolak akses otomatis). 125 soal / 1.525 jawaban / 998 entitas, transfer 12.
- **Preferensi pemilik dari review:** pemain harus menyebar, bukan bergerombol; NPC dan striker harus proporsional (`plantScale` ≥ 55 px/m); asal bola harus terlihat (umpan dari rekan yang tampak, juga di HP).

- Squad #8, #9, #11, #12 dibuat (Opus, setelah 2 percobaan terputus limit). Harness C1–C12 hijau, 56 file / 1255 tes (diverifikasi PM). Belum di-commit, `HYBRID_CLIPS` masih kosong. Bukti: `/private/tmp/fk-pb05c-s6/`.
- Butuh persetujuan pemilik: #8 pin C2 untuk striker beruang (22,14 % vs batas 21,5 %); #9 tiga pin (C1 slider 9 px di luar crop ponsel, C2 closing pair 25,0/30,7 %, C3 jenis pin baru: closing pair boleh menutup garis pandang ke pojok sasaran sampai 8,32 px). Alternatif #9: geser posisi produksi `t3_closing_pair` (mengubah tampilan legacy).
- Catatan visual: #8 kamera rendah dari S4 membuat lapangan antara bola dan gawang kosong dan striker besar di tengah.
- **Keputusan pemilik 20 Des:** pin #8 & #9 disetujui (dicatat di spec §0a/§4.5); kamera #8 ditinggikan (camY 0,95 → 3,31 m, horizon 274 → 190 px; pin C2 beruang #8 tidak diperlukan lagi, 20,5 %). **`HYBRID_CLIPS` aktif: #7, #10, #11, #12** (live di game). #8/#9 menunggu review kamera #8. Verifikasi PM: 56 file / 1261 tes. Bukti: `/private/tmp/fk-pb05c-s6b/`. Belum di-commit.

- **Umpan rekan #9 (20 Des, permintaan pemilik "bola jangan jatuh dari langit"):** _(pose `def_hop_load`/`def_block`, posisi drift 2,34 dan langkah post kecil di bullet ini sudah DIGANTIKAN oleh "Lanjutan #9" / spec D2c di bawah)_ jalur hybrid saja. Rekan setim `t3v_layoff` mulai di (2,52; 16,8) di luar kolom mulut gawang, melangkah ke bola di (1,95; 17,8) s.d. 150 ms, ancang-ancang `def_hop_load`, chip pada 270 ms (`def_block` dicerminkan, lutut kaki kanan naik), lalu bergeser ke (2,34; 17,2); menghadap striker (art depan) sampai kontak. Bola: diam di kaki, lalu parabola apex 1,6 m dan jatuh (masih turun) tepat di titik kontak pada 800 ms. Mekanisme `HYBRID_APPROACH_OVERRIDES`/`sampleHybridBallApproach` di `hybrid/ballTrack.ts` (preseden D2a), pose di `squadSampler.ts`, `entryMs` lensa #9 dihapus. Harness C1–C12 hijau (margin C1 passer 0,1 px, C4 0,14 m, pin closing pair 24,91/30,66 % ≤ 25,0/30,7). Tes baru `tests/engine/pb05c/hybridPassIn.test.ts`; 57 file / 1269 tes, tsc & eslint PASS, golden/hash tidak diubah. Bukti: `/private/tmp/fk-pb05c-s6-pass9/` (strip desktop, crop PAR, phone, RM). Passer menghadap striker di setiap tick sebelum kontak (drift = mundur sambil menonton), berbalik sekali saat kontak. Catatan: langkah post kini kecil ke (2,1; 17,5) (dulu lari ke dekat striker); art lari-depan NPC tak punya wajah (kepala tampak rambut); di lab saat seek dalam keadaan pause patch wajah b96 kadang tidak muncul (saat play normal muncul) — belum ditelusuri. #9 masih di luar `HYBRID_CLIPS` — menunggu review pemilik di lab. Belum di-commit.

- **Lanjutan #9 (20 Des, feedback pemilik, spec D2c):** (1) pose umpan khusus `def_pass_plant/swing/contact/follow` di-bake baker Option A (rig kiper, palet kiper) ke `public/art/sprites/option-a/npc-pass.png` (layout `src/engine/stage/npcPass.ts`); bake ulang membuat 5 sheet lama + manifest identik byte. (2) Selebrasi: passer lari ke arah striker (menghadap kamera) lalu lompat di sampingnya mulai post+820 (sama seperti layoff lama); lompat lebih awal/lebih ke tengah melanggar pin C2 closing pair (diukur) — dicatat. (3) Striker hybrid #9: `chest_control` diganti `look_up` 500–617 + `windup_34` 617–720 (`hybrid/strikerLeadIn.ts`, lewat `HybridDirector.strikerFrame`); legacy tetap. 58 file / 1281 tes, tsc & eslint PASS, golden/hash tidak diubah. Bukti: `/private/tmp/fk-pb05c-s6-pass9b/` (compare-leadin-*, compare-celebration-*, strip-play-*, strip-phone-rm, strip-par-crop-*).
- **S6 Wave A selesai & aktif penuh (20 Des):** Pemilik menyetujui #9. **`HYBRID_CLIPS` kini berisi seluruh 6 klip Wave A (#7–#12)**; 12 klip legacy tetap identik byte. Di-commit & push ke `main` (`1f66d5c`).
- **S7 Wave B (#4–#6, #16–#18) + Perbaikan Wajah & Ekspresi Kiper (20 Des, menunggu review pemilik):**
  - Wave B dikerjakan `codex/gpt-6.3-astra`: 6 modul squad baru (`#4 inside_box_near_post_drive` dengan near-miss 0,2300 m / 0,2169 m bear; `#5 inside_box_penalty_finesse` open play Q8; `#6 inside_box_acrobatic_header_chip`; `#16–#18` klip miss dengan post beat outcome-aware — lawan `relief`/happy, rekan `hands_head`, rebound `#17` clearance ≥ 1,0875 m). C1–C12 hijau 100% tanpa pin/pengecualian baru. `HYBRID_CLIPS` masih di Wave A (#7–#12) sampai pemilik review di `/animation-lab`.
  - **Fix wajah & ekspresi sedih kiper:** `hybridRenderer.ts` kini memberi `zIndex = z + 1` untuk wajah & nomor NPC (sebelumnya seri dengan `body.zIndex = z` sehingga rambut badan bisa menutupi wajah) dan `sprite.zIndex + 1` untuk wajah kiper; `faceOverlay.ts` menambahkan `kneel_beaten`, `beaten`, `land_slide_l/r`, `get_up_l/r`, `def_block` ke `NPC_BAND_FACE_FRAMES`; `keeperGloom` (air mata biru `#38CFE8` + garis murung + sigh bob) di-port ke `HybridRenderer`; dan wajah striker (`hybridStrikerFaceAt` + `stampStrikerFrontFace`/`stampStrikerCheekReveal`) kini terpasang di `HybridDirector`/`HybridRenderer`.
  - **Fix proporsi S7 (22 Des, `codex/gpt-6.3-astra`):** `plantScale` #4, #5, #6, #16, #17 dikembalikan dari `38–45` ke **`55,5 px/m`** (striker proyeksi `102,7 px` vs native `116 px`, NPC terdekat `84–104 px`, nol pin baru, +5 tes regresi `≥ 55 px/m`). Aturan model di `.agent/rules.md` diperbarui ke `claudeAgent/claude-opus-5-6`.
  - Verifikasi penuh: `pnpm typecheck` PASS, `pnpm lint` PASS, **58 file / 1.365 tes PASS**. Belum di-commit; menunggu review pemilik di `/animation-lab`.

### PB05c S7 — revisi lab 22 Desember 2026

- #4–#6 di `hybrid/clips/insideBox*.ts` kini punya pasangan penjagaan di sayap dan kedalaman berbeda. Bek #4 mundur sesudah near miss agar striker terlihat saat selebrasi. Lebar tujuh NPC di layar saat kontak (human) berubah dari 188/222/226 ke 464/462/506 px. Skala tanam tetap 55,5 px/m.
- **Disetujui pemilik 22 Des**, untuk C1 saja. `wideSupport` di `squadTypes.ts` dan `constraintHarness.ts` membatasi tiga pemain pendukung per klip agar seluruh tubuh selalu berada di luar crop ponsel dan di dalam kanvas. Aktor dan batas per rig tercantum di spec §4.5. Empat NPC tetap di dalam crop bersama striker dan kiper, termasuk bek near miss #4 dan pengumpan #6.
- #6 di `ballTrack.ts`, `cameraPresets.ts` dan `strikerLeadIn.ts` memakai pose umpan #9. Bola di kaki `t2h_far` sejak awal, ditendang dari kanan pada 200 ms dan disundul pada 600 ms. Pose bersih mulai 550 ms agar bola terlihat. Waktu event, lintasan setelah kontak, golden, hash dan legacy tetap.
- Tes regresi di `hybridClipModel`, `hybridConstraintHarness`, `hybridPassIn`. Typecheck, lint dan 1.375 tes di 58 file lulus. Playwright Chrome di 1280×800 dan 390×844, human/bear serta RM bear, tanpa error konsol. Bukti dan hasil harness di `/private/tmp/fk-pb05c-s7-spread/`. Belum diuji di perangkat fisik. Disetujui pemilik dan diaktifkan 22 Des.

### PB05c S8 — Wave C selesai dan aktif (23 Desember 2026)

- **Status:** disetujui pemilik 23 Desember 2026 dan aktif di `HYBRID_CLIPS` (15 klip saat itu; #13–#15 menyusul di S9).
- **#1:** `t1b_square` (kiri, terlihat di HP) mengumpan mendatar pada 167 ms, kontak tetap 500 ms. Pose `def_pass_*` dicerminkan (art depan tanpa nomor).
- **#2:** `t1p_shooter` menembak pada 233 ms dengan pose belakang baru `def_shoot_*` (`npc-shoot.png`, `src/engine/stage/npcShoot.ts`). Kiper menepis pada 500 ms, striker menyambar pada 833 ms. Titik tepisan hybrid dipindah dari (0,5; 0,5; 0,9) ke sarung tangan kiper (1,42; 1,5; 0,9) lewat `parryAt` di `hybrid/ballTrack.ts`, karena di jalur produksi bola lewat di bawah tangan. Waktu, titik kontak, golden dan legacy tetap.
- **#3:** lihat konsep A di bawah. Striker memakai sprite native kecil (`striker-small.png/json`) karena art 116 px lebih tinggi dari mistar.
- **Lensa #1/#2:** 55,5 px/m di titik tanam (f 307,19 / gap 5,535 m dan f 280,86 / gap 5,060 m), menggantikan lensa produksi Q7. `entryMs` dihapus. #3 memakai kamera sendiri dengan push-in.
- **Disetujui pemilik (22 Desember 2026):** pengecualian C1 `wideSupport` (px overflow maks., kedua rig): #1 press 88,3, overlap 168,4, cover 87,7, marker 174,0; #2 sweep 78,8, chaser 164,7, press 87,6, wing 178,4; #3 tidak lagi memerlukannya (lihat konsep A).
- **#3 = konsep A "The Wait" (dipilih pemilik 22 Desember 2026 dari 3 GIF), disetujui 23 Desember 2026:** bola didorong melewati kiper (150), dihentikan di garis (550), striker berbalik dan berkacak pinggang, #5 meluncur terlambat, tumit (1100), masuk (1300). Waktu, event dan golden tetap. Dua versi sebelumnya ditolak dan stagingnya dihapus.
  - Modul: `hybrid/clipActing.ts` (menggantikan `strikerArt.ts`), `hybrid/stagingOverrides.ts`, `hybrid/clips/tapInGoalLineWalkIn.ts`, opsi slide/stride/posisi RM di `squadTypes.ts` dan `squadSampler.ts`, push-in di `cameraPresets.ts`. Sheet `striker-small` kini 78 px dengan 15 pose baru per rig.
  - **Disetujui pemilik 23 Desember 2026 (spec Q13d):** pin C2 `striker` (cakupan mulut gawang): t0 15,4 % (batas 12,8 %, hanya reduced motion), rata-rata pasca-kontak 44,1 % (batas 21,5 %). Sebabnya striker berdiri di garis gawang; squad tanpa striker tetap di bawah batas. Pengecualian `wideSupport` #3 dihapus karena keempat pemain kini ada di crop HP.
  - Terbuka: wajah kiper tergambar di sarung tangan pada pose mendarat di kode bersama, kemungkinan juga di klip lain (hanya diperbaiki untuk #3). Reduced motion: striker tampak agak kecil di awal.
  - Bukti: `/private/tmp/fk-pb05c-s8/wait/`. Verifikasi PM ulang: `tsc`, lint, 62 file / 1.530 tes lulus.
- **Kit lawan (disetujui pemilik 22 Desember 2026):** `hybrid/rivalKit.ts` memilih merah, kuning atau biru (celana putih) yang jauh dari warna jersey skin aktif (OKLab >= 0,22, termasuk kedua warna belang). Nomor gelap di baju terang. Berlaku untuk semua klip hybrid, jadi 12 klip aktif ikut berubah di working tree. Kiper tetap teal. Klip legacy tetap slate sampai dimigrasi. Lab punya tombol "Red kit" dan "Striped kit".
- **Catatan:** `pnpm build` lulus 23 Desember 2026. Uji HP fisik belum dijalankan.
- **Verifikasi revisi:** `tsc --noEmit`, `pnpm lint`, `pnpm test` lulus (61 file / 1.472 tes); 0 error konsol. Bukti: `/private/tmp/fk-pb05c-s8/r2-*`, `kits-1.png`, `kits-10.png`.
- **Verifikasi PM (putaran pertama):** `tsc --noEmit`, `pnpm lint`, `pnpm test` lulus (60 file / 1.457 tes); 0 error konsol di Chrome headless, human dan bear, plus RM bear. Enam sheet lama tidak berubah di git. Bukti: `/private/tmp/fk-pb05c-s8/` (`before/`, `after/`, `after-phone/`, `after-phone-rm/`, `parry2/`).
- **Berikutnya:** S9 (#13–#15) di thread baru. Cek juga bug wajah kiper di sarung tangan pada klip lain.

### PB05c S9 — Fondasi engine T5 (23 Desember 2026)

- **Status** — S9 masih berjalan. Perubahan hanya fondasi. Cerita, kamera, lintasan, squad #13–#15 dan rollout belum diubah. 15 klip aktif tetap sama.
- **NPC** — `hybrid/perspectiveLod.ts`, `hybrid/constraintHarness.ts`, `gimmicks/npcRearViewPoses.ts` dan `npcSpriteFactory.ts` memakai tinggi opak pose b14/b20. Berdiri 14/19 px, lari 13/18 px. Pose tembak kecil mendukung arah depan eksplisit dan empat fase saat sheet tambahan gagal dimuat. Batas konservatif slider #9 tetap berlaku.
- **Gimmick** — `hybridPixi/hybridDirector.ts` dan `hybridRenderer.ts` menjaga skala setelah pembulatan dan menggambar wasit sampai keluar layar. Di ujung fly-past saat proyeksi melampaui b96 × 1,25, ukuran ditahan di batas itu. `stadiumStageController.ts` memakai LOD hybrid untuk kiper override, menyelaraskan bayangan, ikon dan urutan di jaring, serta mengatur ukuran botol, kartu dan kucing di kamera lebar. KEEPER CAM tetap b44. Kucing tetap milik host. Tombol **Force cat** di `HybridProductionTab.tsx` hanya tampil untuk T5 dan bertahan lewat scrub.
- **Verifikasi** — tes baru `t5SmallNpc.test.ts` dan `t5Gimmicks.test.ts`. `pnpm typecheck`, `pnpm lint` dan `pnpm test` lulus (64 file, 1.550 tes, tanpa perubahan golden/hash atau tes lama). Buffer tekstur dan posisi NPC di renderer 15 klip aktif × 2 rig × 2 mode gerak identik dengan sebelum perubahan. Ini belum perbandingan piksel seluruh canvas. Bukti di `/private/tmp/fk-pb05c-s9/engine/`, termasuk `npc-b14-b20.png` 4× nearest, serta QA Chrome 1280×800 dan 390×844.
- **Berikutnya** — uji C1–C12 dan visual setelah staging S9 tersedia. Belum diuji di HP fisik, profil 60 FPS dan build produksi belum dijalankan pada sesi ini.

### PB05c S9 — Konsep #13–#15 dipilih pemilik (23 Desember 2026)

- **Keputusan pemilik** — #13 A "Kejar Bola"; #14 C "He Caught It!" ditambah efek blackout; #15 C "The Selfie", tetapi gerak kameranya terasa aneh dan harus diperbaiki. PRD §4.3 Tier 5 dan spec §0a sudah diperbarui. #14 di reduced motion boleh memotong langsung ke gawang.
- **Wajah kiper mendarat: disetujui dan diterapkan** — kotak kepala `land_slide_l/r` di `faceOverlay.ts` menggantikan `grounded_land_slide_r`; tes `tests/engine/pb05c/keeperLandingFace.test.ts`. Klip terdampak: #1, #2, #4–#7, #9, #11, #12, #16, #17.
- **Status** — #13, #14, #15 disetujui pemilik dan aktif 23 Desember 2026. Lihat "S9 selesai dan aktif" di bawah.
- **Diagnosis kamera #15** — dolly-zoom: skala gawang 6,3→19,4 sementara striker dikunci 48 px/m, ditambah horizon, tinggi, dan arah kamera ikut bergeser.
- **Berkas konsep** — `/private/tmp/fk-pb05c-s9/c13|c14|c15/`: `concept-*.gif`, `report.md`, patch prototipe. Alat: `cap.cjs`, `sheet.py`, `gif.py` di folder induk. Lab: `next dev -p 33<NN>`, lalu `?c=<huruf>`.
- **Risiko produksi bersama** — perubahan gambar gawang, lapangan, garis tengah, dan papan LED harus dibatasi ke T5; 15 klip aktif diperiksa ulang per piksel.
- **Verifikasi PM atas fondasi engine** — kanvas 15 klip aktif × 2 rig × gerak normal/dikurangi (1.276 frame) dibandingkan dengan `abd6d6c`. Selisih di #8, #10 dan #17 berasal dari efek acak yang juga muncul di commit lama. `typecheck`, lint, 64 file / 1.550 tes lulus (sebelum perbaikan wajah).

### PB05c S9 — Scene bersama dan #13 A “Kejar Bola” (23 Desember 2026)

- **Status** — #13 aktif dengan sheet khusus. Keputusan konsep terbaru di spec §0a menggantikan rekomendasi di atas.
- **Arsitektur** — `hybrid/scenes/` menyampel jam klip dan jam animasi. `hybridPixi/scenes/` menangani sprite dan efek per klip. Director dan controller mempertahankan event produksi, kucing, tema Natal dan epilog. Gambar lapangan tinggi, marka tengah, lensa gawang dan urutan LED khusus scene. Sheet opsional dimuat saat inisialisasi hanya untuk klip hybrid yang dipilih. Bila sheet gagal, preset hybrid biasa tetap tersedia.
- **#13** — botol terbang 12–19 px dengan garis luar. Kamera kembali 2450–3030 ms (prototipe 2530–2900). Akting, lintasan dan kamera memakai wall clock seperti prototipe. Gerak dikurangi memakai satu kamera diam. Sebagian pemain samping terpotong di HP. Striker keluar saat kamera mengejar bola.
- **Disetujui pemilik 23 Desember 2026** — batas terukur di `tests/engine/pb05c/scene13.test.ts`, kedua rig. C1 pemain m0/m1/m2/r0/r1/r2 melampaui PAR 3/29/6/47/34/42 px normal dan 47/98/0/24/51/100 px RM. Ikon r0/r1/r2 14/28/82 px RM. Formasi menyebar di kedua sisi lingkaran tengah. C1b gawang/bola/kiper 86/130/65,18 px normal dan 75/144/70,62 px RM karena lintasan tinggi dan lensa melihat ke atas PAR. C5 selisih tinggi maksimum per pemain dalam urutan sama 9,02/8,88/6,65/14,08/2,13/4,86 px saat kamera melintas. Bucket b96 ditahan pada 1,25×. Tidak ada pin C5 di RM. Harness tetap melaporkan pelanggaran mentah.
- **Bukti** — `/private/tmp/fk-pb05c-s9/prod13/` berisi rekaman Chrome 60 Hz, GIF dan sheet 100 ms untuk kedua rig di 1280×800 dan 390×844 (normal, RM dan Natal normal). Konsol bersih. 78 frame desktop manusia dari #1/#3/#5/#7/#9/#11/#16/#18 identik per piksel dengan working tree awal. Bake ulang 10 berkas lama dan 4 berkas baru identik per byte. `pnpm typecheck`, `pnpm lint` dan `pnpm test` lulus (66 file, 1.579 tes), termasuk C12 #13 kedua rig × dua mode sampai epilog. Belum menguji iPhone fisik, profil FPS langsung atau build produksi.
- **Berikutnya** — panduan kerja per klip di `/private/tmp/fk-pb05c-s9/PORTING.md`.

### PB05c S9 — #14 dan #15 (23 Desember 2026)

- **#14 C + blackout** (`scene14`) — lampu meredup 260–580 ms saat bola mengisi tenaga, bola lepas di 600, tangkapan 1300, melewati garis 1867, bangga dalam gelap, lampu menyala 2200–2440 dan memperlihatkan gawang, bola jatuh, lesu, potongan 2700. Gawang memudar saat ia bangga dan muncul bersama lampu. Tint selalu dikembalikan (tes replay, seek, pause, ganti klip, dispose). Reduced motion: redup separuh, potongan langsung ke gawang di 1300 (disetujui pemilik).
- **#15 C, kamera diam** (`scene15`) — dolly-zoom dihapus, gawang tetap 14 px/m, hanya guncangan kecil. Kartu foto adalah tangkapan scene di `still.atMs`, aman untuk seek langsung, tidak menutup banner atau tombol di 390×844 dan desktop (gambar `prod15/game/`). Cadangan kamera dorongan halus 1,2×: `c15/concept-e.gif`.
- **Perbaikan PM setelah port** — bola #14 hilang satu frame di 1867 karena kiper dan bola pindah ke balik jaring pada tick berbeda (ada tes regresi). Kucing punya `catSpot` per scene: sebelumnya di luar layar pada #14 dan ±9 px pada #15.
- **Disetujui pemilik 23 Desember 2026** — pin di `scene14.test.ts` dan `scene15.test.ts`. #14 normal: C1b gawang 79 px, kiper 6,41 px; C5 pemain yang dilewati kamera berhenti membesar di 1,25× (selisih sampai 79,7 px saat keluar layar). #14 RM: gawang 20, kiper 2,41, ikon wasit/r3/m3 7/14/14 px; striker dan pemain tidak tergambar selama potongan ke gawang (87 sampel). #15: gawang 32, bola 106,5, kiper 20, rekan m11/m9 19/15 px (RM 28/106,5/19/17/13), semua ke arah atas.
- **Verifikasi PM** — 1.914 frame dari 15 klip aktif dibandingkan dengan keadaan sebelum fondasi: selisih hanya efek acak bawaan #8, #10, #17. Konsol rekaman bersih, `typecheck` dan lint lulus, `next build` lulus di salinan proyek. Tes: 68 file / 1.638 tes; saat mesin sibuk beberapa tes piksel lama kena batas waktu 5/20 detik dan lulus bila dijalankan terpisah. `flash.py` (alat kasar) #14: 9,3 % area di atas 3 kedipan/detik, RM 2,0 %.
- **Belum diuji** — iPhone fisik, FPS langsung, alat uji fotosensitif resmi.
- **Bukti** — `/private/tmp/fk-pb05c-s9/final/` (GIF kecepatan asli, rekaman normal dan RM, tema Natal, kucing).

### PB05c S9 — selesai dan aktif (23 Desember 2026)

- **Status** — pemilik menyetujui visual #13–#15 (termasuk kamera diam #15) dan semua pengecualian bingkai. `HYBRID_CLIPS` berisi seluruh 18 klip. Pipeline lama tetap ada sebagai cadangan sampai S12.
- **Perbaikan bersama saat aktivasi** — guncangan kamera mengubah batas bawah jendela, dan `hybridRenderer.ts` membuat ulang kanvas lapangan (640×~247) setiap kali. Sekarang kanvas dipakai ulang selama barisnya cukup. Dijaga tes "applies visuals once per rAF" di `stadiumStageLifecycle.test.tsx`, yang kini berjalan lewat #14 hybrid.
- **Tes** — tes "3 klip lain identik byte dengan rollout kosong" diganti dengan pemeriksaan bahwa tidak ada klip tersisa di director lama. Golden dan hash tidak berubah. `typecheck`, lint, 68 file / 1.638 tes lulus (`--testTimeout=120000`), `next build` lulus di salinan proyek.
- **Verifikasi di game** — #13–#15 dimainkan lewat `/` tanpa flag di 390×844 dan 1280×800; director hybrid dan scene khusus aktif. 1.914 frame 15 klip lama dibandingkan dengan sebelum aktivasi: selisih hanya variasi acak bawaan #8 (3–8 px) dan #10; rekaman ulang #8 dengan kode yang sama juga menghasilkan dua versi. Gambar di `/private/tmp/fk-pb05c-s9/live/`.
- **Untuk S11** — sheet scene (±380 KB PNG) dimuat saat boot sebelum gambar stadion, belum paralel.
- **Belum diuji** — iPhone fisik, FPS langsung, alat uji fotosensitif resmi untuk #14.
- **Berikutnya** — S10 (skin beruang di Locker Room, `SET_SKIN`, skin teal vs kiper), S11 performa, S12 hapus pipeline lama, lalu bug hunt 3 agent. Masing-masing butuh persetujuan pemilik.

### Locker Room — "Four Pegs", disetujui pemilik (23 Desember 2026)

- **Permintaan pemilik** — Locker Room harus seperti ruang ganti sungguhan: karakter duduk dengan animasi, dan klik skin mengganti skin karakter yang duduk. Dikerjakan sebelum S10. Konsep digabung dari Opus ("Four Pegs") dan Astra. Rancangan: `/private/tmp/fk-locker/SPEC.md`.
- **Seni** — `scripts/locker/` (`bake.mjs`, `poses.mjs`, `room.py`) membuat `public/art/locker/` (±127 KB, 2 rig, 40 sel, maks. 76×124 px). Bake ulang butuh Playwright eksternal (`PLAYWRIGHT_PATH`), Python, NumPy dan Pillow. Sheet pertandingan tidak berubah.
- **Mesin** — `src/engine/locker/`: `layout` (skala bilangan bulat, `side` = lebar panel), `motion` (napas, aksi kecil, ganti skin di balik handuk, klik terakhir menang), `renderer` (Canvas 2D, tanpa `ctx.filter` karena Safari), `player` (loop 12 fps, berhenti saat tab ditinggal atau tersembunyi).
- **Halaman** — `LockerRoomPreview.tsx`, `LockerRoomCanvas.tsx`, `lockerRoomView.ts`, CSS `.locker*`. Klik tetap langsung memakai skin. Imp dan Wildcat memakai tubuh manusia seperti di pertandingan; kepala khusus tetap PB07. Filter kategori tetap PB08.
- **Verifikasi PM** — 8 ukuran layar × 2 tema di Chrome, konsol bersih, `typecheck` dan lint lulus, 73 file / 1.669 tes lulus, `next build` lulus di salinan proyek. Gambar di `/private/tmp/fk-locker/final/`.
- **Belum diuji** — Safari dan HP fisik.
- **Status** — disetujui pemilik 23 Desember 2026. Berikutnya S10.

### PB05c S10 — selesai, disetujui pemilik (23 Desember 2026)

- **Bug 1: selebrasi terpotong** — mengganti skin atau tema saat selebrasi langsung memotongnya (contoh: foto selfie #15 hilang). `stadiumStageController.ts` sekarang menunda `SET_SKIN` dan `SET_THEME` sampai selebrasi selesai (paling lama 1.000 ms, `CELEBRATION_EPILOGUE_MAX_MS`), lalu menerapkannya di `resetActorsToRest`.
- **Bug 2: nomor kembar** — dengan Crimson Imp #7, satu rekan setim di #13 dan #15 juga memakai #7, karena scene T5 membawa nomor sendiri. `hybridDirector.ts` memberi rekan itu nomor cadangan 14. Skin #10 dan #19 tidak berubah karena tidak ada rekan bernomor itu.
- **Tes** — `hybridSkinLifecycle.test.ts`, `keeperKit.test.ts` (baru) dan `controllerHarness.ts` (harness bersama). Tes "no-look" di `scene15.test.ts` diganti sesuai permintaan pemilik soal arah kepala. `typecheck`, lint, 76 file / 1.688 tes lulus (`--testTimeout=120000`), `next build` lulus di salinan proyek. Golden dan hash tidak berubah.
- **Verifikasi di game lewat Locker Room (Chrome, tema Natal)** — skin beruang di 18 klip pada 1280×800 dan 390×844; Imp, Wildcat dan Playmaker di #1, #7, #13, #15 pada 1280×800. Gambar: `/private/tmp/fk-s10/sheet-*.png`.
- **Belum diuji** — HP fisik, Safari, dan tema Matchday untuk rangkaian gambar ini.
- **Aurora (disetujui pemilik)** — tepi atas aurora di #8, #16, #18 terpotong lurus. `skyGlow.ts` melanjutkan sinarnya 60 px di atas gambar latar sampai pudar; hanya tema Natal.
- **Kiper B1 (dipilih pemilik)** — `src/engine/stage/keeperKit.ts`: kiper memakai ungu `#7D26F0` hanya bila baju skin teal/hijau (hue OKLab 120–225, chroma ≥ 0,05; kedua warna untuk baju bergaris). Berlaku di klip biasa, scene T5, dan posisi diam; berganti saat skin diganti. Empat skin contoh tetap melihat kiper teal. Laporan: `/private/tmp/fk-s10-teal/report.md`.
- **Rabona #15 (permintaan pemilik)** — kepala striker dulu diputar ±150° ke kamera saat menendang. Sekarang ia menendang membelakangi kamera dan menoleh bertahap saat berbalik (`poses15.ts`, sheet `scene15-striker` di-bake ulang dengan `SCENE=15 node scripts/bake-option-a.mjs`). Waktu, kaki, bola dan kamera sama. GIF: `/private/tmp/fk-s10/rabona-*.gif`.
- **Wajah kecewa di #16–#18 (disetujui pemilik)** — pose `dejected_slump` dan `dejected_hands_head` dulu tergambar tanpa mata dan mulut (beruang hanya punya hidung). `stampStrikerDejectedFace` di `faceOverlay.ts` menggambarnya untuk manusia dan beruang; dijaga `dejectedFace.test.ts`.
- **Berikutnya** — S11 (performa, termasuk memuat sheet scene secara paralel), S12 (hapus pipeline lama), lalu bug hunt 3 agent. Masing-masing butuh persetujuan pemilik.

### PB05c S11 — selesai, disetujui pemilik (24 Desember 2026)

- **Hasil** — Chrome desktop, CPU diperlambat 4×, 390×844, Matchday, halaman baru untuk tiap klip, 18 klip, nilai terbaik dari 2 kali ukur. Jeda saat klip dimulai rata-rata 148 → 49 ms (terburuk 208 → 66). Frame di atas 16,7 ms 144 → 9. Frame terburuk 83 → 35 ms. Desktop 1280×800 Natal: 118 → 18 ms, 128 → 3 frame. Putaran kedua klip yang sama: tidak ada frame di atas 16,7 ms.
- **Memuat halaman** (median 3 kali, CPU 4×) — stadion muncul 11,6 → 9,0 detik di 1,6 Mbps, 3,3 → 2,6 detik di 9 Mbps, 1,5 → 1,3 detik tanpa batas jaringan.
- **Sebab utama** — `npcSpriteFactory.ts` menganalisis gambar dasar yang sama untuk setiap warna kulit, baju dan rambut. Hasil analisis kini disimpan (`preparedFrame`, batas 8 MB, yang paling lama tidak dipakai dibuang dulu). Isi `lab` di cache tidak boleh ditulis.
- **Perubahan lain** — rumput digambar per rentang, bukan per piksel. Persiapan tekstur berhenti tiap 2 ms dan mencakup scene #13–#15. Sheet selebrasi dan pose pembuka disiapkan saat halaman senggang (`scheduleIdlePrewarm`). Gambar latar dan atlas dimuat bersamaan.
- **Sheet #13–#15 dimuat setelah stadion tampil.** Bila klipnya diminta lebih dulu, klip menunggu dan `getPlayback()` melaporkan `booting`. Bila sheet gagal, klip memakai preset biasa seperti sebelumnya.
- **Tampilan tidak berubah** — 9.880 sprite dan 5.400 gambar lapangan sama byte dengan kode lama. 8.172 frame permainan (18 klip, dua tema, RM di Matchday) juga sama. #8, #10 dan #17 punya variasi bawaan antarputaran. Setiap framenya cocok dengan salah satu dari 5 putaran kode lama.
- **Tes** — `stagePerformance.test.ts` (sidik jari dari kode lama) dan `stageLoading.test.ts` baru. `hybridBallReadability.test.ts` kini menunggu sheet scene, literal hash tetap. Typecheck, lint, 78 file / 1.695 tes lulus, `next build` lulus di salinan.
- **Sengaja tidak dikerjakan** — halaman atlas dan `renderer.prepare`: paling banyak 14 draw call per frame dan 1,2 MB tekstur NPC per klip, jauh di bawah batas.
- **Belum** — iPhone 13 fisik dan Safari. #14 paling berat karena apinya digambar ulang tiap frame (rata-rata 6–7 ms pada CPU 4×).
- **Bukti** — `/private/tmp/fk-s11/` (`final-phone.txt`, `final-desktop-xmas.txt`, `bench.py`, `load.cjs`, `same.cjs`).
- **Berikutnya** — S12 (hapus pipeline lama), lalu bug hunt 3 agent. Masing-masing butuh persetujuan pemilik.

### PB05c S12 — selesai, disetujui pemilik (24 Desember 2026)

- **Status** — pemilik menyetujui commit, push, dan bug hunt 3 agent pada 24 Desember 2026.
- **Dihapus dari game** — `LegacyBackViewDirector`, `hybrid/clipDirector.ts`, `hybrid/hybridRollout.ts` (`HYBRID_CLIPS`, `hybridClips`, `hybridRollout`, `/?debug=1&hybrid=all`), `hybrid/screenMath.ts`, jejak bola lama, tekstur NPC satu ukuran, dan fungsi yang hanya dipakai lab. `clipDirector` di controller kini `HybridDirector` selama klip dan selebrasi, `null` saat diam.
- **Dihapus dari lab** — seluruh `src/prototypes/animation-lab/arcadeAB/` dan tab "Arcade Preview". `/animation-lab` kini terbuka di tab "Hybrid Production".
- **Sengaja dipertahankan** — sheet pemain lama sebagai cadangan bila atlas utama gagal dimuat; `productionNpcLod.ts` dan `productionNpcFaces.ts` karena masih menggambar kameraman dan fotografer di belakang gawang; perbandingan awal Option A/B di lab; `/?debug=1&hybridOverlay=1`; `animationTimeline.ts`, `articulatedPixelRig.ts` dan `cameraPreset` (di luar cakupan, spec §1.1).
- **Bug yang ikut diperbaiki** — bila browser kehilangan lalu memulihkan grafis di tengah klip biasa, satu gambar digambar dengan kamera lama. Sekarang gambarnya sama dengan sebelum terputus. Dijaga tes di `stageLoading.test.ts`, yang gagal pada kode lama.
- **Tampilan tidak berubah** — 18 klip, dua tema, RM di Matchday, pada 390×844 dan 1280×800: 16.344 frame sama persis dengan build S11 (`/private/tmp/fk-s11/sameT.cjs`, `simTickCount` disamakan agar variasi bawaan #8, #10, #17 ikut terbandingkan).
- **Tes** — 78 → 76 file, 1.695 → 1.609 tes, semua lulus. 17 hash ikut terhapus karena hanya mengunci kode yang dihapus: 16 di `hybridPureSampleHash.test.ts` (sampler lab) dan 1 di `hybridBallReadability.test.ts` (bola dan jejak director lama). Golden event C12 dan hash lain tidak diubah. Tes yang menjaga kode produksi dipindah ke `npcSquadArt.test.ts` dan `hybridDrawingRules.test.ts`. Tes LOD NPC kini memakai kameraman, bukan tembok.
- **Verifikasi** — typecheck, lint, `next build` di salinan lulus. Di game: 18 klip dengan skin beruang di 390×844 dan 18 klip Playmaker di 1280×800, tanpa error konsol. Diuji juga: grafis terputus dan pulih, ubah ukuran layar di tengah klip, dan atlas gagal dimuat. Semua chunk JS: 2,74 → 2,57 MB; JS yang dimuat halaman utama hampir sama (±500 KB terkompresi).
- **Catatan** — `/animation-lab` tab Option A/B meminta `art/lab/option-a-curler-human_10.png` yang tidak pernah ada (404, sudah begitu sebelum S12).
- **Belum diuji** — HP fisik dan Safari.
- **Berikutnya** — bug hunt 3 agent. Q10 (transisi kamera) kemudian diputuskan: potong langsung.

## 0q. PB03a Merge & PB05c S2/S3 (19 Desember 2026)

- **PB03a:** 82 soal teraudit digabung ke dataset **v1.1.0** (117 soal, 1.386 jawaban, 870 entitas; per kategori player 18, country 17, club 15, manager 14, stadium 13, tournament 12, trophy 12, record 12, **transfer 4**). Montpellier kanonis "Montpellier" (alias "Montpellier HSC"). `ENFORCE_PB03A_STAGE_ONE` masih nonaktif: butuh ≥4 soal transfer lagi dari 8 hold B09 yang menunggu keputusan aturan pengguna (pemain akademi/U23; pemain dibeli lalu langsung dipinjamkan). Diverifikasi PM (hitungan dataset + tes server 60/60).
- **Isu alias terbuka:** julukan tim putra (USMNT, Three Lions, Socceroos) & "West Germany" diterima di konteks yang salah; evaluator server sudah mendukung restriksi alias per-jawaban, tetapi autocomplete mengirim nama kanonis. Usulan: hapus alias tak sesuai per baris jawaban + filter alias autocomplete berdasarkan konteks prompt. Menunggu keputusan pengguna.
- **PB05c:** S2 (fix LOD NPC produksi) & S3 (clip spec + harness C1–C12 hijau #7/#10) selesai; 49 file, 1079/1079 tes. Menunggu keputusan pinned deviation tembok #7 (±31 % cakupan kiper) sebelum S4.

## 0p. Status Kerja Paralel saat Kuota Habis (18 Desember 2026, ±18:00 WIB)

- **Commit checkpoint:** `e2a826d` (semua kerja sampai §0o). Kerja setelahnya belum di-commit.
- **Routing model sementara (pengguna):** hindari antigravity; codex/gpt-6.3-astra untuk backend/frontend/planning, claude-opus-5-5 untuk desain/frontend, codex/gpt-6.2-sol untuk kerja ringan setelah diplanning astra medium. Kuota Codex habis s.d. ±21:57 WIB, Claude 5-jam habis s.d. ±21:30 WIB.
- **PB05c (spec `docs/pb05c-hybrid-production-migration-spec.md`, keputusan §0a):** S0 + S1 selesai & diverifikasi PM (46 file, 978/978 tes; lab identik piksel). **S2 (fix LOD NPC produksi) & S3 (squad spec + ball track + harness C1–C12) gagal karena limit sebelum mengubah file** — mulai ulang dari tree sekarang. Q10 (transisi lensa) masih menunggu jawaban pengguna; default potong langsung.
- **PB03a Tahap 1:** draft 90 soal di `data/trivia-drafts/pb03a-B01..B09.json` (belum di-track git).
  - Audit Opus selesai: B01–B03 (28 PASS + 1 koreksi; B03#10 Eredivisie 2018/19 di-draft ulang oleh Opus → perlu audit non-Claude), B05–B06 (20/20 PASS, 8 dengan koreksi), B04 (6 PASS, 4 hold), B07 (9 PASS, 1 hold).
  - **Belum diaudit:** B08 (7 draft) & B09 (2 draft) — run audit terputus; log parsial di `audit-B04-B07-B08-B09.md`. Hold yang mungkin bisa diselesaikan dicatat di log tsb.
  - **Blocker merge:** Montpellier terdefinisi terbalik di B03 vs B07; 19 entitas duplikat lintas batch perlu digabung; 5 alias stadion ditambahkan ke entitas produksi; julukan tim putra (mis. "Three Lions", "West Germany") ikut diterima di soal putri/era modern lewat entitas negara bersama — perlu keputusan solusi saat merge.

## 0o. Keputusan Nomor Punggung & Penghapusan Toggle Oblique (18 Desember 2026)

- **Toggle 3/4 Oblique dihapus** (Codex): Hybrid Back-View kini satu-satunya stage di `/animation-lab`; `obliqueStageController.ts` & `choreographyB.ts` dihapus, `obliqueProjection.ts` dipertahankan (dipakai hybrid). Regresi penuh setelah digabung dengan §0n: **43 file, 933/933 tes** (diverifikasi PM).
- **Keputusan pengguna:** warna rambut tergelap tidak perlu dicerahkan; pose menonton tampak belakang tidak perlu versi arah sebaliknya (tidak ada salah arah yang terlihat).
- **Nomor punggung (baru, belum diimplementasikan):** pengguna melihat pemain tampak belakang di bucket sedang tanpa nomor, dan bertanya cara menjamin tidak ada nomor kembar saat skin memakai nomor dunia nyata. Diputuskan & dicatat:
  - PRD §5.1a (aturan nomor per tim, deterministik, LOD: `b14`–`b30` tanpa nomor, `b44`–`b68` font mini `3×5` native, `b96` angka penuh) + kriteria `F04`.
  - Deliverable tambahan `PB06` (alokator nomor NPC + font mini + tes) dan acceptance `PB07` (tes seluruh nomor roster → 0 kembar di tim striker).
  - Font mini boleh diprototipekan dulu di `/animation-lab`.

## 0n. Tampilan Belakang untuk Lawan + Tekstur Rambut di `/animation-lab` (17 Desember 2026)

- **Permintaan pengguna (disetujui):** art belakang (`rearView`) juga dipakai lawan (kit slate) saat membelakangi kamera di T3 & T4: berbalik menonton bola, lari pemulihan ke gawang, `stare` pasca-gol, dan pagar T3 yang berbalik. Nomor punggung hanya b96 untuk kedua tim. Garis tinggi bek tengah T4 tetap (keputusan pengguna).
- **Implementasi (`claudeAgent/claude-opus-5-5`), aditif & opt-in:**
  - `npcSpriteFactory.ts`: pose belakang baru `def_look_back` di `NPC_REAR_VIEW_POSES` (tegak, lengan rapat, dagu naik; `napeV` lebih tinggi). Tinggi dikalibrasi = front `def_look_back` hasil ukur (15/20/29/42/64/90 px, baris `look` di `NPC_REAR_VIEW_HEIGHT_PX`, helper `npcRearViewHeightKey`). Jangkauan ≤ volume badan `def_look_back` (15/60). Tekstur rambut b44+: gumpalan dari pusaran mahkota dengan langkah ramp berselang, kilau putus-putus, dan langkah tergelap hanya di rim bayangan. b68+ garis rambut ber-*tuft* 2 px. Ukuran rambut tone 2, porsi langkah tergelap: b44 30 % → 13 %, b68 25 % → 7 %; kilau b68 2 → 5 px. Hanya di `drawRearBaseFrame`; `HAIR_TONES`, labeller, dan recolor tidak disentuh. Tanpa `rearView` tetap byte-identik (tes lama).
  - `hybridSquad.ts`: `hybridUsesRearView(back, pose)` tanpa filter tim; `hybridWallUsesRearView(pose)` untuk pagar. Mirror tetap `false` untuk art belakang. RM tidak berubah (hanya bob/lift yang hilang).
  - `hybridSquadLayout.ts`: nomor punggung untuk semua lawan T3/T4 + `HYBRID_T3_WALL_SHIRT_NUMBERS` (5, 4, 6, 15); unik per tim per klip.
  - `hybridBackViewController.ts`: jalur gambar pagar memakai art belakang (slate, tanpa stempel wajah, tanpa mirror) hanya saat `def_look_back`; pose pagar lain tidak berubah.
  - `abTypes.ts` tidak diedit (milik agent lain). Komentar field `rearView` di sana masih menyebut "teammates" saja.
- **Tes:** `hybridSquad.test.ts`: tes "never by rivals" diganti dengan "anyone facing the goal". Isinya: rival `def_look_back` + `back` selalu memakai art belakang, hitungan > 0 per klip & RM, dan pagar T3. Tes baru: kit slate tanpa merah tim, nomor hanya b96 (dibandingkan dengan/tanpa nomor, karena celana lawan sudah putih), rambut gelap b44/b68 (langkah tergelap < 20 %, gagal pada art lama 25–30 %; ≥ 3 langkah; kilau b68 ≥ 3 px), dan nomor unik per tim. Ambang sightline/PAR/phone-safe/near miss (0,206 m)/sweep tidak diubah.
- **Verifikasi:** `pnpm typecheck` PASS, `pnpm lint` PASS, `pnpm test` PASS (**43 file, 933/933**; `hybridSquad` 38, `hybridSquad` + `hybridBackViewPoc` 85). Selisih vs 935 di §0m: sesi ini menambah netto +2 tes (`hybridSquad` 36 → 38), jadi 4 tes hilang di file lain. Kemungkinan besar dari `arcadeFeelLab.test.ts` (diubah 17:06, kini 6 tes) dan `hybridBackViewPoc.test.ts` (diubah 16:54, kini 47 tes), keduanya disentuh agent penghapus Oblique B. Atribusi belum diverifikasi karena kedua file belum di-track git. Browser `/animation-lab` 1280×800: 0 console error. Screenshot dan contact sheet 3× (sebelum/sesudah tekstur rambut) ada di `/private/tmp/fk-lab-npc3/`.
- **Pertanyaan terbuka:** (1) ramp rambut tone 2 (`HAIR_TONES[2]`) memang nyaris hitam, jadi tekstur hanya halus. Mencerahkan ramp akan mengubah art produksi, sehingga butuh keputusan pengguna. (2) Pose `def_look_back` belakang hanya satu arah (tanpa mirror), sama untuk bola ke kiri (T3) dan kanan (T4). (3) Nomor lawan jarang terlihat karena hanya lawan dekat (b96) yang menampilkannya. Belum di-commit.

## 0m. T4 Phone-Safe, Tampilan Belakang Rekan Setim & Near Miss di `/animation-lab` (17 Desember 2026)

- **Permintaan pengguna (disetujui):** (1) seluruh 12 pemain T4 masuk crop HP sepanjang klip; (2) pose belakang khusus untuk rekan setim; (3) near miss ~0,2 m pada satu bek tengah dengan reaksi flinch/turn.
- **Implementasi (`claudeAgent/claude-opus-5-5`):**
  - `npcSpriteFactory.ts` (aditif, opt-in): opsi `rearView` + `shirtNumber`, `NPC_REAR_VIEW_POSES` (`def_ready`, `def_close_run_0/1`), `buildNpcRearViewSpriteBuffer`; pipeline kapsul prosedural yang sama (label → recolor kit/role → detail role → crop) di semua bucket (b14–b96, termasuk b30), tinggi dikalibrasi persis = art depan (27/39/60/84 ready, 26/38/57/80 run), jangkauan ≤ art depan. Nomor punggung hanya b96 (goresan 2 px); `paintCapsule` dapat flag `fill` (default lama tidak berubah). Tanpa opsi baru → byte-identik dengan jalur lama (dites).
  - `hybridSquad.ts`: reaksi `flinch` (hunch 2 tick sebelum bola, duck + ikon kejut saat bola lewat, RM = ganti pose saja), `hybridUsesRearView` → rekan setim yang menghadap gawang (diam/lari ke gawang) memakai art belakang, tidak pernah di-mirror. `abTypes.ts`: field `rearView`, `shirtNumber`. Controller: cache key + lewati stempel wajah.
  - `hybridSquadLayout.ts`: formasi T4 baru. Pasangan bek tengah kini garis tinggi z ≈ 23,4–24 m; bek kanan (x 1,28) menerima near miss lalu scramble ke x 2,23 dan berbalik. Lane solver diukur di kedalaman bek kanan dengan pose saat bola lewat sehingga HUD `clear=` = clearance squad.
- **Angka nyata:** near miss `t4_cb_right` **0,206 m** (normal & RM; solver 0,206 m); NPC lain ≥ 0,475 m (sebelumnya terdekat 0,83 m). Crop HP: **12/12** pemain di dalam `STAGE_PROTECTED_RECT` di setiap tick (wide + dolly, RM, kedua skin), margin terburuk 2 px; tidak ada lagi NPC T4 yang di-cull. Sightline vs layout lama: overlap sudut kanan atas 0 px (lama 7 px × 28 tick saat selebrasi), mulut gawang tertutup t0 9,1 % (lama 12,8 %), rata-rata pasca-tendangan 18,2 % (lama 21,5 %).
- **Tes fixture yang diganti (alasan: layout lama):** `x range > 18 m` → sebaran layar ≥ 75 % lebar PAR + ≥ 3 pemain tiap sayap + x > 10 m; "support runner di-cull" → T4 tidak pernah cull (lebih ketat); PoC: baris pass 214→233, tinggi lane 35→47 px, bola di lane > 1,2→> 0,9 m (garis tinggi), tepi lane kanan `def_block`→`ref_duck`, bek yang duck kiri→kanan. Tes baru: containment crop HP, near miss [0,15; 0,3], sweep 1 ms bola vs badan (tak pernah tabrakan), timing flinch, art belakang (tinggi/jangkauan/kepala belakang/kit/nomor/Natal/aditif), wiring sampler.
- **Verifikasi:** `pnpm typecheck` PASS, `pnpm lint` PASS, `pnpm test` PASS (**43 file, 935/935**). Browser `/animation-lab` (1280×800): 0 console error; screenshot + contact sheet di `/private/tmp/fk-lab-npc2/`.
- **Pertanyaan terbuka:** (1) bek tengah T4 kini garis tinggi (~7 m di luar kotak), bukan di garis 18 yard: di kedalaman itu kepala bek yang berjarak ≤ 0,3 m dari bola menyentuh kotak sepatu kiper saat dive di dolly (1–4 px); (2) lawan yang berbalik (`def_look_back`) masih memakai art depan + rambut; (3) nomor punggung hanya di b96; (4) komentar `abSolver.ts` baris "18-yard line" belum diubah (file sedang disentuh agent lain). Belum di-commit.

## 0l. PBI Baru `PB03a` — Perluasan Bank Soal (17 Desember 2026)

- **Permintaan pengguna:** menambahkan PBI untuk perluasan bank soal trivia.
- **Temuan:** bank soal baru berisi 35 soal (434 jawaban, 449 entitas). Daily mengambil 7 soal/hari dari 35 soal yang sama; Casual butuh minimal 28 soal tersisa setelah pengecualian soal Daily hari ini dan 2 match terakhir. Belum ada PBI yang memperbesar pool Daily/Casual/Ranked (`PB15` hanya paket Natal).
- **Perubahan dokumen:** `PB03a` ditambahkan ke `.agent/implementationPhases.md` sebagai ekstensi Phase 1 (status `planned`), dengan usulan target Tahap 1 ≥ 120 soal (≥ 8 per kategori) dan Tahap 2 ≥ 200 soal sebelum `PB11`. `PB11` kini bergantung pada `PB03a`. Rekap progres diperbarui (19 PBI).
- **Pertanyaan terbuka:** target 120/200 soal masih usulan dan perlu dikonfirmasi pengguna. Tidak ada kode atau dataset yang diubah.

## 0k. Satu Stage Arcade di `/animation-lab` (17 Desember 2026)

- **Keputusan pengguna:** Hybrid Back-View menjadi tampilan utama Arcade Preview. Hapus panel pembanding Snappy Back-View, skor, protokol penilaian, dan kontrol khusus panel tersebut. Toggle 3/4 Oblique B tetap tersedia.
- **Implementasi:** Stage tunggal responsif dengan lebar maksimum 960 px. Label Thunderbastard menampilkan konteks open play. Hapus `backViewArcadeController.ts`, `choreographyA.ts`, jalur bola dan pemetaan waktu khusus panel lama, serta assertion yang menguji kode yang dihapus.
- **Verifikasi:** `pnpm typecheck && pnpm lint && pnpm test` lulus (**43 file, 924 tes**). Pencarian referensi panel lama di `src` dan `tests` kosong. Browser lokal pada viewport 1440×1000 dan 390×844 melaporkan 0 console error dan 0 overflow horizontal. Peralihan Hybrid → Oblique → Hybrid berhasil. Screenshot di `/private/tmp/fk-lab-noA/`.
- **Langkah berikutnya:** Lanjutkan evaluasi visual NPC dan framing sebelum migrasi 18 klip produksi.

## 0j. NPC Open Play & Rekan Setim di `/animation-lab` (17 Desember 2026)

- **Permintaan pengguna:** NPC Thunderbastard menyebar seperti open play (bukan pagar betis) + lebih banyak NPC termasuk tim sendiri di kedua klip.
- **Implementasi (`claudeAgent/claude-opus-5-5`):** file baru `src/prototypes/animation-lab/arcadeAB/hybridSquadLayout.ts`, `hybridSquad.ts`, `tests/engine/hybridSquad.test.ts`; T4 = 7 lawan + 5 rekan setim tersebar (bola lewat di antara 2 bek tengah, clearance ≥ 0,83 m, reaksi berurutan per kedalaman, selebrasi/lesu pasca-gol); T3 = pagar 4 + Excluder + 4 lawan + 4 rekan (pengecoh di samping bola, 3 pasangan marking). Rekan setim memakai kit striker (ramp kit rig aktif; skin beruang → rekan manusia berkit sama). `npcSpriteFactory.ts` hanya ditambah opsi `kit`/`hairToneIdx`/`back` (jalur produksi tidak berubah); bucket b30 ditambahkan untuk NPC jauh.
- **Verifikasi PM:** `pnpm typecheck`, `pnpm lint`, `pnpm test` (**43 file, 925/925**) lulus; screenshot `/private/tmp/fk-lab-npc/` dicek PM.
- **Pertanyaan terbuka:** pemain sayap T4 di luar area aman HP (5/12); pemain di tiang kanan T3 di pita tinggi mulut gawang; tampilan belakang rekan setim masih turunan art kiper; near miss bisa diperketat (~0,2 m); Prototype A masih pagar 6. Alokasi per-frame kecil masih ada di sampler. Belum di-commit.

## 0i. Thunderbastard: Rumput Hilang & Kesan Jarak Jauh di `/animation-lab` (17 Desember 2026)

- **QA visual (`codex/gpt-6.2-sol`)**: rumput hilang di akhir dolly T4 (767–1167 ms; RM 534–1167 ms) karena pita stripe `z 40–44 m` melintasi near plane → endpoint di belakang kamera bernilai `screenY 0` → satu kotak hijau menutupi semua stripe. Kesan jarak: T3 & T4 punya komposisi latar depan identik (striker/wall di baris 278/211, lensa telefoto ~27°), tanpa penanda lapangan.
- **Perbaikan (`claudeAgent/claude-opus-5-5`)**: helper baru `src/prototypes/animation-lab/arcadeAB/hybridPitchMarkings.ts` (clip near-plane di world space untuk stripe 5,5 m + garis gawang, kotak 6 yard, kotak 18 yard, titik penalti, busur D); vignette dilunakkan; framing baru — T3 `f 952` (HFOV 37,2°), T4 wide `f 506` (HFOV 64,6°, mulut gawang 84×28 px vs T3 160×53) + dolly 6 m & zoom ke `f 640`, RM menahan shot wide; cek PAR lab memakai `STAGE_PROTECTED_RECT` produksi (0 px overflow kedua klip/skin/mode); lintasan curler T3 & dive kiper disesuaikan agar dalam PAR.
- **Verifikasi PM**: `pnpm typecheck`, `pnpm lint`, `pnpm test` (**42 file, 900/900**) lulus; contact sheet browser `/private/tmp/fk-lab-fix/` (1280×800 & 390×844) dicek PM — stripe kontinu, T4 jelas lebih jauh, 0 console error.
- **Menunggu keputusan pengguna**: (1) sudut depan kotak 18 yard tetap di luar kanvas vs striker ~95 px; (2) striker 116 px tetap tergambar saat keluar bawah layar ±100 ms di dolly; (3) perubahan T3 (gawang 192→160 px, curler lebih rendah, dive kiper lebih kecil); (4) RM: tahan wide vs hard cut. Belum di-commit.

## 0h. Hybrid Back-View Arcade PoC di `/animation-lab` (16 Desember 2026)

- **Keputusan pengguna:** Memilih **tetap kamera Back-View** (belakang striker) dengan **dinamika & komedi Prototype B** + **desain karakter 64-bit gaya Prototype A** + **ekspresi wajah** (dibuat sebagai PoC di `/animation-lab` terlebih dahulu sebelum migrasi 18 klip produksi).
- **Spesifikasi Desain (`claudeAgent/claude-opus-5-5`):** [docs/pb05b-hybrid-backview-poc-spec.md](/Users/aben/Documents/Lain/Coding%20Side%20Projects/Football%20Krillion/docs/pb05b-hybrid-backview-poc-spec.md) — menemukan akar penumpukan Prototype A (bug double-scale `selectKeeperSizeBucket(proj.scale * 1.8)` + kamera rendah `camY 1.55`), menetapkan framing Back-View baru (`camY 4.2`, `horizonY 156`, Clip 2 dolly + reaction cut `i+350`), resep overlay wajah 64-bit (`focus / grit / wide / grin / happy` + *cheek reveal* melacak bola + LOD wajah NPC per bucket + *gag-beat bucket bump* 44→68 untuk Excluder & Manager), serta komposit sel selebrasi menghadap kamera (`celeb_front_airplane`, `celeb_front_knee_slide`).
- **Implementasi Lab-Only (`src/prototypes/animation-lab/arcadeAB/`):**
  - Framing, Solver, Koreografi & Unit Tests (`codex/gpt-6.2-sol`): `hybridFraming.ts`, `abSolver.ts` (`solveHybridClip`), `hybridChoreography.ts`, `tests/engine/hybridBackViewPoc.test.ts` (19/19 tes lulus).
  - Face Overlay, Renderer 2D Canvas & Integrasi UI (`antigravity/gemini-4-neon`): `faceOverlay.ts`, `hybridBackViewController.ts` (0 WebGL context, `imageSmoothingEnabled = false`), dan toggle **`Hybrid Back-View PoC`** (default) vs **`3/4 Oblique B`** pada panel kanan `ArcadeABView.tsx`.
- **Verifikasi PM & Browser QA (`codex/gpt-6.2-sol`):**
  - `pnpm typecheck`: **PASS** (0 error)
  - `pnpm lint`: **PASS** (0 error, 0 warning)
  - `pnpm test`: **PASS** (**42/42 file tes, 872/872 tes lulus**)
  - `pnpm build`: **PASS** (Next.js 16.5.1 standalone sukses)
  - **Browser Visual QA (`1280×800`, `codex/gpt-6.2-sol`):** **0 Next.js overlay issue**; setelah penyesuaian referensi Topbinz ke **lensa telephoto arcade (`focalLength: 960`, `horizonY: 64`, `camY: 3.0`, gawang heroik ~220×73 px, rasio harmonis Striker : Tembok : Kiper ≈ 115 : 84 : 60 px)**, pembersihan lengan selebrasi Opsi A asli, *perspective ball LOD* (`selectBallSizePx`) + pantulan bola di dalam jaring, dan tiang/mistar terurut di `z = 0`, frame *Contact* dan *Celebration* tampil proporsional, bersih, dan tanpa *giant-vs-mini distortion*.

---

## 0g. Prototipe Perbandingan "Arcade Feel A/B" di `/animation-lab` (12–13 Desember 2026)

- **Latar belakang:** Pengguna menilai animasi produksi saat ini masih terasa lebih *awkward* dibanding referensi *arcade* seperti `topbinz.io`, lalu memilih **Opsi 3**: membangun tab perbandingan *side-by-side* di `/animation-lab` sebelum merombak 18 klip produksi.
- **Spesifikasi Desain (`claudeAgent/claude-opus-5-5`):** [docs/pb05b-animation-lab-prototypes-spec.md](/Users/aben/Documents/Lain/Coding%20Side%20Projects/Football%20Krillion/docs/pb05b-animation-lab-prototypes-spec.md) — menetapkan 2 prototipe pada satu jam tersinkronisasi di titik *contact* (`C = max(leadA, leadB)`), 2 klip uji (*Top-Bins Curler T3 + 4-Man Wall & Draught Excluder* dan *30-Yard Thunderbastard T4 + 6-Man Linked Wall + Rival Manager*), kontrol *Play/Pause*, *0.35× Slow-Mo*, *Scrubber 1 ms*, *Human #10 ↔ Bear #10*, *Silhouette*, *Phone Crop (PAR)*, *Debug Overlay*, *Reduced Motion*, protokol tonton 30 detik, dan *Scorecard M1–M5 + A1* (aturan keputusan: B menang hanya jika `ΣM(B) − ΣM(A) ≥ 4`).
- **Implementasi Lab-Only (`src/prototypes/animation-lab/arcadeAB/`):**
  - **Simulasi, Clock, Proyeksi, Solver & Koreografi:** `abTypes.ts`, `easing.ts`, `abClock.ts`, `obliqueProjection.ts`, `abSolver.ts`, `choreographyA.ts`, `choreographyB.ts` (nol perubahan pada engine produksi).
  - **Renderer 2D Canvas Nearest-Neighbor (`640×360`, `imageSmoothingEnabled = false`, 0 WebGL context — bebas WebGL context limit berdampingan dengan `ProductionClipInspector` & `Side-by-Side`):**
    - `backViewArcadeController.ts` (**Prototype A — Snappy Back-View Arcade**): memakai *sprite sheet* Opsi A asli (termasuk stamping `#10` di Beruang), *run-up* 240 ms, *integer feet-anchored squash & stretch*, kurva *eased ball*, *hit-stop* + *camera punch* + *trauma² shake*, dan gag tembok/Excluder/pelatih ter-*retime*.
    - `chunkyRig.ts` & `obliqueStageController.ts` (**Prototype B — 3/4 Oblique Chunky 64-Bit Arcade**): karakter *chunky* 3,5 kepala (`PLACEHOLDER`, Human 64 px, Bear 70 px, outline `#0E1528` 1 px, 3-tone shading), kamera 3/4 *oblique broadcast*, *coil* 180 ms → *smear* 60 ms → *hit-stop* → lintasan Bézier 3D + *net bulge* + *confetti/fireworks* + selebrasi menghadap kamera.
  - **Integrasi UI:** `ArcadeABView.tsx` dipasang sebagai tab utama **"Arcade Feel A/B"** di `AnimationLabView.tsx` (tetap ter-mount saat pindah tab, clock di-pause via prop `active`; tab lama `Side-by-Side` dan `A/B Blink` tetap utuh).
- **Verifikasi PM & Browser QA (`codex/gpt-6.2-sol`):**
  - `pnpm typecheck`: **PASS** (0 error)
  - `pnpm lint`: **PASS** (0 error, 0 warning)
  - `pnpm test`: **PASS** (**41/41 file tes, 853/853 tes lulus**, termasuk 11 tes baru di `tests/engine/arcadeFeelLab.test.ts` yang memverifikasi AC2–AC7)
  - `pnpm build`: **PASS** (Next.js 16.5.1 standalone sukses)
  - **Browser Visual QA (`1280×800`, `codex/gpt-6.2-sol`):** **PASS** — kedua panel Prototype A dan Prototype B tampil bersih saat load awal maupun setelah pindah tab `Side-by-Side → Arcade Feel A/B`, untuk `Human #10` dan `Bear #10`, dengan **0 Next.js error overlay issue** dan **0 WebGL context** terpakai oleh kedua panel lab.

---

## 0f. Perbaikan Playtest: Skin Beruang Hilang & NPC 64-Bit Multi-Bucket Perspektif (12 Desember 2026)

- **Laporan pengguna:** (1) Saat memakai skin **Beruang #10**, karakter sempat hilang di tengah animasi; (2) NPC masih tampak balok/aneh, kadang terlalu besar atau terlalu kecil, dan tidak natural.
- **Audit 3-Agent Paralel** (`antigravity/claude-opus-5-5`, `antigravity/gemini-4-neon`, dan temuan awal `codex/gpt-6.2-sol` sebelum kuota Codex tercapai):
  1. **Akar masalah Beruang hilang (terkonfirmasi 100%):**
     - `knee_slide` di `celebrationPlan.ts` mengaktifkan `mirror = true` saat striker berada di kanan tengah (`screenX > 320`, misalnya `outside_box_dipping_knuckleball`), lalu meminta frame yang tidak ada di compact mirrored sheet 7-frame (`optionAFrameTimeline.ts` / `optionAAtlas.ts`), sehingga mengembalikan `Texture.EMPTY` selama 970 ms sementara bayangan tetap meluncur.
     - Pada klip `inside_box_near_post_drive` dan `inside_box_penalty_finesse`, `framingCamX` solver mendorong Beruang (yang band-nya lebih lebar) keluar batas PAR `[184..456]` sehingga terpotong di layar HP.
     - Lifecycle `SET_SKIN` (`rebuildStrikerAssets`) sempat menghancurkan tekstur sebelum rebind dan belum memulihkan `.visible` saat paused.
  2. **Akar masalah NPC aneh & perspektif salah:**
     - `npcSpriteFactory.ts` sebelumnya menggambar semua manusia di satu ukuran tetap `32×48` px (kameramen belakang gawang 2× terlalu besar, wasit/bek dekat kamera 2,5× terlalu kecil), berbentuk kotak datar 2-tone tanpa bayangan kontak, `keeperOverride` tetap `48×48`, `npcBehindSprites` hanya 4 slot (kurang untuk 5 merpati + 3 fotografer), dan `ballInFrontLayer` terpisah dari `npcOnPitchLayer` sehingga bola tidak depth-sort dengan tembok bek.
- **Perbaikan yang diterapkan** (Desain oleh `claude-opus-5-5`, integrasi engine oleh `antigravity/gemini-4-neon`):
  - **Beruang tidak pernah hilang:** frame selebrasi mirrorable masuk ke `getMirroredOptionAFrameIds()` + larangan mirror frame menghadap kamera + fallback on-demand tanpa `Texture.EMPTY`; framing solver menjaga Beruang tetap di dalam PAR; lifecycle `SET_SKIN` aman saat paused/playing; ditambah 60 tes regresi di `tests/engine/bearVisibilityFixes.test.ts`.
  - **NPC 64-bit Hi-Bit Multi-Bucket (`src/engine/stage/gimmicks/npcSpriteFactory.ts`):** NPC manusia & `keeperOverride` kini dirender dari siluet kiper Opsi A yang diwarnai ulang per peran (bek slate + 3 variasi warna kulit, wasit hitam/kuning, kameramen/fotografer rompi hi-vis + kamera, pelatih jas/syal, varian Natal) di **6 bucket ukuran (`14/20/30/44/68/96 px`)** dengan grounding 0 px float dan `headTopOffsetPx` akurat; burung/drone memakai 2 ukuran (`small`/`large` di ambang `16 px/m`).
  - **Integrasi Engine (`src/engine/stage/stadiumStageController.ts`, `sampleGimmicks.ts`):** pemilihan bucket per-NPC dengan *hysteresis* 300 ms, *universal depth culling* (`6.5..66.9 m`), 8 bayangan kontak NPC di `shadowsLayer` + sinkronisasi bayangan `keeperOverride`, *true world-Z depth sorting* (bola, kiper, NPC, prop, ikon berbagi `npcOnPitchLayer` terurut `zM`), pool 8-sprite untuk `npcBehindGoalLayer`, wipe 3-langkah `KEEPER CAM`, dan ritme NPC diselaraskan ke 83 ms.
- **Verifikasi PM:**
  - `pnpm typecheck`: **PASS** (0 errors)
  - `pnpm lint`: **PASS** (0 errors, 0 warnings)
  - `pnpm test`: **PASS** (**40/40 file tes, 842/842 tes lulus**, termasuk 60 tes baru `bearVisibilityFixes.test.ts`)
  - `pnpm build`: **PASS** (Next.js 16.5.1 standalone sukses)
  - **Browser WebGL QA (`1280×800`, skin Bear #10 via Locker Room):** diverifikasi visual pada `Top-Bins Curler` (tembok 4-bek + bek tiduran kini berproporsi 64-bit natural dengan bayangan kontak & perspektif pas, Bear #10 utuh dengan decal `#10`) dan `Dipping Knuckleball`.

---

## 0e. Implementasi PB05a & PB05b (12 Desember 2026)

- **Tujuan:** Mengeksekusi ekstensi Phase 1 (`PB05a` dan `PB05b`) sesuai aturan orkestrasi agent (`.agent/rules.md` §9, termasuk pembaruan §9.5 tentang fleksibilitas provider alternatif untuk pengelolaan usage).
- **Orkestrasi Agent:**
  - **Desain (`claudeAgent/claude-opus-5-5`, `effort: high`):** Menyusun `docs/pb05a-fullscreen-stage-ui-spec.md` dan `docs/pb05b-arcade-motion-gimmicks-celebrations-spec.md`.
  - **Engineering critical (`antigravity/gemini-4-neon`):** Mengimplementasikan engine core `PB05a` (`src/contracts/stage.ts`, `src/engine/stage/fitStage.ts` + 19/19 tes `V-FS1`, PixiJS v8 *windowed overscan* di `stadiumStageController.ts` / `netLattice.ts` / `pixelArtFactory.ts`, `PixelStadiumStage.tsx`) serta engine core `PB05b` (`src/contracts/celebrations.ts`, `src/engine/stage/celebrationPlan.ts`, `src/engine/stage/gimmicks/*`, koherensi gerak di `backViewTimeline.ts` & `backViewCamera.ts`, integrasi depth-sorting, epilogue selebrasi, smash zoom, dan `stage_cue` di `stadiumStageController.ts` & `useMatchFlow.ts`).
  - **Engineering UI/Audio/Tests (`codex/gpt-6.2-sol`, `high` & `medium`):** Mengimplementasikan shell full-screen, Top Floating HUD, `MatchDock`, `RevealPill`, upward `AnswerCombobox`, `useKeyboardSafeLayout`, floating debug drawer, 12 cue audio Web Audio SFX prosedural baru di `src/engine/audio/soundEngine.ts`, serta suite tes `celebrationHook.test.ts`, `pb05bMotionAndGimmicks.test.ts`, `useKeyboardSafeLayout.test.tsx`, dan pembaruan tes komponen.
- **Verifikasi PM:**
  - `pnpm typecheck`: **PASS** (0 error)
  - `pnpm lint`: **PASS** (0 error, 0 warning)
  - `pnpm test`: **PASS** (**39 file tes, 781/781 tes lulus**)
  - `pnpm build`: **PASS** (Next.js 16.5.1 standalone sukses)
  - `git diff --check`: **PASS** (bersih)
  - Browser HUD & iOS keyboard pan check (Codex): 0 overflow di 8 lebar viewport (Daily/Casual/Ranked), compact HUD 40 px & dock mengikuti keyboard.
  - **Visual QA Browser Nyata (PM, 12 Desember 2026):** Diuji di browser WebGL pada **Desktop `1280×800`** dan **Mobile `390×844`** (`/?debug=1`, alur match Casual nyata):
    - Desktop `1280×800`: Lobby full-bleed (pitch + busur D mulus hingga bawah, 0 kotak hitam), `MatchDock` tengah bawah + dropdown upward (`Steaua Bucharest` → **100 pts Half Field Shot** + `+10 Skin bonus` di Top Floating HUD), `MatchDock` *collapse* saat animasi gol & `RevealPill` tampil rapi, serta klip PB05b `Top-Bins Curler` (tembok hidup 4-bek + bek tiduran + 4 ikon `!` pixel tajam, 0 blur/mixels).
    - Mobile `390×844`: Lobby & match full-bleed dengan pitch overscan mulus di belakang sheet & `MatchDock`, striker `#10` + gawang + kiper tidak tertutup, dropdown upward (`Oleg Salenko`) rapi di atas dock, `MatchDock` *collapse* & `RevealPill` tampil rapi, 0 overflow horizontal, dan **0 console error**.
- **Terbuka (jujur, belum dijalankan):**
  - Uji audio & FPS di perangkat fisik (iPhone Safari via Tailscale, Android Chrome, Bluetooth) untuk menutup `PB05`.
  - Review pengguna atas opsi desain yang diambil sebagai default (`docs/pb05a-fullscreen-stage-ui-spec.md` §11 O1–O6 dan `docs/pb05b-arcade-motion-gimmicks-celebrations-spec.md` §E E1–E8).

---

## 0d. Riset TopBinz & Revisi PRD v1.2 / Ekstensi Phase 1 (12 Desember 2026)

- **Tujuan:** Melakukan riset kompetitor `topbinz.io` dan mencatat 4 adopsi arah produk yang disetujui pengguna ke `.agent/PRD.md` (v1.2) serta `.agent/implementationPhases.md`.
- **Keputusan pengguna yang dicatat:**
  1. **Full-Screen Stage + Floating Prompt Tengah Bawah (`PB05a`):** Panggung stadion diubah menjadi *full-viewport canvas* (`100vw × 100dvh`) dengan Top Floating HUD dan kotak prompt mengambang di tengah bawah yang *collapse/fade-out* saat animasi gol diputar.
  2. **Gimik NPC Gol Langka Orisinal (`PB05b`):** Gol Tier 3–5 dilengkapi NPC/gimik lapangan orisinal tanpa menyalin gimik "bus" (*Outside the Box*: tembok hidup + bek tiduran, papan LED + kameramen; *Screamer*: formasi 6-bek berangkulan + pelatih pegang kepala, burung/drone + flash fotografer; *Half Field Shot*: kiper *off his line* minum botol air lalu panik mundur ke jaring, wasit kena hempasan angin + kembang api *Krillion*, dan *easter egg* kucing stadion).
  3. **Koherensi Bahasa Gerak Pixel-Arcade (`PB05b`):** Masalah gerak pemain & bola yang terasa *awkward*/"dipaksakan" diatasi dengan menyelaraskan animasi ke gaya pixel-arcade/cartoonish (*anticipation*, *squash & stretch* dinamis, timing *snappy*, *follow-through* kenyal, *camera punch*), bukan memaksakan realisme kaku di atas sprite pixel.
  4. **Sistem Selebrasi Pasca-Gol (`PB05b`, `PB06`, `PB07`):** Selebrasi generik bereskalasi per tier (*Fist Pump* → *Knee Slide* → *Acrobatic Backflip / Power Roar* → *Cold Shrug / Arms Wide + Confetti*), ditambah **Signature Celebration eksklusif per skin** di Phase 2 dengan nama samaran aman hak cipta — **selebrasi gaya *Siuu* (*Air Spin Leap*) eksklusif hanya untuk skin homage Ronaldo**, sedangkan skin lain memiliki selebrasi ikonik khas masing-masing.
- **File diubah:** `.agent/PRD.md`, `.agent/implementationPhases.md`, `.agent/sessionHandoff.md`. Tidak ada perubahan kode runtime atau aset pada sesi ini.

---

## 0c. Bug search final Phase 1 & perbaikan (12 Desember 2026)

- **Bug search 3-agent paralel** (aturan §9.6) di HEAD `f45d063`: `claude-opus-5-5` (integritas produk & alur), `gemini-4-neon` (render/performa/audio/React), `gpt-6.2-astra` (server/API/anti-cheat/persistensi). Tidak ada P0.
- **Keputusan pengguna:** Daily tanpa satu pun jawaban yang dikirim (hanya timeout) lalu quit = forfeit (0 Krill Coins, tanpa streak), di server dan offline (`playerSubmittedAnswer`).
- **Fixes A (`gemini-4-neon`)** — server & alur match: prompt Daily hari ini dikeluarkan dari pool Casual/Ranked + rare example/hint diblokir sampai 00:00 UTC; answer/advance idempoten, server auto-record timeout lewat deadline, klien menyimpan & mengirim ulang timeout tertunda; deadline selalu di-anchor ke waktu respons (monotonic); klip miss timeout disamakan klien–server; hint ditolak saat preview; ownership check report; pruning mendahulukan riwayat selesai; brand `Symbol.for` untuk error service (tidak jadi 500 setelah reload); `DAILY_IN_PROGRESS`; JSON store single-writer (lockfile + atomic rename); entri Daily offline `provisional`; `useMatchFlow` di-memo.
- **Fixes B (`gemini-4-neon`)** — stage: ukuran bola pra-kontak mengikuti proyeksi; atlas kiper legacy & 3 PNG legacy tidak dibangun/dimuat saat Opsi A aktif (theme toggle ±21 ms dari 48–69 ms); `DynamicPixelSurface` memakai ctx/ImageData yang di-cache dan visual dijalankan sekali per rAF (event tetap di tick sim 60 Hz); jadwal & lift di-memo, sheet mirrored rabona hanya 7 frame + pre-warm idle; penanganan `webglcontextlost/restored`; fit awal selalu diterapkan; Retry menampilkan status booting; FPS hanya dilaporkan di mode debug.
- **Fixes C (`gpt-6.2-sol`, dilanjutkan setelah run pertama gagal karena kapasitas model)** — fokus Sheet tidak dicuri; progress hold RevealPanel tidak reset & rAF dibatalkan; listener keyboard MatchScreen stabil; unlock audio iOS (`click`, silent frame saat suspended); cue `countdown_final` terpisah; `setMuted` aman dari exception; completion `localMatchRepository` idempoten; validasi wallet; coins Daily hasil recovery/provisional dikredit sekali per matchId hanya bila perangkat ini yang memainkan; lobby mengutamakan hasil server; shell tidak lagi re-render tiap detik saat match.
- **Perbaikan PM:** overflow horizontal di desktop saat match (kolom grid `minmax(0,1fr)` + freeze fit hanya untuk perangkat `pointer: coarse` lewat `prefersSoftKeyboard()`); timeout tes palet kiper dinaikkan ke 20 s (CPU-bound saat suite paralel; asersi tidak berubah).
- **Verifikasi PM:** `pnpm typecheck`, `pnpm lint`, `pnpm test` (**35 file, 588/588**), `pnpm build` lulus; `git diff --check` bersih; smoke test Chrome 1200 px: Casual berjalan, 0 error/warning konsol, tanpa scroll horizontal.
- **Terbuka:** uji audio & FPS di iPhone fisik via Tailscale (`http://100.71.106.126:3000`), Android, dan Bluetooth.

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
