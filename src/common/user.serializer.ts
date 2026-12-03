import type * as schema from '../database/schema.js';

export type UserRow = typeof schema.users.$inferSelect;

/**
 * Pengguna yang sedang login (hasil verifikasi JWT), tanpa password hash.
 * Dipakai oleh `@CurrentUser()` dan policy authorization.
 */
export type AuthUser = ReturnType<typeof toAuthUser>;

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
  }
}

/** Profil lengkap milik sendiri (termasuk email, NIM, role). */
export function toAuthUser(user: UserRow) {
  const { passwordHash: _passwordHash, ...safeUser } = user;
  return {
    ...safeUser,
    reputationScore: Number(user.reputationScore),
  };
}

/**
 * Kartu profil publik (Matchmaking, rekomendasi, profil orang lain).
 * Email & NIM tidak ditampilkan ke pengguna lain (privasi).
 */
export function toPublicUser(user: UserRow) {
  return {
    id: user.id,
    name: user.name,
    faculty: user.faculty,
    major: user.major,
    roleTitle: user.roleTitle,
    bio: user.bio,
    avatarUrl: user.avatarUrl,
    skills: user.skills,
    portfolioLinks: user.portfolioLinks,
    openToCollaborate: user.openToCollaborate,
    reputationScore: Number(user.reputationScore),
  };
}
