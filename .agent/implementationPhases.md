# Implementation Phases — Football Krillion

| Atribut | Nilai |
| --- | --- |
| Status dokumen | Aktif; status per PBI diperbarui setiap sesi |
| Tanggal | 12 Desember 2026 |
| Kontrak produk | `.agent/PRD.md`; aturan kerja di `.agent/rules.md` |
| Platform | Web-Based Game (Next.js standalone + PixiJS v8 + `pnpm`, local-first → self-hosted home server → scalable cloud) |
| Backlog | `PB01`–`PB16` + ekstensi Phase 1 (`PB03a`, `PB05a`, `PB05b`) dalam 4 Fase Implementasi (ID `PB01`–`PB16` tidak dinomori ulang) |
| Fokus saat ini | `PB01`–`PB04` selesai; `PB05` tinggal uji perangkat fisik pasca bug search final 3-agent; **`PB05a`** (Full-Screen Stage + Floating Bottom-Center Prompt) dan **`PB05b`** (Koherensi Animasi Pixel-Arcade, Gimik NPC Gol Langka, & Selebrasi Tiered) selesai diimplementasikan & lulus regresi penuh (tinggal uji visual/perangkat fisik bersama `PB05`). |

Dokumen ini menetapkan urutan implementasi, dependency, dan *Definition of Done* (DoD) setiap PBI. Rencana bukan bukti implementasi.

---

## 1. Status & Definition of Done

| Status | Makna |
| --- | --- |
| `planned` | Scope dan dependency jelas; belum dimulai |
| `in_progress` | Sedang dikerjakan |
| `blocked` | Tertahan dependency atau keputusan pengguna (dicatat jelas) |
| `deferred` | Ditunda secara eksplisit oleh pemilik produk |
| `done` | Deliverable tersedia, terintegrasi, dan lulus verifikasi nyata |

Syarat sebuah PBI berstatus `done`:
- Implementasi frontend/renderer/backend yang terkait sudah terintegrasi (bukan mock permanen).
- Verifikasi nyata (lint/typecheck/test/browser check) telah dijalankan dan dicatat hasilnya.
- Skill yang relevan dari `.agent/rules.md` §3 telah diterapkan.
- Status pada dokumen ini dan `.agent/sessionHandoff.md` diperbarui.

### Rekap Progres — 18 Desember 2026 (baris Phase 2 dan total diperbarui 26 Desember 2026)

| Fase | `done` | `in_progress` | `planned` | `blocked` | Total |
| --- | :---: | :---: | :---: | :---: | :---: |
| Phase 1 — MVP Web Core & Pixel Goal Stage (`PB01`–`PB05b`, termasuk `PB03a`) | 6 | 2 | 0 | 0 | 8 |
| Phase 2 — 4-Category Skins, Modular Rig & Gacha (`PB06`–`PB09`) | 4 | 0 | 0 | 0 | 4 |
| Phase 3 — Ranked Mode, Anti-Cheat & Leaderboards (`PB10`–`PB13`) | 0 | 0 | 4 | 0 | 4 |
| Phase 4 — Christmas Seasonal Event & Launch Polish (`PB14`–`PB16`) | 0 | 0 | 3 | 0 | 3 |
| **Total PBI** | **10** | **2** | **7** | **0** | **19** |

---

## 2. Phase 1 — MVP Web Core & Pixel Goal Stage

### `PB01` — Web App Scaffolding, Contracts & PixiJS v8 Guest Viewport
- **Status:** `done` (10 Desember 2026)
- **Dependency:** Keputusan awal sudah dikunci (Full English UI/trivia, `pnpm`, local-first → self-host home server).
- **Skill Prioritas:** `nextjs-app-router-patterns`, `react-best-practices`, `pixijs`, `game-development/web-games`, `emil-design-eng`, `game-ui-ux`, `codixel`, `pixelcore`.
- **Deliverable:** Project Next.js 16.5.1 (`output: 'standalone'`, TypeScript 6.0.3, Tailwind CSS 4.3.5, `pnpm`), Design System (`docs/design-system.md`), domain contracts (`src/contracts/*`), local-first repository adapters (`src/repositories/local/*`), serta PixiJS v8 64-bit guest viewport (`320×180` integer-scaled, `scaleMode: 'nearest'`, Matchday + Winter Krillion starter stadium & 4-category modular rig preview).
- **Verifikasi:** `pnpm typecheck` PASS, `pnpm lint` PASS (0 warning), `pnpm test` PASS (8 file / 35 test), `pnpm build` PASS (`.next/standalone/server.js`), smoke test HTTP SSR `GET /` = `200` (`data-theme="christmas"` di Desember). *Catatan jujur:* inspeksi visual interaktif WebGL di browser nyata masih menunggu review langsung pengguna / uji browser Phase 1.

