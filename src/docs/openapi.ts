import type { OpenAPIObject } from '@nestjs/swagger';
import { z } from 'zod';
import {
  loginSchema,
  refreshTokenSchema,
  signupSchema,
} from '../auth/auth.schemas.js';
import {
  createCompetitionSchema,
  listCompetitionsQuerySchema,
  recommendationsQuerySchema,
  updateCompetitionSchema,
} from '../competitions/competitions.schemas.js';
import {
  createInvitationSchema,
  inboxQuerySchema,
  respondInvitationSchema,
} from '../invitations/invitations.schemas.js';
import { matchmakingQuerySchema } from '../matchmaking/matchmaking.schemas.js';
import { createPeerReviewSchema } from '../reviews/reviews.schemas.js';
import {
  changePasswordSchema,
  toggleAvailabilitySchema,
  updatePortfolioSchema,
  updateProfileSchema,
  updateSkillsSchema,
} from '../users/users.schemas.js';
import { components, ref, type Schema } from './openapi.components.js';

type Access = 'public' | 'optional' | 'login' | 'organizer';

interface OperationInput {
  tags: string[];
  summary: string;
  description?: string;
  access: Access;
  /** Skema Zod body request (diubah otomatis menjadi JSON Schema) */
  body?: z.ZodType;
  bodyExample?: unknown;
  /** Skema Zod query string (tiap properti menjadi satu parameter query) */
  query?: z.ZodType;
  queryNotes?: Record<string, string>;
  /** Nama path param bertipe integer, mis. ['id'] */
  pathParams?: Record<string, string>;
  /** Status sukses beserta skema responsnya */
  success: {
    status: number;
    description: string;
    schema?: Schema;
    example?: unknown;
  };
  /** Status error tambahan (selain 400/401/403 yang diturunkan dari `access`) */
  errors?: Record<number, string>;
  throttled?: boolean;
  /** Mengganti server (mis. endpoint health berada di luar prefix /api) */
  servers?: Array<{ url: string }>;
}

const ACCESS_LABEL: Record<Access, string> = {
  public: '🌐 **Publik** — tanpa token.',
  optional:
    '🌐 **Publik** — tanpa token boleh; bila token dikirim, respons dipersonalisasi (mis. `isSaved`).',
  login: '🔒 **Login** — wajib `Authorization: Bearer <accessToken>`.',
  organizer:
    '🏛️ **Organizer** — wajib login dengan akun `role: "organizer"` (Pengurus Organisasi/BEM).',
};

/** Zod → JSON Schema (OpenAPI 3.0). Memakai bentuk *input* (sebelum transform/default). */
function toJsonSchema(schema: z.ZodType): Schema {
  const { $schema: _ignored, ...json } = z.toJSONSchema(schema, {
    target: 'openapi-3.0',
    io: 'input',
    unrepresentable: 'any',
  }) as Schema;
  return json;
}

function queryParameters(
  schema: z.ZodType,
  notes: Record<string, string> = {},
) {
  const json = toJsonSchema(schema) as {
    properties?: Record<string, Schema>;
    required?: string[];
  };
  return Object.entries(json.properties ?? {}).map(([name, propSchema]) => ({
    name,
    in: 'query',
    required: json.required?.includes(name) ?? false,
    ...(notes[name] ? { description: notes[name] } : {}),
    schema: propSchema,
  }));
}

const jsonContent = (schema: Schema, example?: unknown) => ({
  'application/json': { schema, ...(example !== undefined ? { example } : {}) },
});

const ERROR_TEXT: Record<number, string> = {
  400: 'Validasi gagal atau aturan bisnis dilanggar',
  401: 'Token tidak ada / tidak valid / kedaluwarsa',
  403: 'Tidak punya hak atas resource ini',
  404: 'Data tidak ditemukan',
  409: 'Konflik status',
  429: 'Terlalu banyak request (rate limit)',
};

