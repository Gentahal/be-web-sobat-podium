import { z } from 'zod';
import { httpUrl } from '../common/http-url.js';
import { paginationQuerySchema } from '../common/pagination.js';

const booleanQuery = z
  .enum(['true', 'false'])
  .optional()
  .transform((v) => v === 'true');

const commaListQuery = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((value) => {
    if (!value) return undefined;
    const raw = Array.isArray(value) ? value : [value];
    const items = [
      ...new Set(
        raw
          .flatMap((v) => v.split(','))
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ];
    return items.length > 0 ? items : undefined;
  });

export const listCompetitionsQuerySchema = z.object({
  category: z.string().trim().optional(),
  level: z.string().trim().optional(),
  search: z.string().trim().optional(),
  urgentOnly: booleanQuery,
  /** Default false: lomba yang sudah lewat deadline disembunyikan dari feed */
  includeExpired: booleanQuery,
  ...paginationQuerySchema,
});

export type ListCompetitionsQuery = z.infer<typeof listCompetitionsQuerySchema>;

export const recommendationsQuerySchema = z.object({
  openOnly: booleanQuery,
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
  /** Daftar skill kustom dipisah koma, mis. ?skills=React,Figma */
  skills: commaListQuery,
  /** Filter peran kandidat, mis. ?role=Hacker */
  role: z.string().trim().min(1).optional(),
});

export type RecommendationsQuery = z.infer<typeof recommendationsQuerySchema>;

const competitionBaseSchema = z.object({
  title: z.string().trim().min(3, 'Judul lomba minimal 3 karakter'),
  organizer: z.string().trim().min(2, 'Penyelenggara wajib diisi'),
  category: z.string().trim().min(2, 'Kategori lomba wajib diisi'),
  level: z.string().trim().min(2).optional().default('Nasional'),
  description: z.string().trim().min(10, 'Deskripsi lomba minimal 10 karakter'),
  requirements: z.array(z.string().trim().min(1)).optional().default([]),
  requiredSkills: z.array(z.string().trim().min(1)).optional().default([]),
  prizePool: z.string().trim().optional(),
  registrationUrl: httpUrl('Format URL pendaftaran tidak valid').optional(),
  posterUrl: httpUrl('Format URL poster tidak valid').optional(),
  deadline: z.iso.datetime({
    offset: true,
    error: 'Format deadline harus ISO-8601 datetime',
  }),
  teamSizeMin: z.number().int().min(1).max(20).optional().default(1),
  teamSizeMax: z.number().int().min(1).max(20).optional().default(3),
});

export const createCompetitionSchema = competitionBaseSchema
  .refine((d) => d.teamSizeMin <= d.teamSizeMax, {
    path: ['teamSizeMax'],
    message: 'teamSizeMax harus lebih besar atau sama dengan teamSizeMin',
  })
  .refine((d) => new Date(d.deadline).getTime() > Date.now(), {
    path: ['deadline'],
    message: 'Deadline lomba harus di masa depan',
  });

export type CreateCompetitionDto = z.infer<typeof createCompetitionSchema>;

export const updateCompetitionSchema = z
  .object({
    title: competitionBaseSchema.shape.title,
    organizer: competitionBaseSchema.shape.organizer,
    category: competitionBaseSchema.shape.category,
    level: z.string().trim().min(2),
    description: competitionBaseSchema.shape.description,
    requirements: z.array(z.string().trim().min(1)),
    requiredSkills: z.array(z.string().trim().min(1)),
    prizePool: z.string().trim().nullable(),
    registrationUrl: httpUrl('Format URL pendaftaran tidak valid').nullable(),
    posterUrl: httpUrl('Format URL poster tidak valid').nullable(),
    deadline: competitionBaseSchema.shape.deadline,
    teamSizeMin: z.number().int().min(1).max(20),
    teamSizeMax: z.number().int().min(1).max(20),
  })
  .partial()
  .refine(
    (d) =>
      d.teamSizeMin === undefined ||
      d.teamSizeMax === undefined ||
      d.teamSizeMin <= d.teamSizeMax,
    {
      path: ['teamSizeMax'],
      message: 'teamSizeMax harus lebih besar atau sama dengan teamSizeMin',
    },
  )
  .refine(
    (d) =>
      d.deadline === undefined || new Date(d.deadline).getTime() > Date.now(),
    { path: ['deadline'], message: 'Deadline lomba harus di masa depan' },
  );

export type UpdateCompetitionDto = z.infer<typeof updateCompetitionSchema>;
