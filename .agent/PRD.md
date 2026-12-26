# Product Requirements Document (PRD): Football Krillion

| Atribut | Nilai |
| --- | --- |
| Versi | 1.2 |
| Status | Aktif (Baseline Perencanaan — Revisi Full-Screen Stage, Gimik NPC, Koherensi Animasi & Selebrasi) |
| Tanggal | 12 Desember 2026 |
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
- **Detail & Proporsi:** Pixel art beresolusi menengah-tinggi (*hi-bit / modern 64-bit aesthetic*, kanvas karakter sekitar `64×64` hingga `96×128` px per frame). Tetap memiliki tekstur pixel yang tajam (*nearest-neighbor / crisp pixel scaling*) — *pengecualian tercatat (`PB05c`, 18 Desember 2026):* badan NPC boleh di-*resample* nearest-neighbor 0,80–1,25× dari art bucket agar ukuran perspektif akurat tanpa lompatan; nomor punggung dan wajah tetap digambar pada skala native, **tidak terlalu kotak/abstrak seperti 8-bit**, sehingga wajah, nomor punggung, detail jersey, ekspresi hewan/maskot, dan gestur tendangan tetap sangat jelas dikenali.
- **Shading & Pencahayaan:** Menggunakan *multi-tone cel shading*, *subtle dithering*, siluet tegas, bayangan/pantulan di lapangan, serta efek pencahayaan stadion (*floodlight beams*, *rim lighting*).
- **Resolusi, Sudut Kamera & Aset Panggung (`PB04`+):** Target resolusi logis panggung adalah **hi-bit `640×360`** menggunakan **sudut kamera Back View (belakang punggung striker menghadap lurus ke gawang & kiper, ala *free kick / penalty kick*)** agar nomor punggung jersey & jarak 5 jenis gol (*Tap In* di kotak 6 yard → *Inside the Box* di kotak penalti 18 yard → *Outside the Box* di luar lengkungan D → *Screamer* 30 yard → *Half Field Shot* lingkaran tengah) terbaca jelas dan gawang selalu 100% tepat di garis gawang horizontal. Menggunakan aset sprite & backdrop stadion 64-bit nyata.
- **Koherensi Bahasa Gerak (*Pixel-Arcade Animation Cohesion*):** Pergerakan striker, bola, dan kiper **wajib selaras dengan identitas visual pixel-arcade/cartoonish**—bukan memaksakan gerak kaku/realistis di atas sprite pixel yang terasa canggung (*awkward*) atau "dipaksakan". Gunakan prinsip animasi ekspresif yang menyatu dengan dunia pixel: *anticipation* yang terbaca jelas, *squash & stretch* dinamis pada bola dan gestur kunci, kurva timing *snappy* (non-linear), *follow-through* yang kenyal, serta *camera punch / hit-stop* yang pas.

### 3.2 Prinsip UI Orisinal (Terinspirasi `goalillion.com`, BUKAN Copas)
> **Aturan Desain UI Wajib:** UI Football Krillion **hanya mengambil inspirasi ergonomi dan alur permainan cepat** dari `goalillion.com` (fokus pada satu prompt, timer jelas, input cepat, dan skor instan), **BUKAN meniru mentah-mentah / copy-paste tampilan, palet warna, tata letak, maupun identitas visualnya.**

Identitas UI orisinal Football Krillion:
- **Arsitektur Web Hybrid Full-Screen (Full-Viewport Pixel Canvas + Floating DOM UI):**
  - **Full-Screen Pixel Stadium Canvas (`100vw × 100dvh`):** Panggung stadion 64-bit memenuhi seluruh layar browser desktop maupun mobile sebagai kanvas utama (*full-bleed*), menampilkan striker, kiper, gawang, NPC/gimik lapangan, dan animasi gol secara lega tanpa terpotong panel samping.
  - **Floating Prompt & Control Box (Tengah Bawah):** Kotak prompt trivia, countdown timer, dan smart autocomplete diposisikan **mengambang di tengah bawah layar** (*bottom-center floating card*) dengan estetika *tactile modern arcade-sports* (kontras tinggi, mudah dijangkau satu tangan di HP maupun keyboard di desktop). Saat jawaban di-*lock-in* dan animasi gol diputar, kotak prompt otomatis *collapse / fade-out* agar seluruh lapangan, gimik NPC, dan selebrasi tampil penuh tanpa halangan.