### `PB02` — Original Football Krillion UI Shell & 7-Prompt Match Flow
- **Status:** `done` (10 Desember 2026)
- **Dependency:** `PB01` (`done`)
- **Skill Prioritas:** `emil-design-eng`, `animate`, `choreograph`, `game-ui-ux`, plugin `ui-ux-pro-max`.
- **Deliverable:** Spesifikasi UI lengkap (`docs/pb02-match-ui-spec.md`), pure match state machine & fuzzy/diacritic/alias autocomplete engine (`src/engine/match/*`), komponen UI 7-prompt lengkap (`src/components/match/*` — Play Lobby, Match HUD + 7-pip shot tracker, 3s Preview, 25s `clip-path` Countdown Bar & whole-second numeral, upward mobile Smart Autocomplete ARIA combobox, StageBanner + RevealPanel, Full Time summary + Share Sheet + Report Missing Answer + anti-spoiler rare examples), serta integrasi penuh di `FootballKrillionShell` & `PixelStadiumStage` (`?debug=1` untuk sandbox PB01).
- **Verifikasi:** `pnpm typecheck` PASS, `pnpm lint` PASS (0 warning), `pnpm test` PASS (14 test files / 78 tests, mencakup seluruh 7 automated checks §5 + uji anti-spoiler Daily vs Casual/Ranked), `pnpm build` PASS (standalone), smoke test HTTP SSR `GET /` = `200`. *Catatan jujur:* uji visual perangkat fisik/browser nyata `V-1`–`V-8` belum dijalankan otomatis; disiapkan untuk uji manual (`pnpm dev`) dan audit akhir Phase 1.

### `PB03` — Curated Trivia Engine & Fixed Editorial Rarity Scoring
- **Status:** `done` (10 Desember 2026)
- **Dependency:** `PB01` (`done`), `PB02` (`done`)
- **Skill Prioritas:** `postgres-best-practices`, `drizzle-orm-expert`, `nextjs-app-router-patterns`, `test-driven-development`.
- **Deliverable:** Drizzle ORM PostgreSQL schema siap home-server (`src/db/schema.ts`, `src/db/index.ts`, `src/db/seed.ts`, `drizzle.config.ts`), dataset trivia English terkurasi & terverifikasi penuh (`src/data/trivia/prompts.json`: **35/35 soal terverifikasi catatan resmi FIFA/UEFA/liga/RSSSF**, **434 jawaban** lengkap 5 tier, 8 soal bertag Natal; `src/data/trivia/entities.json`: **449 entitas global**), server-authoritative trivia engine (`src/server/trivia/*`), 8 Next.js API routes (`/api/entities`, `/api/matches/*`, `/api/reports`), client API repositories (`src/repositories/api/*`), perbaikan `answerEntityType` untuk seluruh 35 soal, serta penyambungan penuh ke `FootballKrillionShell` & `useMatchFlow`.
- **Verifikasi:** `pnpm typecheck` PASS, `pnpm lint` PASS (0 warning), `pnpm test` PASS (**18 test files / 100 tests**, termasuk `curatedDatasetIntegrity.test.ts`), `pnpm build` PASS (standalone mem-bundle `prompts.json` & `entities.json` byte-for-byte), live HTTP smoke test `.next/standalone/server.js` PASS, dan audit fakta independen 35/35 soal oleh `codex/gpt-6.2-sol` (`high`) PASS. *Catatan jujur:* `rarityTier` & `seedPickCount` tetap ditandai sebagai editorial placeholder (belum telemetri pemain nyata), dan `seed.ts` ke PostgreSQL live belum dijalankan karena dev masih local-first tanpa `DATABASE_URL`.

### `PB03a` — Perluasan Bank Soal Trivia (Curated Prompt Bank Expansion)
- **Status:** `in_progress` — **Tahap 1 tercapai 20 Desember 2026**: bank v1.1.2 berisi 122 soal (transfer 9), 1468 jawaban, 945 entitas; gate `ENFORCE_PB03A_STAGE_ONE` aktif & lulus. Alur draft → audit independen → re-audit non-Claude → merge. **24 Desember 2026:** v1.1.3, pemain pinjaman dihitung di tujuh soal transfer (keputusan pemilik), 1478 jawaban, 954 entitas. **25 Desember 2026:** v1.1.4, tiga klub terakhir B09 masuk (Liverpool 2016–2017, Man City 2016–2018, West Ham 2018–2019): 125 soal (transfer 12), 1525 jawaban, 998 entitas. Tidak ada lagi soal HOLD di B09. Berikutnya Tahap 2 (target di PRD/batch plan).
- **Dependency:** `PB03` (`done`). PBI ini menjadi dependency `PB11` (Ranked) dan `PB12`/`PB13` (leaderboard & reset mingguan).
- **Skill Prioritas:** `game-design-review`, `game-balance-analysis`, `test-driven-development`, `drizzle-orm-expert`.
- **Latar belakang (kondisi 17 Desember 2026):** `src/data/trivia/prompts.json` baru berisi **35 soal** (434 jawaban, 449 entitas). Satu match memakai 7 soal, jadi bank soal hanya cukup untuk 5 match tanpa pengulangan. Daily (`selectDailyPrompts`) mengambil 7 soal per hari dari 35 soal yang sama, sehingga soal Daily cepat berulang. Casual (`selectPoolPrompts`) mengecualikan 7 soal Daily hari ini serta 14 soal dari 2 match Casual terakhir, sehingga butuh minimal 28 soal tersisa. Dengan 35 soal, pool berada sangat dekat dengan batas tersebut. Ranked mingguan akan memperparah masalah ini.
- **Target jumlah soal (Tahap 1 dikonfirmasi pengguna, Tahap 2 masih usulan):**
  - **Tahap 1:** minimal **120 soal** untuk pool `daily`/`casual`/`ranked`, dengan setiap kategori (`player`, `country`, `club`, `manager`, `stadium`, `tournament`, `trophy`, `record`, `transfer`) berisi minimal **8 soal**.
  - **Tahap 2 (sebelum `PB11`):** minimal **200 soal**. Angka ini memberi rotasi Daily sekitar 4 minggu tanpa soal berulang (7 × 28 = 196).
  - Paket Natal (`christmas`) tidak termasuk target ini dan tetap dikerjakan di `PB15`. Namun, pipeline verifikasi dari PBI ini dipakai ulang di sana.
