import { z } from 'zod';

export const createCompetitionSchema = z.object({
  title: z.string().min(3, 'Judul lomba minimal 3 karakter'),
  organizer: z.string().min(2, 'Penyelenggara wajib diisi'),
  category: z.string().min(2, 'Kategori lomba wajib diisi'),
  level: z.string().optional().default('Nasional'),
  description: z.string().min(10, 'Deskripsi lomba minimal 10 karakter'),
  requirements: z.array(z.string()).optional().default([]),
  requiredSkills: z.array(z.string()).optional().default([]),
  prizePool: z.string().optional(),
  registrationUrl: z.string().url().optional(),
  posterUrl: z.string().url().optional(),
  deadline: z.iso.datetime({ error: 'Format deadline harus ISO-8601 datetime' }),
  teamSizeMin: z.number().int().min(1).optional().default(1),
  teamSizeMax: z.number().int().min(1).optional().default(3),
});

export type CreateCompetitionDto = z.infer<typeof createCompetitionSchema>;

export const updateCompetitionSchema = createCompetitionSchema.partial();

export type UpdateCompetitionDto = z.infer<typeof updateCompetitionSchema>;

export const saveCompetitionSchema = z.object({
  userId: z.number().int().positive('userId wajib berupa angka positif'),
});

export type SaveCompetitionDto = z.infer<typeof saveCompetitionSchema>;
