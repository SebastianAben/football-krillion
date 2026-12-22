# Aturan Coding Agent — Football Krillion

| Atribut | Nilai |
| --- | --- |
| Status | Aktif untuk seluruh pekerjaan di repository |
| Tanggal | 10 Desember 2026 |
| Tujuan | Menjaga konsistensi desain produk, kualitas 64-bit pixel art, pemakaian skill yang tepat, verifikasi jujur, dan handoff lintas sesi |
| Cakupan | Source web app, PixiJS/Canvas renderer, aset 64-bit, audio, database/API, test, dokumentasi, dan CI/CD Football Krillion |

Kata **wajib**, **dilarang**, **sebaiknya**, dan **dapat** menetapkan tingkat kewajiban. Instruksi eksplisit pengguna berlaku di atas aturan ini. Jika instruksi pengguna bertentangan dengan `.agent/PRD.md` pada keputusan produk atau integritas Ranked, jelaskan konfliknya dan minta konfirmasi sebelum melanjutkan.

---

## 1. Tujuan Folder `.agent/`

Folder `.agent/` menyimpan kontrak produk dan konteks kerja lintas sesi agar setiap coding agent bekerja dari fakta yang sama, bukan dari tebakan.

| File | Isi |
| --- | --- |
| `.agent/rules.md` | Aturan kerja dan aturan pencarian skill (dokumen ini) |
| `.agent/PRD.md` | Kontrak produk: visi, mekanisme, UI orisinal, skin/gacha, mode, tema Natal, acceptance, dan TBD |
| `.agent/implementationPhases.md` | Rencana fase, backlog `PB01`–`PB16`, dependency, dan status implementasi |
| `.agent/sessionHandoff.md` | Keadaan terkini, pekerjaan terakhir, blocker, dan langkah berikutnya |

Folder ini **bukan** tempat output sementara, credential, file media/sprite mentah, atau salinan dokumentasi duplikat.

`AGENTS.md` di root adalah satu-satunya file instruksi agent tingkat root. **Dilarang** membuat `CLAUDE.md` yang bertentangan atau menduplikasi `AGENTS.md` agar tidak terjadi konflik instruksi lintas tool AI.

---

## 2. Urutan Membaca Konteks

Sebelum menulis kode, aset, konten, atau dokumentasi apa pun, setiap agent **wajib**:

1. Membaca `.agent/rules.md` (dokumen ini) seluruhnya.
2. Membaca `.agent/sessionHandoff.md` untuk keadaan terkini.
3. Membaca bagian `.agent/PRD.md` yang relevan dengan tugas, termasuk acceptance criteria (§9) dan Hal Tertunda (§11).
4. Membaca bagian `.agent/implementationPhases.md` untuk PBI yang sedang dikerjakan.
5. **Menjalankan prosedur Pencarian Skill (§3)** untuk memastikan seluruh skill yang relevan dibaca sebelum mulai mengeksekusi.
6. Memeriksa source, konfigurasi, dan test yang sudah ada di area terdampak.

---

## 3. Aturan Wajib Pencarian & Penggunaan Skill Tersedia

Sebelum merancang, mengimplementasikan, mereview, atau melakukan debugging pada fitur apa pun di repository ini, setiap agent **wajib**:

1. **Periksa daftar skill yang tersedia** pada environment lokal:
   - Skill proyek: `.claude/skills/` (jika ada)
   - Skill global Claude: `~/.claude/skills/`
   - Plugin terinstal: `~/.claude/plugins/`
   - Skill bawaan harness/runtime yang dideklarasikan pada prompt sistem
2. **Baca `SKILL.md` yang sesuai sebelum mulai bekerja** agar keputusan arsitektur, kualitas visual, sintaks API, dan pola engineering mengikuti praktik terbaik dari skill tersebut.
3. **Hindari skill yang saling bertentangan** (misalnya: jangan mencampur skill Phaser dengan PixiJS; jangan memaksakan *landing-page gate* dari `design-taste-frontend` ke layar HUD in-game).

