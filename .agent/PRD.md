# Product Requirements Document (PRD): Football Krillion

| Atribut | Nilai |
| --- | --- |
| Versi | 1.1 |
| Status | Aktif (Baseline Perencanaan) |
| Tanggal | 10 Desember 2026 |
| Platform | **Web-Based Game** (Browser Desktop & Mobile, responsif, tanpa instalasi) |
| Genre | Daily & Competitive Rare-Answer Football Trivia + 64-Bit Pixel Art Arcade + Skin Gacha |

---

## 1. Executive Summary & Product Vision

**Football Krillion** adalah **game berbasis web (web-based game)** trivia sepak bola bertema kelangkaan jawaban (*rarity-based trivia*) yang dapat langsung dimainkan melalui browser desktop maupun mobile tanpa perlu mengunduh aplikasi. Alih-alih sekadar menebak jawaban benar, pemain ditantang menemukan jawaban sepak bola paling **langka, spesifik, dan tidak terduga** (*deep ball knowledge*).

Setiap jawaban benar langsung divisualisasikan secara real-time di dalam **panggung stadion pixel art 64-bit** dalam bentuk animasi gol yang semakin spektakuler mengikuti tingkat kelangkaan jawaban (*Tap In* hingga *Half Field Shot*). Untuk membangun retensi jangka panjang tanpa monetisasi langsung pada fase awal, game ini menghadirkan **sistem koleksi & Gacha Skin** (4 kategori karakter), **Casual Mode** (bonus skin berdasarkan rarity aktif), **Ranked Mode** (kompetitif murni tanpa bonus dengan reset leaderboard mingguan), **Daily & Global Leaderboard**, serta **Bonus Tema Natal** (*Christmas / Winter Special*).

---

## 2. Target Audience & Value Proposition

### Target Pengguna
- **Football Fans & Trivia Enthusiasts:** Penikmat sepak bola global (liga top Eropa, UCL, Piala Dunia, dll.) yang senang menguji wawasan sepak bola bersama teman.
- **Web Daily Puzzle Players:** Pemain game browser harian ringan yang menginginkan sesi cepat langsung dari URL (desktop/HP).
- **Collectors & Pixel Art Lovers:** Pemain yang menyukai estetika *64-bit / hi-bit pixel art*, maskot klub, serta keseruan koleksi skin gacha gratis (*F2P-friendly*).

### Unique Selling Points (USP)
1. **Browser-Native Instant Play:** Game web penuh yang ringan dan cepat dibuka langsung di browser tanpa friction instalasi.
2. **Rarity-to-Goal 64-Bit Visuals:** Setiap tingkat kelangkaan jawaban memicu jenis gol dan animasi 64-bit yang berbeda (5 tier × 3 variasi animasi = 15 animasi gol unik).
3. **4 Kategori Skin Ikonik:** Karakter pemain langsung, hewan ber-jersey, entitas/hewan khas klub (*satu tim satu entitas*), hingga crossover maskot klub ber-jersey pemain bintang.
4. **Fair Ranked vs. Fun Casual:** Skin memberi bonus berbasis rarity **khusus di Casual Mode**, sementara **Ranked Mode** tetap 100% adil (kosmetik saja, 0 bonus) dengan reset leaderboard mingguan.
5. **Non-Monetized Launch:** Tidak langsung dimonetisasi uang asli; seluruh currency gacha diperoleh dari gameplay, daily streak, dan prestasi leaderboard.

---

## 3. Art Direction & Original UI/UX Concept