- **Komponen Utama Layar Permainan:**
  - **Top Floating HUD Bar:** Bar ringkas transparan/semi-solid di atas layar berisi indikator mode (`DAILY` / `CASUAL` / `RANKED`), progress soal (`1/7`–`7/7`), papan skor pertandingan (`Base Score` + badge `Skin Bonus` khusus Casual), saldo *Krill Coins*, dan toggle Tema Natal / Audio.
  - **Prompt & Countdown Area (Tengah Bawah):**
    - **Preview (3 detik):** Menampilkan kriteria pertanyaan dan batasan era/musim secara jelas sebelum waktu berjalan.
    - **Timer (25 detik):** Progress bar & countdown dengan transisi visual saat waktu menipis (5 detik terakhir).
  - **Smart Autocomplete Input:** Toleran terhadap huruf besar/kecil, diakritik (`Mbappe` = `Mbappé`), serta alias populer (`MU`, `Man Utd`, `Barca`, `PSG`, `CR7`). Memilih saran akan mengunci jawaban (*lock-in*). Di mobile, dropdown dan posisi kotak menyesuaikan *safe area* serta *virtual keyboard* agar area gawang tetap terlihat.
  - **Goal Celebration Banner & Character Celebration:** Overlay jenis gol (`TAP IN!`, `OUTSIDE THE BOX!`, `SCREAMER!`, `HALF FIELD SHOT!`), poin didapat, statistik kelangkaan jawaban, dipadukan dengan **animasi selebrasi karakter** pasca-gol yang bereskalasi sesuai tier & skin.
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

### 4.3 Gimik NPC & Momen Ikonik Gol Langka (Tier 3–5, Orisinal)
Untuk memperkuat drama, humor sepak bola, dan rasa "spesial" saat pemain menemukan jawaban langka, gol **Tier 3 (*Outside the Box*)**, **Tier 4 (*Screamer*)**, dan **Tier 5 (*Half Field Shot*)** dilengkapi **NPC dan gimik lapangan orisinal** (bukan meniru gimik "bus" dari game lain):

- **Tier 3 — *Outside the Box* (50 pts):**
  - **Tembok Hidup (*Free-Kick Wall*) + Bek Tiduran (*Draught Excluder*):** 3–4 bek NPC berbaris rapat ditambah 1 bek tiduran di belakang tembok; bola melengkung melewati sisi luar/atas tembok dan para bek menoleh bersamaan dengan ikon kaget (`!`).
  - **Kameramen & Papan LED Pinggir Lapangan:** Papan LED stadion langsung berkedip tulisan reaksi (*"TOP BINS!"* / *"WHAT A HIT!"*) dan kameramen belakang gawang mundur kaget saat bola menukik tajam.
- **Tier 4 — *Screamer* (75 pts):**
  - **Open Play "Roket Membelah Lini Belakang" (keputusan pengguna 18 Desember 2026, menggantikan "Tembok 6-Bek Berangkulan"):** Bek lawan dan rekan setim tersebar seperti situasi open play. Roket melesat di antara dua bek tengah, salah satunya nyaris terkena bola (*near miss* ±0,2 m) lalu menunduk kaget. Pelatih NPC tidak ditampilkan.
  - **Kawanan Burung Stadion / Drone Kamera + Flash Fotografer:** Burung merpati/camar pixel di atas gawang kaget beterbangan saat bola roket melintas disertai kedipan *flash* fotografer di belakang gawang.