### 3.1 Matriks Routing Skill Football Krillion

| Domain Tugas | Skill Wajib / Prioritas yang Tersedia | Catatan Pemakaian |
| --- | --- | --- |
| **Pixel Art 64-Bit Karakter, Sprite & VFX** | `codixel`, `pixelcore`, `game-development/game-art` | Jaga *hi-bit readability*, *cel shading*, *dithering*, dan konsistensi *texel density* (hindari *mixels*). |
| **Stadion 64-Bit, Floodlights & Tema Natal** | `pixelcore`, `shader-programming-glsl`, `game-development/2d-games` | Gunakan *pixel-snapped dynamic lighting*, parallax tribun, dan partikel salju/aurora. |
| **2D Web Renderer & Canvas Stage** | `pixijs`, `game-development/web-games`, `game-development/2d-games` | Gunakan PixiJS v8 (`scaleMode: 'nearest'`) sebagai *guest viewport* di dalam shell Next.js. |
| **Game Feel, Kamera Gol & HUD UX** | `game-feel`, `camera-systems`, `game-ui-ux` | Wajib dipakai untuk *screen shake*, *impact freeze-frames*, pan kamera *Half Field Shot*, dan umpan balik HUD. |
| **In-Game UI, Komponen & Micro-Interaction** | `emil-design-eng`, `animate`, `choreograph`, `animation-performance`, `gestures`, plugin `ui-ux-pro-max` | Bangun UI orisinal Football Krillion (terinspirasi ergonomi `goalillion.com`, **bukan copas**). |
| **Landing Page / Promo Site (Opsional)** | `design-taste-frontend` | **Hanya** untuk halaman marketing/landing page; **jangan** dipakai untuk HUD in-game. |
| **Desain Mekanisme, Gacha & Balancing** | `game-balance-analysis`, `game-design-review`, `game-development/game-design` | Gunakan untuk validasi drop rate gacha, hard pity, shard conversion, dan keseimbangan bonus Casual vs Ranked. |
| **Audio SFX & Musik** | `ui-sound-design`, `game-development/game-audio` | Sintesis Web Audio API / Tone.js + hierarki prioritas audio (SFX, peluit, crowd, BGM Natal). |
| **Fullstack Web, DB & Auth** | `nextjs-app-router-patterns`, `react-best-practices`, `postgres-best-practices`, `drizzle-orm-expert`, `auth-implementation-patterns`, `progressive-web-app` | Pastikan validasi skor, timer, dan roll gacha selalu *server-authoritative*. |
| **Testing, Debugging & QA Browser** | `test-driven-development`, `systematic-debugging`, `chrome-browser` / `built-in-browser` | Jalankan pengujian nyata di browser desktop & viewport mobile. |

Jika muncul kebutuhan baru yang belum tercover oleh skill terinstal, agent **sebaiknya** melaporkannya kepada pengguna sebelum memasang skill tambahan baru.

---

## 4. Otoritas Informasi & Anti-Halusinasi

### 4.1 Otoritas Dokumen

| Area | Sumber yang Berlaku |
| --- | --- |
| Visi, fitur, mekanisme gol, skin/gacha, mode, tema Natal, acceptance | `.agent/PRD.md` dan keputusan eksplisit pengguna |
| Urutan fase, PBI, dependency, status | `.agent/implementationPhases.md` |
| Keadaan terkini & blocker | `.agent/sessionHandoff.md` |
| Kondisi kode & test saat ini | Source aktual dan hasil command yang benar-benar dijalankan |