### 3.1 Gaya Visual: 64-Bit / Hi-Bit Pixel Art
Mengacu pada referensi visual yang ditetapkan:
- **Detail & Proporsi:** Pixel art beresolusi menengah-tinggi (*hi-bit / modern 64-bit aesthetic*, kanvas karakter sekitar `64×64` hingga `96×128` px per frame). Tetap memiliki tekstur pixel yang tajam (*nearest-neighbor / crisp pixel scaling*), **tidak terlalu kotak/abstrak seperti 8-bit**, sehingga wajah, nomor punggung, detail jersey, ekspresi hewan/maskot, dan gestur tendangan tetap sangat jelas dikenali.
- **Shading & Pencahayaan:** Menggunakan *multi-tone cel shading*, *subtle dithering*, siluet tegas, bayangan/pantulan di lapangan, serta efek pencahayaan stadion (*floodlight beams*, *rim lighting*).
- **Resolusi, Sudut Kamera & Aset Panggung (`PB04`+):** Target resolusi logis panggung adalah **hi-bit `640×360`** menggunakan **sudut kamera Back View (belakang punggung striker menghadap lurus ke gawang & kiper, ala *free kick / penalty kick*)** agar nomor punggung jersey & jarak 5 jenis gol (*Tap In* di kotak 6 yard → *Inside the Box* di kotak penalti 18 yard → *Outside the Box* di luar lengkungan D → *Screamer* 30 yard → *Half Field Shot* lingkaran tengah) terbaca jelas dan gawang selalu 100% tepat di garis gawang horizontal. Menggunakan aset sprite & backdrop stadion 64-bit nyata.

### 3.2 Prinsip UI Orisinal (Terinspirasi `goalillion.com`, BUKAN Copas)
> **Aturan Desain UI Wajib:** UI Football Krillion **hanya mengambil inspirasi ergonomi dan alur permainan cepat** dari `goalillion.com` (fokus pada satu prompt, timer jelas, input cepat, dan skor instan), **BUKAN meniru mentah-mentah / copy-paste tampilan, palet warna, tata letak, maupun identitas visualnya.**

Identitas UI orisinal Football Krillion:
- **Arsitektur Web Hybrid (DOM UI + Pixel Canvas Stage):**
  - Bagian **Pixel Stadium Viewport (Hero Stage)** menjadi pusat identitas Football Krillion — menampilkan karakter/skin 64-bit pemain secara aktif di lapangan stadion lengkap dengan kiper, gawang, pencahayaan dinamis, dan animasi gol.
  - Bagian **Trivia & Control Panel (DOM/React)** dirancang dengan estetika *tactile modern arcade-sports* milik sendiri (tipografi tegas, *micro-interaction* responsif, kontras tinggi, nyaman di satu tangan di layar HP maupun layar lebar desktop).
- **Komponen Utama Layar Permainan:**
  - **Top HUD Bar:** Indikator mode (`DAILY` / `CASUAL` / `RANKED`), progress soal (`1/7`–`7/7`), papan skor pertandingan (`Base Score` + badge `Skin Bonus` khusus Casual), saldo *Krill Coins*, dan toggle Tema Natal / Audio.
  - **Prompt & Countdown Area:**
    - **Preview (3 detik):** Menampilkan kriteria pertanyaan dan batasan era/musim secara jelas sebelum waktu berjalan.
    - **Timer (25 detik):** Progress bar & countdown dengan transisi visual saat waktu menipis (5 detik terakhir).
  - **Smart Autocomplete Input:** Toleran terhadap huruf besar/kecil, diakritik (`Mbappe` = `Mbappé`), serta alias populer (`MU`, `Man Utd`, `Barca`, `PSG`, `CR7`). Memilih saran akan mengunci jawaban (*lock-in*).
  - **Goal Celebration Banner:** Overlay jenis gol (`TAP IN!`, `OUTSIDE THE BOX!`, `SCREAMER!`, `HALF FIELD SHOT!`), poin didapat, dan statistik kelangkaan jawaban.
- **Navigasi Web App:** Tab/drawer bersih antara **Play** (`Daily` / `Casual` / `Ranked`), **Locker Room** (equip & preview 4 kategori skin), **Gacha** (banner & pity tracker), dan **Leaderboard** (`Daily`, `Weekly Ranked`, `Global`).

---

## 4. Core Gameplay & Goal Mechanics

