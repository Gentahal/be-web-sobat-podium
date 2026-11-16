# 📘 Dokumentasi Lengkap REST API — SobatPodium (Web Version)

Dokumen ini berisi spesifikasi teknis seluruh **Endpoint REST API** pada backend **SobatPodium (`be-web-sobat-podium`)**, lengkap dengan parameter, contoh *Request Body*, dan contoh *Response JSON* untuk memudahkan integrasi dengan aplikasi Frontend.

- **Base URL Lokal**: `http://localhost:3000/api`
- **Format Data**: `application/json`
- **Autentikasi**: Menggunakan Header `Authorization: Bearer <token>` (didapatkan saat Login / Sign Up)
- **Referensi PRD**: [prd_sobatpodium_web.md](./prd_sobatpodium_web.md)

---

## Daftar Isi

1. [Modul Autentikasi (`US-01` — `/login` & `/signup`)](#1-modul-autentikasi-us-01--login--signup)
2. [Modul Dashboard Overview (`US-02` — `/dashboard`)](#2-modul-dashboard-overview-us-02--dashboard)
3. [Modul Aggregator & Detail Lomba (`US-03` — `/lomba` & `/lomba/:id`)](#3-modul-aggregator--detail-lomba-us-03--lomba--lombaid)
4. [Modul Matchmaking Mahasiswa (`US-05` — `/matchmaking`)](#4-modul-matchmaking-mahasiswa-us-05--matchmaking)
5. [Modul Profil Publik, Skill & Portofolio (`US-04` — `/profil/:id`)](#5-modul-profil-publik-skill--portofolio-us-04--profilid)
6. [Modul Undangan Formal & Inbox (`US-06` — `/inbox`)](#6-modul-undangan-formal--inbox-us-06--inbox)
7. [Modul Rapor Kolaborasi / Peer Review (`US-07`)](#7-modul-rapor-kolaborasi--peer-review-us-07)
8. [Akun Demo (Hasil Seeding Database)](#8-akun-demo-hasil-seeding-database)

---

## 1. Modul Autentikasi (`US-01` — `/login` & `/signup`)

Sumber Kode: [`src/auth/auth.controller.ts`](../src/auth/auth.controller.ts)

### 1.1. Registrasi Pengguna Baru (Sign Up)
- **Method & URL**: `POST /api/auth/signup`
- **Deskripsi**: Mendaftarkan akun mahasiswa baru beserta fakultas dan daftar keahlian awal.

**Request Body:**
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

**Response Sukses (`201 Created`):**
```json
{
  "message": "Registrasi berhasil",
  "token": "sp_eyJzdWIiOjYsImVtYWlsIjoiYnVkaUBzdHVkZW50LmFjLmlkIiwiaWF0IjoxNzYzMjc4ODAwMDAwfQ",
  "user": {
    "id": 6,
    "name": "Budi Raharjo",
    "email": "budi@student.ac.id",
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
    "completedCompetitionsCount": 0,
    "createdAt": "2026-11-16T07:40:00.000Z",
    "updatedAt": "2026-11-16T07:40:00.000Z"
  }
}
```

---

### 1.2. Login Pengguna
- **Method & URL**: `POST /api/auth/login`
- **Deskripsi**: Masuk menggunakan email dan password.

**Request Body:**
```json
{
  "email": "dimas@student.ac.id",
  "password": "password123"
}
```

**Response Sukses (`200 OK`):**
```json
{
  "message": "Login berhasil",
  "token": "sp_eyJzdWIiOjEsImVtYWlsIjoiZGltYXNAc3R1ZGVudC5hYy5pZCIsImlhdCI6MTc2MzI3ODgwMDAwMH0",
  "user": {
    "id": 1,
    "name": "Dimas Pratama",
    "email": "dimas@student.ac.id",
    "nim": "160122001",
    "faculty": "Fakultas Industri Kreatif (FIK)",
    "major": "Desain Komunikasi Visual",
    "roleTitle": "Hipster / UI/UX Designer",
    "bio": "Mahasiswa DKV yang fokus pada Product Design, Design System, dan Prototyping interaktif. Sedang mencari tim Hackathon & GEMASTIK!",
    "avatarUrl": "https://api.dicebear.com/9.x/avataaars/svg?seed=Dimas",
    "skills": ["UI/UX Design", "Figma", "Design System", "Prototyping"],
    "portfolioLinks": {
      "behance": "https://behance.net/dimaspratama",
      "linkedin": "https://linkedin.com/in/dimaspratama",
      "github": "https://github.com/dimasui"
    },
    "openToCollaborate": true,
    "reputationScore": 4.85,
    "completedCompetitionsCount": 4
  }
}
```

---

### 1.3. Cek Sesi Pengguna Aktif (Get Current User)
- **Method & URL**: `GET /api/auth/me`
- **Header**: `Authorization: Bearer <token>`
- **Response (`200 OK`)**: Objek profil `user` yang sedang login.

---

### 1.4. Logout Pengguna
- **Method & URL**: `POST /api/auth/logout`
- **Response (`200 OK`)**:
```json
{
  "message": "Logout berhasil"
}
```

---

## 2. Modul Dashboard Overview (`US-02` — `/dashboard`)

Sumber Kode: [`src/dashboard/dashboard.controller.ts`](../src/dashboard/dashboard.controller.ts)

### 2.1. Ambil Ringkasan Dashboard Pengguna
- **Method & URL**:
  - `GET /api/dashboard/:userId` *(contoh: `/api/dashboard/1`)*
  - `GET /api/dashboard?userId=1`
- **Deskripsi**: Menampilkan metrik lomba tersimpan, notifikasi undangan tim berstatus `pending`, skor reputasi profil, daftar lomba paling mendesak (*urgent*), serta informasi *Empty State* (`FR-2`) jika pengguna baru belum memiliki aktivitas lomba.

**Response Sukses (`200 OK`):**
```json
{
  "user": {
    "id": 1,
    "name": "Dimas Pratama",
    "email": "dimas@student.ac.id",
    "faculty": "Fakultas Industri Kreatif (FIK)",
    "roleTitle": "Hipster / UI/UX Designer",
    "avatarUrl": "https://api.dicebear.com/9.x/avataaars/svg?seed=Dimas",
    "openToCollaborate": true,
    "reputationScore": 4.85,
    "completedCompetitionsCount": 4
  },
  "metrics": {
    "savedCompetitionsCount": 2,
    "pendingInvitationsCount": 2,
    "reputationScore": 4.85,
    "completedCompetitionsCount": 4
  },
  "emptyState": {
    "isEmpty": false,
    "message": null,
    "ctaText": "Eksplor Lomba Sekarang",
    "ctaPath": "/lomba"
  },
  "savedCompetitions": [
    {
      "savedId": 2,
      "id": 2,
      "title": "GarudaHacks 6.0 International Hackathon",
      "category": "Software Development",
      "deadline": "2026-11-18T02:00:00.000Z",
      "daysRemaining": 2,
      "isUrgent": true,
      "urgencyColor": "red"
    }
  ],
  "recentInvitations": [
    {
      "id": 1,
      "role": "Hipster / Lead UI/UX Designer",
      "status": "pending",
      "sender": {
        "id": 3,
        "name": "Raka Aditya",
        "faculty": "Fakultas Informatika (FIF)"
      },
      "competition": {
        "id": 2,
        "title": "GarudaHacks 6.0 International Hackathon"
      }
    }
  ],
  "urgentCompetitions": []
}
```

---

## 3. Modul Aggregator & Detail Lomba (`US-03` — `/lomba` & `/lomba/:id`)

Sumber Kode: [`src/competitions/competitions.controller.ts`](../src/competitions/competitions.controller.ts)

### 3.1. Daftar Semua Lomba (Aggregator Feed)
- **Method & URL**: `GET /api/lomba` *(alias: `GET /api/competitions`)*
- **Deskripsi**: Mengembalikan daftar lomba yang **100% diurutkan dari deadline terdekat**. Setiap item memiliki informasi *Countdown Timer* (`daysRemaining`, `hoursRemaining`) dan indikator urgensi `isUrgent: true` (`urgencyColor: "red"`) apabila *deadline* tersisa `< 3 hari` sesuai `FR-3`.
- **Query Parameters (Opsional)**:
  - `category`: Filter berdasarkan *Quick Filter Chips* (contoh: `UI/UX`, `Software Development`, `Business Case`, `Data Science`, atau `Semua`)
  - `level`: Filter tingkat lomba (contoh: `Nasional`, `Internasional`)
  - `search`: Kata kunci pencarian judul/penyelenggara/skill
  - `urgentOnly`: `true` jika hanya ingin menampilkan lomba dengan *deadline* `< 3 hari`

**Contoh URL**: `GET /api/lomba?category=UI/UX&urgentOnly=true`

**Response Sukses (`200 OK`):**
```json
[
  {
    "id": 1,
    "title": "GEMASTIK XVII - Divisi Desain Pengalaman Pengguna (UX Design)",
    "organizer": "Balai Pengembangan Talenta Indonesia (BPTI) Kemendikbudristek",
    "category": "UI/UX",
    "level": "Nasional",
    "description": "Kompetisi nasional bergengsi bidang TIK untuk merancang solusi desain pengalaman pengguna (UX)...",
    "requirements": [
      "Mahasiswa aktif D3/D4/S1 maksimal semester 8",
      "Tim terdiri dari 3 mahasiswa dari perguruan tinggi yang sama"
    ],
    "requiredSkills": ["UI/UX Design", "Figma", "User Research", "Pitching"],
    "prizePool": "Rp 30.000.000 + Medali Emas Puspresnas",
    "registrationUrl": "https://gemastik.kemdikbud.go.id",
    "posterUrl": "https://images.unsplash.com/photo-1559028012-481c04fa702d?w=800",
    "deadline": "2026-11-18T07:30:00.000Z",
    "teamSizeMin": 3,
    "teamSizeMax": 3,
    "daysRemaining": 2,
    "hoursRemaining": 48,
    "isUrgent": true,
    "isExpired": false,
    "urgencyColor": "red"
  }
]
```

---

### 3.2. Daftar Kategori Lomba (Untuk Quick Filter Chips)
- **Method & URL**: `GET /api/lomba/categories`
- **Deskripsi**: Mengembalikan daftar kategori lomba beserta jumlahnya untuk merender komponen **Quick Filter Chips** di halaman `/lomba`.

**Response Sukses (`200 OK`):**
```json
{
  "total": 4,
  "categories": [
    { "name": "Semua", "count": 4 },
    { "name": "UI/UX", "count": 1 },
    { "name": "Software Development", "count": 1 },
    { "name": "Business Case", "count": 1 },
    { "name": "Data Science", "count": 1 }
  ]
}
```

---

### 3.3. Detail Lomba Spesifik
- **Method & URL**: `GET /api/lomba/:id` *(contoh: `/api/lomba/1`)*
- **Deskripsi**: Menampilkan informasi lengkap satu lomba untuk halaman `/lomba/:id`.

---

### 3.4. Rekomendasi Rekan Tim untuk Lomba (CTA "Cari Rekan")
- **Method & URL**: `GET /api/lomba/:id/recommendations?excludeUserId=1`
- **Deskripsi**: Mendukung tombol CTA **"Cari Rekan"** pada halaman Detail Lomba (`/lomba/:id`). Mencocokkan `requiredSkills` lomba dengan `skills` mahasiswa dan mengurutkan kandidat berdasarkan status `openToCollaborate`, `matchScore` (`0-100`), dan `reputationScore`.

**Response Sukses (`200 OK`):**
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
      "id": 2,
      "name": "Sarah Putri Wijaya",
      "faculty": "Fakultas Ekonomi & Bisnis (FEB)",
      "roleTitle": "Hustler / Business & Pitch Strategist",
      "skills": ["Business Case", "Pitching", "Market Research", "Financial Modeling"],
      "openToCollaborate": true,
      "reputationScore": 4.9,
      "matchedSkills": ["Pitching"],
      "matchScore": 55
    }
  ]
}
```

---

### 3.5. Simpan & Hapus Simpanan Lomba (Bookmark)
- **Daftar Lomba Tersimpan User**: `GET /api/lomba/saved/:userId`
- **Simpan Lomba**: `POST /api/lomba/:id/save`
  - **Request Body**: `{ "userId": 1 }`
- **Hapus Simpanan Lomba**: `DELETE /api/lomba/:id/save/:userId`

---

### 3.6. Tambah, Ubah & Hapus Lomba (Untuk Pengurus Organisasi / BEM)
- **Tambah Lomba**: `POST /api/lomba`
- **Ubah Lomba**: `PATCH /api/lomba/:id`
- **Hapus Lomba**: `DELETE /api/lomba/:id`

---

## 4. Modul Matchmaking Mahasiswa (`US-05` — `/matchmaking`)

Sumber Kode: [`src/users/users.controller.ts`](../src/users/users.controller.ts)

### 4.1. Cari & Filter Kandidat Rekan Tim
- **Method & URL**: `GET /api/matchmaking` *(alias: `GET /api/users`)*
- **Deskripsi**: Direktori pencarian rekan tim lintas fakultas. Secara default mengutamakan mahasiswa yang berstatus **Open to Collaborate (`true`)** dan memiliki **Reputation Score** tertinggi.
- **Query Parameters (Opsional)**:
  - `skill`: Filter berdasarkan *Skill Tag* (contoh: `?skill=Figma` atau `?skill=React`)
  - `faculty`: Filter berdasarkan fakultas (contoh: `?faculty=FIF` atau `?faculty=FEB`)
  - `role`: Filter berdasarkan peran (contoh: `?role=Hipster`, `?role=Hacker`, `?role=Hustler`)
  - `search`: Pencarian kata kunci bebas (nama, jurusan, bio, atau skill)
  - `openOnly`: `true` untuk hanya menampilkan mahasiswa yang *Open to Collaborate*

**Contoh URL**: `GET /api/matchmaking?skill=Figma&openOnly=true`

---

### 4.2. Opsi Dropdown Filter Matchmaking
- **Method & URL**: `GET /api/matchmaking/filters`
- **Deskripsi**: Mengembalikan daftar unik seluruh fakultas, *Skill Tags*, dan *Role* yang ada di sistem untuk mengisi pilihan *Dropdown Filter* pada UI halaman `/matchmaking`.

**Response Sukses (`200 OK`):**
```json
{
  "faculties": [
    "Fakultas Ekonomi & Bisnis (FEB)",
    "Fakultas Industri Kreatif (FIK)",
    "Fakultas Informatika (FIF)",
    "Fakultas Rekayasa Industri (FRI)"
  ],
  "skills": [
    "Agile Scrum",
    "Business Case",
    "Data Science",
    "Design System",
    "Docker",
    "Figma",
    "Financial Modeling",
    "Machine Learning",
    "Market Research",
    "NestJS",
    "Pitching",
    "PostgreSQL",
    "Product Management",
    "Prototyping",
    "PyTorch",
    "Python",
    "React",
    "System Analysis",
    "TypeScript",
    "UI/UX Design"
  ],
  "roles": [
    "Hustler",
    "Hacker",
    "Hipster",
    "Hipster / UI/UX Designer",
    "Hustler / Business & Pitch Strategist",
    "Hacker / Fullstack Engineer",
    "Hacker / AI & Data Scientist",
    "Hustler / Product Manager"
  ]
}
```

---

## 5. Modul Profil Publik, Skill & Portofolio (`US-04` — `/profil/:id`)

Sumber Kode: [`src/users/users.controller.ts`](../src/users/users.controller.ts)

### 5.1. Lihat Profil Publik Mahasiswa
- **Method & URL**: `GET /api/profil/:id` *(alias: `GET /api/users/:id`, contoh: `/api/profil/1`)*
- **Deskripsi**: Menampilkan identitas mahasiswa, *Skill Tags* (kapsul), tautan portofolio (GitHub, Behance, LinkedIn), status lampu hijau `openToCollaborate`, daftar kolaborasi tim aktif (`activeCollaborations`), serta daftar ulasan **Rapor Kolaborasi (`peerReviews`)**.

**Response Sukses (`200 OK`):**
```json
{
  "id": 1,
  "name": "Dimas Pratama",
  "email": "dimas@student.ac.id",
  "nim": "160122001",
  "faculty": "Fakultas Industri Kreatif (FIK)",
  "major": "Desain Komunikasi Visual",
  "roleTitle": "Hipster / UI/UX Designer",
  "bio": "Mahasiswa DKV yang fokus pada Product Design, Design System, dan Prototyping interaktif.",
  "avatarUrl": "https://api.dicebear.com/9.x/avataaars/svg?seed=Dimas",
  "skills": ["UI/UX Design", "Figma", "Design System", "Prototyping"],
  "portfolioLinks": {
    "behance": "https://behance.net/dimaspratama",
    "linkedin": "https://linkedin.com/in/dimaspratama",
    "github": "https://github.com/dimasui"
  },
  "openToCollaborate": true,
  "reputationScore": 4.85,
  "completedCompetitionsCount": 4,
  "activeCollaborations": [
    {
      "invitationId": 2,
      "role": "Hustler / UX Researcher & Pitching",
      "competitionId": 1,
      "competitionTitle": "GEMASTIK XVII - Divisi Desain Pengalaman Pengguna (UX Design)",
      "competitionCategory": "UI/UX"
    }
  ],
  "peerReviews": [
    {
      "id": 1,
      "rating": 5,
      "comment": "Dimas sangat komunikatif, tidak pernah telat saat sprint desain...",
      "roleInTeam": "UI/UX Designer",
      "reviewerId": 3,
      "reviewerName": "Raka Aditya",
      "reviewerFaculty": "Fakultas Informatika (FIF)",
      "competitionId": 1,
      "competitionTitle": "GEMASTIK XVII - Divisi Desain Pengalaman Pengguna (UX Design)"
    }
  ]
}
```

---

### 5.2. Update Informasi Profil Umum
- **Method & URL**: `PATCH /api/profil/:id`
- **Request Body** (semua field opsional):
```json
{
  "name": "Dimas Pratama",
  "roleTitle": "Hipster / Senior Product Designer",
  "bio": "Fokus pada UI/UX dan Design System."
}
```

---

### 5.3. Update Daftar Skill Tags (Pills)
- **Method & URL**: `PUT /api/profil/:id/skills`
- **Request Body**:
```json
{
  "skills": ["UI/UX Design", "Figma", "Design System", "Prototyping", "Framer"]
}
```

---

### 5.4. Update Tautan Portofolio (GitHub / Behance / LinkedIn / Website)
- **Method & URL**: `PUT /api/profil/:id/portfolio`
- **Request Body**:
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

---

### 5.5. Toggle Status "Open to Collaborate" (Indikator Lampu Hijau `FR-4`)
- **Method & URL**: `PATCH /api/profil/:id/availability`
- **Request Body**:
```json
{
  "openToCollaborate": true
}
```

---

## 6. Modul Undangan Formal & Inbox (`US-06` — `/inbox`)

Sumber Kode: [`src/invitations/invitations.controller.ts`](../src/invitations/invitations.controller.ts)

### 6.1. Ambil Data Opsi untuk Modal Form "Undang"
- **Method & URL**: `GET /api/invitations/form-options`
- **Deskripsi**: Mengambil daftar lomba aktif untuk *dropdown* **"Pilih Lomba"**, daftar saran peran (*role*), serta **Template Pesan Formal** untuk modal undangan kolaborasi.

---

### 6.2. Lihat Daftar Undangan Masuk & Keluar (Halaman Inbox)
- **Method & URL**:
  - `GET /api/inbox/:userId` *(contoh: `/api/inbox/1`)*
  - `GET /api/inbox?userId=1&status=pending`
- **Query Params (Opsional)**: `status` (`pending` | `accepted` | `rejected`)
- **Deskripsi**: Mengembalikan daftar undangan kolaborasi yang diterima (`incoming`) dan yang dikirim (`outgoing`) beserta ringkasan jumlah.

---

### 6.3. Kirim Undangan Kolaborasi Formal
- **Method & URL**: `POST /api/invitations` *(alias: `POST /api/inbox`)*
- **Deskripsi**: Mengirim undangan kolaborasi formal ke mahasiswa lain yang berstatus `openToCollaborate: true`.

**Request Body:**
```json
{
  "senderId": 3,
  "receiverId": 1,
  "competitionId": 2,
  "role": "Hipster / Lead UI/UX Designer",
  "message": "Halo Dimas! Kami sudah memiliki Hacker dan Hustler untuk GarudaHacks 6.0 dan membutuhkan UI/UX Designer. Tertarik bergabung?"
}
```

---

### 6.4. Terima atau Tolak Undangan (`FR-4` Auto-Disable Availability)
- **Method & URL**: `PATCH /api/invitations/:id/respond` *(alias: `PATCH /api/inbox/:id/respond`)*
- **Deskripsi**: Menerima (`accepted`) atau menolak (`rejected`) undangan kolaborasi.
  - **Aturan Khusus `FR-4`**: Ketika undangan direspon dengan `"status": "accepted"`, sistem backend **otomatis menonaktifkan status `openToCollaborate` (`false`)** pada profil penerima agar tidak di-spam undangan baru.

**Request Body:**
```json
{
  "status": "accepted"
}
```

**Response Sukses (`200 OK`):**
```json
{
  "message": "Undangan diterima. Status Open to Collaborate otomatis dinonaktifkan.",
  "invitation": {
    "id": 1,
    "senderId": 3,
    "receiverId": 1,
    "competitionId": 2,
    "role": "Hipster / Lead UI/UX Designer",
    "status": "accepted",
    "respondedAt": "2026-11-16T07:50:00.000Z"
  },
  "receiverOpenToCollaborateDisabled": true
}
```

---

### 6.5. Batalkan Undangan Pending
- **Method & URL**: `DELETE /api/invitations/:id`
- **Deskripsi**: Menghapus/membatalkan undangan kolaborasi yang masih berstatus `pending`.

---

## 7. Modul Rapor Kolaborasi / Peer Review (`US-07`)

Sumber Kode: [`src/reviews/reviews.controller.ts`](../src/reviews/reviews.controller.ts)

### 7.1. Lihat Semua Rapor Kolaborasi Milik Pengguna
- **Method & URL**: `GET /api/reviews/user/:userId` *(contoh: `/api/reviews/user/1`)*
- **Deskripsi**: Menampilkan seluruh ulasan *Peer Review* yang diterima seorang mahasiswa beserta rata-rata dan distribusi bintang 1–5 (`ratingBreakdown`).

**Response Sukses (`200 OK`):**
```json
{
  "summary": {
    "totalReviews": 2,
    "averageRating": 5,
    "ratingBreakdown": {
      "5": 2,
      "4": 0,
      "3": 0,
      "2": 0,
      "1": 0
    }
  },
  "reviews": [
    {
      "id": 1,
      "rating": 5,
      "comment": "Dimas sangat komunikatif, tidak pernah telat saat sprint desain...",
      "roleInTeam": "UI/UX Designer",
      "createdAt": "2026-11-16T07:30:00.000Z",
      "reviewer": {
        "id": 3,
        "name": "Raka Aditya",
        "faculty": "Fakultas Informatika (FIF)",
        "avatarUrl": "https://api.dicebear.com/9.x/avataaars/svg?seed=Raka"
      },
      "competition": {
        "id": 1,
        "title": "GEMASTIK XVII - Divisi Desain Pengalaman Pengguna (UX Design)"
      }
    }
  ]
}
```

---

### 7.2. Daftar Rekan Setim yang Dapat Dinilai
- **Method & URL**: `GET /api/reviews/teammates/:userId` *(contoh: `/api/reviews/teammates/1`)*
- **Deskripsi**: Mengambil daftar rekan setim dari undangan kolaborasi yang berstatus `accepted`, untuk memudahkan pemilihan rekan & lomba pada Form UI *Peer Review*.

---

### 7.3. Kirim Penilaian Rapor Kolaborasi (Peer Review)
- **Method & URL**: `POST /api/reviews` *(alias: `POST /api/rapor-kolaborasi`)*
- **Deskripsi**: Mengirimkan rating bintang (`1-5`) dan ulasan teks untuk rekan setim pasca-lomba, sekaligus otomatis menghitung ulang `reputationScore` rekan tersebut.

**Request Body:**
```json
{
  "reviewerId": 3,
  "revieweeId": 1,
  "competitionId": 2,
  "roleInTeam": "Lead UI/UX Designer",
  "rating": 5,
  "comment": "Kerja sama yang luar biasa, desain UI selesai tepat waktu dan sangat rapi!"
}
```

**Response Sukses (`201 Created`):**
```json
{
  "message": "Rapor Kolaborasi berhasil disimpan",
  "review": {
    "id": 5,
    "reviewerId": 3,
    "revieweeId": 1,
    "competitionId": 2,
    "roleInTeam": "Lead UI/UX Designer",
    "rating": 5,
    "comment": "Kerja sama yang luar biasa, desain UI selesai tepat waktu dan sangat rapi!",
    "createdAt": "2026-11-16T07:55:00.000Z"
  },
  "newReputationScore": 5
}
```

---

## 8. Akun Demo (Hasil Seeding Database)

Setelah menjalankan `npm run db:seed`, akun-akun berikut langsung tersedia untuk pengujian Login (`POST /api/auth/login`):

| ID | Nama | Peran (Persona) | Fakultas | Email | Password |
| :-: | :--- | :--- | :--- | :--- | :--- |
| `1` | **Dimas Pratama** | Hipster / UI/UX Designer | Fakultas Industri Kreatif (FIK) | `dimas@student.ac.id` | `password123` |
| `2` | **Sarah Putri Wijaya** | Hustler / Business & Pitch Strategist | Fakultas Ekonomi & Bisnis (FEB) | `sarah@student.ac.id` | `password123` |
| `3` | **Raka Aditya** | Hacker / Fullstack Engineer | Fakultas Informatika (FIF) | `raka@student.ac.id` | `password123` |
| `4` | **Nadia Kusuma** | Hacker / AI & Data Scientist | Fakultas Informatika (FIF) | `nadia@student.ac.id` | `password123` |
| `5` | **Bima Santoso** | Hustler / Product Manager | Fakultas Rekayasa Industri (FRI) | `bima@student.ac.id` | `password123` |
