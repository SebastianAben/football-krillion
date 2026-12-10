# Session Handoff — Football Krillion

| Atribut | Nilai |
| --- | --- |
| Terakhir diperbarui | 10 Desember 2026 |
| Branch aktif | `main` (HEAD `7c965ad` — commit `PB01`; perubahan `PB02` belum di-commit menunggu instruksi pengguna) |
| Fase saat ini | Phase 1 — MVP Web Core & Pixel Goal Stage (`PB01` & `PB02` selesai) |
| PBI berikutnya | `PB03` — Curated Trivia Engine & Fixed Editorial Rarity Scoring |

---

## 1. Ringkasan Sesi Terakhir (10 Desember 2026)

### Tujuan Sesi
Melakukan commit `PB01` dan menyelesaikan **`PB02` (Original Football Krillion UI Shell & 7-Prompt Match Flow)** dengan orkestrasi PM (`claudeAgent/claude-opus-5-5` untuk desain, `antigravity/gemini-4-neon` untuk engineering).

### Yang Sudah Selesai
1. **Commit `PB01` (`7c965ad`)** pada branch `main`.
2. **Keputusan Gameplay Dikunci di `.agent/PRD.md`:**
   - Timeout tanpa `Lock in` = **0 poin / `Miss`** (O1).
   - Mythic (UR) `1× Rarity Upgrade` di Casual Mode = **otomatis** pada gol pertama non-*Half Field Shot* (O3).
   - Contoh jawaban langka di `Full time` = **disembunyikan di Daily Challenge** (anti-spoiler), **ditampilkan di Casual & Ranked** (O5).
3. **Desain UI Gameplay 7-Prompt (`claudeAgent/claude-opus-5-5`):**
   - Menghasilkan `docs/pb02-match-ui-spec.md` (Play Lobby, single-row Match HUD + `Match menu`, 3s Preview, 25s `clip-path` Countdown Bar & whole-second numeral, mobile upward suggestion sheet di atas prompt card, StageBanner seragam, Full Time Summary + Share + Report Missing Answer, dan copy deck English lengkap).
4. **Implementasi PB02 (`antigravity/gemini-4-neon` + PM verification):**
   - **Pure Match Engine (`src/engine/match/*`):** `normalize.ts` (NFD + transliterasi Latin + ranking alias/fuzzy + highlight ranges), `entityCatalog.ts` (`SYNTHETIC_FIXTURE`), `animationSelector.ts` (non-repeating 1–3), `casualBonus.ts` (strict 0 bonus di Daily & Ranked), `shareResult.ts` (anti-spoiler), `matchReducer.ts`.
   - **Perbaikan Review Desain:** judul miss banner `OFF THE WOODWORK!` & `OVER THE BAR!` di `src/contracts/game.ts`, penghapusan fallback hint palsu, penghapusan `tracking-wide` pada Jersey 10, `requestHint`, `reportMissingAnswer` (`fk_reports`), dan `getPostMatchRareExamples` (O5).
   - **Komponen UI 7-Prompt (`src/components/match/*`):** `useMatchFlow`, `matchUiReducer`, `PlayLobby`, `MatchHud`, `MatchMenuSheet`, `PromptCard`, `PreviewRing`, `CountdownBar`, `CountdownNumeral`, `HintButton`, `AnswerCombobox`, `LockInButton`, `StageBanner`, `KickOffPlate`, `RevealPanel`, `FullTimeCard`, `ShotStrip`, `ShotList`, `ShareSheet`, `ReportMissingAnswerSheet`, `MatchScreen`.
   - **Integrasi Shell & Stage:** `PixelStadiumStage` (`overlay?: ReactNode` + `onAnimationEvent`), `FootballKrillionShell` (header swap ke `MatchHud`, bottom nav tersembunyi saat match di mobile, Locker Room live equip, Gacha/Leaderboard preview, PB01 debug sandbox di `?debug=1`).

### Verifikasi Nyata (PM)
| Pemeriksaan | Hasil | Detail |
| --- | :---: | --- |
| `pnpm typecheck` (`tsc --noEmit`) | **PASS** | 0 errors |
| `pnpm lint` (`eslint .`) | **PASS** | 0 errors, 0 warnings |
| `pnpm test` (`vitest run`) | **PASS** | **14 test files, 78/78 tests passed** |
| `pnpm build` (`next build`) | **PASS** | Standalone `.next/standalone/server.js` sukses |
| Smoke test SSR `GET /` pada standalone server | **PASS** | HTTP `200`, merender `Choose a mode` & `Kick off` |
| Uji visual perangkat/browser nyata (`V-1`–`V-8`) | **Belum dijalankan** | Disiapkan untuk uji manual (`pnpm dev`) dan audit akhir Phase 1 |

---

## 2. Blocker & Catatan
- Perubahan `PB02` belum di-commit (menunggu instruksi eksplisit pengguna sesuai `.agent/rules.md` §8).
- Dataset saat ini masih menggunakan `SYNTHETIC_FIXTURE` (7 prompt sampel); **`PB03`** akan menggantinya dengan engine trivia terkurasi, server-authoritative API routes, dan kamus entitas nyata (terverifikasi fakta, bukan karangan).

---

## 3. Langkah Berikutnya
1. Konfirmasi apakah pengguna ingin meng-commit `PB02` lalu lanjut ke **`PB03` (Curated Trivia Engine & Fixed Editorial Rarity Scoring)**.
2. Untuk **`PB03`**:
   - Perlu konfirmasi singkat jika ada preferensi sumber data/kurasi trivia & apakah mulai menambahkan Drizzle + SQLite/PostgreSQL lokal sekarang atau JSON pack + API route server-authoritative terlebih dahulu.
3. Audit bug **3-agent paralel** (`claudeAgent/claude-opus-5-5`, `antigravity/gemini-4-neon`, `codex/gpt-6.2-astra`) tetap dijadwalkan di akhir **Phase 1** (setelah `PB05`).