function operation(input: OperationInput): Schema {
  const security =
    input.access === 'public'
      ? []
      : input.access === 'optional'
        ? [{}, { bearerAuth: [] }]
        : [{ bearerAuth: [] }];

  const parameters = [
    ...Object.entries(input.pathParams ?? {}).map(([name, description]) => ({
      name,
      in: 'path',
      required: true,
      description,
      schema: { type: 'integer', minimum: 1, example: 1 },
    })),
    ...(input.query ? queryParameters(input.query, input.queryNotes) : []),
  ];

  const errorStatuses = new Map<number, string>();
  if (input.body || input.query) errorStatuses.set(400, ERROR_TEXT[400]!);
  if (input.pathParams) errorStatuses.set(400, ERROR_TEXT[400]!);
  if (input.access === 'login' || input.access === 'organizer')
    errorStatuses.set(401, ERROR_TEXT[401]!);
  if (input.access === 'organizer')
    errorStatuses.set(403, 'Bukan akun organizer / bukan pemilik lomba');
  for (const [status, text] of Object.entries(input.errors ?? {}))
    errorStatuses.set(Number(status), text);
  if (input.throttled) errorStatuses.set(429, ERROR_TEXT[429]!);

  const responses: Record<string, unknown> = {
    [String(input.success.status)]: {
      description: input.success.description,
      ...(input.success.schema
        ? { content: jsonContent(input.success.schema, input.success.example) }
        : {}),
    },
  };
  for (const [status, description] of [...errorStatuses].sort(
    (a, b) => a[0] - b[0],
  )) {
    responses[String(status)] = {
      description,
      content: jsonContent(
        ref(
          status === 400 && (input.body || input.query)
            ? 'ValidationError'
            : 'Error',
        ),
      ),
    };
  }

  return {
    tags: input.tags,
    summary: input.summary,
    description: [input.description, ACCESS_LABEL[input.access]]
      .filter(Boolean)
      .join('\n\n'),
    security,
    ...(parameters.length ? { parameters } : {}),
    ...(input.body
      ? {
        requestBody: {
          required: true,
          content: jsonContent(toJsonSchema(input.body), input.bodyExample),
        },
      }
      : {}),
    responses,
    ...(input.servers ? { servers: input.servers } : {}),
  };
}

const ID = { id: 'ID lomba' };
const SAVE_EXAMPLE = {
  message: 'Lomba berhasil disimpan',
  competitionId: 1,
  isSaved: true,
};

