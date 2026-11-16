import { z } from 'zod';

export const createInvitationSchema = z.object({
  senderId: z.number().int().positive('senderId wajib berupa angka positif'),
  receiverId: z.number().int().positive('receiverId wajib berupa angka positif'),
  competitionId: z
    .number()
    .int()
    .positive('Lomba (competitionId) wajib dipilih'),
  role: z
    .string({ error: 'Peran dalam tim wajib diisi' })
    .min(2, 'Peran minimal 2 karakter'),
  message: z
    .string({ error: 'Pesan undangan formal wajib diisi' })
    .min(5, 'Pesan undangan minimal 5 karakter'),
});

export type CreateInvitationDto = z.infer<typeof createInvitationSchema>;

export const respondInvitationSchema = z.object({
  status: z.enum(['accepted', 'rejected'], {
    error: 'Status respon harus accepted atau rejected',
  }),
});

export type RespondInvitationDto = z.infer<typeof respondInvitationSchema>;