- **Deliverable:**
  - Soal & jawaban baru di `src/data/trivia/prompts.json`, ditambah entitas baru di `src/data/trivia/entities.json`. Semuanya dalam bahasa Inggris dan memakai format serta 5 tier rarity yang sama dengan `PB03`. Setiap soal wajib memiliki `cutoffNote` (batas waktu data), `sourceNote` (sumber resmi: FIFA/UEFA/liga/RSSSF atau setara), dan `verifiedAt`.
  - Alur kurasi terdokumentasi (`docs/trivia-curation-guide.md`): kriteria soal yang baik (jumlah jawaban valid, sebaran tier, menghindari jawaban yang ambigu atau cepat basi), format sumber, alias/diakritik entitas, serta langkah verifikasi.
  - Audit fakta independen untuk setiap batch soal baru (seperti audit 35/35 di `PB03`) oleh agent/model terpisah, dengan hasil per soal dicatat.
  - Penguatan `tests/server/curatedDatasetIntegrity.test.ts`: jumlah minimal soal per mode & kategori, ID unik, setiap jawaban merujuk entitas yang ada, tidak ada alias bentrok antarentitas, dan field sumber/tanggal verifikasi wajib terisi.
  - Kenaikan `version` dataset dan sinkronisasi `src/db/seed.ts` agar bank soal baru ikut ter-seed ke PostgreSQL.
- **Aturan anti-halusinasi:** Jangan mengarang fakta, statistik, atau daftar jawaban. Soal yang belum terverifikasi tidak boleh masuk pool produksi; tandai sebagai draft/placeholder secara eksplisit. `rarityTier` & `seedPickCount` tetap berstatus editorial placeholder sampai ada telemetri pemain nyata.
- **DoD tambahan:** Target tahap yang dikerjakan tercapai, audit fakta lulus 100% untuk soal yang masuk pool, `pnpm typecheck`/`lint`/`test`/`build` lulus, dan uji Casual berturut-turut (≥ 3 match) tidak mengulang soal dari 2 match terakhir maupun soal Daily hari ini.

### `PB04` — 64-Bit Pixel Art Stadium Stage & 15 Goal Animations (+3 Miss)
- **Status:** `done` (10 Desember 2026)
- **Dependency:** `PB01` (`done`)
- **Skill Prioritas:** `codixel`, `pixelcore`, `pixijs`, `game-feel`, `camera-systems`, `game-development/2d-games`.
- **Catatan Revisi Visual & Kamera (Feedback Pengguna — 10 Desember 2026):** Di-upgrade penuh ke **64-bit hi-bit `640×360` sudut kamera Back View** (belakang punggung striker menghadap lurus ke gawang & kiper, nomor punggung bold `7×9` terlihat jelas, **Beruang asli ber-jersey pemain** untuk skin hewan, gawang & garis lapangan diproyeksikan dari satu fungsi `projectPitch()` sehingga gawang 100% pas di garis gawang di semua jarak, serta 5 jarak tier gol benar-benar berbeda dari dalam kotak 6 yard hingga lingkaran tengah). Termasuk perbaikan bug UI autocomplete desktop terpotong & penghapusan kotak `Era ·` yang redundan.
- **Deliverable:** Spec Back-View (`docs/pb04-backview-stage-spec.md`), 5 aset PNG 64-bit Back View (`matchday-backview-backdrop.png`, `christmas-backview-backdrop.png`, `striker-backview.png`, `bear-backview.png`, `keeper-frontview.png`), `pitchProjection.ts`, `backViewCamera.ts`, `backViewTimeline.ts` (18 animasi berjarak akurat), `netLattice.ts` (3D damped-spring 6 preset), `pixelArtFactory.ts` (3D pitch + goal renderer, 6 pre-baked keeper LOD, 5 discrete ball sizes, bold `7×9` back number, real grizzly bear kit recolor), `stadiumStageController.ts` (hybrid `integer`/`sharp-bilinear`, 60 Hz, hit-stop, trail per tier, FX Natal), perbaikan `AnswerCombobox.tsx` & `PromptCard.tsx`, serta `?debug=1` 18-animation inspector.
- **Verifikasi:** `pnpm typecheck` PASS, `pnpm lint` PASS (0 warning), `pnpm test` PASS (**21 test files / 310 tests**, termasuk 96 test matematis Back View dengan 0 piksel drift tiang-garis di 1.302 posisi kamera), `pnpm build` PASS (standalone), `git diff --check` PASS. *Catatan jujur:* inspeksi visual browser nyata (`BV-1`–`BV-9`) siap dicek langsung oleh pengguna via `pnpm dev` (`http://localhost:3000` & `http://localhost:3000/?debug=1`).
- **Revisi animasi (12 Desember 2026, `docs/pb04-animation-revision-spec.md` §B–§G):** walk-in baru dengan kontak 1100 ms, 18 ancang-ancang unik berbasis jarak, model fase kiper, 75/32 frame Opsi A yang di-bake ulang, event `touch` + SFX `ball_touch`, TAIL hanya untuk tembakan melengkung, nomor punggung mengikuti torso, dan inspector klip produksi di `/animation-lab`. Verifikasi: `pnpm typecheck`/`lint`/`test` (31 file, 525 tes)/`build` lulus, ditambah QA Chrome desktop dan 390 px. Rincian dan penyimpangan ada di [handoff](./sessionHandoff.md) §0. Persetujuan pengguna atas proof sheet (§E.5) masih terbuka.
- **Perbaikan playtest (12 Desember 2026, `docs/pb04-animation-revision-spec.md` §H):** siluet beruang dibersihkan (tanpa punuk, ekor, jumbai; ada leher; lengan baju menutup bahu; torso mulus 20 segmen) dan nomor punggung kini decal jersey dengan gaya A (box/outline penuh) sesuai pilihan pengguna. Masker punggung dari pass ID torso dipakai untuk clip saat runtime. Visibilitas memakai aturan 2 tingkat yang sama untuk kedua body (`backDot ≥ 0,15` / `|roll| ≤ 90°` / cakupan ≥ 0,35 dengan dead band; tingkat penuh `≥ 0,37` menjaga ≥ 0,75 tinta per digit, tingkat parsial `[0,15; 0,37)` menampilkan nomor terpotong masker pada `wrap_follow`, `volley_follow`, `lean_back_strike`). Frame tersembunyi turun dari 32/31 → 14/14 → **11/11** (hanya `FRONT_FACING_OPTION_A_FRAMES`: 8 menghadap kamera + 3 salto terbalik), dengan **0 pop** di seluruh 18 klip/rig/reduced motion. Verifikasi: rantai `typecheck`/`lint` (0 warning)/`test` (31 file, 536 tes)/`build` lulus, bake deterministik (PNG sheet byte-identik), dan proof sheet `proof-number-{human,bear}.png` diperbarui serta dicek visual. Status tetap `done`; persetujuan akhir pengguna atas proof sheet masih terbuka.

