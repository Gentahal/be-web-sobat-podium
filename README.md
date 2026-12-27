# SobatPodium — Backend API

REST API untuk **SobatPodium (Web Version)**: platform agregator kompetisi & matchmaking tim mahasiswa.

- 📄 Product Requirements: [`docs/prd_sobatpodium_web.md`](docs/prd_sobatpodium_web.md)
- 📘 Dokumentasi endpoint: [`docs/api_endpoints.md`](docs/api_endpoints.md)
- 🧭 Swagger interaktif (dev): `http://localhost:3001/api/docs`

## Tech Stack

- NestJS 12 (ESM) + `@nestjs/platform-express`
- PostgreSQL (Neon) + Drizzle ORM (`@nestjs/drizzle`)
- Auth: `@nestjs/authentication` (JWT access token + refresh token berotasi), `@nestjs/authorization` (policy)
- Validasi: Zod via `StandardSchemaValidationPipe`
- Rate limit: `@nestjs/throttler` · OpenAPI: `@nestjs/swagger`
- Test: Vitest + Supertest

## Setup

```bash
npm install
cp .env.example .env
```

Isi `.env`:

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | ✅ | Connection string PostgreSQL / Neon |
| `JWT_SECRET` | ✅ | Minimal 32 byte, buat dengan `openssl rand -base64 32` |
| `PORT` | – | Default `3001` |
| `CORS_ORIGIN` | – | Daftar origin frontend dipisah koma |
| `JWT_ACCESS_TTL` / `JWT_REFRESH_TTL` | – | Default `1h` / `30d` |

Siapkan database (migration + data demo):

```bash
npm run db:migrate   # database baru
npm run db:seed
```

> Database lama yang dulu dibuat dengan `npm run db:push` (tanpa riwayat migration) disinkronkan dengan `npm run db:push`, lalu `npm run db:seed`.

## Menjalankan

```bash
npm run start:dev
```

## Test

```bash
npm run test        # unit test
npm run lint
```

Test e2e membutuhkan **database khusus test** yang sudah di-migrate & di-seed (test membuat data baru):

```bash
DATABASE_URL=postgresql://.../sobatpodium_test JWT_SECRET=... npm run test:e2e
```

## Struktur Modul

| Modul | PRD |
| --- | --- |
| `auth` | US-01 Login/Signup, refresh token, logout |
| `dashboard` | US-02 Overview & Empty State (FR-2) |
| `competitions` | US-03 Aggregator, Countdown (FR-3), bookmark, kelola lomba (organizer) |
| `users` | US-04 Profil & FR-4 Availability |
| `matchmaking` | US-05 Matchmaking |
| `invitations` | US-06 Undangan formal & Inbox |
| `reviews` | US-07 Rapor Kolaborasi |
| `collaborations` | Model tim (ketua + anggota dari undangan accepted) |

## Akun Demo

Password semua akun: `password123` — `dimas@`, `sarah@` (organizer), `raka@`, `nadia@`, `bima@student.ac.id`.
