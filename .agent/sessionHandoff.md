# Session Handoff — Football Krillion

| Atribut | Nilai |
| --- | --- |
| Terakhir diperbarui | 10 Desember 2026 |
| Branch aktif | `main` (`PB01`–`PB04` + prototipe `/animation-lab` ter-commit; menunggu keputusan Opsi A vs Opsi B sebelum finalisasi rig animasi & lanjut ke `PB05`) |
| Fase saat ini | Phase 1 — MVP Web Core & Pixel Goal Stage (`PB01`–`PB04` selesai; tersisa `PB05`) |
| PBI berikutnya | `PB05` — Daily Challenge & Casual Mode Dasar + Procedural Audio SFX (lalu **3-agent bug search paralel** menutup Phase 1) |

---

## 1. Ringkasan Sesi Terakhir (10 Desember 2026)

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

## 2. Blocker & Catatan
- Menunggu keputusan pengguna atas hasil perbandingan **Opsi A (2D Keyframe Sprite Sheet)** vs **Opsi B (3D Cel-Shaded → Pixel Grid)** di `/animation-lab` sebelum menerapkan upgrade rig ke 18 animasi utama PB04 (atau langsung lanjut ke PB05).

---

## 3. Langkah Berikutnya
1. Konfirmasi keputusan **Opsi A vs Opsi B** dari pengguna berdasarkan uji `/animation-lab`.
2. Jika dipilih Opsi B/A untuk PB04, terapkan ke 18 animasi + kiper; lalu lanjut ke **`PB05` (Daily Challenge & Casual Mode Dasar + Procedural Audio SFX)**.
3. Setelah **`PB05`** selesai (menutup **Phase 1**), jalankan **3-agent bug search paralel** (`claudeAgent/claude-opus-5-5`, `antigravity/gemini-4-neon`, `codex/gpt-6.2-astra`)!