const paths: Record<string, Record<string, Schema>> = {
  '/': {
    get: operation({
      tags: ['Health'],
      summary: 'Health check',
      description:
        'Berada di **luar** prefix `/api` (alamat: `/`). Dipakai untuk memastikan server hidup.',
      access: 'public',
      servers: [{ url: '/' }],
      success: {
        status: 200,
        description: 'Server hidup',
        schema: ref('Health'),
      },
    }),
  },

  // ───────────────────────── 1. Autentikasi ─────────────────────────
  '/auth/signup': {
    post: operation({
      tags: ['Autentikasi'],
      summary: 'Sign Up pengguna baru',
      description: 'US-01 & FR-1. Rate limit khusus: 10 request / menit / IP.',
      access: 'public',
      body: signupSchema,
      bodyExample: {
        name: 'Budi Raharjo',
        email: 'budi@student.ac.id',
        password: 'password123',
        faculty: 'Fakultas Informatika (FIF)',
        major: 'S1 Informatika',
        nim: '130122999',
        roleTitle: 'Hacker / Frontend Developer',
        skills: ['React', 'Tailwind CSS', 'TypeScript'],
      },
      throttled: true,
      success: {
        status: 201,
        description: 'Registrasi berhasil',
        schema: ref('AuthResponse'),
      },
      errors: { 409: 'Email sudah terdaftar' },
    }),
  },
  '/auth/login': {
    post: operation({
      tags: ['Autentikasi'],
      summary: 'Login',
      description: 'US-01 & FR-1. Rate limit khusus: 10 request / menit / IP.',
      access: 'public',
      body: loginSchema,
      bodyExample: { email: 'dimas@student.ac.id', password: 'password123' },
      throttled: true,
      success: {
        status: 200,
        description: 'Login berhasil',
        schema: ref('AuthResponse'),
      },
      errors: { 401: 'Email atau password salah' },
    }),
  },
  '/auth/refresh': {
    post: operation({
      tags: ['Autentikasi'],
      summary: 'Perpanjang sesi (refresh token)',
      description:
        'Menukar refresh token dengan pasangan token baru. Refresh token **sekali pakai**: yang lama langsung tidak berlaku. Bila token lama dipakai ulang (indikasi dicuri), seluruh sesi turunannya dicabut.',
      access: 'public',
      body: refreshTokenSchema,
      throttled: true,
      success: {
        status: 200,
        description: 'Token baru',
        schema: ref('TokenPair'),
      },
      errors: {
        401: 'Refresh token tidak valid / kedaluwarsa / sudah dipakai',
      },
    }),
  },
  '/auth/logout': {
    post: operation({
      tags: ['Autentikasi'],
      summary: 'Logout (perangkat ini)',
      description:
        'Mencabut refresh token perangkat ini. Frontend juga wajib menghapus kedua token dari penyimpanan lokal.',
      access: 'public',
      body: refreshTokenSchema,
      success: {
        status: 200,
        description: 'Logout berhasil',
        schema: ref('MessageResponse'),
        example: { message: 'Logout berhasil' },
      },
    }),
  },
  '/auth/logout-all': {
    post: operation({
      tags: ['Autentikasi'],
      summary: 'Logout dari semua perangkat',
      access: 'login',
      success: {
        status: 200,
        description: 'Semua sesi dicabut',
        schema: ref('MessageResponse'),
        example: { message: 'Berhasil logout dari semua perangkat' },
      },
    }),
  },
  '/auth/me': {
    get: operation({
      tags: ['Autentikasi'],
      summary: 'Profil sesi aktif',
      access: 'login',
      success: {
        status: 200,
        description: 'User yang sedang login',
        schema: ref('AuthUser'),
      },
    }),
  },

  // ───────────────────────── 2. Dashboard ─────────────────────────
  '/dashboard': {
    get: operation({
      tags: ['Dashboard'],
      summary: 'Dashboard Overview',
      description:
        'US-02. `emptyState.isEmpty = true` (FR-2) bila user belum punya lomba tersimpan, undangan, maupun tim. `completedCompetitionsCount` dihitung otomatis dari tim yang lombanya sudah lewat deadline.',
      access: 'login',
      success: {
        status: 200,
        description: 'Ringkasan dashboard',
        schema: ref('Dashboard'),
      },
    }),
  },

  // ───────────────────────── 3. Lomba ─────────────────────────
  '/lomba': {
    get: operation({
      tags: ['Lomba'],
      summary: 'Aggregator Feed lomba',
      description:
        'US-03 & FR-3. Alias path: `/competitions`. Lomba aktif diurutkan dari **deadline terdekat**; lomba yang sudah lewat deadline disembunyikan secara default.',
      access: 'optional',
      query: listCompetitionsQuerySchema,
      queryNotes: {
        category:
          'Quick Filter Chips, mis. `UI/UX`. Nilai `Semua` = tanpa filter.',
        level: 'mis. `Nasional`, `Internasional`',
        search: 'Cocok ke judul, penyelenggara, kategori, deskripsi, dan skill',
        urgentOnly: 'Hanya lomba dengan deadline < 3 hari',
        includeExpired: 'Sertakan lomba kedaluwarsa (diletakkan paling akhir)',
      },
      success: {
        status: 200,
        description: 'Daftar lomba',
        schema: ref('CompetitionList'),
      },
    }),
    post: operation({
      tags: ['Lomba'],
      summary: 'Publikasikan lomba baru',
      description:
        'Alias path: `/competitions`. `deadline` harus ISO-8601 dan di masa depan; `teamSizeMin ≤ teamSizeMax`; URL harus diawali `http://` atau `https://`.',
      access: 'organizer',
      body: createCompetitionSchema,
      bodyExample: {
        title: 'Lomba Desain Poster BEM',
        organizer: 'BEM Telkom',
        category: 'UI/UX',
        level: 'Nasional',
        description: 'Lomba poster digital antar fakultas',
        requirements: ['Mahasiswa aktif'],
        requiredSkills: ['Figma'],
        prizePool: 'Rp 5.000.000',
        registrationUrl: 'https://bem.example.ac.id/poster',
        posterUrl: 'https://images.example.com/poster.png',
        deadline: '2027-01-10T00:00:00Z',
        teamSizeMin: 1,
        teamSizeMax: 2,
      },
      success: {
        status: 201,
        description: 'Lomba dibuat',
        schema: ref('Competition'),
      },
    }),
  },
  '/lomba/categories': {
    get: operation({
      tags: ['Lomba'],
      summary: 'Kategori untuk Quick Filter Chips',
      description: 'US-03. Hanya menghitung lomba yang masih aktif.',
      access: 'optional',
      success: {
        status: 200,
        description: 'Ringkasan kategori',
        schema: ref('CategorySummary'),
      },
    }),
  },
  '/lomba/saved': {
    get: operation({
      tags: ['Lomba'],
      summary: 'Lomba tersimpan (bookmark)',
      description: 'US-02. Lomba aktif ditampilkan di atas.',
      access: 'login',
      success: {
        status: 200,
        description: 'Daftar lomba tersimpan',
        schema: { type: 'array', items: ref('SavedCompetition') },
      },
    }),
  },
  '/lomba/{id}': {
    get: operation({
      tags: ['Lomba'],
      summary: 'Detail lomba',
      description: 'US-03.',
      access: 'optional',
      pathParams: ID,
      success: {
        status: 200,
        description: 'Detail lomba',
        schema: ref('Competition'),
      },
      errors: { 404: 'Lomba tidak ditemukan' },
    }),
    patch: operation({
      tags: ['Lomba'],
      summary: 'Ubah lomba milik sendiri',
      description:
        'Semua field opsional. Organizer hanya bisa mengubah lomba yang ia publikasikan sendiri. Deadline lomba yang sudah selesai tidak bisa diubah (`409`).',
      access: 'organizer',
      pathParams: ID,
      body: updateCompetitionSchema,
      success: {
        status: 200,
        description: 'Lomba diperbarui',
        schema: ref('Competition'),
      },
      errors: { 404: 'Lomba tidak ditemukan', 409: 'Lomba sudah selesai' },
    }),
    delete: operation({
      tags: ['Lomba'],
      summary: 'Hapus lomba milik sendiri',
      description:
        'Tidak bisa dihapus bila sudah selesai atau sudah memiliki tim yang terbentuk (`409`), karena menjadi riwayat kolaborasi dan Rapor Kolaborasi mahasiswa.',
      access: 'organizer',
      pathParams: ID,
      success: {
        status: 200,
        description: 'Lomba dihapus',
        schema: ref('MessageResponse'),
      },
      errors: {
        404: 'Lomba tidak ditemukan',
        409: 'Lomba sudah selesai / sudah punya tim',
      },
    }),
  },
  '/lomba/{id}/recommendations': {
    get: operation({
      tags: ['Lomba'],
      summary: 'Rekomendasi rekan tim (CTA "Cari Rekan")',
      description:
        'Mencocokkan `requiredSkills` lomba dengan skill mahasiswa (tidak termasuk diri sendiri). Urutan: Open to Collaborate → `matchScore` (0–100) → reputasi.',
      access: 'login',
      pathParams: ID,
      query: recommendationsQuerySchema,
      queryNotes: { openOnly: 'Hanya yang Open to Collaborate' },
      success: {
        status: 200,
        description: 'Rekomendasi rekan',
        schema: ref('RecommendationResponse'),
      },
      errors: { 404: 'Lomba tidak ditemukan' },
    }),
  },
  '/lomba/{id}/save': {
    post: operation({
      tags: ['Lomba'],
      summary: 'Simpan lomba',
      description: 'US-02. Idempoten: menyimpan dua kali tidak error.',
      access: 'login',
      pathParams: ID,
      success: {
        status: 201,
        description: 'Lomba tersimpan',
        schema: ref('SaveResult'),
        example: SAVE_EXAMPLE,
      },
      errors: { 404: 'Lomba tidak ditemukan' },
    }),
    delete: operation({
      tags: ['Lomba'],
      summary: 'Hapus dari daftar tersimpan',
      access: 'login',
      pathParams: ID,
      success: {
        status: 200,
        description: 'Lomba dihapus dari daftar tersimpan',
        schema: ref('SaveResult'),
        example: {
          message: 'Lomba dihapus dari daftar tersimpan',
          competitionId: 1,
          isSaved: false,
        },
      },
    }),
  },

  // ───────────────────────── 4. Matchmaking ─────────────────────────
  '/matchmaking': {
    get: operation({
      tags: ['Matchmaking'],
      summary: 'Cari rekan tim',
      description:
        'US-05. Alias path: `/users`. Mengutamakan Open to Collaborate dan reputasi tertinggi. User yang login tidak ikut ditampilkan. **Email & NIM tidak disertakan** (privasi).',
      access: 'login',
      query: matchmakingQuerySchema,
      queryNotes: {
        skill: 'mis. `Figma`',
        faculty: 'Cocok sebagian, mis. `FIF`',
        role: 'Kelompok peran: `Hipster`, `Hacker`, `Hustler`',
        search: 'Nama / jurusan / bio / skill',
        openOnly: 'Hanya yang Open to Collaborate',
      },
      success: {
        status: 200,
        description: 'Daftar mahasiswa',
        schema: ref('MatchmakingList'),
      },
    }),
  },
  '/matchmaking/filters': {
    get: operation({
      tags: ['Matchmaking'],
      summary: 'Opsi dropdown filter',
      description: 'US-05. Alias path: `/users/filters`.',
      access: 'login',
      success: {
        status: 200,
        description: 'Opsi filter',
        schema: ref('MatchmakingFilters'),
      },
    }),
  },

  // ───────────────────────── 5. Profil ─────────────────────────
  '/profil/me': {
    get: operation({
      tags: ['Profil'],
      summary: 'Profil saya',
      description:
        'US-04. Alias path: `/users/me`. Sama seperti profil publik dengan `isSelf: true`.',
      access: 'login',
      success: {
        status: 200,
        description: 'Profil lengkap sendiri',
        schema: ref('Profile'),
      },
    }),
    patch: operation({
      tags: ['Profil'],
      summary: 'Ubah profil',
      description: 'US-04. Semua field opsional.',
      access: 'login',
      body: updateProfileSchema,
      success: {
        status: 200,
        description: 'Profil terbaru',
        schema: ref('AuthUser'),
      },
    }),
  },
  '/profil/me/skills': {
    put: operation({
      tags: ['Profil'],
      summary: 'Ubah Skill Tags',
      description:
        'US-04. 1–20 item; duplikat dihapus. **Menggantikan** seluruh skill lama.',
      access: 'login',
      body: updateSkillsSchema,
      bodyExample: { skills: ['UI/UX Design', 'Figma', 'Framer'] },
      success: {
        status: 200,
        description: 'Profil terbaru',
        schema: ref('AuthUser'),
      },
    }),
  },
  '/profil/me/portfolio': {
    put: operation({
      tags: ['Profil'],
      summary: 'Ubah tautan portofolio',
      description:
        'US-04 & NFR Visual Validation: `github` wajib domain `github.com`, `behance` → `behance.net`, `linkedin` → `linkedin.com`. Objek ini **menggantikan** seluruh tautan lama.',
      access: 'login',
      body: updatePortfolioSchema,
      success: {
        status: 200,
        description: 'Profil terbaru',
        schema: ref('AuthUser'),
      },
    }),
  },
  '/profil/me/availability': {
    patch: operation({
      tags: ['Profil'],
      summary: 'Toggle "Open to Collaborate"',
      description:
        'FR-4. Setelah user menerima undangan, `openToCollaborate` otomatis `false` dan `availabilityLocked: true` selama lomba tim tersebut masih aktif. Mengaktifkan kembali saat terkunci → `409`.',
      access: 'login',
      body: toggleAvailabilitySchema,
      success: {
        status: 200,
        description: 'Profil terbaru',
        schema: ref('AuthUser'),
      },
      errors: { 409: 'Toggle terkunci karena tim lomba masih aktif' },
    }),
  },
  '/profil/me/password': {
    patch: operation({
      tags: ['Profil'],
      summary: 'Ubah kata sandi',
      description:
        'Alias path: `/users/me/password`. Memverifikasi password lama, menyimpan hash password baru, mencabut sesi lama, dan menerbitkan pasangan token baru.',
      access: 'login',
      body: changePasswordSchema,
      throttled: true,
      success: {
        status: 200,
        description: 'Password berhasil diperbarui',
        schema: {
          allOf: [ref('MessageResponse'), ref('TokenPair')],
        },
      },
      errors: {
        401: 'Password saat ini salah atau token tidak valid',
      },
    }),
  },
  '/profil/{id}': {
    get: operation({
      tags: ['Profil'],
      summary: 'Profil publik mahasiswa',
      description:
        'US-04 & US-07. Alias path: `/users/{id}`. Bila yang melihat adalah pemilik profil (`isSelf: true`), respons juga memuat `email`, `nim`, `role`, `createdAt`, `updatedAt`.',
      access: 'optional',
      pathParams: { id: 'ID mahasiswa' },
      success: {
        status: 200,
        description: 'Profil publik',
        schema: ref('Profile'),
      },
      errors: { 404: 'Mahasiswa tidak ditemukan' },
    }),
  },

  // ───────────────────────── 6. Undangan ─────────────────────────
  '/invitations/form-options': {
    get: operation({
      tags: ['Undangan & Inbox'],
      summary: 'Opsi Modal Form "Undang"',
      description:
        'US-06. Alias path: `/inbox/form-options`. Hanya lomba yang belum lewat deadline. Placeholder `{receiverName}`, `{competitionTitle}`, `{role}` diisi oleh frontend.',
      access: 'login',
      success: {
        status: 200,
        description: 'Opsi form',
        schema: ref('InvitationFormOptions'),
      },
    }),
  },
  '/inbox': {
    get: operation({
      tags: ['Undangan & Inbox'],
      summary: 'Inbox saya',
      description: 'US-06. Alias path: `/invitations`.',
      access: 'login',
      query: inboxQuerySchema,
      success: {
        status: 200,
        description: 'Undangan masuk & keluar',
        schema: ref('Inbox'),
      },
    }),
  },
  '/invitations': {
    post: operation({
      tags: ['Undangan & Inbox'],
      summary: 'Kirim undangan formal',
      description:
        'US-06. Alias path: `/inbox`. Pengirim = user yang login (ketua tim). Satu tim = (lomba, ketua).',
      access: 'login',
      body: createInvitationSchema,
      bodyExample: {
        receiverId: 1,
        competitionId: 2,
        role: 'Hipster / Lead UI/UX Designer',
        message:
          'Halo Dimas! Kami membutuhkan UI/UX Designer untuk GarudaHacks 6.0. Tertarik bergabung?',
      },
      success: {
        status: 201,
        description: 'Undangan terkirim',
        schema: ref('Invitation'),
      },
      errors: {
        400: 'Mengundang diri sendiri / lomba lewat deadline / penerima tidak Open to Collaborate',
        404: 'Penerima atau lomba tidak ditemukan',
        409: 'Undangan pending sama sudah ada / penerima sudah di tim lain untuk lomba ini / pengirim anggota tim lain / tim penuh',
      },
    }),
  },
  '/invitations/{id}/respond': {
    patch: operation({
      tags: ['Undangan & Inbox'],
      summary: 'Terima / tolak undangan',
      description:
        'US-06 & FR-4. Alias path: `/inbox/{id}/respond`. Hanya **penerima** dan hanya saat `pending`. Saat diterima: `openToCollaborate` penerima menjadi `false`; undangan pending lain untuk lomba yang sama otomatis ditolak; undangan pending yang ia kirim untuk lomba yang sama otomatis dibatalkan.',
      access: 'login',
      pathParams: { id: 'ID undangan' },
      body: respondInvitationSchema,
      success: {
        status: 200,
        description: 'Undangan direspon',
        schema: ref('InvitationRespondResult'),
      },
      errors: {
        400: 'Lomba sudah lewat deadline',
        403: 'Bukan penerima undangan',
        404: 'Undangan tidak ditemukan',
        409: 'Sudah direspon / tim penuh / pengirim sudah bergabung di tim lain',
      },
    }),
  },
  '/invitations/{id}': {
    delete: operation({
      tags: ['Undangan & Inbox'],
      summary: 'Batalkan undangan pending',
      description:
        'US-06. Alias path: `/inbox/{id}`. Hanya **pengirim** dan hanya saat `pending`.',
      access: 'login',
      pathParams: { id: 'ID undangan' },
      success: {
        status: 200,
        description: 'Undangan dibatalkan',
        schema: ref('MessageResponse'),
      },
      errors: {
        403: 'Bukan pengirim undangan',
        404: 'Undangan tidak ditemukan',
        409: 'Undangan sudah direspon',
      },
    }),
  },

  // ───────────────────────── 7. Rapor Kolaborasi ─────────────────────────
  '/reviews/user/{userId}': {
    get: operation({
      tags: ['Rapor Kolaborasi'],
      summary: 'Rapor Kolaborasi seorang mahasiswa',
      description: 'US-07. Alias path: `/rapor-kolaborasi/user/{userId}`.',
      access: 'optional',
      pathParams: { userId: 'ID mahasiswa yang dinilai' },
      success: {
        status: 200,
        description: 'Ringkasan & daftar ulasan',
        schema: ref('ReviewsOfUser'),
      },
    }),
  },
  '/reviews/teammates': {
    get: operation({
      tags: ['Rapor Kolaborasi'],
      summary: 'Rekan setim yang bisa dinilai',
      description:
        'US-07. Alias path: `/rapor-kolaborasi/teammates`. Tampilkan Form Peer Review hanya untuk item dengan `canReview: true`.',
      access: 'login',
      success: {
        status: 200,
        description: 'Daftar rekan setim',
        schema: { type: 'array', items: ref('PendingReview') },
      },
    }),
  },
  '/reviews': {
    post: operation({
      tags: ['Rapor Kolaborasi'],
      summary: 'Kirim Rapor Kolaborasi',
      description:
        'US-07. Alias path: `/rapor-kolaborasi`. Penilai = user yang login. `reputationScore` penerima dihitung ulang (rata-rata seluruh rating) secara otomatis.',
      access: 'login',
      body: createPeerReviewSchema,
      bodyExample: {
        revieweeId: 5,
        competitionId: 6,
        roleInTeam: 'Product Manager',
        rating: 5,
        comment: 'PM yang solid, PRD rapi dan tepat waktu.',
      },
      success: {
        status: 201,
        description: 'Ulasan tersimpan',
        schema: ref('ReviewCreated'),
      },
      errors: {
        400: 'Menilai diri sendiri / lomba belum selesai',
        403: 'Bukan rekan satu tim pada lomba tersebut',
        409: 'Sudah pernah menilai rekan ini di lomba ini',
      },
    }),
  },
};

