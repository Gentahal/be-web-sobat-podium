import { z } from 'zod';

export const createPeerReviewSchema = z.object({
  revieweeId: z
    .number({ error: 'Rekan tim yang dinilai (revieweeId) wajib dipilih' })
    .int()
    .positive('revieweeId wajib berupa angka positif'),
  competitionId: z
    .number({ error: 'Lomba (competitionId) wajib dipilih' })
    .int()
    .positive('competitionId wajib berupa angka positif'),
  roleInTeam: z.string().trim().max(100).optional(),
  rating: z
    .number({ error: 'Rating wajib diisi' })
    .int('Rating harus bilangan bulat')
    .min(1, 'Rating minimal 1 bintang')
    .max(5, 'Rating maksimal 5 bintang'),
  comment: z
    .string({ error: 'Ulasan kolaborasi wajib diisi' })
    .trim()
    .min(5, 'Ulasan minimal 5 karakter')
    .max(1000, 'Ulasan maksimal 1000 karakter'),
});

export type CreatePeerReviewDto = z.infer<typeof createPeerReviewSchema>;