- **Tier 5 — *Half Field Shot / One in a Krillion* (100 pts):**
  - **Kiper "Off His Line" (Sedang Minum Botol Air):** Di awal klip lingkaran tengah, kiper terlihat santai terlalu maju atau sedang mengambil botol minum di dekat tiang, lalu panik *sprint* mundur hingga terjungkal ke dalam jaring saat bola *lob* melambung melewatinya.
  - **Wasit Kena Hempasan Angin + Kembang Api *Krillion*:** Saat *Meteor Strike* / *Rabona Wonder* melesat, bola melewati wasit NPC di tengah lapangan sampai rambut/peluitnya berkibar, kiper terdorong angin ke belakang jaring, disusul ledakan kembang api/konfeti stadion.
  - **Konsep klip yang dipilih pemilik (23 Desember 2026, jalur hybrid):**
    - *Center-Circle Lob* — "Kejar Bola": kamera terbang mengikuti bola. Kiper yang sedang minum sadar terlambat, lari dan melompat tetapi kalah, terduduk di garis gawang, lalu botol yang ia lempar jatuh ke kepalanya. Ini menggantikan "terjungkal ke dalam jaring" untuk klip ini.
    - *Halfway Meteor Strike* — "He Caught It!" + *blackout*: energi meteor menyedot cahaya stadion, pemain dan wasit tumbang bergantian, dan kiper maju lalu **menangkap** meteor. Ia terdorong melewati garis gawang sambil memegang bola, jadi tetap **gol**. Ini menggantikan "kiper terdorong angin ke belakang jaring" untuk klip ini. *Reduced motion* boleh memotong langsung ke gawang (pengecualian dari kamera lebar) karena cerita kiper tidak terbaca dari jauh.
    - *No-Look / Rabona Wonder* — "The Selfie": setelah rabona striker berpose selfie membelakangi gawang, dan golnya menjadi latar foto yang muncul di akhir klip.
  - **Easter Egg Langka — Kucing Stadion (*Pitch Invader*):** Peluang acak kecil muncul kucing pixel berlari santai melintas di tepi kotak penalti saat *Half Field Shot* terjadi.

### 4.4 Sistem Selebrasi Pasca-Gol (*Tiered & Per-Skin Signature Celebrations*)
Setelah bola masuk ke gawang, karakter menampilkan selebrasi singkat (±0.8–1.5 detik, selaras dengan *Reveal Panel* dan dapat dilewati saat pemain menekan lanjut agar tempo 7 soal tetap cepat):
- **Selebrasi Generik Bereskalasi per Tier (Default / Semua Skin):**
  - **Tier 1–2 (*Tap In* / *Inside the Box*):** *Fist Pump* / angkat tangan singkat.
  - **Tier 3 (*Outside the Box*):** ***Knee Slide*** (seluncuran lutut dengan percikan rumput/salju) atau tunjuk ke arah kamera.
  - **Tier 4 (*Screamer*):** ***Acrobatic Backflip*** atau ***Power Roar*** dengan *camera zoom-in* ke striker.
  - **Tier 5 (*Half Field Shot*):** ***Cold Shrug / Arms Wide*** dengan hujan konfeti dan kembang api stadion.
- **Selebrasi Signature Eksklusif per Skin (Phase 2 — `PB06`/`PB07`, Aman Hak Cipta):**
  - Setiap skin pemain bintang, hewan, dan maskot klub dapat memiliki **Signature Celebration** sendiri yang terpicu saat mencetak gol spektakuler (Tier 4–5) menggunakan **nama samaran / stylized homage** agar aman dari copyright/trademark:
    - **Khusus skin homage Ronaldo:** Selebrasi lompat putar 180° (*"Air Spin Leap"* — homage bergaya *Siuu*) **eksklusif hanya untuk skin homage Ronaldo**, tidak dipakai secara generik oleh skin lain.
    - **Skin pemain/maskot lain:** Menggunakan selebrasi ikonik khas masing-masing dengan nama samaran (contoh: *Skyward Point* untuk homage Messi, *Samba Shimmy* untuk homage Ronaldinho, *Shivering Shrug* untuk homage Palmer, *Grizzly Roar* untuk skin Beruang, *Trident Salute* untuk Setan Merah, dll.).