### `PB05` — Daily Challenge & Casual Mode Dasar + Procedural Audio SFX
- **Status:** `in_progress` — bug search final 3-agent Phase 1 (12 Desember) selesai dan seluruh temuan diperbaiki; tinggal uji perangkat fisik (iPhone via Tailscale, Android, Bluetooth) sebelum `done`; **ditunda pemilik 24 Desember 2026**.
- **Dependency:** `PB02`, `PB03`, `PB04`
- **Skill Prioritas:** `ui-sound-design`, `game-development/game-audio`, `progressive-web-app`.
- **Deliverable:** Daily Challenge (1 paket/hari + streak lokal), Casual Mode replayable, serta Web Audio API / Tone.js SFX (klik, countdown, peluit, tendangan, sorak gol sesuai tier) dengan toggle mute.
- **Verifikasi otomatis 12 Desember.** `pnpm typecheck`, `pnpm lint`, `pnpm test` (35 file, 588 tes), dan `pnpm build` lulus setelah perbaikan bug search final. Rincian di [handoff](./sessionHandoff.md) §0c.

### `PB05a` — Full-Screen Stadium Viewport & Floating Bottom-Center Prompt UI
- **Status:** `done` (12 Desember 2026 — tinggal uji visual perangkat fisik iPhone/Android bersama `PB05`)
- **Dependency:** `PB02`, `PB04`, `PB05`
- **Skill Prioritas:** `emil-design-eng`, `game-ui-ux`, `animate`, `choreograph`, `pixijs`, plugin `ui-ux-pro-max`.
- **Deliverable:** Spesifikasi lengkap (`docs/pb05a-fullscreen-stage-ui-spec.md`, Claude Opus 5.5), algoritma PAR-driven `computeStageCoverFit` (`src/engine/stage/fitStage.ts`), PixiJS v8 *windowed overscan* (pitch terus terproyeksi mulus melewati baris 359, sky fill, snow density/wrap, letterbox & punch-in berbasis window di `stadiumStageController.ts`, `netLattice.ts`, `pixelArtFactory.ts`), satu `PixelStadiumStage` persisten `fixed inset-0` lintas mode (`lobby`/`match`/`summary`/`page` dengan `SET_PAUSED` di `page`), Top Floating HUD responsif + Krill Coins + rilis skor/pip tepat saat `STAGE_IMPACT`, Floating Bottom-Center `MatchDock` (otomatis *collapse/fade-out* saat `reveal_awaiting_impact`), `RevealPill` 2 baris dengan hold bar 3 px, `AnswerCombobox` selalu membuka ke atas (`useKeyboardSafeLayout` aman terhadap *safe area* & *virtual keyboard*), serta floating debug drawer (`?debug=1`).
- **Verifikasi:** `pnpm typecheck` PASS, `pnpm lint` PASS (0 warning), `pnpm test` PASS (**39 file, 781/781 tes**, termasuk 19/19 `fitStageCover.test.ts`, `useKeyboardSafeLayout.test.tsx`, `stadiumStageLifecycle.test.tsx`), `pnpm build` PASS, `git diff --check` PASS, serta cek browser HUD tanpa overflow di 8 lebar viewport + simulasi iOS keyboard pan (Codex). *Catatan jujur:* uji perangkat fisik iPhone/Android masih terbuka bersama `PB05`.

