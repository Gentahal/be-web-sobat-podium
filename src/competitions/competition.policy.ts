import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../common/user.serializer.js';

/**
 * Hak kelola data lomba (Secondary User: Pengurus Organisasi/BEM).
 */
@Policy()
export class CompetitionPolicy {
  /** Hanya akun ber-role `organizer` yang boleh mempublikasikan lomba */
  create(user: AuthUser | null): boolean {
    return user?.role === 'organizer';
  }

  /** Organizer hanya boleh mengubah/menghapus lomba yang ia publikasikan */
  manage(
    user: AuthUser | null,
    competition: { createdById: number | null },
  ): boolean {
    return (
      user?.role === 'organizer' &&
      (competition.createdById === null || competition.createdById === user.id)
    );
  }
}