---

## 5. Character, Skin System & Gacha Mechanics

### 5.1 Empat Kategori Skin
Semua skin dibangun di atas **Modular Layered 64-Bit Sprite Rig** (layer tubuh/animasi dasar + layer kepala/maskot + layer jersey/warna/nomor + layer efek + **hook Signature Celebration per skin**) agar 15 animasi gol dan sistem selebrasi dapat digunakan secara skalabel oleh seluruh koleksi skin:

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

#### 5.1a Aturan Nomor Punggung di Lapangan (`PB06`/`PB07`)
- **Sumber nomor:** Nomor punggung striker berasal dari data skin yang sedang dipakai (misalnya `#7`, `#10`, `#19`). Semua pemain lain di panggung adalah NPC, dan nomornya dibuat oleh game.
- **Unik per tim:**
  - Rekan setim NPC tidak boleh memakai nomor skin striker atau nomor kiper. Nomor mereka dialokasikan dari rentang `2–99`.
  - Lawan cukup unik di dalam timnya sendiri dan boleh sama dengan nomor tim striker (seperti di sepak bola nyata, kedua tim bisa sama-sama punya `#10`; warna kit yang berbeda sudah membedakan).
- **Deterministik:** Alokasi memakai seed tetap per klip + nomor skin, sehingga klip yang sama dengan skin yang sama selalu menampilkan nomor yang sama (stabil untuk replay, screenshot, dan tes).
- **Keterbacaan per ukuran sprite (LOD):**
  - Bucket jauh `b14`–`b30`: tanpa nomor.
  - Bucket sedang: font angka mini pixel `3×5` di `b44` dan `4×7` di `b68` (keputusan pemilik 25 Desember 2026), digambar native pada ukuran tersebut, bukan hasil downscale.
  - Bucket terbesar `b96`: angka penuh.
  - Nomor pada art tampak belakang tidak boleh dicerminkan (*mirror*), agar angka tidak terbalik.
- Aturan ini berlaku sama untuk striker dan NPC (satu sistem layer nomor punggung di modular sprite rig).

### 5.2 Rarity Skin & Bonus Khusus Casual Mode