### 4.1 Alur Pertandingan (7-Prompt Match)
1. Pemain membuka web Football Krillion dan memilih mode (**Daily**, **Casual**, atau **Ranked**).
2. Setiap pertandingan berisi **7 prompt** sepak bola (pemain, klub, pelatih, negara, turnamen, transfer, rekor, trofi, stadion).
3. Tiap prompt dimulai dengan **3 detik preview**, diikuti **25 detik waktu jawab**.
4. Tidak ada penalti kecepatan selama masih dalam 25 detik — fokus pada kedalaman wawasan (*rarity*).
5. Jawaban salah atau waktu habis = **0 poin** (memicu animasi **Miss / Saved by Goalkeeper**).
6. Setelah 7 prompt selesai, tampil **Match Summary Card**: total skor, ringkasan 7 gol, hadiah *Krill Coins*, posisi leaderboard, dan tombol **Share Result**.

### 4.2 Sistem Rarity Jawaban & 5 Jenis Gol (Total 15 Animasi)
Skala skor dasar adalah **700 poin maksimal** (maksimal 100 poin per prompt) menggunakan **Fixed Editorial Rarity Tiers** (adil & konsisten untuk Daily/Ranked) disertai info persentase pick komunitas pasca-jawaban.

| Tier Rarity | Jenis Gol | Skor Dasar | Kriteria Jawaban | 3 Variasi Animasi Gol (64-Bit Pixel Art) |
| :--- | :--- | :---: | :--- | :--- |
| **Tier 1 (Common)** | **Tap In** | **10 pts** | Jawaban paling populer / arus utama | 1. **Back-Post Tap-In** (umpan silang mendatar, sontekan tiang jauh)<br>2. **Rebound Poach** (bola muntah tepisan kiper dicocol masuk)<br>3. **Goal-Line Walk-In** (melewati kiper lalu dorong di garis gawang) |
| **Tier 2 (Uncommon)** | **Inside the Box** | **25 pts** | Jawaban cukup dikenal namun lebih spesifik | 1. **Near-Post Low Drive** (sepakan mendatar keras ke tiang dekat)<br>2. **Penalty-Spot Finesse** (tembakan melengkung ke sudut bawah)<br>3. **Acrobatic Header / Chip** (sundulan tajam atau cungkilan elegan di kotak 16) |
| **Tier 3 (Rare)** | **Outside the Box** | **50 pts** | Jawaban niche yang butuh wawasan liga/musim | 1. **Top-Bins Curler** (melengkung dari ±22 meter ke pojok atas)<br>2. **Dipping Knuckleball** (tembakan menukik tajam mengecoh kiper)<br>3. **Edge-of-Box Half-Volley** (kontrol dada lalu setengah voli dari lengkung kotak penalti) |
| **Tier 4 (Very Rare)** | **Screamer** | **75 pts** | Jawaban langka / *deep cut* sejarah klub atau skuad | 1. **30-Yard Thunderbastard** (roket berjejak api/cahaya pixel, kena mistar bawah + *screen shake*)<br>2. **Bicycle / Scorpion Kick** (salto spektakuler dengan *impact frame* + gemuruh tribun)<br>3. **Banana Trivela Rocket** (kaki luar melengkung ekstrem dari sisi jauh) |
| **Tier 5 (One in a Krillion)** | **Half Field Shot** | **100 pts** | Jawaban ultra-langka | 1. **Center-Circle Lob** (lambungan dari lingkaran tengah, kamera pan sepanjang lapangan + *slow-mo* jaring)<br>2. **Halfway Meteor Strike** (aura pixel menyala, bola meteor berpetir membelah stadion + kembang api)<br>3. **No-Look / Rabona Wonder** (eksekusi penuh gaya dari garis tengah + zoom dramatis & banner legendaris) |
| **Miss / Timeout** | **No Goal** | **0 pts** | Waktu habis atau jawaban tidak valid | 1. **Fingertip Save** (ditepis kiper)<br>2. **Hit the Woodwork** (membentur tiang/mistar)<br>3. **Skied Over the Bar** (melambung ke tribun) |

*Distribusi Animasi:* Sistem memilih variasi animasi (1–3) secara acak terdistribusi tanpa pengulangan beruntun dalam satu match.

---

## 5. Character, Skin System & Gacha Mechanics

### 5.1 Empat Kategori Skin
Semua skin dibangun di atas **Modular Layered 64-Bit Sprite Rig** (layer tubuh/animasi dasar + layer kepala/maskot + layer jersey/warna/nomor + layer efek) agar 15 animasi gol dapat digunakan secara skalabel oleh seluruh koleksi skin:

