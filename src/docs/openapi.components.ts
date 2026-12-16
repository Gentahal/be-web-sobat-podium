/**
 * Komponen skema OpenAPI (bentuk RESPONS) untuk dokumentasi Swagger.
 * Skema REQUEST tidak ditulis ulang di sini: diturunkan langsung dari skema
 * Zod milik tiap modul (lihat `openapi.ts`) sehingga dokumentasi selalu sama
 * dengan validasi yang sebenarnya berjalan.
 */
export type Schema = Record<string, unknown>;

export const ref = (name: string): Schema => ({
  $ref: `#/components/schemas/${name}`,
});

const str = (example?: string, extra: Schema = {}): Schema => ({
  type: 'string',
  ...(example !== undefined ? { example } : {}),
  ...extra,
});
const int = (example?: number, extra: Schema = {}): Schema => ({
  type: 'integer',
  ...(example !== undefined ? { example } : {}),
  ...extra,
});
const bool = (example?: boolean): Schema => ({
  type: 'boolean',
  ...(example !== undefined ? { example } : {}),
});
const dateTime = (example = '2026-12-05T07:30:00.000Z'): Schema => ({
  type: 'string',
  format: 'date-time',
  example,
});
const nullable = (schema: Schema): Schema => ({ ...schema, nullable: true });
const arrayOf = (items: Schema): Schema => ({ type: 'array', items });
const obj = (
  properties: Record<string, Schema>,
  required?: string[],
): Schema => ({
  type: 'object',
  properties,
  required: required ?? Object.keys(properties),
});

const avatar = str('https://api.dicebear.com/9.x/avataaars/svg?seed=Dimas');

