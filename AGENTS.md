# Football Krillion — Instruksi untuk Coding Agent

**Wajib dibaca sebelum melakukan apa pun di repository ini.**

**Football Krillion** adalah **web-based game** trivia sepak bola berbasis *rarity* (kelangkaan jawaban) dengan presentasi **64-bit / hi-bit pixel art**, animasi gol berbasis kelangkaan jawaban, sistem koleksi & gacha skin (4 kategori), mode Daily/Casual/Ranked, leaderboard global & mingguan, serta tema musiman Natal. Aturan kerja, kontrak produk, backlog, dan handoff lintas sesi berada di folder `.agent/`.

Sebelum menulis kode, aset, konten, atau dokumentasi, baca secara berurutan:

1. `.agent/rules.md` — aturan kerja, **aturan wajib pencarian skill**, dan aturan anti-halusinasi (baca seluruhnya).
2. `.agent/sessionHandoff.md` — keadaan terkini dan langkah berikutnya.
3. `.agent/PRD.md` — bagian yang relevan dengan tugas, termasuk acceptance criteria dan bagian Hal Tertunda (TBD).
4. `.agent/implementationPhases.md` — PBI yang sedang dikerjakan.

Aturan inti (rincian di `.agent/rules.md`):

- **Wajib cari & gunakan skill yang sesuai:** Sebelum mendesain atau mengimplementasikan fitur apa pun, periksa skill yang tersedia di `~/.claude/skills/`, `.claude/skills/`, dan `~/.claude/plugins/`, lalu baca `SKILL.md` yang paling relevan sesuai matriks routing di `.agent/rules.md` §3.
- **`.agent/` adalah sumber kebenaran.** Jika ada konflik antara asumsi atau dokumen lain dengan `.agent/`, maka `.agent/` yang berlaku.
- **Web-based game & UI orisinal:** Ini adalah game berbasis web (browser desktop & mobile). UI **hanya terinspirasi** dari alur cepat & bersih ala `goalillion.com`, **bukan copy-paste/kloning**—wajib membangun identitas visual 64-bit pixel-arcade orisinal.
- **Integritas mode:** Bonus rarity skin **hanya aktif di Casual Mode**. **Ranked Mode** tetap memperbolehkan pemakaian skin sebagai kosmetik, namun **0 bonus gameplay/skor** dengan reset leaderboard mingguan.
- **Anti-halusinasi:** Jangan mengarang data trivia sepak bola, statistik historis, versi package, atau hasil tes. Tandai data placeholder secara eksplisit.
- **Git & Delivery:** Jangan commit, push, merge, atau merilis tanpa instruksi eksplisit pengguna.
- **Akhir sesi:** Selalu perbarui `.agent/sessionHandoff.md` dan status PBI di `.agent/implementationPhases.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