### `PB05b` — Cohesive Pixel-Arcade Animation Overhaul, Rare-Goal NPC Gimmicks & Generic Tiered Celebrations
- **Status:** `done` (12 Desember 2026 — tinggal inspeksi visual interaktif & review proof/gaya oleh pengguna)
- **Dependency:** `PB04`, `PB05a`
- **Skill Prioritas:** `codixel`, `pixelcore`, `pixijs`, `game-feel`, `camera-systems`, `game-development/2d-games`, `ui-sound-design`.
- **Deliverable:** Spesifikasi lengkap (`docs/pb05b-arcade-motion-gimmicks-celebrations-spec.md`, Claude Opus 5.5), kontrak selebrasi & guard compile-time + runtime (`src/contracts/celebrations.ts`, `src/engine/stage/celebrationPlan.ts` — *Air Spin Leap* terkunci eksklusif untuk `homage_ronaldo`), koherensi gerak pixel-arcade (*ball flight warp*, *explosive goal-dive*, *defeat bounce*, *reduced-motion warped dolly cut*, per-tier shake caps + directional shake, PAR reaction-shot framing di `backViewTimeline.ts` & `backViewCamera.ts`), modul gimik NPC Tier 3–5 orisinal (`src/engine/stage/gimmicks/*` — tembok hidup + bek tiduran, split wall, kameramen + LED `TOP BINS!`/`WHAT A HIT!`, 6-bek berangkulan + pelatih, merpati/robin, drone + flash fotografer, kiper minum botol + `KEEPER CAM`, wasit kena angin + kembang api/konfeti, dan *easter egg* kucing stadion 12,5% deterministik), selebrasi generik per tier + epilogue ≤ 1000 ms (skippable instan saat `RESET_STAGE` / advance dari `reveal_holding`) + Tier 4 integer 2× smash zoom, serta 12 cue Web Audio SFX prosedural baru (`src/engine/audio/soundEngine.ts`) dengan prioritas ≤ 3.
- **Verifikasi:** `pnpm typecheck` PASS, `pnpm lint` PASS (0 warning), `pnpm test` PASS (**39 file, 781/781 tes**, termasuk `celebrationHook.test.ts`, 90 tes `pb05bMotionAndGimmicks.test.ts`, dan 147 tes `soundEngine.test.ts`), `pnpm build` PASS, `git diff --check` PASS. *Catatan jujur:* inspeksi visual interaktif browser pada seluruh 9 klip gimik + 5 selebrasi dan uji perangkat fisik iPhone/Android masih terbuka sebelum masuk Phase 2 (`PB06`).

- **Pembaruan lab (17 Desember 2026):** Arcade Preview memakai Hybrid Back-View sebagai satu-satunya stage. Migrasi 18 klip produksi masih terbuka.
- **Pembaruan lab (17 Desember 2026, lanjutan):** T4 phone-safe (12/12 pemain dalam crop HP), art belakang prosedural rekan setim (opt-in `rearView`), near miss bek tengah 0,206 m. Lulus 43 file / 935 tes. Rincian di [handoff](./sessionHandoff.md) §0m.

