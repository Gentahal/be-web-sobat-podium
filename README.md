# SobatPodium — Backend REST API

Repository ini berisi layanan backend REST API untuk **SobatPodium**, aplikasi web agregator lomba dan matchmaking tim mahasiswa lintas fakultas. Seluruh fitur mulai dari autentikasi JWT, kurasi lomba berdasarkan tenggat terdekat, direktori matchmaking, ruang rekrutmen tim, undangan formal, hingga rapor kolaborasi anti *free-rider* dilayani lewat API ini.

Untuk mencoba endpoint secara langsung tanpa perlu setup lokal, buka dokumentasi Swagger interaktif yang sudah aktif di server produksi:

- **Swagger UI (Production):** https://be-web-sobat-podium-production.up.railway.app/api/swagger
- **OpenAPI JSON:** https://be-web-sobat-podium-production.up.railway.app/api/swagger-json
- **Base URL (Production):** `https://be-web-sobat-podium-production.up.railway.app/api`
- **Base URL (Lokal):** `http://localhost:3001/api`

---

## Anggota Kelompok

| No | NIM | Nama Lengkap | Fokus Kontribusi di Backend |
| :-: | --- | --- | --- |
| 1 | `103022400067` | **Genta Halilintar** | Arsitektur inti, autentikasi JWT & RBAC, skema DB & migrasi, dokumentasi OpenAPI/Swagger |
| 2 | `103022400029` | **Aufa Azzaky Arief** | Modul kompetisi / lomba (`competitions`) & penyelarasan kontrak API |
| 3 | `103022400119` | **Daniartha Wikus Nugroho** | Modul tim & ruang rekrutmen (`teams`), lamaran tim dua arah, filter rekomendasi skill kustom |
| 4 | `1030224` | **Faras Aulia Prake** | Modul inbox undangan (`invitations`) & sinkronisasi hitungan tim aktif |
| 5 | `1030224` | **Muhammad Zaidan Ramadhan** | Modul profil (`users`), endpoint ubah password, validasi profil & unit test |
| 6 | `103022430001` | **Ahmad Rajulu Alrasyid** | Pemisahan modul matchmaking (`matchmaking`) & unit test matchmaking |

---

## Gambaran Umum & Aturan API

Sebelum memanggil endpoint, ada beberapa hal dasar yang berlaku di seluruh API:

1. **Autentikasi JWT Bearer**
   - Sebagian besar endpoint butuh header:
     ```http
     Authorization: Bearer <accessToken>
     ```
   - Masa aktif default `accessToken` adalah **1 jam** dan `refreshToken` **30 hari** (maksimal sesi 90 hari).
   - Refresh token menerapkan **rotasi otomatis**. Setiap kali dipanggil lewat `POST /api/auth/refresh`, token lama langsung hangus dan diganti yang baru. Jika token lama terdeteksi dipakai ulang, seluruh sesi dalam *family* tersebut otomatis dicabut.
2. **Hak Akses (Role)**
   - **Publik / Opsional Login:** Bisa diakses tamu tanpa token. Kalau tetap mengirim token (misalnya di daftar lomba), response otomatis menambahkan info personal seperti `isSaved`.
   - **Mahasiswa (`student`):** Punya akses penuh ke semua fitur kolaborasi.
   - **Pengurus Organisasi (`organizer`):** Punya semua akses mahasiswa ditambah izin membuat, mengubah, dan menghapus data lomba.
3. **Format Error Validasi (`400 Bad Request`)**
   - Validasi input memakai Zod. Kalau ada field yang tidak sesuai, API mengembalikan daftar error per field supaya mudah ditampilkan langsung di bawah kolom input:
     ```json
     {
       "statusCode": 400,
       "error": "Bad Request",
       "message": "Validasi gagal",
       "errors": [
         { "field": "email", "message": "Format email tidak valid" }
       ]
     }
     ```
4. **Rate Limiting**
   - Batas umum adalah **100 request / menit / IP**.
   - Khusus endpoint sensitif (`signup`, `login`, `refresh`, dan `ubah password`) dibatasi **10 request / menit / IP**.
