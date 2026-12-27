import { z } from 'zod';
import { paginationQuerySchema } from '../common/pagination.js';

/** Validasi query `GET /matchmaking` (peran DTO pada materi). */
export const matchmakingQuerySchema = z.object({
  skill: z.string().trim().optional(),
  faculty: z.string().trim().optional(),
  role: z.string().trim().optional(),
  search: z.string().trim().optional(),
  openOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  ...paginationQuerySchema,
});

export type MatchmakingQuery = z.infer<typeof matchmakingQuerySchema>;