### `PB05c` — Migrasi Hybrid Back-View ke 18 Klip Produksi
- **Status:** `in_progress` (18 Desember 2026 — spec selesai, keputusan pengguna D1–D6 & Q5–Q13 tercatat di spec §0a; Q10 diputuskan 24 Desember 2026: potong langsung)
- **Dependency:** `PB05a`, `PB05b`, approval visual Hybrid Back-View di `/animation-lab` (handoff §0h–§0o).
- **Skill Prioritas:** `pixijs`, `camera-systems`, `game-feel`, `codixel`, `pixelcore`, `test-driven-development`, `chrome-browser`.
- **Spec:** [`docs/pb05c-hybrid-production-migration-spec.md`](../docs/pb05c-hybrid-production-migration-spec.md) — slice S0–S12.
- **Progres:** S0 (guard rails: ESLint larangan impor `src/prototypes/**` dari produksi, tes boundary, golden event list 18 klip) & S1 (ekstraksi modul murni ke `src/engine/stage/hybrid/`, lab identik piksel sebelum/sesudah) **selesai 18 Desember 2026** (Opus; diverifikasi PM: 46 file, 978/978 tes). S2 (fix LOD NPC produksi: error ukuran rata-rata 13,4 px → 2,8 px, tanpa pop & cull dini; codex/gpt-6.3-astra) & S3 (clip spec + ball track + harness C1–C12 hijau untuk #7 & #10; Opus) **selesai 19 Desember 2026** — diverifikasi PM: 49 file, 1079/1079 tes. Pinned deviation tembok #7 (±31 % cakupan mulut gawang) **disetujui pengguna 19 Desember 2026** (spec §0a Q13a). S4 (preset kamera 18 klip + framing solver, C1b hijau 18 klip × 2 rig × 2 kebijakan RM, transisi lensa 200 ms opsional di balik switch, default potong) selesai secara fungsional 19 Desember 2026 (codex/gpt-6.3-astra; run terputus limit sebelum laporan akhir) — diverifikasi PM: 51 file, 1120/1120 tes, build PASS, golden tidak berubah. S5 (renderer & director PixiJS hybrid di `src/engine/stage/hybridPixi/`, seam `ClipDirector` dengan `HYBRID_CLIPS` kosong + flag `?debug=1&hybrid=all`, tab lab "Hybrid Production" 18 klip × manusia/beruang) **selesai 19 Desember 2026** (Opus; diverifikasi PM: 54 file, 1156/1156 tes, lint & typecheck PASS; parity event #7/#10/#15 cocok golden; QA browser 1280×800 & 390×844 0 error, tanpa kebocoran WebGL). Tambahan 20 Desember 2026: D2a lintasan curl hybrid #7 — versi trivela ditolak, diganti curl kaki-dalam (55 file, 1167 tes). S6 Wave A (20 Desember 2026): squad #8, #9, #11, #12 dibuat; #7, #10, #11, #12 aktif di `HYBRID_CLIPS`; #8/#9 menunggu review kamera #8 (1261 tes). Berikutnya: aktivasi #8/#9, lalu S7–S12. **20 Des (S6, umpan rekan #9):** permintaan pemilik — #9 kini diawali chip dari rekan setim `t3v_layoff` (jalur hybrid saja, D2b di spec §0a; waktu/titik kontak, drive D2, golden C12 & director legacy tidak berubah). 57 file / 1269 tes. #9 tetap di luar `HYBRID_CLIPS` menunggu review lab. Lanjutan 20 Des (D2c): pose umpan khusus `npc-pass.png`, selebrasi passer dipulihkan, lead-in striker tanpa chest trap; #9 disetujui pemilik & masuk `HYBRID_CLIPS` sehingga **seluruh Wave A (#7–#12) aktif live** (commit `1f66d5c`). **S7 Wave B (#4–#6, #16–#18)** selesai 20 Des via `codex/gpt-6.3-astra` (C1–C12 hijau tanpa pin baru, post beat outcome-aware miss, near-miss #4, rebound #17) + perbaikan wajah NPC/kiper/striker & ekspresi sedih kiper di `HybridRenderer` (58 file / 1.360 tes PASS). Menunggu review pemilik di `/animation-lab` sebelum aktivasi Wave B, commit, lalu S8–S12.
- **S7, 22 Desember 2026 — done.** Pemilik menyetujui Wave B (#4–#6, #16–#18) termasuk pengecualian C1 pemain sayap #4–#6 (spec §4.5). `HYBRID_CLIPS` aktif: #4–#12 dan #16–#18 (12 klip); 58 file, 1.375 tes lulus. Berikutnya S8 Wave C (#1–#3), lalu S9 (#13–#15), S10, S11, S12.
- **S8, 23 Desember 2026 — done.** Pemilik menyetujui Wave C (#1–#3), termasuk #3 konsep A "The Wait", pin C2 #3, pendukung khusus layar lebar #1/#2, dan kit lawan otomatis (dimajukan dari S10). `HYBRID_CLIPS` aktif: 15 klip; 62 file, 1.533 tes lulus. Berikutnya S9 Wave D (#13–#15), lalu S10, S11, S12.
- **S9 Wave D, 23 Desember 2026 — done.** Pemilik menyetujui #13 A "Kejar Bola", #14 C "He Caught It!" + blackout, #15 C "The Selfie" (kamera diam), dan pin C1/C1b/C5 ketiganya. `HYBRID_CLIPS` aktif: seluruh 18 klip; 68 file, 1.638 tes lulus. Kanvas lapangan tidak lagi dibuat ulang saat kamera berguncang. Berikutnya S10, S11, S12.
- **S10, 23 Desember 2026 — done.** Ganti skin/tema tidak memotong selebrasi, nomor kembar #7 diperbaiki, skin beruang diperiksa di 18 klip, kiper ungu untuk skin teal/hijau (B1), aurora dihaluskan, arah kepala rabona #15 diperbaiki; wajah kecewa ditambahkan di #16–#18; 76 file, 1.688 tes lulus. Disetujui pemilik. Berikutnya S11, S12.
- **S11, 24 Desember 2026 — done.** Disetujui pemilik. Pada CPU 4×, 390×844: jeda awal klip rata-rata 148 → 49 ms, frame di atas 16,7 ms di 18 klip 144 → 9, stadion tampil sekitar 22 % lebih cepat di jaringan 1,6 dan 9 Mbps. Tampilan sama byte. 78 file, 1.695 tes lulus. Profil iPhone 13 fisik masih terbuka (PB05). Berikutnya S12.
- **S12, 24 Desember 2026 — disetujui pemilik.** Pipeline animasi lama dan pipeline Canvas2D di lab dihapus (±5.500 baris kode). 16.344 frame permainan sama persis dengan build S11. 76 file, 1.609 tes lulus. PRD §4.3 sudah sesuai D3. Berikutnya bug hunt.
- **Bug hunt, 24 Desember 2026 — perbaikan selesai.** Empat agent; rincian, enam temuan visual (diperbaiki dan disetujui pemilik), dan yang ditunda ada di handoff §0t. Daily yang terputus kini bisa dilanjutkan.
- **Deliverable:** modul bersama `src/engine/stage/hybrid/*` (preset kamera 18 klip, LOD perspektif, marking ter-clip near-plane, spesifikasi squad per klip berbasis data, ball track + sweep clearance, hook layer nomor punggung), renderer PixiJS hybrid di balik `ClipDirector` dengan rollout per klip, perbaikan LOD NPC produksi (ukuran terkuantisasi −35 %…+40 %, lompatan swap +54 %, cull 6,5 m), jalur skin Beruang + rekan setim manusia ber-kit striker, refinement animasi selebrasi tier PRD §4.4, tab lab "Hybrid Production", lalu penghapusan pipeline lama.
- **Verifikasi target:** constraint C1–C12 per klip × rig × RM, paritas event dengan director lama, `pnpm typecheck`/`lint`/`test`/`build`, QA browser spec §7.3 per wave dengan approval pengguna, profil 60 FPS di iPhone 13.

---

## 3. Phase 2 — 4-Category Skins, Modular Rig & Gacha

### `PB06` — Modular Layered 64-Bit Sprite Rig & Signature Celebration Hook
- **Status:** `done` — 25 Desember 2026, semua tampilan disetujui pemilik (spec `docs/pb06-modular-skin-rig-spec.md`, hasil akhir di §10). Nomor punggung NPC di semua klip (`b68` memakai 4×7), data tampilan skin, kepala Imp dan Wildcat di klip dan Locker Room, hook signature dan hook efek (keduanya masih kosong, isi di PB07). Ikut diperbaiki: wajah kosong saat tangan ke atas dan mata melayang saat menendang. Verifikasi: 1.801 tes, typecheck, lint, build di salinan, cek visual di Chrome ukuran desktop dan HP. HP fisik dan Safari belum diuji (ditunda pemilik).
- **Dependency:** `PB04`, `PB05b`
- **Skill Prioritas:** `codixel`, `pixelcore`, `game-development/game-art`, `pixijs`.
- **Deliverable:** Sistem layer sprite (base body animasi bergaya pixel-arcade koheren + kepala/maskot + jersey/warna/nomor punggung + FX + **hook Signature Celebration per skin**) sehingga setiap skin baru otomatis kompatibel dengan seluruh 15 animasi gol, gimik NPC, dan sistem selebrasi.
- **Deliverable tambahan — Layer Nomor Punggung & Alokasi Nomor NPC (ditambahkan 18 Desember 2026, PRD §5.1a):**
  - **Alokator nomor NPC:**
    - Rekan setim mendapat nomor dari `2–99`, kecuali nomor skin striker yang sedang dipakai dan nomor kiper.
    - Lawan unik di dalam timnya sendiri.
    - Alokasi deterministik (seed per klip + nomor skin).
    - Menggantikan nomor hardcode di lab (`hybridSquadLayout.ts`, striker saat ini selalu `#10`).
  - **Font angka mini pixel `3×5`** untuk bucket sedang `b44`–`b68`, digambar native (bukan downscale); `b96` memakai angka penuh; `b14`–`b30` tanpa nomor. Satu sistem untuk striker dan NPC, termasuk art tampak belakang (`rearView`, tanpa mirror).
  - **Tes:** tidak ada nomor kembar per tim untuk nomor skin acak, determinisme alokasi, dan keterbacaan angka di setiap bucket.
  - **Catatan:** font angka mini boleh diprototipekan lebih dulu di `/animation-lab` (Hybrid Back-View), lalu dibawa ke produksi bersama migrasi 18 klip.

### `PB07` — Initial Roster 4 Kategori Skin (Stylized Homage) & Per-Skin Signature Celebrations
- **Status:** `done` — 25 Desember 2026, semua tampilan disetujui pemilik (spec `docs/pb07-roster-signature-spec.md`, bukti `docs/pb07-proof/`). 14 skin di 4 kategori, masing-masing dengan Signature Celebration di #10–#14, terpasang di klip dan Locker Room. Verifikasi: 1.924 tes, typecheck, lint, build di salinan, cek visual di Chrome ukuran desktop dan HP. Pemilik mencoba di HP-nya dan menyatakan oke; Safari belum diuji.
- **Dependency:** `PB06`
- **Skill Prioritas:** `codixel`, `pixelcore`, `game-development/game-art`, `game-feel`.
- **Deliverable:** Roster awal minimal 12–16 skin mencakup 4 kategori: Direct Player (*Messi #10*, *Ronaldo #7*), Animal ber-jersey (*Beruang #10*, dll.), Team Entity (*Setan MU*, *Bango Liverpool*, *Singa Chelsea*, dll.), dan Team Mascot ber-jersey pemain (*Maskot Barça Lamine Yamal #19*, dll.) — setiap skin wajib memiliki nomor punggung di data skin, dan acceptance `PB07` mencakup tes yang menjalankan alokator `PB06` untuk **seluruh nomor skin di roster** dengan hasil 0 nomor kembar di tim striker — lengkap dengan **Signature Celebration eksklusif per skin** untuk gol spektakuler (Tier 4–5) menggunakan nama samaran aman hak cipta — termasuk ***Air Spin Leap*** (homage bergaya *Siuu*) yang **eksklusif hanya untuk skin homage Ronaldo**, serta selebrasi ikonik masing-masing untuk skin pemain/hewan/maskot lainnya.

### `PB08` — Locker Room & Gacha System (F2P, Pity & Jersey Shards)
- **Status:** `done` — 25 Desember 2026: keputusan D1–D8 disetujui pemilik, semua deliverable dibangun, dan pemilik meminta commit setelah mencobanya (spec `docs/pb08-gacha-spec.md`, bukti `docs/pb08-proof/game-*`). Verifikasi: 1.989 tes, typecheck, lint, build di salinan, cek di Chrome dari 320×568 sampai 1920×1080. Belum diuji: Safari dan HP fisik.
- **Dimajukan, 23 Desember 2026:** ruang ganti bergambar, karakter duduk, dan pergantian skin untuk 4 skin contoh sudah dibuat atas permintaan pemilik dan disetujui. Filter kategori, gacha dan shard tetap di PB08.
- **Dependency:** `PB03`, `PB07`
- **Skill Prioritas:** `game-balance-analysis`, `game-design-review`, `emil-design-eng`, `choreograph`, `ui-sound-design`.
- **Deliverable:** Halaman Locker Room (filter 4 kategori, equip, preview animasi), sistem Gacha server-side (Single/10x pull, Epic+ guarantee per 10 pull, Hard Pity Legendary 50 pull, konversi duplikat → *Jersey Shards* + *Shard Shop*), dan animasi reveal gacha.

### `PB09` — Casual Mode Rarity Skin Bonuses
- **Status:** `done` — 26 Desember 2026: D1–D7 diputuskan pemilik dan semuanya dibangun (spec dan hasil: `docs/pb09-casual-bonus-spec.md` §6, bukti `docs/pb09-proof/`). Jejak pelangi Mythic disetujui pemilik dan dinyalakan. Verifikasi: 2.028 tes, typecheck, lint, build di salinan, cek di Chrome. Bug search 3 agent Phase 2 selesai: 31 temuan, 30 diperbaiki (`.agent/sessionHandoff.md` §0y). Belum diuji: Safari dan HP fisik.
- **Dependency:** `PB05`, `PB08`
- **Skill Prioritas:** `game-balance-analysis`, `game-ui-ux`, `test-driven-development`.
- **Deliverable:** Aktivasi bonus skin sesuai rarity (C/R/SR/SSR/UR) **khusus di Casual Mode** (`+score%`, `+extra time`, `1x Hint`, `1x Rarity Upgrade`, `+Krill Coins`) dengan tampilan skor transparan (`Base + Skin Bonus`).

---

## 4. Phase 3 — Ranked Mode, Anti-Cheat & Leaderboards

### `PB10` — Lightweight Authentication & Guest-to-Account Migration
- **Status:** `planned`
- **Dependency:** `PB03`, `PB08`
- **Skill Prioritas:** `auth-implementation-patterns`, `nextjs-app-router-patterns`, `postgres-best-practices`.
- **Deliverable:** Login ringan (Google/Email/Username), migrasi progres & koleksi guest dari `localStorage` ke akun, dan profil pemain.

### `PB11` — Server-Authoritative Ranked Mode (0 Skin Bonus)
- **Status:** `planned`
- **Dependency:** `PB03a` (minimal Tahap 2), `PB09`, `PB10`
- **Skill Prioritas:** `game-balance-analysis`, `test-driven-development`, `postgres-best-practices`.
- **Deliverable:** Ranked Mode yang menampilkan skin pemain secara kosmetik dengan **0 bonus gameplay/skor**, validasi jawaban & batas waktu 25 detik di server (toleransi ±1.5s), dan sistem divisi (*Sunday League* → *Krillion Legend*).

### `PB12` — Daily, Weekly Ranked & Global Player Leaderboards
- **Status:** `planned`
- **Dependency:** `PB10`, `PB11`
- **Skill Prioritas:** `postgres-best-practices`, `emil-design-eng`, `game-ui-ux`.
- **Deliverable:** Halaman Leaderboard dengan tab **Daily**, **Weekly Ranked**, dan **Global Player**; tie-breaker akurat dan pagination cepat.

### `PB13` — Automated Weekly Ranked Reset & Reward Distribution
- **Status:** `planned`
- **Dependency:** `PB11`, `PB12`
- **Skill Prioritas:** `postgres-best-practices`, `test-driven-development`.
- **Deliverable:** Scheduled job reset mingguan (Senin 00:00 UTC), arsip peringkat akhir pekan, pemberian badge tier, dan distribusi *Gacha Tickets* otomatis.

---

## 5. Phase 4 — Christmas Seasonal Event & Launch Polish

### `PB14` — Christmas 64-Bit Stadium Theme, Snow & Festive Goal FX
- **Status:** `planned`
- **Dependency:** `PB04`, `PB05`
- **Skill Prioritas:** `pixelcore`, `shader-programming-glsl`, `game-feel`, `ui-sound-design`.
- **Deliverable:** Toggle Tema Natal (default saat Desember): lapangan bersalju, bola oranye hi-vis, partikel salju pixel, *fairy lights* & pohon Natal, tiang gawang *candy cane*, efek gol salju/aurora, palet UI festive, dan SFX/BGM musim dingin.

### `PB15` — Christmas Limited Skins & Festive Trivia Pack
- **Status:** `planned`
- **Dependency:** `PB07`, `PB08`, `PB14`
- **Skill Prioritas:** `codixel`, `game-balance-analysis`, `game-design-review`.
- **Deliverable:** *Christmas Limited Banner* (*Santa Bear #25*, *Festive Red Devil*, *Winter Liver Bird*, *Snowman Goalkeeper*) dan paket prompt trivia bertema Natal (*Boxing Day Classics*, *Snow Match Legends*).

### `PB16` — Cross-Browser QA, Performance Audit & Production Readiness
- **Status:** `planned`
- **Dependency:** `PB01`–`PB15`
- **Skill Prioritas:** `animation-performance`, `systematic-debugging`, `chrome-browser`, `test-driven-development`.
- **Deliverable:** Audit 60 FPS di mobile Safari/Chrome & desktop, verifikasi seluruh acceptance criteria `F01`–`F08`, pengecekan security & anti-cheat, dan kesiapan deploy web produksi.