const DESCRIPTION = `
REST API **SobatPodium** — Platform Agregator Kompetisi & Matchmaking Mahasiswa.

## Autentikasi
Klik **Authorize** lalu tempel \`accessToken\` (tanpa kata \`Bearer\`). Didapat dari \`POST /auth/login\` atau \`POST /auth/signup\`.

| Token | Umur default | Keterangan |
| --- | --- | --- |
| \`accessToken\` (JWT) | 1 jam | Dikirim di header \`Authorization: Bearer …\` |
| \`refreshToken\` | 30 hari | Ditukar lewat \`POST /auth/refresh\` saat access token kedaluwarsa. **Sekali pakai.** |

## Label akses
🌐 **Publik** · 🔒 **Login** · 🏛️ **Organizer** (role \`organizer\`).

## Format error
- Validasi: \`400\` dengan \`errors: [{ field, message }]\` untuk inline error di frontend.
- Lainnya: \`{ statusCode, error, message }\`.

## Rate limit
Global 100 request/menit/IP. \`/auth/login\`, \`/auth/signup\`, \`/auth/refresh\`: 10 request/menit/IP (\`429\`).

## Pagination
Endpoint daftar menerima \`page\` (default 1) dan \`limit\` (default 20, maks 100).
`.trim();

export function buildOpenApiDocument(): OpenAPIObject {
  return {
    openapi: '3.0.3',
    info: {
      title: 'SobatPodium API',
      version: '1.0',
      description: DESCRIPTION,
    },
    servers: [{ url: '/api', description: 'Server saat ini' }],
    tags: [
      { name: 'Health', description: 'Pengecekan server' },
      { name: 'Autentikasi', description: 'US-01 — Login, Sign Up, sesi' },
      { name: 'Dashboard', description: 'US-02 — Ringkasan user' },
      {
        name: 'Lomba',
        description: 'US-03 — Aggregator, detail, bookmark, kelola lomba',
      },
      { name: 'Matchmaking', description: 'US-05 — Direktori rekan tim' },
      {
        name: 'Profil',
        description: 'US-04 & FR-4 — Profil, skill, portofolio',
      },
      { name: 'Undangan & Inbox', description: 'US-06 — Undangan formal' },
      { name: 'Rapor Kolaborasi', description: 'US-07 — Peer review' },
    ],
    paths: paths as OpenAPIObject['paths'],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Tempel `accessToken` dari login/signup.',
        },
      },
      schemas: components as NonNullable<
        OpenAPIObject['components']
      >['schemas'],
    },
  };
}