### 4.2 Larangan Mengarang (Anti-Halusinasi)
- **Dilarang mengarang fakta trivia sepak bola** (statistik pemain, tahun transfer, pencetak gol, rekor klub) tanpa verifikasi sumber. Data trivia uji boleh sintetis selama diberi label jelas `SYNTHETIC_FIXTURE` dan tidak masuk ke dataset produksi.
- **Dilarang mengarang API atau versi package** (termasuk API PixiJS v7 yang sudah usang saat memakai PixiJS v8). Selalu cek `package.json`, dokumentasi resmi, atau skill `pixijs`.
- **Dilarang mengklaim file, script, atau test lulus** sebelum benar-benar dibuat dan dijalankan.
- Item pada `.agent/PRD.md` §11 (TBD) tidak boleh diasumsikan final tanpa persetujuan pengguna.

---

## 5. Batas Produk & Engineering yang Dikunci

| Area | Keputusan yang Dikunci |
| --- | --- |
| Platform | **Web-Based Game** (responsif browser desktop & mobile, tanpa wajib install native app) |
| Bahasa Produk | **English penuh** untuk seluruh UI dan soal/jawaban trivia sepak bola (dokumentasi `.agent/` boleh Bahasa Indonesia) |
| Package Manager & Hosting | **`pnpm`**; local-first saat dev/testing → self-host home server pribadi (`standalone` + repository pattern) → scalable cloud |
| Identitas UI | **Orisinal** — hanya terinspirasi alur cepat & bersih `goalillion.com`, **dilarang copas/kloning** layout atau asetnya |
| Gaya Visual | **64-bit / hi-bit pixel art** (pixelated tajam namun tetap detail & mudah dikenali, modular sprite rig) |
| Integritas Ranked | Skin tetap boleh dipakai di Ranked sebagai kosmetik, namun **wajib 0 bonus gameplay/skor**; leaderboard **reset mingguan** |
| Casual Mode | Bonus rarity skin **hanya aktif di Casual Mode** dan ditampilkan transparan (`Base + Bonus`) |
| Monetisasi Awal | **Tidak ada monetisasi uang asli** pada fase awal; seluruh currency gacha berasal dari gameplay/reward |
| Keamanan Server | Jawaban valid, penilaian rarity, timer match, dan roll gacha **wajib server-authoritative** (tidak boleh diekspos mentah ke client) |
| IP / Trademark | Desain jersey, badge, dan entitas klub menggunakan gaya *stylized pixel art homage* yang aman secara hak cipta |
| Secrets | **Dilarang** meng-commit `.env`, API key, database URL, atau credential apa pun |

---

## 6. Verifikasi & Kejujuran Evidence

| Jenis Perubahan | Pemeriksaan Target |
| --- | --- |
| Dokumentasi `.agent/` | Konsistensi isi, tautan file, dan `git diff --check` |
| TypeScript / Next.js | Typecheck (`tsc --noEmit`), lint, dan unit/integration test |
| Logika scoring, fuzzy match, gacha pity, reset mingguan | Unit test deterministik dengan seed terkontrol |
| PixiJS / 64-bit animasi gol & tema Natal | Verifikasi visual nyata di browser (desktop & viewport mobile), cek 60 FPS & tidak ada pixel blur/mixels |
| Build produksi | `npm run build` / `pnpm build` sukses tanpa error |

- Catat command, cakupan, hasil, dan keterbatasan secara jujur. Tes yang tidak dijalankan wajib dilaporkan sebagai *tidak dijalankan*, bukan PASS.
- Dilarang menurunkan threshold atau menghapus assertion agar tes terlihat lulus.

---

## 7. Memperbarui Dokumentasi

Perbarui dokumen terkait bila ada perubahan material:
- Scope, mekanisme, skin, mode, acceptance, atau TBD → `.agent/PRD.md`.
- Status PBI atau dependency → `.agent/implementationPhases.md`.
- Keadaan akhir sesi & langkah berikutnya → `.agent/sessionHandoff.md`.

Dokumentasi saja tidak menaikkan status implementasi PBI menjadi `done`.

---

## 8. Git & Delivery

