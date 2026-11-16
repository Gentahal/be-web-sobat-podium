import { relations } from 'drizzle-orm';
import {
  boolean,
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

/**
 * Users table (Mahasiswa & Pengurus Organisasi/BEM)
 * Mendukung US-01 (Auth), US-02 (Dashboard), US-04 (Skill & Profile), US-05 (Matchmaking), FR-4 (Availability Toggle)
 */
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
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
  completedCompetitionsCount: integer('completed_competitions_count')
    .notNull()
    .default(0),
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
export const competitions = pgTable('competitions', {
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
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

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
 * Invitations (Undangan Kolaborasi Formal) table
 * Mendukung US-06 (Pilih Lomba, Peran, Terima/Tolak di /inbox) & FR-4 (Terima -> disable Open to Collaborate)
 */
export const invitations = pgTable('invitations', {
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
});

/**
 * Peer Reviews (Rapor Kolaborasi) table
 * Mendukung US-07 (Penilaian rekan setim pasca-lomba bintang 1-5 & teks ulasan di profil publik)
 */
export const peerReviews = pgTable('peer_reviews', {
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
});

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  savedCompetitions: many(savedCompetitions),
  sentInvitations: many(invitations, { relationName: 'sender' }),
  receivedInvitations: many(invitations, { relationName: 'receiver' }),
  reviewsGiven: many(peerReviews, { relationName: 'reviewer' }),
  reviewsReceived: many(peerReviews, { relationName: 'reviewee' }),
}));

export const competitionsRelations = relations(competitions, ({ many }) => ({
  savedByUsers: many(savedCompetitions),
  invitations: many(invitations),
  peerReviews: many(peerReviews),
}));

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

