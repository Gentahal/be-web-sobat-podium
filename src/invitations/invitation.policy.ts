import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../common/user.serializer.js';

/** US-06: Siapa yang boleh menindaklanjuti sebuah undangan */
@Policy()
export class InvitationPolicy {
  /** Hanya penerima undangan yang boleh Terima/Tolak */
  respond(user: AuthUser | null, invitation: { receiverId: number }): boolean {
    return user?.id === invitation.receiverId;
  }

  /** Hanya pengirim undangan yang boleh membatalkan */
  cancel(user: AuthUser | null, invitation: { senderId: number }): boolean {
    return user?.id === invitation.senderId;
  }
}