5. **Kode Status HTTP yang Sering Muncul**
   - `200 OK` / `201 Created`: Permintaan berhasil.
   - `400 Bad Request`: Input tidak valid atau melanggar aturan (misalnya memberi ulasan sebelum lomba selesai).
   - `401 Unauthorized`: Belum login, token habis, atau kredensial salah.
   - `403 Forbidden`: Tidak punya izin (misalnya mahasiswa biasa mencoba membuat lomba, atau mencoba merespon undangan orang lain).
   - `404 Not Found`: Data tidak ditemukan.
   - `409 Conflict`: Konflik aturan bisnis (email sudah terdaftar, undangan ganda, tim sudah penuh, atau mencoba mengaktifkan *Open to Collaborate* saat masih terkunci di tim aktif).
   - `429 Too Many Requests`: Melebihi batas rate limit.

---

## Dokumentasi Endpoint REST API

> Semua path di bawah memakai prefix `/api`, kecuali *health check* di root `/`. Untuk skema body/response lengkap dan mencoba request langsung, silakan cek [Swagger UI](https://be-web-sobat-podium-production.up.railway.app/api/swagger).

### Health Check

| Method | Endpoint | Akses | Kegunaan |
| --- | --- | --- | --- |
| `GET` | `/` | Publik | Cek status server (`{ name, status: "ok", docs: "/api/swagger" }`) |

---

### 1. Autentikasi (`/api/auth`)

| Method | Endpoint | Akses | Kegunaan |
| --- | --- | --- | --- |
| `POST` | `/api/auth/signup` | Publik | Daftar akun baru (role default `student`). Wajib `name`, `email`, `password` (min. 8 karakter), `faculty`; opsional `major`, `nim`, `roleTitle`, `skills`. |
| `POST` | `/api/auth/login` | Publik | Masuk dengan `email` dan `password`, mengembalikan `accessToken`, `refreshToken`, dan data user. |
| `POST` | `/api/auth/refresh` | Publik | Menukar `refreshToken` yang masih valid dengan pasangan token baru. |
| `POST` | `/api/auth/logout` | Publik | Keluar dari perangkat saat ini dengan mencabut `refreshToken` yang dikirim. |
| `POST` | `/api/auth/logout-all` | Login | Keluar dari seluruh perangkat sekaligus (mencabut semua sesi aktif milik user). |
| `GET` | `/api/auth/me` | Login | Mengambil ringkasan data akun dari token yang sedang dipakai. |

Contoh body `POST /api/auth/login`:
```json
{
  "email": "dimas@student.ac.id",
  "password": "password123"
}
```

---

### 2. Dashboard (`/api/dashboard`)

| Method | Endpoint | Akses | Kegunaan |
| --- | --- | --- | --- |
| `GET` | `/api/dashboard` | Login | Ringkasan aktivitas user yang sedang login: jumlah lomba tersimpan, undangan masuk, tim aktif, skor reputasi, status *availability* (termasuk apakah sedang terkunci), serta indikator `emptyState` bagi pengguna baru. |

---

### 3. Kompetisi / Lomba (`/api/lomba` · alias `/api/competitions`)

| Method | Endpoint | Akses | Kegunaan |
| --- | --- | --- | --- |
| `GET` | `/api/lomba` | Publik / Opsional Login | Daftar lomba terurut dari *deadline* terdekat. Mendukung query `category`, `level`, `search`, `urgentOnly` (`true`/`false`), `includeExpired` (`true`/`false`, default `false`), `page`, dan `limit`. Setiap item dilengkapi status urgensi (merah jika `< 3 hari`). |
| `GET` | `/api/lomba/categories` | Publik | Daftar kategori lomba beserta jumlah lomba aktifnya untuk *Quick Filter Chips*. |
| `GET` | `/api/lomba/saved` | Login | Daftar lomba yang disimpan (*bookmark*) oleh user yang sedang login. |
| `GET` | `/api/lomba/:id` | Publik / Opsional Login | Detail lengkap satu lomba (deskripsi, persyaratan, skill, hadiah, kuota tim, *deadline*, dan status `isSaved` jika login). |
| `GET` | `/api/lomba/:id/recommendations` | Login | Daftar rekomendasi calon rekan tim yang cocok untuk lomba tertentu. Query opsional: `openOnly`, `limit` (1–50, default 10), `skills` (dipisah koma, mis. `React,Figma`), dan `role` (mis. `Hacker`). |
| `POST` | `/api/lomba` | Organizer | Mempublikasikan lomba baru. Validasi memastikan *deadline* di masa depan, `teamSizeMin <= teamSizeMax`, serta format URL `http`/`https`. |
| `PATCH` | `/api/lomba/:id` | Organizer | Mengubah detail lomba yang dibuat oleh organizer tersebut (parsial). |
| `DELETE` | `/api/lomba/:id` | Organizer | Menghapus lomba milik sendiri. Ditolak (`409`) jika lomba sudah selesai atau sudah memiliki tim terbentuk. |
| `POST` | `/api/lomba/:id/save` | Login | Menyimpan lomba ke daftar *bookmark* (bersifat idempoten). |
| `DELETE` | `/api/lomba/:id/save` | Login | Menghapus lomba dari daftar tersimpan. |

Contoh body `POST /api/lomba`:
```json
{
  "title": "GEMASTIK XVIII Divisi UX Design",
  "organizer": "BPTI Kemendikbudristek",
  "category": "UI/UX",
  "level": "Nasional",
  "description": "Kompetisi perancangan pengalaman pengguna tingkat nasional untuk mahasiswa.",
  "requirements": ["Mahasiswa aktif S1/D4", "Tim terdiri dari 2-3 orang"],
  "requiredSkills": ["UI/UX Design", "Figma", "User Research"],
  "prizePool": "Rp 30.000.000",
  "registrationUrl": "https://gemastik.kemdikbud.go.id",
  "deadline": "2027-02-20T23:59:59+07:00",
  "teamSizeMin": 2,
  "teamSizeMax": 3
}
```

---

### 4. Profil & Akun (`/api/profil` · alias `/api/users`)

| Method | Endpoint | Akses | Kegunaan |
| --- | --- | --- | --- |
| `GET` | `/api/profil/me` | Login | Profil lengkap milik sendiri (termasuk data privat seperti `email`, `nim`, riwayat kolaborasi aktif/selesai, dan status penguncian *availability*). |
| `PATCH` | `/api/profil/me` | Login | Memperbarui data diri (`name`, `faculty`, `major`, `nim`, `roleTitle`, `bio` maks. 500 karakter, `avatarUrl`, dan opsional `skills`/`portfolioLinks`). |
| `PUT` | `/api/profil/me/skills` | Login | Mengganti daftar *skill tags* (minimal 1, maksimal 20 skill). |
| `PUT` | `/api/profil/me/portfolio` | Login | Memperbarui tautan portofolio. Domain divalidasi ketat: `github` (`github.com`), `behance` (`behance.net`), `linkedin` (`linkedin.com`), dan `website` (`http`/`https`). |
| `PATCH` | `/api/profil/me/availability` | Login | Mengubah status `openToCollaborate` (`true`/`false`). Akan ditolak (`409`) jika user masih tergabung dalam tim lomba yang belum selesai. |
| `PATCH` | `/api/profil/me/password` | Login | Mengubah kata sandi dengan verifikasi `currentPassword` dan `newPassword` (min. 8 karakter, kombinasi huruf + angka, harus berbeda dari yang lama). |
| `GET` | `/api/profil/:id` | Publik / Opsional Login | Profil publik mahasiswa lain untuk dilihat calon rekan tim (otomatis menyembunyikan `email` dan `nim`). |

---

### 5. Matchmaking (`/api/matchmaking` · alias `/api/users`)

| Method | Endpoint | Akses | Kegunaan |
| --- | --- | --- | --- |
| `GET` | `/api/matchmaking` | Login | Direktori pencarian mahasiswa lintas fakultas (user yang login otomatis dikecualikan, dan mahasiswa yang *Open to Collaborate* diprioritaskan di atas). Query: `skill`, `faculty`, `role`, `search`, `openOnly`, `page`, `limit`. |
| `GET` | `/api/matchmaking/filters` | Login | Mengambil daftar opsi *dropdown* filter yang tersedia di database (daftar fakultas, skill populer, dan grup peran). |

---

### 6. Tim & Ruang Rekrutmen (`/api/teams`)

Mendukung alur pembentukan tim sekaligus lamaran dua arah (*join request*) dari mahasiswa yang ingin melamar ke tim tertentu.

| Method | Endpoint | Akses | Kegunaan |
| --- | --- | --- | --- |
| `GET` | `/api/teams` | Publik / Opsional Login | Daftar tim yang sedang membuka rekrutmen. Query: `competitionId`, `status` (`recruiting` \| `full` \| `locked`, default `recruiting`). |
| `POST` | `/api/teams` | Login | Membuat ruang rekrutmen tim baru untuk satu lomba (`name`, `competitionId`, opsional `description`, `openRoles`, `requiredSkills`). Satu ketua hanya bisa membuat satu tim per lomba. |
| `GET` | `/api/teams/my` | Login | Daftar tim yang dipimpin atau diikuti oleh user beserta daftar anggota dan lamaran masuk. |
| `PATCH` | `/api/teams/:id` | Login (Ketua) | Memperbarui `name`, `description`, `openRoles`, `requiredSkills`, atau `status` tim (`recruiting`, `full`, `locked`). |
| `POST` | `/api/teams/:id/join-requests` | Login | Melamar bergabung ke tim yang sedang `recruiting` (`role` dan `message` min. 10 karakter). Mencegah lamaran pending ganda. |
| `PATCH` | `/api/teams/:id/join-requests/:requestId/respond` | Login (Ketua) | Ketua tim menerima (`accepted`) atau menolak (`rejected`) lamaran masuk. |

---

### 7. Undangan Formal & Inbox (`/api/invitations` · alias `/api/inbox`)

| Method | Endpoint | Akses | Kegunaan |
| --- | --- | --- | --- |
| `GET` | `/api/invitations/form-options` | Login | Mengambil daftar lomba aktif dan template pesan sopan untuk mengisi modal form "Undang ke Tim". |
| `GET` | `/api/inbox` | Login | Mengambil daftar undangan masuk dan terkirim beserta ringkasan hitungan (termasuk `activeAcceptedCount`). Query: `status` (`pending` \| `accepted` \| `rejected`), `type` (`incoming` \| `received` \| `outgoing` \| `sent`), `competitionId`. |
| `POST` | `/api/invitations` | Login | Mengirim undangan kolaborasi formal (`receiverId`, `competitionId`, `role`, `message`). Menolak undangan ke diri sendiri, penerima tidak tersedia, undangan ganda, atau tim sudah mencapai batas `teamSizeMax`. |
| `PATCH` | `/api/invitations/:id/respond` | Login (Penerima) | Menerima (`accepted`) atau menolak (`rejected`) undangan. Jika diterima, tim terbentuk dan status `openToCollaborate` penerima otomatis diset `false` serta dikunci sampai lomba selesai. |
| `DELETE` | `/api/invitations/:id` | Login (Pengirim) | Membatalkan undangan yang statusnya masih `pending`. |

Contoh body `POST /api/invitations`:
```json
{
  "receiverId": 2,
  "competitionId": 4,
  "role": "Backend Engineer",
  "message": "Halo Raka, kami sedang menyusun tim untuk Compfest AI dan butuh backend NestJS. Tertarik bergabung?"
}
```

---

### 8. Rapor Kolaborasi / Peer Review (`/api/reviews` · alias `/api/rapor-kolaborasi`)

| Method | Endpoint | Akses | Kegunaan |
| --- | --- | --- | --- |
| `POST` | `/api/reviews` | Login | Mengirim ulasan dan rating `1–5` bintang untuk rekan setim (`revieweeId`, `competitionId`, `rating`, `comment` min. 5 karakter, opsional `roleInTeam`). Hanya bisa diisi setelah *deadline* lomba lewat, harus pernah satu tim, dan tidak bisa menilai ulang rekan yang sama di lomba yang sama. Skor reputasi penerima otomatis dihitung ulang. |
| `GET` | `/api/reviews/teammates` | Login | Daftar rekan setim dari riwayat kolaborasi lengkap dengan status apakah sudah bisa dinilai (`canReview`) atau sudah pernah dinilai (`alreadyReviewed`). |
| `GET` | `/api/reviews/user/:userId` | Publik | Mengambil ringkasan skor reputasi, distribusi bintang 1–5, dan daftar ulasan milik seorang mahasiswa. |

---

## Ringkasan Skema Database

Database menggunakan **PostgreSQL** (Neon) yang dikelola dengan **Drizzle ORM** (`src/database/schema.ts`):

| Tabel | Fungsi |
| --- | --- |
| `users` | Data mahasiswa & organizer, *skill tags*, tautan portofolio, status `open_to_collaborate`, dan skor reputasi |
| `competitions` | Data kompetisi, persyaratan, skill yang dicari, hadiah, batas ukuran tim, dan `deadline` |
| `saved_competitions` | Relasi *bookmark* lomba per user |
| `teams` | Ruang rekrutmen & formasi tim per `(ketua, lomba)` beserta peran terbuka dan status tim |
| `team_join_requests` | Lamaran bergabung ke tim (join request dua arah) dengan batas 1 lamaran pending per `(tim, pelamar)` |
| `invitations` | Undangan kolaborasi formal dengan batas 1 undangan pending per `(pengirim, penerima, lomba)` |
| `peer_reviews` | Rapor kolaborasi pasca-lomba dengan batas 1 ulasan per `(penilai, dinilai, lomba)` |
| `auth_refresh_tokens` & `auth_revoked_token_families` | Penyimpanan hash refresh token berotasi dan pencabutan sesi |

---

## Tech Stack

- **Framework:** NestJS 12 (ESM) + Express (`@nestjs/platform-express`)
- **Database & ORM:** PostgreSQL (Neon) + Drizzle ORM (`drizzle-orm`, `drizzle-kit`, `@nestjs/drizzle`)
- **Keamanan & Auth:** `@nestjs/authentication` (JWT + refresh token rotation), `@nestjs/authorization` (policy-based RBAC), `@nestjs/throttler`
- **Validasi & Dokumentasi:** Zod (`StandardSchemaValidationPipe`) + `@nestjs/swagger`
- **Testing & Linting:** Vitest, Supertest, Oxlint, Prettier

---

## Cara Menjalankan di Lokal

### 1. Instalasi & Konfigurasi Environment
```bash
git clone https://github.com/Gentahal/be-web-sobat-podium.git
cd be-web-sobat-podium
npm install
cp .env.example .env
```

Lengkapi file `.env`:

| Variabel | Wajib | Keterangan |
| --- | :-: | --- |
| `DATABASE_URL` | Ya | Connection string PostgreSQL / Neon |
| `JWT_SECRET` | Ya | Secret minimal 32 byte, bisa buat dengan `openssl rand -base64 32` |
| `PORT` | Tidak | Default `3001` |
| `CORS_ORIGIN` | Tidak | Origin frontend dipisah koma (mis. `http://localhost:3000`) |
| `JWT_ISSUER` / `JWT_AUDIENCE` | Tidak | Default `sobatpodium-api` / `sobatpodium-web` |
| `JWT_ACCESS_TTL` / `JWT_REFRESH_TTL` | Tidak | Default `1h` / `30d` |

### 2. Migrasi & Seed Database
```bash
npm run db:migrate   # jalankan migrasi untuk database baru
npm run db:seed      # isi data demo (menghapus isi database lalu mengisi ulang)
```
> Jika menyinkronkan database lama yang sebelumnya memakai `db:push`, jalankan `npm run db:push` lalu `npm run db:seed`.

### 3. Jalankan Server
```bash
npm run start:dev    # mode development (watch)
npm run build        # compile ke folder dist/
npm run start:prod   # jalankan hasil build produksi
```
Setelah berjalan, Swagger UI lokal bisa dibuka di `http://localhost:3001/api/swagger`.

### 4. Testing & Linting
```bash
npm run test         # unit test (Vitest)
npm run lint         # cek lint dengan Oxlint
```
Untuk *end-to-end test*, arahkan ke database khusus test karena skrip ini membuat data baru:
```bash
DATABASE_URL=postgresql://.../sobatpodium_test JWT_SECRET=... npm run test:e2e
```

---

## Akun Demo

Setelah menjalankan `npm run db:seed` (atau saat mencoba di Swagger produksi), tersedia akun uji berikut dengan password yang sama yaitu **`password123`**:

| Nama | Email | Role | Keterangan |
| --- | --- | --- | --- |
| Dimas Pratama | `dimas@student.ac.id` | `student` | Punya undangan masuk, lomba tersimpan, & rekan menunggu rapor |
| Sarah Putri Wijaya | `sarah@student.ac.id` | `organizer` | Pengurus organisasi — punya akses CRUD lomba |
| Raka Aditya | `raka@student.ac.id` | `student` | Mahasiswa (Open to Collaborate) |
| Nadia Kusuma | `nadia@student.ac.id` | `student` | Mahasiswa (Open to Collaborate) |
| Bima Santoso | `bima@student.ac.id` | `student` | Mahasiswa (Not Available) |
