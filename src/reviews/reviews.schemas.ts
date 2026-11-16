import { z } from 'zod';

export const createPeerReviewSchema = z.object({
  reviewerId: z.number().int().positive('reviewerId wajib diisi'),
  revieweeId: z.number().int().positive('revieweeId wajib diisi'),
  competitionId: z.number().int().positive().optional(),
  roleInTeam: z.string().optional(),
  rating: z
    .number()
    .int()
    .min(1, 'Rating minimal 1 bintang')
    .max(5, 'Rating maksimal 5 bintang'),
  comment: z
    .string({ error: 'Ulasan kolaborasi wajib diisi' })
    .min(5, 'Ulasan minimal 5 karakter'),
});

export type CreatePeerReviewDto = z.infer<typeof createPeerReviewSchema>;