1. **Direct Player Characters (Karakter Manusia Langsung):** Pixel art pemain ikonik beserta jersey & nomor punggung (contoh: *Messi #10*, *Ronaldo #7*, *Zidane #5*, *Ronaldinho #10*).
2. **Animal / Generic Mascot Wearing Player Jersey:** Karakter **hewan asli** (*Beruang asli*, *Rubah*, *Kucing*, *Shiba*, *Penguin*, *Gorila* dengan anatomi hewan sungguhan—bukan manusia bertelinga hewan) yang memakai jersey & nomor punggung pemain bintang (contoh: *Beruang asli memakai jersey Messi #10*).
3. **Team Gacha — Club Entity / Mascot ("Satu Tim Satu Entitas"):** Satu tim diwakili satu hewan atau entitas khas ber-jersey klub tersebut:
   - Manchester United → **Setan Merah (Red Devil)** ber-jersey MU
   - Liverpool → **Bango / Liver Bird** ber-jersey Liverpool
   - Arsenal → **Gunner Dino / Ksatria Meriam** ber-jersey Arsenal
   - Chelsea → **Singa Biru** ber-jersey Chelsea
   - Real Madrid → **Ksatria Mahkota / Griffin Putih** ber-jersey Madrid
   - FC Barcelona → **Kucing Wildcat (CAT)** ber-jersey Barça
   - Bayern Munich → **Beruang Bavaria**, Juventus → **Zebra**, Inter → **Ular Biscione**, AC Milan → **Iblis Rossoneri**, Spurs → **Ayam Jantan**, Wolves → **Serigala**, dll.
4. **Team Mascot Wearing Specific Player Jersey (Crossover Signature):** Maskot klub mengenakan jersey pemain bintang spesifik beserta aksesori/flair khasnya — contoh: **Maskot Barça (CAT) memakai jersey Lamine Yamal #19**, **Setan Merah memakai jersey Rooney #10**, **Bango Liverpool memakai jersey Salah #11**.

> **Catatan Legal / IP Safety:** Desain jersey, badge, dan nama klub/pemain menggunakan gaya *stylized pixel art homage* yang langsung dikenali penggemar tanpa menyalin logo/trademark resmi secara mentah.

### 5.2 Rarity Skin & Bonus Khusus Casual Mode

| Rarity Skin | Drop Rate Awal (Target) | Warna Frame | Efek Bonus (HANYA Aktif di Casual Mode) | Status di Ranked Mode |
| :--- | :---: | :--- | :--- | :--- |
| **Common (C)** | 55% | Putih / Abu | `+3% Bonus Skor Casual` | Kosmetik saja (0 bonus) |
| **Rare (R)** | 27% | Biru | `+6% Bonus Skor Casual` **atau** `+2 detik waktu ekstra` | Kosmetik saja (0 bonus) |
| **Epic (SR)** | 12% | Ungu | `+10% Bonus Skor Casual` + `+10% Krill Coins` | Kosmetik saja (0 bonus) |
| **Legendary (SSR)** | 5% | Emas | `+15% Bonus Skor Casual` + `1x Hint (Negara/Era)` per match | Kosmetik saja (0 bonus) |
| **Mythic / Seasonal (UR)** | 1% | Pelangi / Festive | `+20% Bonus Skor Casual` + `1x Rarity Upgrade` (naik 1 tier gol sekali/match) + FX spesial | Kosmetik saja (0 bonus) |

### 5.3 Mekanisme Gacha (Non-Monetized / F2P)
- **Currency (Earned Only):** *Krill Coins* (dari Daily/Casual match, misi harian, streak) dan *Gacha Tickets* (hadiah akhir minggu Ranked & event Natal).
- **Banner:** *All-Star Mix*, *Team Entity Gacha*, *Signature Crossover*, dan *Christmas Limited Banner*.
- **Pity & Duplikat:** Dijamin minimal **Epic (SR)** tiap 10x pull, **Hard Pity Legendary (SSR)** tiap 50 pull; duplikat otomatis menjadi **Jersey Shards** untuk ditukar langsung di *Shard Shop*.

---

## 6. Game Modes & Leaderboard Architecture

### 6.1 Game Modes
1. **Daily Challenge:** 1 paket global berisi 7 prompt yang sama setiap hari (reset 00:00 UTC). Fair (tanpa bonus skin), mencatat **Daily Streak**, masuk ke **Daily Leaderboard**.
2. **Casual Mode:** Replayable tanpa batas harian (acak / paket bertema). **Bonus Skin Rarity AKTIF** dan ditampilkan terpisah (`Base Score + Skin Bonus`).
3. **Ranked Mode:** Kompetitif murni; pemain **tetap bisa memakai skin apa pun sebagai kosmetik**, tetapi **0 bonus gameplay/skor**. Validasi timer & skor dilakukan di server. Memiliki divisi (*Sunday League* → *Amateur* → *Semi-Pro* → *Pro* → *World Class* → *Krillion Legend*) dan **reset leaderboard setiap minggu** (Senin 00:00 UTC) beserta reward badge & *Gacha Tickets*.

### 6.2 Leaderboard
- **Daily Leaderboard:** Peringkat global harian untuk paket Daily Challenge hari ini.
- **Weekly Ranked Leaderboard:** Peringkat kompetitif mingguan (reset tiap minggu).
- **Global Player Leaderboard:** Peringkat global lintas waktu (*Career Rating* & rata-rata rarity).
- **Guest & Akun:** Guest dapat langsung bermain di browser (progres sementara di `localStorage`); login ringan (Google/Email/Username) menyimpan koleksi Gacha & mendaftarkan skor ke Leaderboard Global/Ranked.

---

## 7. BONUS Feature: Tema Natal (*Christmas / Winter Krillion*)

Aktif sebagai tema musiman default saat periode Desember/Natal dan dapat di-toggle manual di Pengaturan:
- **Stadion Musim Dingin 64-Bit:** Rumput bersalju tipis, **bola sepak oranye/merah hi-vis**, salju pixel turun halus, *fairy lights* di tribun, pohon Natal pixel, dan aksen *candy cane* pada tiang gawang.
- **Efek Gol Spesial Natal:** Ledakan percikan salju + kembang api merah-emas pada *Screamer*; kilatan aurora borealis / siluet kereta Santa melintasi langit malam pada *Half Field Shot*.
- **UI & Audio Festive:** Aksen palet pine green, crimson, gold, dan frosted ice + opsi SFX lonceng & BGM chiptune musim dingin.
- **Konten Natal:** *Christmas Limited Banner* (*Santa Bear #25*, *Festive Red Devil*, *Winter Liver Bird*, *Snowman Goalkeeper*) serta *Christmas Trivia Pack* (*Boxing Day Classics*, *Snow Match Legends*).

---

## 8. Technical Architecture (Web-Based Stack)

- **Frontend Web App:** **Next.js (App Router, `output: 'standalone'`) + React + TypeScript + Tailwind CSS** dengan package manager **`pnpm`** — responsif penuh untuk browser desktop & mobile, serta siap self-host di home server pribadi.
- **64-Bit Pixel Art & Animation Stage:** **PixiJS v8** (WebGL2/WebGPU dengan `scaleMode: 'nearest'` / `pixelArt`) sebagai *guest canvas viewport* terintegrasi di dalam shell Next.js, didukung shader GLSL/WebGL2 untuk pencahayaan stadion & salju Natal.
- **Audio Engine:** **Web Audio API / Tone.js** untuk SFX prosedural (klik, timer, peluit, gemuruh gol, gacha) + opsi musik latar.
- **Backend, Auth & Database (Contract-First & Self-Host Ready):** Arsitektur *repository contract* dengan adapter lokal terlebih dahulu selama development/testing, lalu migrasi mulus ke **PostgreSQL + Drizzle ORM** di home server pribadi (Docker/standalone), dan siap di-scale ke managed cloud saat trafik membesar. Validasi jawaban, timer (±1.5s toleransi latensi), PRNG gacha + pity, serta cron job reset Ranked mingguan tetap *server-authoritative*.
- **Bahasa Produk:** **English penuh** untuk seluruh teks antarmuka (UI) dan soal/jawaban trivia sepak bola (tetap mendukung alias internasional & normalisasi diakritik).
- **Anti-Cheat:** Daftar jawaban valid & rarity tier **tidak pernah dikirim penuh ke browser** sebelum lock-in; penilaian dan pencatatan skor terjadi di server.

---

## 9. Acceptance Criteria Utama

| ID | Area | Kriteria Lulus |
| --- | --- | --- |
| `F01` | Web Core Loop | 7 prompt berjalan berurutan (3s preview + 25s timer), autocomplete fuzzy/alias berfungsi, skor 0–700 terhitung akurat di desktop & mobile browser. |
| `F02` | Goal Animations | Seluruh 5 jenis gol × 3 animasi (15 animasi) + 3 variasi Miss/Save ter-render tajam 64-bit tanpa blur/mixels pada 60 FPS stabil. |
| `F03` | Original UI | UI responsif, cepat, terinspirasi ergonomi trivia singkat tanpa meniru layout/aset `goalillion.com`. |
| `F04` | 4-Category Skins & Rig | Minimal 1 skin lengkap per masing-masing dari 4 kategori berjalan mulus di seluruh 15 animasi gol via modular sprite rig. |
| `F05` | Gacha & Casual Bonus | Gacha berjalan server-side dengan pity & shard duplikat; bonus rarity skin aktif dan transparan di Casual Mode. |
| `F06` | Fair Ranked & Weekly Reset | Ranked Mode menampilkan skin secara kosmetik dengan 0 bonus, validasi timer server-side, dan reset mingguan otomatis menghasilkan reward. |
| `F07` | Leaderboards | Daily, Weekly Ranked, dan Global Player Leaderboard menampilkan peringkat konsisten dan terurut benar. |
| `F08` | Christmas Theme | Toggle Tema Natal mengubah stadion, bola hi-vis, partikel salju, efek gol spesial, dan palet UI tanpa regresi performa. |

---

## 10. Risks & Mitigations

1. **Skalabilitas Aset 15 Animasi × Banyak Skin:** Dimodelkan dengan **Modular Layered 64-Bit Sprite Rig** sehingga animasi tubuh dipakai bersama seluruh skin.
2. **Kurasi Trivia & Ambiguitas Ejaan:** Normalisasi string agresif, kamus alias luas, serta tombol *"Report Missing Answer"* pasca-match.
3. **Hak Cipta Klub/Pemain:** Gunakan pendekatan *stylized pixel art homage* untuk jersey, emblem, dan karakter entitas tim.

---

## 11. Hal Tertunda (TBD)

Daftar keputusan/aset yang belum dikunci dan memerlukan konfirmasi pemilik produk sebelum implementasi final:
1. **Nama final & domain web** (`Football Krillion` masih working title).
2. **Daftar awal 100+ prompt trivia terkurasi** beserta tier rarity-nya (harus dikurasi/diverifikasi, dilarang dikarang tanpa cek fakta).
3. **Roster awal skin MVP** per masing-masing dari 4 kategori & nilai ekonomi *Krill Coins* pasca simulasi balance.

*Keputusan yang sudah dikunci (10 Desember 2026):*
- **Bahasa UI & Soal Trivia:** English penuh.
- **Deployment & Database Strategy:** Local-first untuk development/testing → self-host di home server pribadi (skala awal, `output: 'standalone'` + arsitektur repository contract) → migrasi/scale ke cloud ketika bertumbuh.
- **Package Manager:** `pnpm`.
- **Timeout tanpa Lock in:** Teks yang belum dikunci saat timer 25 detik habis tidak dihitung (**0 poin / Miss**).
- **Mythic (UR) `1× Rarity Upgrade` (Casual Mode):** Aktif otomatis pada gol pertama (non-*Half Field Shot*) dalam match.
- **Contoh Jawaban Langka di Full Time:** Disembunyikan pada **Daily Challenge** (anti-spoiler), dan ditampilkan pada **Casual Mode & Ranked Mode**.
