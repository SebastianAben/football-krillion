# Session Handoff — Football Krillion

| Atribut | Nilai |
| --- | --- |
| Terakhir diperbarui | 10 Desember 2026 |
| Branch aktif | `main` (HEAD `a9a84a` — commit `PB02`; perubahan `PB03` belum di-commit menunggu instruksi pengguna) |
| Fase saat ini | Phase 1 — MVP Web Core & Pixel Goal Stage (`PB01`–`PB03` selesai) |
| PBI berikutnya | `PB04` — 64-Bit Pixel Art Stadium Stage (`640×360` hi-bit) & 15 Goal Animations (+3 Miss) |

---

## 1. Ringkasan Sesi Terakhir (10 Desember 2026)

### Tujuan Sesi
1. Mencatat revisi target visual 64-bit (`640×360` + aset sprite/background hi-bit nyata, perbaikan posisi kiper & lighting lapangan) untuk `PB04` berdasarkan feedback screenshot pengguna.
2. Melakukan commit `PB02` (`a9a84a`) pada `main`.
3. Mencatat aturan baru pembagian tugas non-desain antara `antigravity/gemini-4-neon` (kompleks/critical) dan `codex/gpt-6.2-sol` (`medium`/`high` untuk tugas relatif mudah/non-critical) di `.agent/rules.md` §9.
4. Menyelesaikan **`PB03` (Curated Trivia Engine & Fixed Editorial Rarity Scoring)**.

### Yang Sudah Selesai di `PB03`
1. **Kurasi & Audit Fakta Dataset Trivia (`claudeAgent/claude-sonnet-5-5` + audit 35/35 oleh `codex/gpt-6.2-sol` `high`):**
   - `src/data/trivia/prompts.json`: **35/35 soal trivia sepak bola English terverifikasi catatan resmi** (FIFA, UEFA, LaLiga, Premier League, RSSSF), **434 jawaban** tersebar di seluruh 5 tier rarity (`tap_in`–`half_field`), 8 soal bertag Natal (`christmas`), lengkap `cutoffNote`, `answerEntityType`, `hintCountry`/`hintEra`, dan `sourceNote` bertanggal (`rarityTier` & `seedPickCount` tetap ditandai editorial placeholder).
   - `src/data/trivia/entities.json`: **449 entitas global** (280 terhubung ke jawaban + 169 pengecoh realistis, diurutkan per kategori & nama).
   - Temuan audit yang diperbaiki: hapus alias keliru `Yokohama Stadium` (stadion bisbol) & `Notts Forest`, pisahkan Old Wembley (1966/1996) vs 2007 Wembley & 1932 Parc des Princes, tambah `UAR`/`United Arab Republic` (1959 AFCON), perjelas West Germany/Yugoslavia historis, Barcelona 2024–25, masa pinjaman Zlatan 2009–2010, pembatalan Ballon d'Or 2020, serta definisi treble & shared Golden Boots.
2. **Drizzle PostgreSQL Schema & Server-Authoritative API (`antigravity/gemini-4-neon`):**
   - `src/db/schema.ts`, `src/db/index.ts`, `src/db/seed.ts`, `drizzle.config.ts` siap deploy PostgreSQL di home server.
   - `src/server/trivia/datasetLoader.ts` & `serverTriviaService.ts`: deterministic Daily 7-prompt per UTC date, Christmas pool bias saat tema Natal, validasi deadline server (+1500ms latency tolerance), strict 0 bonus di Daily & Ranked, anti-spoiler `rareExamples` (`{}` di Daily), dan penyimpanan local-first (`.data/local-state.json`).
   - 8 Next.js API routes di `src/app/api/` (`/api/entities`, `/api/matches`, `/api/matches/[matchId]`, `/advance`, `/answer`, `/hint`, `/complete`, `/api/reports`).
   - Client API repositories (`src/repositories/api/*`) disambungkan penuh ke `FootballKrillionShell.tsx` & `useMatchFlow.ts`, lengkap dengan perbaikan `answerEntityType` untuk 8 soal kategori `tournament`/`trophy`/`record`/`transfer` dan penghapusan otomatis label `Practice build`/`Sample`.

### Verifikasi Nyata (PM)
| Pemeriksaan | Hasil | Detail |
| --- | :---: | --- |
| `pnpm typecheck` | **PASS** | 0 errors |
| `pnpm lint` | **PASS** | 0 errors, 0 warnings |
| `pnpm test` | **PASS** | **18 test files, 100/100 tests passed** |
| `pnpm build` | **PASS** | Standalone build `.next/standalone/` (termasuk trace `src/data/trivia/*.json`) |
| Live HTTP API smoke test (`.next/standalone/server.js`) | **PASS** | `GET /api/entities` = `200` (447 entitas, `synthetic=False`), `POST /api/matches` = `201` (7 soal nyata, 0 bocoran jawaban/rarity), `POST /api/matches/[id]/hint` daily = `null` |
| `src/db/seed.ts` ke PostgreSQL live | **Belum dijalankan** | Dev masih local-first (tanpa `DATABASE_URL`) |

---

## 2. Blocker & Catatan
- Perubahan `PB03` belum di-commit (menunggu instruksi eksplisit pengguna sesuai `.agent/rules.md` §8).
- Seluruh 35 soal awal sudah terverifikasi catatan resmi; ekspansi menuju 100+ soal dan kalibrasi `rarityTier`/`seedPickCount` dari telemetri nyata tetap menjadi agenda sebelum rilis publik.

---

## 3. Langkah Berikutnya
1. Konfirmasi commit **`PB03`**, lalu masuk ke **`PB04` (64-Bit Pixel Art Stadium Stage `640×360` & 15 Goal Animations + 3 Miss)**:
   - **Desain (`claudeAgent/claude-opus-5-5`):** Revisi art direction panggung ke hi-bit **`640×360`** (karakter ~96–120 px, komposisi striker–kiper–gawang & lighting diagonal ala gambar referensi pengguna, storyboard 15 animasi gol + 3 Miss).
   - **Engineering Kompleks (`antigravity/gemini-4-neon`):** Upgrade PixiJS v8 engine, camera systems (`Half Field Shot` full-pitch pan, `Screamer` screen shake & impact freeze-frames), dan 15 animasi gol + 3 Miss.
   - **Engineering Pendukung (`codex/gpt-6.2-sol`, `medium`/`high`):** Pembaruan `fitStage` untuk `640×360`, asset loader/manifest helpers, dan unit test kamera/animasi.
2. Setelah **`PB05`** selesai (menutup Phase 1), jalankan **3-agent bug search paralel** (`claudeAgent/claude-opus-5-5`, `antigravity/gemini-4-neon`, `codex/gpt-6.2-astra`).
