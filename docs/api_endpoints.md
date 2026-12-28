# 📘 Dokumentasi Lengkap REST API — SobatPodium (Web Version)

Spesifikasi seluruh **Endpoint REST API** backend **SobatPodium (`be-web-sobat-podium`)** untuk integrasi frontend, disusun mengikuti [PRD](./prd_sobatpodium_web.md).

- **Base URL Lokal**: `http://localhost:3001/api`
- **Dokumentasi interaktif (Swagger/OpenAPI)**: `http://localhost:3001/api/swagger` (JSON: `/api/swagger-json`, aktif di semua environment termasuk production)
- **Format Data**: `application/json`
- **Autentikasi**: Header `Authorization: Bearer <accessToken>` (didapat dari Login / Sign Up)

---

## Daftar Isi

0. [Konvensi Umum (Auth, Error, Pagination, Rate Limit)](#0-konvensi-umum)
1. [Autentikasi (`US-01`)](#1-autentikasi-us-01--login--signup)
2. [Dashboard Overview (`US-02`)](#2-dashboard-overview-us-02--dashboard)
3. [Aggregator & Detail Lomba (`US-03`)](#3-aggregator--detail-lomba-us-03--lomba--lombaid)
4. [Matchmaking (`US-05`)](#4-matchmaking-us-05--matchmaking)
5. [Profil, Skill & Portofolio (`US-04`, `FR-4`)](#5-profil-skill--portofolio-us-04--profilid)
6. [Undangan Formal & Inbox (`US-06`)](#6-undangan-formal--inbox-us-06--inbox)
7. [Rapor Kolaborasi / Peer Review (`US-07`)](#7-rapor-kolaborasi--peer-review-us-07)
8. [Akun Demo (Seeder)](#8-akun-demo-hasil-seeding-database)
9. [Perubahan dari Versi Sebelumnya](#9-perubahan-dari-versi-sebelumnya-breaking-changes)

---

## 0. Konvensi Umum

### 0.1. Akses Endpoint

| Label | Arti |
| --- | --- |
| 🌐 **Publik** | Bisa diakses tanpa token. Bila token dikirim, respons dipersonalisasi (mis. `isSaved`). |
| 🔒 **Login** | Wajib `Authorization: Bearer <accessToken>`. Tanpa token / token tidak valid → `401`. |
| 🏛️ **Organizer** | Wajib login dengan akun `role: "organizer"` (Pengurus Organisasi/BEM). Selain itu → `403`. |

Identitas user **selalu diambil dari token**, tidak pernah dari body/URL. Endpoint "milik saya" memakai `/me` atau tanpa `userId`.

### 0.2. Siklus Token

| Token | Umur default | Kegunaan |
| --- | --- | --- |
| `accessToken` (JWT HS256) | `1h` | Dikirim di header `Authorization` setiap request |
| `refreshToken` (opaque) | `30d` (maks. family `90d`) | Ditukar ke `POST /api/auth/refresh` saat access token kedaluwarsa (`401`). **Sekali pakai** — selalu simpan refresh token terbaru. |

Alur frontend yang disarankan: simpan kedua token → bila request mendapat `401`, panggil `/auth/refresh` sekali → ulangi request → bila refresh juga `401`, arahkan ke `/login`.

### 0.3. Format Error

**Validasi (FR-1, Inline Error Message)** — `400 Bad Request`:
```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Validasi gagal",
  "errors": [
    { "field": "email", "message": "Format email tidak valid" },
    { "field": "password", "message": "Password wajib diisi" }
  ]
}
```
`field` memakai path bertitik untuk objek bersarang, contoh `portfolioLinks.github`.

**Error lainnya**:
```json
{ "statusCode": 409, "error": "Conflict", "message": "Email sudah terdaftar" }
```

| Status | Kapan |
| --- | --- |
| `400` | Validasi gagal / aturan bisnis (mis. lomba sudah lewat deadline) |
| `401` | Token tidak ada, tidak valid, atau kedaluwarsa; email/password salah |
| `403` | Bukan hak Anda (mis. merespon undangan orang lain, mahasiswa membuat lomba) |
| `404` | Data tidak ditemukan |
| `409` | Konflik status (undangan ganda, sudah direspon, tim penuh, review ganda, toggle terkunci, hapus lomba yang sudah punya tim) |
| `429` | Terlalu banyak request (rate limit) |

### 0.4. Pagination

Endpoint daftar (`GET /lomba`, `GET /matchmaking`) menerima `page` (default `1`) dan `limit` (default `20`, maks `100`) dan mengembalikan:
```json
{
  "data": [ ... ],
  "meta": { "page": 1, "limit": 20, "total": 4, "totalPages": 1 }
}
```

### 0.5. Rate Limit
- Global: **100 request / menit / IP**.
- `POST /auth/login`, `/auth/signup`, `/auth/refresh`: **10 request / menit / IP** → `429` bila terlampaui.

---

## 1. Autentikasi (`US-01` — `/login` & `/signup`)

Sumber Kode: [`src/auth/auth.controller.ts`](../src/auth/auth.controller.ts)

### 1.1. Sign Up — 🌐 Publik
`POST /api/auth/signup`

| Field | Wajib | Aturan |
| --- | --- | --- |
| `name` | ✅ | min 2 karakter |
| `email` | ✅ | format email, unik (case-insensitive) |
| `password` | ✅ | 8–128 karakter |
| `faculty` | ✅ | min 2 karakter |
| `major`, `nim`, `roleTitle` | – | string |
| `skills` | – | array string (maks 20, duplikat dihapus) |

```json
{
  "name": "Budi Raharjo",
  "email": "budi@student.ac.id",
  "password": "password123",
  "faculty": "Fakultas Informatika (FIF)",
  "major": "S1 Informatika",
  "nim": "130122999",
  "roleTitle": "Hacker / Frontend Developer",
  "skills": ["React", "Tailwind CSS", "TypeScript"]
}
```

**Response `201 Created`** (bentuk sama dengan Login):
```json
{
  "message": "Registrasi berhasil",
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "refreshToken": "DZx_KN3x...(string acak 43 karakter)",
  "tokenType": "Bearer",
  "expiresIn": 3600,
  "user": {
    "id": 6,
    "name": "Budi Raharjo",
    "email": "budi@student.ac.id",
    "role": "student",
    "nim": "130122999",
    "faculty": "Fakultas Informatika (FIF)",
    "major": "S1 Informatika",
    "roleTitle": "Hacker / Frontend Developer",
    "bio": null,
    "avatarUrl": "https://api.dicebear.com/9.x/avataaars/svg?seed=Budi%20Raharjo",
    "skills": ["React", "Tailwind CSS", "TypeScript"],
    "portfolioLinks": {},
    "openToCollaborate": true,
    "reputationScore": 0,
    "createdAt": "2026-12-03T07:40:00.000Z",
    "updatedAt": "2026-12-03T07:40:00.000Z"
  }
}
```
`token` adalah alias `accessToken` (kompatibilitas). Error: `409` email sudah terdaftar.

### 1.2. Login — 🌐 Publik
`POST /api/auth/login` — Body: `{ "email": "dimas@student.ac.id", "password": "password123" }`

**Response `200 OK`**: sama seperti 1.1 dengan `"message": "Login berhasil"`. Error: `401` `"Email atau password salah"`.

### 1.3. Perpanjang Sesi (Refresh) — 🌐 Publik
`POST /api/auth/refresh` — Body: `{ "refreshToken": "<refreshToken terakhir>" }`

**Response `200 OK`**:
```json
{
  "token": "eyJ...",
  "accessToken": "eyJ...",
  "refreshToken": "<refresh token BARU>",
  "tokenType": "Bearer",
  "expiresIn": 3600
}
```
Refresh token lama langsung tidak berlaku. Bila token lama dipakai ulang (indikasi dicuri), seluruh sesi turunannya dicabut → `401`.

### 1.4. Profil Sesi Aktif — 🔒 Login
`GET /api/auth/me` → objek `user` (seperti 1.1).

### 1.5. Logout — 🌐 Publik
`POST /api/auth/logout` — Body: `{ "refreshToken": "..." }` → `200 { "message": "Logout berhasil" }`.
Frontend juga wajib menghapus kedua token dari penyimpanan lokal.

### 1.6. Logout dari Semua Perangkat — 🔒 Login
`POST /api/auth/logout-all` → `200 { "message": "Berhasil logout dari semua perangkat" }`.

---

## 2. Dashboard Overview (`US-02` — `/dashboard`)

Sumber Kode: [`src/dashboard/dashboard.controller.ts`](../src/dashboard/dashboard.controller.ts)

### 2.1. Ringkasan Dashboard — 🔒 Login
`GET /api/dashboard`

**Response `200 OK`:**
```json
{
  "user": {
    "id": 1,
    "name": "Dimas Pratama",
    "email": "dimas@student.ac.id",
    "role": "student",
    "faculty": "Fakultas Industri Kreatif (FIK)",
    "roleTitle": "Hipster / UI/UX Designer",
    "avatarUrl": "https://api.dicebear.com/9.x/avataaars/svg?seed=Dimas",
    "openToCollaborate": true,
    "availabilityLocked": false,
    "reputationScore": 5,
    "completedCompetitionsCount": 2
  },
  "metrics": {
    "savedCompetitionsCount": 2,
    "pendingInvitationsCount": 2,
    "reputationScore": 5,
    "reviewsCount": 3,
    "completedCompetitionsCount": 2,
    "activeTeamsCount": 1,
    "pendingReviewsCount": 1
  },
  "emptyState": {
    "isEmpty": false,
    "message": null,
    "ctaText": "Eksplor Lomba Sekarang",
    "ctaPath": "/lomba"
  },
  "savedCompetitions": [ "...item lomba (lihat 3.1) + savedId, savedAt" ],
  "recentInvitations": [ "...maks 5 undangan masuk berstatus pending (lihat 6.2)" ],
  "pendingReviews": [ "...maks 5 rekan setim yang belum dinilai (lihat 7.2)" ],
  "urgentCompetitions": [ "...maks 3 lomba aktif dengan deadline < 3 hari" ]
}
```

- **FR-2 Empty State**: `emptyState.isEmpty = true` bila user belum punya lomba tersimpan, undangan, maupun tim → tampilkan ilustrasi + tombol `ctaText` ke `ctaPath`.
- `completedCompetitionsCount` dihitung otomatis dari tim yang lombanya sudah lewat deadline.
- `pendingReviewsCount` mendukung target PRD "80% tim mengisi Rapor Kolaborasi" (tampilkan sebagai pengingat).

---

## 3. Aggregator & Detail Lomba (`US-03` — `/lomba` & `/lomba/:id`)

Sumber Kode: [`src/competitions/competitions.controller.ts`](../src/competitions/competitions.controller.ts). Semua path juga tersedia dengan prefix alias `/api/competitions`.

### 3.1. Aggregator Feed — 🌐 Publik
`GET /api/lomba`

Lomba aktif **100% diurutkan dari deadline terdekat**. Lomba yang sudah lewat deadline **disembunyikan** secara default.

| Query | Contoh | Keterangan |
| --- | --- | --- |
| `category` | `UI/UX`, `Semua` | Quick Filter Chips |
| `level` | `Nasional`, `Internasional` | |
| `search` | `figma` | judul / penyelenggara / kategori / deskripsi / skill |
| `urgentOnly` | `true` | hanya deadline < 3 hari |
| `includeExpired` | `true` | sertakan lomba kedaluwarsa (diletakkan paling akhir) |
| `page`, `limit` | `1`, `20` | pagination |

**Response `200 OK`:**
```json
{
  "data": [
    {
      "id": 2,
      "title": "GarudaHacks 6.0 International Hackathon",
      "organizer": "Garuda HQ Foundation",
      "category": "Software Development",
      "level": "Internasional",
      "description": "Hackathon 36 jam terbesar di Indonesia ...",
      "requirements": ["Mahasiswa aktif dari seluruh fakultas/jurusan"],
      "requiredSkills": ["React", "NestJS", "TypeScript", "UI/UX Design", "Pitching"],
      "prizePool": "Rp 75.000.000 + Cloud Credits",
      "registrationUrl": "https://garudahacks.com",
      "posterUrl": "https://images.unsplash.com/photo-1504384308090-c894fdcc538d?w=800",
      "deadline": "2026-12-05T07:30:00.000Z",
      "teamSizeMin": 2,
      "teamSizeMax": 4,
      "createdById": 2,
      "createdAt": "2026-12-03T07:30:00.000Z",
      "updatedAt": "2026-12-03T07:30:00.000Z",
      "daysRemaining": 2,
      "hoursRemaining": 36,
      "isUrgent": true,
      "isExpired": false,
      "urgencyColor": "red",
      "isSaved": false
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 4, "totalPages": 1 }
}
```

**FR-3 Countdown**: `urgencyColor` bernilai `"red"` (deadline < 3 hari), `"goldenrod"` (normal), atau `"gray"` (kedaluwarsa). Hitung mundur di frontend sebaiknya memakai `deadline` agar akurat per detik.

### 3.2. Kategori untuk Quick Filter Chips — 🌐 Publik
`GET /api/lomba/categories` (hanya menghitung lomba aktif)
```json
{
  "total": 4,
  "categories": [
    { "name": "Semua", "count": 4 },
    { "name": "Business Case", "count": 1 },
    { "name": "Data Science", "count": 1 },
    { "name": "Software Development", "count": 1 },
    { "name": "UI/UX", "count": 1 }
  ]
}
```

### 3.3. Detail Lomba — 🌐 Publik
`GET /api/lomba/:id` → satu objek lomba (bentuk sama dengan item 3.1). `404` bila tidak ada.

### 3.4. Rekomendasi Rekan Tim (CTA "Cari Rekan") — 🔒 Login
`GET /api/lomba/:id/recommendations?limit=10&openOnly=true`

Mencocokkan `requiredSkills` lomba dengan skill mahasiswa (tidak termasuk diri sendiri), diurutkan: Open to Collaborate → `matchScore` (0–100) → reputasi.
```json
{
  "competition": {
    "id": 1,
    "title": "GEMASTIK XVII - Divisi Desain Pengalaman Pengguna (UX Design)",
    "category": "UI/UX",
    "requiredSkills": ["UI/UX Design", "Figma", "User Research", "Pitching"]
  },
  "recommendations": [
    {
      "id": 3,
      "name": "Raka Aditya",
      "faculty": "Fakultas Informatika (FIF)",
      "major": "Informatika",
      "roleTitle": "Hacker / Fullstack Engineer",
      "bio": "...",
      "avatarUrl": "https://api.dicebear.com/9.x/avataaars/svg?seed=Raka",
      "skills": ["TypeScript", "NestJS", "React", "PostgreSQL", "Docker"],
      "portfolioLinks": { "github": "https://github.com/rakaaditya" },
      "openToCollaborate": true,
      "reputationScore": 5,
      "matchedSkills": [],
      "matchScore": 40
    }
  ]
}
```

### 3.5. Lomba Tersimpan (Bookmark) — 🔒 Login
| Aksi | Endpoint | Response |
| --- | --- | --- |
| Daftar tersimpan | `GET /api/lomba/saved` | array lomba (+ `savedId`, `savedAt`), aktif di atas |
| Simpan | `POST /api/lomba/:id/save` | `{ "message": "Lomba berhasil disimpan", "competitionId": 1, "isSaved": true }` |
| Hapus | `DELETE /api/lomba/:id/save` | `{ "message": "Lomba dihapus dari daftar tersimpan", "competitionId": 1, "isSaved": false }` |

Simpan bersifat idempoten (menyimpan dua kali tidak error).

### 3.6. Kelola Lomba — 🏛️ Organizer
| Aksi | Endpoint |
| --- | --- |
| Tambah | `POST /api/lomba` → `201` |
| Ubah | `PATCH /api/lomba/:id` (semua field opsional) |
| Hapus | `DELETE /api/lomba/:id` |

Body tambah lomba:
```json
{
  "title": "Lomba Desain Poster BEM",
  "organizer": "BEM Telkom",
  "category": "UI/UX",
  "level": "Nasional",
  "description": "Lomba poster digital antar fakultas",
  "requirements": ["Mahasiswa aktif"],
  "requiredSkills": ["Figma"],
  "prizePool": "Rp 5.000.000",
  "registrationUrl": "https://bem.example.ac.id/poster",
  "posterUrl": "https://images.example.com/poster.png",
  "deadline": "2027-01-10T00:00:00Z",
  "teamSizeMin": 1,
  "teamSizeMax": 2
}
```
Aturan:
- `deadline` ISO-8601 dan harus di masa depan, baik saat membuat maupun mengubah (`400`). Deadline lomba yang sudah selesai tidak bisa diubah (`409`).
- `teamSizeMin ≤ teamSizeMax`.
- URL harus valid dan diawali `http://` atau `https://`.
- Lomba tidak bisa dihapus bila sudah selesai atau sudah memiliki tim yang terbentuk (`409`), karena menjadi riwayat kolaborasi dan Rapor Kolaborasi mahasiswa.
- Organizer hanya bisa mengubah/menghapus lomba yang ia publikasikan sendiri (`403` selain itu).

---

## 4. Matchmaking (`US-05` — `/matchmaking`)

Sumber Kode: [`src/matchmaking/matchmaking.controller.ts`](../src/matchmaking/matchmaking.controller.ts). Alias: `/api/users`.

### 4.1. Cari Rekan Tim — 🔒 Login
`GET /api/matchmaking`

| Query | Contoh |
| --- | --- |
| `skill` | `Figma` |
| `faculty` | `FIF` (cocok sebagian) |
| `role` | `Hipster`, `Hacker`, `Hustler` |
| `search` | nama / jurusan / bio / skill |
| `openOnly` | `true` |
| `page`, `limit` | pagination |

Mengutamakan Open to Collaborate dan reputasi tertinggi. User yang sedang login tidak ikut ditampilkan. **Email & NIM tidak disertakan** (privasi).
```json
{
  "data": [
    {
      "id": 4,
      "name": "Nadia Kusuma",
      "faculty": "Fakultas Informatika (FIF)",
      "major": "Sains Data",
      "roleTitle": "Hacker / AI & Data Scientist",
      "bio": "Fokus di Machine Learning, NLP, dan Computer Vision...",
      "avatarUrl": "https://api.dicebear.com/9.x/avataaars/svg?seed=Nadia",
      "skills": ["Python", "Machine Learning", "Data Science", "PyTorch"],
      "portfolioLinks": { "github": "https://github.com/nadiakusuma", "linkedin": "https://linkedin.com/in/nadiakusuma" },
      "openToCollaborate": true,
      "reputationScore": 4
    }
  ],
  "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

### 4.2. Opsi Dropdown Filter — 🔒 Login
`GET /api/matchmaking/filters`
```json
{
  "faculties": ["Fakultas Ekonomi & Bisnis (FEB)", "Fakultas Industri Kreatif (FIK)", "..."],
  "skills": ["Agile Scrum", "Business Case", "Data Science", "..."],
  "roleGroups": ["Hustler", "Hacker", "Hipster"],
  "roles": ["Hacker / AI & Data Scientist", "Hipster / UI/UX Designer", "..."]
}
```

---

## 5. Profil, Skill & Portofolio (`US-04` — `/profil/:id`)

Sumber Kode: [`src/users/users.controller.ts`](../src/users/users.controller.ts). Alias: `/api/users/...`.

### 5.1. Profil Publik — 🌐 Publik
`GET /api/profil/:id`

```json
{
  "id": 1,
  "name": "Dimas Pratama",
  "faculty": "Fakultas Industri Kreatif (FIK)",
  "major": "Desain Komunikasi Visual",
  "roleTitle": "Hipster / UI/UX Designer",
  "bio": "Mahasiswa DKV yang fokus pada Product Design...",
  "avatarUrl": "https://api.dicebear.com/9.x/avataaars/svg?seed=Dimas",
  "skills": ["UI/UX Design", "Figma", "Design System", "Prototyping"],
  "portfolioLinks": {
    "behance": "https://behance.net/dimaspratama",
    "linkedin": "https://linkedin.com/in/dimaspratama",
    "github": "https://github.com/dimasui"
  },
  "openToCollaborate": true,
  "reputationScore": 5,
  "isSelf": false,
  "completedCompetitionsCount": 2,
  "availabilityLocked": false,
  "reviewsCount": 3,
  "activeCollaborations": [
    {
      "competitionId": 1,
      "competitionTitle": "GEMASTIK XVII - Divisi Desain Pengalaman Pengguna (UX Design)",
      "competitionCategory": "UI/UX",
      "deadline": "2026-12-05T07:30:00.000Z",
      "status": "active",
      "leaderId": 1,
      "myRole": "Ketua Tim",
      "teammates": [
        { "id": 2, "name": "Sarah Putri Wijaya", "faculty": "Fakultas Ekonomi & Bisnis (FEB)", "avatarUrl": "...", "role": "Hustler / UX Researcher & Pitching" }
      ]
    }
  ],
  "pastCollaborations": [ "...bentuk sama, status: completed" ],
  "peerReviews": [
    {
      "id": 1,
      "rating": 5,
      "comment": "Dimas sangat komunikatif...",
      "roleInTeam": "UI/UX Designer",
      "createdAt": "2026-12-03T07:30:00.000Z",
      "reviewerId": 3,
      "reviewerName": "Raka Aditya",
      "reviewerFaculty": "Fakultas Informatika (FIF)",
      "reviewerAvatarUrl": "...",
      "competitionId": 5,
      "competitionTitle": "Hackathon Jabar Digital 2026"
    }
  ]
}
```
Bila yang melihat adalah pemilik profil (`isSelf: true`), respons juga memuat `email`, `nim`, `role`, `createdAt`, `updatedAt`.

### 5.2. Profil Saya — 🔒 Login
`GET /api/profil/me` → seperti 5.1 dengan `isSelf: true`.

### 5.3. Ubah Profil — 🔒 Login
`PATCH /api/profil/me` — semua field opsional: `name`, `faculty`, `major`, `nim`, `roleTitle`, `bio` (maks 500), `avatarUrl` (URL http/https), `skills`, `portfolioLinks`. Response: profil terbaru (seperti 1.4).

### 5.4. Ubah Skill Tags — 🔒 Login
`PUT /api/profil/me/skills` — `{ "skills": ["UI/UX Design", "Figma", "Framer"] }` (1–20 item, duplikat dihapus).

### 5.5. Ubah Tautan Portofolio — 🔒 Login
`PUT /api/profil/me/portfolio`
```json
{
  "portfolioLinks": {
    "github": "https://github.com/dimasui",
    "behance": "https://behance.net/dimaspratama",
    "linkedin": "https://linkedin.com/in/dimaspratama",
    "website": "https://dimasdesign.id"
  }
}
```
**NFR Visual Validation**: `github` wajib domain `github.com`, `behance` → `behance.net`, `linkedin` → `linkedin.com`, agar frontend aman menampilkan logo resmi. Objek ini **menggantikan** seluruh tautan lama.

### 5.6. Toggle "Open to Collaborate" (`FR-4`) — 🔒 Login
`PATCH /api/profil/me/availability` — `{ "openToCollaborate": true }`

**Aturan FR-4**: setelah user menerima undangan, `openToCollaborate` otomatis `false` dan `availabilityLocked: true` selama lomba tim tersebut masih aktif. Mengaktifkan kembali saat terkunci → `409`. Frontend sebaiknya men-*disable* toggle bila `availabilityLocked` bernilai `true`.

---

## 6. Undangan Formal & Inbox (`US-06` — `/inbox`)

Sumber Kode: [`src/invitations/invitations.controller.ts`](../src/invitations/invitations.controller.ts). Semua endpoint 🔒 Login. Alias prefix: `/api/inbox`.

**Model tim**: satu tim = (lomba, ketua). Pengirim undangan adalah ketua; penerima yang menerima undangan menjadi anggota tim tersebut.

### 6.1. Opsi Modal "Undang"
`GET /api/invitations/form-options`
```json
{
  "competitions": [
    { "id": 2, "title": "GarudaHacks 6.0 International Hackathon", "category": "Software Development", "deadline": "...", "requiredSkills": ["React"], "teamSizeMin": 2, "teamSizeMax": 4 }
  ],
  "suggestedRoles": ["Hipster / UI/UX Designer", "Hacker / Frontend Developer", "..."],
  "messageTemplates": [
    {
      "id": "template-standard",
      "label": "Template Formal Standar",
      "template": "Halo {receiverName}! Saya melihat portofolio dan keahlian kamu di SobatPodium sangat sesuai ... sebagai {role}?"
    }
  ]
}
```
Hanya lomba yang belum lewat deadline. Placeholder `{receiverName}`, `{competitionTitle}`, `{role}` diisi oleh frontend.

### 6.2. Inbox Saya
`GET /api/inbox?status=pending` (`status` opsional: `pending` | `accepted` | `rejected`)
```json
{
  "summary": { "pendingIncomingCount": 2, "pendingOutgoingCount": 0, "acceptedCount": 3 },
  "incoming": [
    {
      "id": 1,
      "role": "Hipster / Lead UI/UX Designer",
      "message": "Halo Dimas! ...",
      "status": "pending",
      "createdAt": "2026-12-03T07:30:00.000Z",
      "respondedAt": null,
      "sender": { "id": 3, "name": "Raka Aditya", "faculty": "Fakultas Informatika (FIF)", "roleTitle": "Hacker / Fullstack Engineer", "avatarUrl": "...", "reputationScore": 5 },
      "competition": { "id": 2, "title": "GarudaHacks 6.0 International Hackathon", "category": "Software Development", "deadline": "...", "isExpired": false }
    }
  ],
  "outgoing": [ "...bentuk sama, dengan field receiver menggantikan sender" ]
}
```

### 6.3. Kirim Undangan
`POST /api/invitations` → `201`
```json
{
  "receiverId": 1,
  "competitionId": 2,
  "role": "Hipster / Lead UI/UX Designer",
  "message": "Halo Dimas! Kami membutuhkan UI/UX Designer untuk GarudaHacks 6.0. Tertarik bergabung?"
}
```
Pengirim = user yang login. Aturan:

| Kondisi | Status |
| --- | --- |
| Mengundang diri sendiri | `400` |
| Lomba sudah lewat deadline | `400` |
| Penerima tidak Open to Collaborate | `400` |
| Penerima / lomba tidak ditemukan | `404` |
| Undangan pending yang sama sudah ada | `409` |
| Penerima sudah tergabung di tim lain untuk lomba ini | `409` |
| Pengirim adalah anggota (bukan ketua) tim lain di lomba ini | `409` |
| Tim pengirim sudah penuh (`teamSizeMax`) | `409` |

### 6.4. Terima / Tolak Undangan (`FR-4`)
`PATCH /api/invitations/:id/respond` — `{ "status": "accepted" }` atau `{ "status": "rejected" }`

Hanya **penerima** (`403` selain itu) dan hanya saat `pending` (`409` bila sudah direspon).
```json
{
  "message": "Undangan diterima. Status Open to Collaborate otomatis dinonaktifkan.",
  "invitation": { "id": 1, "senderId": 3, "receiverId": 1, "competitionId": 2, "role": "...", "status": "accepted", "respondedAt": "..." },
  "receiverOpenToCollaborateDisabled": true,
  "autoRejectedInvitationsCount": 0,
  "cancelledOutgoingInvitationsCount": 0
}
```
Saat diterima:
- `openToCollaborate` penerima menjadi `false`.
- Undangan pending lain yang **diterima** user untuk **lomba yang sama** otomatis ditolak (`autoRejectedInvitationsCount`).
- Undangan pending yang **dikirim** user untuk lomba yang sama otomatis dibatalkan/dihapus (`cancelledOutgoingInvitationsCount`), karena ia kini anggota tim lain. Satu orang hanya bisa berada di satu tim per lomba.

Menerima akan gagal bila lomba sudah lewat deadline (`400`), tim sudah penuh (`409`), atau pengirim sudah bergabung dengan tim lain untuk lomba itu (`409`).

### 6.5. Batalkan Undangan
`DELETE /api/invitations/:id` — hanya **pengirim** (`403`) dan hanya saat `pending` (`409`).

---

## 7. Rapor Kolaborasi / Peer Review (`US-07`)

Sumber Kode: [`src/reviews/reviews.controller.ts`](../src/reviews/reviews.controller.ts). Alias prefix: `/api/rapor-kolaborasi`.

### 7.1. Rapor Kolaborasi Seorang Mahasiswa — 🌐 Publik
`GET /api/reviews/user/:userId`
```json
{
  "summary": {
    "totalReviews": 3,
    "averageRating": 5,
    "ratingBreakdown": { "1": 0, "2": 0, "3": 0, "4": 0, "5": 3 }
  },
  "reviews": [
    {
      "id": 1,
      "rating": 5,
      "comment": "Dimas sangat komunikatif...",
      "roleInTeam": "UI/UX Designer",
      "createdAt": "2026-12-03T07:30:00.000Z",
      "reviewer": { "id": 3, "name": "Raka Aditya", "faculty": "Fakultas Informatika (FIF)", "avatarUrl": "..." },
      "competition": { "id": 5, "title": "Hackathon Jabar Digital 2026" }
    }
  ]
}
```

### 7.2. Rekan Setim yang Bisa Dinilai — 🔒 Login
`GET /api/reviews/teammates`
```json
[
  {
    "teammate": { "id": 5, "name": "Bima Santoso", "faculty": "Fakultas Rekayasa Industri (FRI)", "roleTitle": "Hustler / Product Manager", "avatarUrl": "..." },
    "roleInTeam": "Hustler / Product Manager",
    "competition": { "id": 6, "title": "Business IT Case Competition (BITCOMP)", "category": "Business Case", "deadline": "...", "isCompleted": true },
    "alreadyReviewed": false,
    "reviewId": null,
    "canReview": true
  }
]
```
Tampilkan Form Peer Review hanya untuk item dengan `canReview: true`.

### 7.3. Kirim Rapor Kolaborasi — 🔒 Login
`POST /api/reviews` → `201`
```json
{
  "revieweeId": 5,
  "competitionId": 6,
  "roleInTeam": "Product Manager",
  "rating": 5,
  "comment": "PM yang solid, PRD rapi dan tepat waktu."
}
```
```json
{
  "message": "Rapor Kolaborasi berhasil disimpan",
  "review": { "id": 9, "reviewerId": 1, "revieweeId": 5, "competitionId": 6, "roleInTeam": "Product Manager", "rating": 5, "comment": "...", "createdAt": "..." },
  "newReputationScore": 4.5
}
```
Aturan anti free-rider & anti manipulasi:

| Kondisi | Status |
| --- | --- |
| Menilai diri sendiri | `400` |
| Lomba belum selesai (deadline belum lewat) | `400` |
| Bukan rekan satu tim pada lomba tersebut | `403` |
| Sudah pernah menilai rekan ini di lomba ini | `409` |

`reputationScore` penerima dihitung ulang (rata-rata seluruh rating) secara otomatis.

---

## 8. Akun Demo (Hasil Seeding Database)

Setelah `npm run db:seed`, akun berikut tersedia (password semua: `password123`):

| Nama | Role | Persona | Kondisi demo |
| :--- | :--- | :--- | :--- |
| **Dimas Pratama** | `student` | Hipster / UI/UX Designer (FIK) | 2 undangan pending, ketua tim GEMASTIK, 1 rekan belum dinilai |
| **Sarah Putri Wijaya** | `organizer` | Hustler / Pengurus BEM (FEB) | Bisa kelola lomba; anggota tim GEMASTIK (toggle terkunci) |
| **Raka Aditya** | `student` | Hacker / Fullstack Engineer (FIF) | Ketua tim Hackathon Jabar (selesai) |
| **Nadia Kusuma** | `student` | Hacker / AI & Data Scientist (FIF) | |
| **Bima Santoso** | `student` | Hustler / Product Manager (FRI) | Open to Collaborate nonaktif |

Email: `<nama-depan>@student.ac.id` (contoh `dimas@student.ac.id`). Seeder memuat 4 lomba aktif (2 mendesak) dan 2 lomba yang sudah selesai sebagai riwayat kolaborasi.

---

## 9. Perubahan dari Versi Sebelumnya (Breaking Changes)

| Sebelumnya | Sekarang |
| --- | --- |
| Token `sp_...` tanpa tanda tangan, tanpa kedaluwarsa | JWT bertanda tangan (`accessToken`) + `refreshToken` |
| `POST /auth/logout` tanpa body | Body `{ "refreshToken" }` |
| `GET /dashboard/:userId`, `?userId=` | `GET /dashboard` (dari token) |
| `GET /inbox/:userId`, `?userId=` | `GET /inbox` (dari token) |
| `GET /lomba/saved/:userId` | `GET /lomba/saved` |
| `POST /lomba/:id/save` body `{ userId }` | Tanpa body |
| `DELETE /lomba/:id/save/:userId` | `DELETE /lomba/:id/save` |
| `GET /lomba/:id/recommendations?excludeUserId=` | Otomatis mengecualikan user login |
| `PATCH/PUT /profil/:id...` | `PATCH/PUT /profil/me...` |
| `GET /reviews/teammates/:userId` | `GET /reviews/teammates` |
| Body `senderId` (undangan), `reviewerId` (review) | Dihapus — diambil dari token |
| `competitionId` review opsional | Wajib |
| `GET /lomba` & `/matchmaking` mengembalikan array | `{ data, meta }` (pagination) |
| Feed menampilkan lomba kedaluwarsa | Disembunyikan (kecuali `includeExpired=true`) |
| Matchmaking menampilkan `email`, `nim` | Tidak lagi (privasi) |
| `completedCompetitionsCount` diisi manual | Dihitung otomatis dari riwayat tim |
| Semua user bisa CRUD lomba | Hanya `role: organizer` |
| Error validasi `message: string[]` | `errors: [{ field, message }]` |