export const components: Record<string, Schema> = {
  // ───────────────────────── Umum ─────────────────────────
  Error: obj({
    statusCode: int(409),
    error: str('Conflict'),
    message: str('Email sudah terdaftar'),
  }),
  ValidationError: obj({
    statusCode: int(400),
    error: str('Bad Request'),
    message: str('Validasi gagal'),
    errors: arrayOf(
      obj({
        field: str('email', {
          description:
            'Path bertitik untuk objek bersarang, mis. `portfolioLinks.github`',
        }),
        message: str('Format email tidak valid'),
      }),
    ),
  }),
  MessageResponse: obj({ message: str('Berhasil') }),
  PaginationMeta: obj({
    page: int(1),
    limit: int(20),
    total: int(4),
    totalPages: int(1),
  }),
  PortfolioLinks: obj(
    {
      github: str('https://github.com/dimasui'),
      behance: str('https://behance.net/dimaspratama'),
      linkedin: str('https://linkedin.com/in/dimaspratama'),
      website: str('https://dimasdesign.id'),
    },
    [],
  ),

  // ───────────────────────── Autentikasi ─────────────────────────
  AuthUser: obj({
    id: int(1),
    name: str('Dimas Pratama'),
    email: str('dimas@student.ac.id'),
    role: {
      type: 'string',
      enum: ['student', 'organizer'],
      example: 'student',
    },
    nim: nullable(str('130122001')),
    faculty: str('Fakultas Industri Kreatif (FIK)'),
    major: nullable(str('Desain Komunikasi Visual')),
    roleTitle: nullable(str('Hipster / UI/UX Designer')),
    bio: nullable(str('Mahasiswa DKV yang fokus pada Product Design.')),
    avatarUrl: nullable(avatar),
    skills: arrayOf(str()),
    portfolioLinks: ref('PortfolioLinks'),
    openToCollaborate: bool(true),
    reputationScore: { type: 'number', example: 4.5 },
    createdAt: dateTime(),
    updatedAt: dateTime(),
  }),
  PublicUser: obj({
    id: int(4),
    name: str('Nadia Kusuma'),
    faculty: str('Fakultas Informatika (FIF)'),
    major: nullable(str('Sains Data')),
    roleTitle: nullable(str('Hacker / AI & Data Scientist')),
    bio: nullable(str('Fokus di Machine Learning, NLP, dan Computer Vision.')),
    avatarUrl: nullable(avatar),
    skills: arrayOf(str()),
    portfolioLinks: ref('PortfolioLinks'),
    openToCollaborate: bool(true),
    reputationScore: { type: 'number', example: 4 },
  }),
  TokenPair: obj({
    token: str('eyJhbGciOiJIUzI1NiIs...', {
      description: 'Alias `accessToken` (kompatibilitas)',
    }),
    accessToken: str('eyJhbGciOiJIUzI1NiIs...'),
    refreshToken: str('DZx_KN3x...', {
      description: 'Opaque, sekali pakai. Selalu simpan yang terbaru.',
    }),
    tokenType: str('Bearer'),
    expiresIn: int(3600, { description: 'Detik' }),
  }),
  AuthResponse: {
    allOf: [
      obj({ message: str('Login berhasil') }),
      ref('TokenPair'),
      obj({ user: ref('AuthUser') }),
    ],
  },

  // ───────────────────────── Lomba ─────────────────────────
  Competition: obj({
    id: int(2),
    title: str('GarudaHacks 6.0 International Hackathon'),
    organizer: str('Garuda HQ Foundation'),
    category: str('Software Development'),
    level: str('Internasional'),
    description: str('Hackathon 36 jam terbesar di Indonesia.'),
    requirements: arrayOf(str('Mahasiswa aktif dari seluruh fakultas/jurusan')),
    requiredSkills: arrayOf(str('React')),
    prizePool: nullable(str('Rp 75.000.000 + Cloud Credits')),
    registrationUrl: nullable(str('https://garudahacks.com')),
    posterUrl: nullable(
      str('https://images.unsplash.com/photo-1504384308090-c894fdcc538d?w=800'),
    ),
    deadline: dateTime(),
    teamSizeMin: int(2),
    teamSizeMax: int(4),
    createdById: nullable(int(2)),
    createdAt: dateTime(),
    updatedAt: dateTime(),
    daysRemaining: int(2),
    hoursRemaining: int(36),
    isUrgent: bool(true),
    isExpired: bool(false),
    urgencyColor: {
      type: 'string',
      enum: ['red', 'goldenrod', 'gray'],
      example: 'red',
      description:
        '`red` = deadline < 3 hari, `goldenrod` = normal, `gray` = kedaluwarsa',
    },
    isSaved: {
      type: 'boolean',
      example: false,
      description: 'Hanya bermakna bila request membawa token',
    },
  }),
  SavedCompetition: {
    allOf: [ref('Competition'), obj({ savedId: int(1), savedAt: dateTime() })],
  },
  CompetitionList: obj({
    data: arrayOf(ref('Competition')),
    meta: ref('PaginationMeta'),
  }),
  CategorySummary: obj({
    total: int(4),
    categories: arrayOf(obj({ name: str('UI/UX'), count: int(1) })),
  }),
  SaveResult: obj({
    message: str('Lomba berhasil disimpan'),
    competitionId: int(1),
    isSaved: bool(true),
  }),
  Recommendation: {
    allOf: [
      ref('PublicUser'),
      obj({
        matchedSkills: arrayOf(str('Figma')),
        matchScore: int(40, { minimum: 0, maximum: 100 }),
      }),
    ],
  },
  RecommendationResponse: obj({
    competition: obj({
      id: int(1),
      title: str('GEMASTIK XVII - Divisi UX Design'),
      category: str('UI/UX'),
      requiredSkills: arrayOf(str('Figma')),
    }),
    recommendations: arrayOf(ref('Recommendation')),
  }),

  // ───────────────────────── Matchmaking & Profil ─────────────────────────
  MatchmakingList: obj({
    data: arrayOf(ref('PublicUser')),
    meta: ref('PaginationMeta'),
  }),
  MatchmakingFilters: obj({
    faculties: arrayOf(str('Fakultas Informatika (FIF)')),
    skills: arrayOf(str('Figma')),
    roleGroups: arrayOf(str('Hacker')),
    roles: arrayOf(str('Hipster / UI/UX Designer')),
  }),
  Collaboration: obj({
    competitionId: int(1),
    competitionTitle: str('GEMASTIK XVII - Divisi UX Design'),
    competitionCategory: str('UI/UX'),
    deadline: dateTime(),
    status: {
      type: 'string',
      enum: ['active', 'completed'],
      example: 'active',
    },
    leaderId: int(1),
    myRole: str('Ketua Tim'),
    teammates: arrayOf(
      obj({
        id: int(2),
        name: str('Sarah Putri Wijaya'),
        faculty: str('Fakultas Ekonomi & Bisnis (FEB)'),
        avatarUrl: nullable(avatar),
        role: str('Hustler / UX Researcher & Pitching'),
      }),
    ),
  }),
  ProfilePeerReview: obj({
    id: int(1),
    rating: int(5),
    comment: str('Dimas sangat komunikatif.'),
    roleInTeam: nullable(str('UI/UX Designer')),
    createdAt: dateTime(),
    reviewerId: int(3),
    reviewerName: str('Raka Aditya'),
    reviewerFaculty: str('Fakultas Informatika (FIF)'),
    reviewerAvatarUrl: nullable(avatar),
    competitionId: int(5),
    competitionTitle: str('Hackathon Jabar Digital 2026'),
  }),
  Profile: {
    allOf: [
      ref('PublicUser'),
      obj({
        isSelf: bool(false),
        completedCompetitionsCount: int(2),
        availabilityLocked: {
          type: 'boolean',
          example: false,
          description:
            'true bila user sudah menerima undangan untuk lomba yang masih aktif (FR-4). Toggle `openToCollaborate` harus di-disable.',
        },
        reviewsCount: int(3),
        activeCollaborations: arrayOf(ref('Collaboration')),
        pastCollaborations: arrayOf(ref('Collaboration')),
        peerReviews: arrayOf(ref('ProfilePeerReview')),
      }),
      {
        type: 'object',
        description:
          'Hanya muncul bila yang melihat adalah pemilik profil (`isSelf: true`).',
        properties: {
          email: str('dimas@student.ac.id'),
          nim: nullable(str('130122001')),
          role: { type: 'string', enum: ['student', 'organizer'] },
          createdAt: dateTime(),
          updatedAt: dateTime(),
        },
      },
    ],
  },

  // ───────────────────────── Dashboard ─────────────────────────
  InvitationParty: obj({
    id: int(3),
    name: str('Raka Aditya'),
    faculty: str('Fakultas Informatika (FIF)'),
    roleTitle: nullable(str('Hacker / Fullstack Engineer')),
    avatarUrl: nullable(avatar),
    reputationScore: { type: 'number', example: 5 },
  }),
  InvitationCompetition: obj({
    id: int(2),
    title: str('GarudaHacks 6.0 International Hackathon'),
    category: str('Software Development'),
    deadline: dateTime(),
    isExpired: bool(false),
  }),
  InvitationItem: obj(
    {
      id: int(1),
      role: str('Hipster / Lead UI/UX Designer'),
      message: str('Halo Dimas! Kami membutuhkan UI/UX Designer...'),
      status: {
        type: 'string',
        enum: ['pending', 'accepted', 'rejected'],
        example: 'pending',
      },
      createdAt: dateTime(),
      respondedAt: nullable(dateTime()),
      sender: {
        ...ref('InvitationParty'),
        description: 'Ada pada `incoming`',
      },
      receiver: {
        ...ref('InvitationParty'),
        description: 'Ada pada `outgoing`',
      },
      competition: ref('InvitationCompetition'),
    },
    [
      'id',
      'role',
      'message',
      'status',
      'createdAt',
      'respondedAt',
      'competition',
    ],
  ),
  PendingReview: obj({
    teammate: obj({
      id: int(5),
      name: str('Bima Santoso'),
      faculty: str('Fakultas Rekayasa Industri (FRI)'),
      roleTitle: nullable(str('Hustler / Product Manager')),
      avatarUrl: nullable(avatar),
    }),
    roleInTeam: nullable(str('Hustler / Product Manager')),
    competition: obj({
      id: int(6),
      title: str('Business IT Case Competition (BITCOMP)'),
      category: str('Business Case'),
      deadline: dateTime(),
      isCompleted: bool(true),
    }),
    alreadyReviewed: bool(false),
    reviewId: nullable(int()),
    canReview: bool(true),
  }),
  Dashboard: obj({
    user: obj({
      id: int(1),
      name: str('Dimas Pratama'),
      email: str('dimas@student.ac.id'),
      role: str('student'),
      faculty: str('Fakultas Industri Kreatif (FIK)'),
      roleTitle: nullable(str('Hipster / UI/UX Designer')),
      avatarUrl: nullable(avatar),
      openToCollaborate: bool(true),
      availabilityLocked: bool(false),
      reputationScore: { type: 'number', example: 5 },
      completedCompetitionsCount: int(2),
    }),
    metrics: obj({
      savedCompetitionsCount: int(2),
      pendingInvitationsCount: int(2),
      reputationScore: { type: 'number', example: 5 },
      reviewsCount: int(3),
      completedCompetitionsCount: int(2),
      activeTeamsCount: int(1),
      pendingReviewsCount: int(1),
    }),
    emptyState: obj({
      isEmpty: {
        type: 'boolean',
        example: false,
        description:
          'FR-2: true bila user belum punya lomba tersimpan, undangan, maupun tim.',
      },
      message: nullable(str()),
      ctaText: str('Eksplor Lomba Sekarang'),
      ctaPath: str('/lomba'),
    }),
    savedCompetitions: arrayOf(ref('SavedCompetition')),
    recentInvitations: {
      ...arrayOf(ref('InvitationItem')),
      description: 'Maks 5 undangan masuk berstatus pending',
    },
    pendingReviews: {
      ...arrayOf(ref('PendingReview')),
      description: 'Maks 5 rekan setim yang belum dinilai',
    },
    urgentCompetitions: {
      ...arrayOf(ref('Competition')),
      description: 'Maks 3 lomba aktif dengan deadline < 3 hari',
    },
  }),

  // ───────────────────────── Undangan ─────────────────────────
  InvitationFormOptions: obj({
    competitions: arrayOf(
      obj({
        id: int(2),
        title: str('GarudaHacks 6.0 International Hackathon'),
        category: str('Software Development'),
        deadline: dateTime(),
        requiredSkills: arrayOf(str('React')),
        teamSizeMin: int(2),
        teamSizeMax: int(4),
      }),
    ),
    suggestedRoles: arrayOf(str('Hipster / UI/UX Designer')),
    messageTemplates: arrayOf(
      obj({
        id: str('template-standard'),
        label: str('Template Formal Standar'),
        template: str(
          'Halo {receiverName}! Saya melihat portofolio dan keahlian kamu di SobatPodium sangat sesuai ... sebagai {role}?',
        ),
      }),
    ),
  }),
  Inbox: obj({
    summary: obj({
      pendingIncomingCount: int(2),
      pendingOutgoingCount: int(0),
      acceptedCount: int(3),
    }),
    incoming: arrayOf(ref('InvitationItem')),
    outgoing: arrayOf(ref('InvitationItem')),
  }),
  Invitation: obj({
    id: int(1),
    senderId: int(3),
    receiverId: int(1),
    competitionId: int(2),
    role: str('Hipster / Lead UI/UX Designer'),
    message: str('Halo Dimas!...'),
    status: { type: 'string', enum: ['pending', 'accepted', 'rejected'] },
    createdAt: dateTime(),
    respondedAt: nullable(dateTime()),
  }),
  InvitationRespondResult: obj({
    message: str(
      'Undangan diterima. Status Open to Collaborate otomatis dinonaktifkan.',
    ),
    invitation: ref('Invitation'),
    receiverOpenToCollaborateDisabled: bool(true),
    autoRejectedInvitationsCount: int(0),
    cancelledOutgoingInvitationsCount: int(0),
  }),

  // ───────────────────────── Rapor Kolaborasi ─────────────────────────
  ReviewsOfUser: obj({
    summary: obj({
      totalReviews: int(3),
      averageRating: { type: 'number', example: 5 },
      ratingBreakdown: obj({
        '1': int(0),
        '2': int(0),
        '3': int(0),
        '4': int(0),
        '5': int(3),
      }),
    }),
    reviews: arrayOf(
      obj({
        id: int(1),
        rating: int(5),
        comment: str('Dimas sangat komunikatif.'),
        roleInTeam: nullable(str('UI/UX Designer')),
        createdAt: dateTime(),
        reviewer: obj({
          id: int(3),
          name: str('Raka Aditya'),
          faculty: str('Fakultas Informatika (FIF)'),
          avatarUrl: nullable(avatar),
        }),
        competition: obj({
          id: int(5),
          title: str('Hackathon Jabar Digital 2026'),
        }),
      }),
    ),
  }),
  ReviewCreated: obj({
    message: str('Rapor Kolaborasi berhasil disimpan'),
    review: obj({
      id: int(9),
      reviewerId: int(1),
      revieweeId: int(5),
      competitionId: int(6),
      roleInTeam: nullable(str('Product Manager')),
      rating: int(5),
      comment: str('PM yang solid, PRD rapi dan tepat waktu.'),
      createdAt: dateTime(),
    }),
    newReputationScore: { type: 'number', example: 4.5 },
  }),
  Health: obj({
    name: str('SobatPodium API'),
    status: str('ok'),
    docs: str('/api/swagger'),
  }),
};
