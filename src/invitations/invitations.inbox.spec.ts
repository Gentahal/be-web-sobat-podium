import { describe, expect, it } from 'vitest';
import { inboxQuerySchema } from './invitations.schemas.js';
import { InvitationsService } from './invitations.service.js';

describe('GET /invitations?type=sent&competitionId=... filter', () => {
  it('parses type, competitionId, and status query parameters', () => {
    expect(
      inboxQuerySchema.parse({
        type: 'sent',
        competitionId: '3',
        status: 'pending',
      }),
    ).toEqual({
      type: 'sent',
      competitionId: 3,
      status: 'pending',
    });
  });

  it('skips incoming query when type=sent and exposes summary.pendingReceiverIds', async () => {
    let selectCalls = 0;
    const outgoingRows = [
      {
        id: 10,
        role: 'Hacker / Dev',
        message: 'Yuk gabung!',
        status: 'pending',
        createdAt: new Date(),
        respondedAt: null,
        receiver: {
          id: 5,
          name: 'Raka',
          faculty: 'FIF',
          roleTitle: 'Hacker',
          avatarUrl: null,
          reputationScore: '4.90',
        },
        competition: {
          id: 3,
          title: 'GEMASTIK',
          category: 'UI/UX',
          deadline: new Date(Date.now() + 86_400_000),
        },
      },
      {
        id: 11,
        role: 'Hustler',
        message: 'Yuk!',
        status: 'accepted',
        createdAt: new Date(),
        respondedAt: new Date(),
        receiver: {
          id: 6,
          name: 'Sarah',
          faculty: 'FEB',
          roleTitle: 'Hustler',
          avatarUrl: null,
          reputationScore: '5.00',
        },
        competition: {
          id: 3,
          title: 'GEMASTIK',
          category: 'UI/UX',
          deadline: new Date(Date.now() + 86_400_000),
        },
      },
    ];

    const db = {
      select: () => {
        selectCalls += 1;
        return {
          from: () => ({
            innerJoin: () => ({
              innerJoin: () => ({
                where: () => ({
                  orderBy: async () => outgoingRows,
                }),
              }),
            }),
          }),
        };
      },
    };

    const service = new InvitationsService(db as never, {} as never, {} as never);
    const res = await service.getInbox(1, {
      type: 'sent',
      competitionId: 3,
      status: 'pending',
    });

    expect(selectCalls).toBe(1);
    expect(res.incoming).toEqual([]);
    expect(res.outgoing).toHaveLength(1);
    expect(res.outgoing[0].receiver.id).toBe(5);
    expect(res.summary.pendingReceiverIds).toEqual([5]);
    expect(res.summary.pendingOutgoingCount).toBe(1);
  });
});
