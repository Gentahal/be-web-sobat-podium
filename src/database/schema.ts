import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface PortfolioLinks {
  github?: string;
  behance?: string;
  linkedin?: string;
  website?: string;
}

export type InvitationStatus = 'pending' | 'accepted' | 'rejected';

export type TeamStatus = 'recruiting' | 'full' | 'locked';

/**
 * student   = Mahasiswa (Primary User, persona Dimas)
 * organizer = Pengurus Organisasi/BEM (Secondary User, persona Sarah) — boleh mengelola data lomba
 */
export type UserRole = 'student' | 'organizer';

/**
 * Users table (Mahasiswa & Pengurus Organisasi/BEM)
 * Mendukung US-01 (Auth), US-02 (Dashboard), US-04 (Skill & Profile), US-05 (Matchmaking), FR-4 (Availability Toggle)
 */
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').$type<UserRole>().notNull().default('student'),
  nim: text('nim'),
  faculty: text('faculty').notNull(),
  major: text('major'),
  roleTitle: text('role_title').default('Mahasiswa'),
  bio: text('bio'),
  avatarUrl: text('avatar_url'),
  skills: jsonb('skills').$type<string[]>().notNull().default([]),
  portfolioLinks: jsonb('portfolio_links')
    .$type<PortfolioLinks>()
    .notNull()
    .default({}),
  openToCollaborate: boolean('open_to_collaborate').notNull().default(true),
  reputationScore: numeric('reputation_score', { precision: 3, scale: 2 })
    .notNull()
    .default('0.00'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

/**
 * Competitions (Lomba) table
 * Mendukung US-03 (Aggregator Feed sorted by nearest deadline, Quick Filter Chips, Countdown Timer) & Detail Lomba
 */
export const competitions = pgTable(
  'competitions',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull(),
    organizer: text('organizer').notNull(),
    category: text('category').notNull(),
    level: text('level').notNull().default('Nasional'),
    description: text('description').notNull(),
    requirements: jsonb('requirements').$type<string[]>().notNull().default([]),
    requiredSkills: jsonb('required_skills')
      .$type<string[]>()
      .notNull()
      .default([]),
    prizePool: text('prize_pool'),
    registrationUrl: text('registration_url'),
    posterUrl: text('poster_url'),
    deadline: timestamp('deadline', { withTimezone: true }).notNull(),
    teamSizeMin: integer('team_size_min').notNull().default(1),
    teamSizeMax: integer('team_size_max').notNull().default(3),
    /** Pengurus Organisasi/BEM yang mempublikasikan lomba ini */
    createdById: integer('created_by_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('competitions_deadline_idx').on(table.deadline),
    index('competitions_category_idx').on(table.category),
  ],
);

/**
 * Saved Competitions table
 * Mendukung US-02 (Metrik lomba tersimpan di Dashboard)
 */
export const savedCompetitions = pgTable(
  'saved_competitions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    competitionId: integer('competition_id')
      .notNull()
      .references(() => competitions.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('saved_competitions_user_comp_idx').on(
      table.userId,
      table.competitionId,
    ),
  ],
);

/**
 * Teams (Ruang Rekrutmen & Formasi Tim) table
 * Menyimpan nama tim, deskripsi ruang rekrutmen, peran terbuka, skill yang dicari,
 * dan status formasi per (ketua, lomba).
 */
export const teams = pgTable(
  'teams',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description'),
    competitionId: integer('competition_id')
      .notNull()
      .references(() => competitions.id, { onDelete: 'cascade' }),
    leaderId: integer('leader_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    openRoles: jsonb('open_roles').$type<string[]>().notNull().default([]),
    requiredSkills: jsonb('required_skills')
      .$type<string[]>()
      .notNull()
      .default([]),
    status: text('status').$type<TeamStatus>().notNull().default('recruiting'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('teams_competition_idx').on(table.competitionId),
    index('teams_leader_idx').on(table.leaderId),
    uniqueIndex('teams_leader_competition_idx').on(
      table.leaderId,
      table.competitionId,
    ),
  ],
);

/**
 * Team Join Requests (Lamaran Bergabung ke Tim — Join Request dua arah) table
 * Memungkinkan mahasiswa melamar ke ruang rekrutmen tim yang berstatus `recruiting`.
 */
export const teamJoinRequests = pgTable(
  'team_join_requests',
  {
    id: serial('id').primaryKey(),
    teamId: integer('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    applicantId: integer('applicant_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    message: text('message').notNull(),
    status: text('status')
      .$type<InvitationStatus>()
      .notNull()
      .default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
  },
  (table) => [
    index('team_join_requests_team_idx').on(table.teamId),
    index('team_join_requests_applicant_idx').on(table.applicantId),
    // Satu lamaran pending per (tim, pelamar): mencegah spam lamaran ganda
    uniqueIndex('team_join_requests_pending_unique_idx')
      .on(table.teamId, table.applicantId)
      .where(sql`${table.status} = 'pending'`),
  ],
);

/**
 * Invitations (Undangan Kolaborasi Formal) table
 * Mendukung US-06 (Pilih Lomba, Peran, Terima/Tolak di /inbox) & FR-4 (Terima -> disable Open to Collaborate)
 */
export const invitations = pgTable(
  'invitations',
  {
    id: serial('id').primaryKey(),
    senderId: integer('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    receiverId: integer('receiver_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    competitionId: integer('competition_id')
      .notNull()
      .references(() => competitions.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    message: text('message').notNull(),
    status: text('status')
      .$type<InvitationStatus>()
      .notNull()
      .default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
  },
  (table) => [
    index('invitations_sender_idx').on(table.senderId),
    index('invitations_receiver_idx').on(table.receiverId),
    index('invitations_competition_idx').on(table.competitionId),
    // Satu undangan pending per (pengirim, penerima, lomba): mencegah spam undangan ganda
    uniqueIndex('invitations_pending_unique_idx')
      .on(table.senderId, table.receiverId, table.competitionId)
      .where(sql`${table.status} = 'pending'`),
  ],
);

/**
 * Peer Reviews (Rapor Kolaborasi) table
 * Mendukung US-07 (Penilaian rekan setim pasca-lomba bintang 1-5 & teks ulasan di profil publik)
 */
export const peerReviews = pgTable(
  'peer_reviews',
  {
    id: serial('id').primaryKey(),
    reviewerId: integer('reviewer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    revieweeId: integer('reviewee_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    competitionId: integer('competition_id').references(() => competitions.id, {
      onDelete: 'set null',
    }),
    roleInTeam: text('role_in_team'),
    rating: integer('rating').notNull(),
    comment: text('comment').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('peer_reviews_reviewee_idx').on(table.revieweeId),
    // Satu penilaian per (penilai, yang dinilai, lomba): anti manipulasi reputasi
    uniqueIndex('peer_reviews_unique_idx').on(
      table.reviewerId,
      table.revieweeId,
      table.competitionId,
    ),
  ],
);

/**
 * Refresh token (TokenService dari @nestjs/authentication).
 * Disimpan dalam bentuk hash SHA-256; setiap rotasi tetap dalam satu "family" login.
 */
export const authRefreshTokens = pgTable(
  'auth_refresh_tokens',
  {
    id: text('id').primaryKey(),
    familyId: text('family_id').notNull(),
    userId: text('user_id').notNull(),
    claims: jsonb('claims').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    familyExpiresAt: timestamp('family_expires_at', {
      withTimezone: true,
    }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
  },
  (table) => [
    index('auth_refresh_tokens_family_idx').on(table.familyId),
    index('auth_refresh_tokens_user_idx').on(table.userId),
  ],
);

/** Family refresh token yang sudah dicabut (logout / reuse terdeteksi). */
export const authRevokedTokenFamilies = pgTable('auth_revoked_token_families', {
  familyId: text('family_id').primaryKey(),
  revokedAt: timestamp('revoked_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  savedCompetitions: many(savedCompetitions),
  ledTeams: many(teams),
  teamJoinRequests: many(teamJoinRequests),
  sentInvitations: many(invitations, { relationName: 'sender' }),
  receivedInvitations: many(invitations, { relationName: 'receiver' }),
  reviewsGiven: many(peerReviews, { relationName: 'reviewer' }),
  reviewsReceived: many(peerReviews, { relationName: 'reviewee' }),
}));

export const competitionsRelations = relations(
  competitions,
  ({ one, many }) => ({
    createdBy: one(users, {
      fields: [competitions.createdById],
      references: [users.id],
    }),
    savedByUsers: many(savedCompetitions),
    teams: many(teams),
    invitations: many(invitations),
    peerReviews: many(peerReviews),
  }),
);

export const teamsRelations = relations(teams, ({ one, many }) => ({
  leader: one(users, {
    fields: [teams.leaderId],
    references: [users.id],
  }),
  competition: one(competitions, {
    fields: [teams.competitionId],
    references: [competitions.id],
  }),
  joinRequests: many(teamJoinRequests),
}));

export const teamJoinRequestsRelations = relations(
  teamJoinRequests,
  ({ one }) => ({
    team: one(teams, {
      fields: [teamJoinRequests.teamId],
      references: [teams.id],
    }),
    applicant: one(users, {
      fields: [teamJoinRequests.applicantId],
      references: [users.id],
    }),
  }),
);

export const savedCompetitionsRelations = relations(
  savedCompetitions,
  ({ one }) => ({
    user: one(users, {
      fields: [savedCompetitions.userId],
      references: [users.id],
    }),
    competition: one(competitions, {
      fields: [savedCompetitions.competitionId],
      references: [competitions.id],
    }),
  }),
);

export const invitationsRelations = relations(invitations, ({ one }) => ({
  sender: one(users, {
    fields: [invitations.senderId],
    references: [users.id],
    relationName: 'sender',
  }),
  receiver: one(users, {
    fields: [invitations.receiverId],
    references: [users.id],
    relationName: 'receiver',
  }),
  competition: one(competitions, {
    fields: [invitations.competitionId],
    references: [competitions.id],
  }),
}));

export const peerReviewsRelations = relations(peerReviews, ({ one }) => ({
  reviewer: one(users, {
    fields: [peerReviews.reviewerId],
    references: [users.id],
    relationName: 'reviewer',
  }),
  reviewee: one(users, {
    fields: [peerReviews.revieweeId],
    references: [users.id],
    relationName: 'reviewee',
  }),
  competition: one(competitions, {
    fields: [peerReviews.competitionId],
    references: [competitions.id],
  }),
}));
