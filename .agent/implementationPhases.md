# Implementation Phases — Football Krillion

| Atribut | Nilai |
| --- | --- |
| Status dokumen | Aktif; status per PBI diperbarui setiap sesi |
| Tanggal | 10 Desember 2026 |
| Kontrak produk | `.agent/PRD.md`; aturan kerja di `.agent/rules.md` |
| Platform | Web-Based Game (Next.js standalone + PixiJS v8 + `pnpm`, local-first → self-hosted home server → scalable cloud) |
| Backlog | `PB01`–`PB16` dalam 4 Fase Implementasi (ID tidak boleh dinomori ulang) |
| Fokus saat ini | `PB01`–`PB04` selesai (revisi animasi PB04 12 Desember dan perbaikan playtest beruang/nomor decal §H diimplementasikan, menunggu tinjauan pengguna). `PB05` dalam verifikasi akhir setelah perbaikan audit Phase 1. |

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

### Rekap Progres — 11 Desember 2026

| Fase | `done` | `in_progress` | `planned` | `blocked` | Total |
| --- | :---: | :---: | :---: | :---: | :---: |
| Phase 1 — MVP Web Core & Pixel Goal Stage | 4 | 1 | 0 | 0 | 5 |
| Phase 2 — 4-Category Skins, Modular Rig & Gacha | 0 | 0 | 4 | 0 | 4 |
| Phase 3 — Ranked Mode, Anti-Cheat & Leaderboards | 0 | 0 | 4 | 0 | 4 |
| Phase 4 — Christmas Seasonal Event & Launch Polish | 0 | 0 | 3 | 0 | 3 |
| **Total PBI** | **4** | **1** | **11** | **0** | **16** |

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
- **Status** `in_progress` (sinkronisasi SFX dan banner dengan animasi telah diperbaiki, verifikasi perangkat fisik dan tinjauan PM masih terbuka)
- **Dependency:** `PB02`, `PB03`, `PB04`
- **Skill Prioritas:** `ui-sound-design`, `game-development/game-audio`, `progressive-web-app`.
- **Deliverable:** Daily Challenge (1 paket/hari + streak lokal), Casual Mode replayable, serta Web Audio API / Tone.js SFX (klik, countdown, peluit, tendangan, sorak gol sesuai tier) dengan toggle mute.
- **Verifikasi otomatis 11 Desember.** `pnpm typecheck`, `pnpm lint`, `pnpm test` (30 file, 500 tes), dan `pnpm build` lulus. Lihat [handoff](./sessionHandoff.md) untuk hasil uji Chrome dan cakupan perangkat.

---

## 3. Phase 2 — 4-Category Skins, Modular Rig & Gacha

### `PB06` — Modular Layered 64-Bit Sprite Rig
- **Status:** `planned`
- **Dependency:** `PB04`
- **Skill Prioritas:** `codixel`, `pixelcore`, `game-development/game-art`, `pixijs`.
- **Deliverable:** Sistem layer sprite (base body animasi + kepala/maskot + jersey/warna/nomor punggung + FX) sehingga setiap skin baru otomatis kompatibel dengan seluruh 15 animasi gol.

### `PB07` — Initial Roster 4 Kategori Skin (Stylized Homage)
- **Status:** `planned`
- **Dependency:** `PB06`
- **Skill Prioritas:** `codixel`, `pixelcore`, `game-development/game-art`.
- **Deliverable:** Roster awal minimal 12–16 skin mencakup 4 kategori: Direct Player (*Messi #10*, *Ronaldo #7*), Animal ber-jersey (*Beruang #10*, dll.), Team Entity (*Setan MU*, *Bango Liverpool*, *Singa Chelsea*, dll.), dan Team Mascot ber-jersey pemain (*Maskot Barça Lamine Yamal #19*, dll.).

### `PB08` — Locker Room & Gacha System (F2P, Pity & Jersey Shards)
- **Status:** `planned`
- **Dependency:** `PB03`, `PB07`
- **Skill Prioritas:** `game-balance-analysis`, `game-design-review`, `emil-design-eng`, `choreograph`, `ui-sound-design`.
- **Deliverable:** Halaman Locker Room (filter 4 kategori, equip, preview animasi), sistem Gacha server-side (Single/10x pull, Epic+ guarantee per 10 pull, Hard Pity Legendary 50 pull, konversi duplikat → *Jersey Shards* + *Shard Shop*), dan animasi reveal gacha.

### `PB09` — Casual Mode Rarity Skin Bonuses
- **Status:** `planned`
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
- **Dependency:** `PB09`, `PB10`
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
