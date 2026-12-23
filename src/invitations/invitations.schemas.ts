import { z } from 'zod';

export const createInvitationSchema = z.object({
  receiverId: z
    .number({ error: 'receiverId wajib berupa angka' })
    .int()
    .positive('receiverId wajib berupa angka positif'),
  competitionId: z
    .number({ error: 'Lomba (competitionId) wajib dipilih' })
    .int()
    .positive('Lomba (competitionId) wajib dipilih'),
  role: z
    .string({ error: 'Peran dalam tim wajib diisi' })
    .trim()
    .min(2, 'Peran minimal 2 karakter')
    .max(100, 'Peran maksimal 100 karakter'),
  message: z
    .string({ error: 'Pesan undangan formal wajib diisi' })
    .trim()
    .min(5, 'Pesan undangan minimal 5 karakter')
    .max(1000, 'Pesan undangan maksimal 1000 karakter'),
});

export type CreateInvitationDto = z.infer<typeof createInvitationSchema>;

export const respondInvitationSchema = z.object({
  status: z.enum(['accepted', 'rejected'], {
    error: 'Status respon harus accepted atau rejected',
  }),
});

export type RespondInvitationDto = z.infer<typeof respondInvitationSchema>;

export const inboxQuerySchema = z.object({
  status: z
    .enum(['pending', 'accepted', 'rejected'], {
      error: 'status harus pending, accepted, atau rejected',
    })
    .optional(),
  type: z
    .enum(['incoming', 'received', 'outgoing', 'sent'], {
      error: 'type harus incoming, received, outgoing, atau sent',
    })
    .optional(),
  competitionId: z.coerce
    .number({ error: 'competitionId harus berupa angka positif' })
    .int()
    .positive('competitionId harus berupa angka positif')
    .optional(),
});

export type InboxQuery = z.infer<typeof inboxQuerySchema>;