- Periksa `git status` dan `git diff` sebelum mengedit.
- **Dilarang commit, push, merge, atau merilis tanpa instruksi eksplisit pengguna.**
- Hindari operasi Git destruktif (`force push`, `reset --hard`, menghapus perubahan yang belum di-commit).
- Stage hanya file yang relevan dengan tugas.
- Gunakan *conventional commits* (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`, `ci:`) dengan subject singkat dan imperatif.
- **Dilarang** menambahkan trailer atribusi AI (`Co-Authored-By`, `Generated with`, dll.) pada pesan commit maupun deskripsi PR; selalu gunakan identitas git pengguna.

---

## 9. Aturan Orkestrasi PM & Sub-Agent (Keputusan Pengguna — 10–12 Desember 2026)

1. **Desain (UI/UX, design system, art direction, spesifikasi visual):** wajib diserahkan ke **Claude Opus 5.6** (`claudeAgent/claude-opus-5-6` atau `antigravity/claude-opus-5-5` bila provider alternatif dibutuhkan).
2. **Engineering kompleks / critical** (engine PixiJS/animasi, state machine inti, logika anti-cheat/server-authoritative, kamera/shader): diserahkan ke `antigravity/gemini-4-neon`.
3. **Engineering relatif mudah / non-critical** (adapter, utilitas, CRUD/route sederhana, konfigurasi, test tambahan, modul audio/helper non-critical): dapat dibagi paralel ke `codex/gpt-6.2-sol` (`reasoningEffort: "medium"` atau `"high"`) agar beban terbagi dengan `antigravity/gemini-4-neon`.
4. **Pekerjaan sangat mudah / murah** (cek versi package, pencarian web, indexing file, kurasi/verifikasi ringan): diserahkan ke `claudeAgent/claude-sonnet-5-5`, `antigravity/claude-sonnet-5-5`, `codex/gpt-6.2-sol` (`low`), atau `antigravity/gemini-4-hydrogen`.
5. **Pengelolaan Usage & Provider Alternatif (12–22 Desember 2026):** PM boleh memilih provider alternatif yang menyediakan model setara (misalnya `claudeAgent/claude-opus-5-6`, `antigravity/claude-opus-5-5`, `antigravity/claude-sonnet-5-5`, atau kombinasi provider `codex` / `antigravity` / `claudeAgent`) untuk mengelola penggunaan usage/kuota secara efisien tanpa menurunkan standar kualitas per domain.
6. **Review PM:** Seluruh hasil sub-agent wajib diperiksa, diverifikasi, dan diuji oleh PM sebelum dianggap selesai.
7. **Bug Search 3-Agent (Per Phase):** Setelah menyelesaikan **setiap Phase** (Phase 1 setelah `PB05`, Phase 2 setelah `PB09`, Phase 3 setelah `PB13`, Phase 4 setelah `PB16`)—bukan setiap PB kecil agar hemat usage—PM wajib men-spawn **3 sub-agent paralel** (`claudeAgent/claude-opus-5-6`, `antigravity/gemini-4-neon`, dan `codex/gpt-6.3-astra`) untuk bug searching, lalu memperbaiki bug temuan sesuai aturan 1–5.
8. **Dilarang berasumsi:** Jika ada keputusan produk/teknis yang belum jelas, tanyakan ke pengguna terlebih dahulu.

---

## 10. Penyelesaian Sesi

Sebelum mengakhiri sesi kerja:

1. Periksa diff akhir; pastikan seluruh perubahan sesuai tugas.
2. Jalankan verifikasi yang relevan; laporkan yang belum dijalankan secara jujur.
3. Perbarui `.agent/implementationPhases.md` jika status PBI berubah.
4. Perbarui `.agent/sessionHandoff.md` (tujuan sesi, file berubah, selesai/belum, keputusan, blocker, hasil verifikasi, dan langkah berikutnya).
5. Ringkas hasil dan cantumkan tautan file penting secara jelas.