| Rarity Skin | Drop Rate Awal (Target) | Warna Frame | Efek Bonus (HANYA Aktif di Casual Mode) | Status di Ranked Mode |
| :--- | :---: | :--- | :--- | :--- |
| **Common (C)** | 55% | Putih / Abu | `+3% Bonus Skor Casual` | Kosmetik saja (0 bonus) |
| **Rare (R)** | 27% | Biru | `+6% Bonus Skor Casual` (Bear, Royal Guard) **atau** `+3% Bonus Skor Casual` + `+2 detik waktu ekstra` (Cool Blue) | Kosmetik saja (0 bonus) |
| **Epic (SR)** | 12% | Ungu | `+10% Bonus Skor Casual` + `+10% Krill Coins` | Kosmetik saja (0 bonus) |
| **Legendary (SSR)** | 5% | Emas | `+15% Bonus Skor Casual` + `+10% Krill Coins` + `1x Hint` per match | Kosmetik saja (0 bonus) |
| **Mythic / Seasonal (UR)** | 1% | Pelangi / Festive | `+20% Bonus Skor Casual` + `+10% Krill Coins` + `1x Rarity Upgrade` (naik 1 tier gol sekali/match) + FX spesial | Kosmetik saja (0 bonus) |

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
- **Efek Gol Spesial Natal:** Ledakan percikan salju + kembang api merah-emas pada *Screamer*; kilatan aurora borealis di atas tribun saat gol dan kereta Santa berwarna yang melintas saat selebrasi pada *Half Field Shot*.
- **UI & Audio Festive:** Aksen palet pine green, crimson, gold, dan frosted ice + opsi SFX lonceng & BGM chiptune musim dingin.
- **Konten Natal:** *Christmas Limited Banner* (*Santa Bear #25*, *Festive Red Devil*, *Winter Liver Bird*, *Snowman Goalkeeper*) serta *Christmas Trivia Pack* (*Boxing Day Classics*, *Snow Match Legends*).

---

## 8. Technical Architecture (Web-Based Stack)

- **Frontend Web App:** **Next.js (App Router, `output: 'standalone'`) + React + TypeScript + Tailwind CSS** dengan package manager **`pnpm`** — responsif penuh untuk browser desktop & mobile, serta siap self-host di home server pribadi.
- **64-Bit Pixel Art & Animation Stage:** **PixiJS v8** (WebGL2/WebGPU dengan `scaleMode: 'nearest'` / `pixelArt`) sebagai **full-viewport canvas (`100vw × 100dvh`)** terintegrasi di dalam shell Next.js (dengan HUD atas & kotak prompt mengambang di tengah bawah), didukung shader GLSL/WebGL2 untuk pencahayaan stadion, gimik NPC lapangan, & salju Natal.
- **Audio Engine:** **Web Audio API / Tone.js** untuk SFX prosedural (klik, timer, peluit, gemuruh gol, gacha) + opsi musik latar.
- **Backend, Auth & Database (Contract-First & Self-Host Ready):** Arsitektur *repository contract* dengan adapter lokal terlebih dahulu selama development/testing, lalu migrasi mulus ke **PostgreSQL + Drizzle ORM** di home server pribadi (Docker/standalone), dan siap di-scale ke managed cloud saat trafik membesar. Validasi jawaban, timer (±1.5s toleransi latensi), PRNG gacha + pity, serta cron job reset Ranked mingguan tetap *server-authoritative*.
- **Bahasa Produk:** **English penuh** untuk seluruh teks antarmuka (UI) dan soal/jawaban trivia sepak bola (tetap mendukung alias internasional & normalisasi diakritik).
- **Anti-Cheat:** Daftar jawaban valid & rarity tier **tidak pernah dikirim penuh ke browser** sebelum lock-in; penilaian dan pencatatan skor terjadi di server.

---

## 9. Acceptance Criteria Utama

| ID | Area | Kriteria Lulus |
| --- | --- | --- |
| `F01` | Web Core Loop | 7 prompt berjalan berurutan (3s preview + 25s timer), autocomplete fuzzy/alias berfungsi, skor 0–700 terhitung akurat di desktop & mobile browser. |
| `F02` | Goal Animations, Gimmicks & Celebrations | Seluruh 5 jenis gol × 3 animasi (15 animasi) + 3 variasi Miss/Save ter-render tajam 64-bit tanpa blur/mixels pada 60 FPS stabil dengan bahasa gerak pixel-arcade yang koheren (tidak kaku/awkward), dilengkapi gimik NPC orisinal untuk gol Tier 3–5 dan selebrasi pasca-gol yang bereskalasi. |
| `F03` | Original Full-Screen UI | Panggung stadion tampil full-screen (`100vw × 100dvh`) dengan HUD atas ringkas dan kotak prompt mengambang di tengah bawah (otomatis *collapse/fade-out* saat animasi gol), responsif di desktop & mobile tanpa meniru layout/aset `goalillion.com`. |
| `F04` | 4-Category Skins, Rig & Signature Celebrations | Minimal 1 skin lengkap per masing-masing dari 4 kategori berjalan mulus di seluruh 15 animasi gol via modular sprite rig, termasuk *Signature Celebration* eksklusif per skin (dengan nama samaran aman IP, seperti *Air Spin Leap* khusus skin homage Ronaldo). Untuk setiap skin di roster, tidak ada nomor punggung kembar di dalam satu tim pada panggung, dan nomor terbaca sesuai aturan LOD §5.1a. |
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

*Keputusan yang sudah dikunci (10–12 Desember 2026):*
- **Ekonomi gacha (25 Desember 2026):** satu pull 100 *Krill Coins* atau 1 tiket, ×10 tanpa diskon; match yang selesai 20 + poin ÷ 10, Daily yang selesai +80; pemain baru 300 koin, 1 tiket, dan Penguin. Shard dari duplikat C10/R20/SR50/SSR120/UR250, harga *Shard Shop* C80/R160/SR400/SSR1.000/UR2.000. Pull ke-50 yang dijamin memberi Legendary yang belum dimiliki. Hasil simulasi: `docs/pb08-gacha-spec.md` §6.
- **Bonus skin Casual (26 Desember 2026):** hint berisi inisial satu jawaban *Inside the Box*, atau jumlah huruf dan benua kalau jawabannya negara (tanpa inisial), ditambah negara asal kalau mempersempit jawaban. Benua hanya disebut kalau jawabannya berasal dari beberapa benua, dan jawaban yang inisialnya sendiri sudah diterima (P.S.G.) tidak dipakai; memakai hint tidak mengurangi skor. Poin tambahan dari *Rarity Upgrade* dihitung sebagai Skin Bonus, sedangkan Base tetap nilai jawabannya sendiri. *Common* tetap +0 untuk *Tap In* karena pembulatan. Rumus koin 20 + poin ÷ 10 final. Rincian: `docs/pb09-casual-bonus-spec.md`.
- **Koleksi pemain (25 Desember 2026):** koin, tiket, shard, skin, dan pity disimpan di server per id perangkat sampai akun ada di `PB10`. Skin yang belum dimiliki terkunci, tetapi bisa dicoba di Locker Room. Banner pertama hanya *All-Star Mix*.
- **Roster awal skin (25 Desember 2026):** 14 skin di 4 kategori, dengan nama samaran, rarity, nomor, dan Signature Celebration masing-masing: `docs/pb07-roster-signature-spec.md`.
- **Bahasa UI & Soal Trivia:** English penuh.
- **Deployment & Database Strategy:** Local-first untuk development/testing → self-host di home server pribadi (skala awal, `output: 'standalone'` + arsitektur repository contract) → migrasi/scale ke cloud ketika bertumbuh.
- **Package Manager:** `pnpm`.
- **Timeout tanpa Lock in:** Teks yang belum dikunci saat timer 25 detik habis tidak dihitung (**0 poin / Miss**).
- **Mythic (UR) `1× Rarity Upgrade` (Casual Mode):** Aktif otomatis pada gol pertama (non-*Half Field Shot*) dalam match.
- **Contoh Jawaban Langka di Full Time:** Disembunyikan pada **Daily Challenge** (anti-spoiler), dan ditampilkan pada **Casual Mode & Ranked Mode**.
- **Layout Layar Match (12 Desember 2026):** Panggung lapangan **full-screen (`100vw × 100dvh`)** dengan **kotak prompt mengambang di tengah bawah** yang *collapse/fade-out* saat animasi gol diputar.
- **Arah Animasi, Gimik NPC & Selebrasi (12 Desember 2026):** Gerak striker/bola/kiper dirombak agar koheren dengan gaya pixel-arcade (tidak *awkward*/dipaksakan); gol Tier 3–5 mendapat gimik NPC lapangan orisinal (bukan copas "bus"); selebrasi pasca-gol bereskalasi per tier, dan **selebrasi gaya *Siuu* (*Air Spin Leap*, nama samaran aman IP) eksklusif hanya untuk skin homage Ronaldo**, sedangkan skin lain memiliki *Signature Celebration* masing-masing.
