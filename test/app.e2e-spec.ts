/**
 * Test e2e SobatPodium.
 *
 * Membutuhkan database PostgreSQL KHUSUS TEST yang sudah di-migrate & di-seed
 * (npm run db:push && npm run db:seed) serta JWT_SECRET. Test ini membuat data
 * baru (akun signup acak), jadi jangan arahkan ke database production.
 *
 *   DATABASE_URL=postgresql://.../sobatpodium_test JWT_SECRET=... npm run test:e2e
 */
import { Test, type TestingModule } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

describe('SobatPodium API (e2e)', () => {
  let app: INestApplication<App>;

  type Session = {
    accessToken: string;
    refreshToken: string;
    user: { id: number };
  };
  // Sesi di-cache per email agar tidak menabrak rate limit login (10/menit)
  const sessions = new Map<string, Session>();
  const login = async (email: string, fresh = false) => {
    const cached = sessions.get(email);
    if (cached && !fresh) {
      return cached;
    }
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password: 'password123' })
      .expect(200);
    const session = res.body as Session;
    sessions.set(email, session);
    return session;
  };

  const signup = async (name: string) => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({
        name,
        email: `e2e.${name.toLowerCase()}.${Date.now()}@student.ac.id`,
        password: 'password123',
        faculty: 'FIF',
      })
      .expect(201);
    return res.body as Session;
  };

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  const findCompetition = async (title: string) => {
    const res = await request(app.getHttpServer())
      .get('/api/lomba')
      .query({ search: title, includeExpired: 'true' })
      .expect(200);
    const comp = (res.body.data as { id: number; title: string }[]).find((c) =>
      c.title.includes(title),
    );
    expect(comp).toBeDefined();
    return comp!;
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET / health check tanpa login', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect((res) => expect(res.body.status).toBe('ok'));
  });

  it('menolak request tanpa token (401)', () => {
    return request(app.getHttpServer()).get('/api/dashboard').expect(401);
  });

  it('menolak token palsu yang tidak ditandatangani (401)', () => {
    const forged = `sp_${Buffer.from('{"sub":1,"email":"x"}').toString('base64url')}`;
    return request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${forged}`)
      .expect(401);
  });

  it('FR-1: error validasi per field', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'bukan-email', password: '' })
      .expect(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'email' }),
        expect.objectContaining({ field: 'password' }),
      ]),
    );
  });

  it('feed lomba publik: tanpa lomba kedaluwarsa & terurut deadline', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/lomba')
      .expect(200);
    const deadlines = res.body.data.map((c: { deadline: string }) =>
      new Date(c.deadline).getTime(),
    );
    expect(
      res.body.data.every((c: { isExpired: boolean }) => !c.isExpired),
    ).toBe(true);
    expect([...deadlines].sort((a, b) => a - b)).toEqual(deadlines);
    expect(res.body.meta).toMatchObject({ page: 1 });
  });

  it('signup → dashboard empty state → me', async () => {
    const email = `e2e.${Date.now()}@student.ac.id`;
    const signup = await request(app.getHttpServer())
      .post('/api/auth/signup')
      .send({
        name: 'E2E User',
        email,
        password: 'password123',
        faculty: 'FIF',
      })
      .expect(201);
    expect(signup.body.user.passwordHash).toBeUndefined();

    const dashboard = await request(app.getHttpServer())
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${signup.body.accessToken}`)
      .expect(200);
    expect(dashboard.body.emptyState.isEmpty).toBe(true);
  });

  it('mahasiswa tidak boleh membuat lomba (403), organizer boleh', async () => {
    const payload = {
      title: 'Lomba E2E',
      organizer: 'BEM',
      category: 'UI/UX',
      description: 'Deskripsi lomba e2e yang cukup panjang',
      deadline: new Date(Date.now() + 10 * 86_400_000).toISOString(),
    };
    const dimas = await login('dimas@student.ac.id');
    await request(app.getHttpServer())
      .post('/api/lomba')
      .set('Authorization', `Bearer ${dimas.accessToken}`)
      .send(payload)
      .expect(403);

    const sarah = await login('sarah@student.ac.id');
    const created = await request(app.getHttpServer())
      .post('/api/lomba')
      .set('Authorization', `Bearer ${sarah.accessToken}`)
      .send(payload)
      .expect(201);
    await request(app.getHttpServer())
      .delete(`/api/lomba/${created.body.id}`)
      .set('Authorization', `Bearer ${sarah.accessToken}`)
      .expect(200);
  });

  it('hanya penerima yang boleh merespon undangan (403)', async () => {
    const dimas = await login('dimas@student.ac.id');
    const inbox = await request(app.getHttpServer())
      .get('/api/inbox')
      .set('Authorization', `Bearer ${dimas.accessToken}`)
      .expect(200);
    const target = inbox.body.incoming[0];
    expect(target).toBeDefined();

    const nadia = await login('nadia@student.ac.id');
    await request(app.getHttpServer())
      .patch(`/api/invitations/${target.id}/respond`)
      .set('Authorization', `Bearer ${nadia.accessToken}`)
      .send({ status: 'accepted' })
      .expect(403);
  });

  it('profil orang lain tidak menampilkan email & NIM', async () => {
    const dimas = await login('dimas@student.ac.id');
    const nadia = await login('nadia@student.ac.id');
    const res = await request(app.getHttpServer())
      .get(`/api/profil/${dimas.user.id}`)
      .set('Authorization', `Bearer ${nadia.accessToken}`)
      .expect(200);
    expect(res.body.email).toBeUndefined();
    expect(res.body.nim).toBeUndefined();
  });

  it('menolak URL berprotokol javascript: (anti XSS)', async () => {
    const dimas = await login('dimas@student.ac.id');
    const res = await request(app.getHttpServer())
      .patch('/api/profil/me')
      .set(auth(dimas.accessToken))
      .send({ portfolioLinks: { website: 'javascript:alert(1)' } })
      .expect(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'portfolioLinks.website' }),
      ]),
    );
  });

  it('lomba yang sudah punya tim / sudah selesai tidak bisa dihapus (409)', async () => {
    const sarah = await login('sarah@student.ac.id');
    const withTeam = await findCompetition('GEMASTIK');
    const finished = await findCompetition('Hackathon Jabar');
    await request(app.getHttpServer())
      .delete(`/api/lomba/${withTeam.id}`)
      .set(auth(sarah.accessToken))
      .expect(409);
    await request(app.getHttpServer())
      .delete(`/api/lomba/${finished.id}`)
      .set(auth(sarah.accessToken))
      .expect(409);
    await request(app.getHttpServer())
      .patch(`/api/lomba/${withTeam.id}`)
      .set(auth(sarah.accessToken))
      .send({ deadline: new Date(Date.now() - 86_400_000).toISOString() })
      .expect(400);
  });

  it('menerima undangan membatalkan undangan rekrutmen milik sendiri (anti tim ganda)', async () => {
    const sarah = await login('sarah@student.ac.id');
    const comp = await request(app.getHttpServer())
      .post('/api/lomba')
      .set(auth(sarah.accessToken))
      .send({
        title: 'Lomba Tim Ganda E2E',
        organizer: 'BEM',
        category: 'Hackathon',
        description: 'Skenario e2e satu orang dua tim',
        deadline: new Date(Date.now() + 10 * 86_400_000).toISOString(),
      })
      .expect(201);
    const [a, b, d] = await Promise.all([
      signup('Alpha'),
      signup('Bravo'),
      signup('Delta'),
    ]);
    const invite = (from: Session, to: Session) =>
      request(app.getHttpServer())
        .post('/api/invitations')
        .set(auth(from.accessToken))
        .send({
          receiverId: to.user.id,
          competitionId: comp.body.id,
          role: 'Frontend Developer',
          message: 'Yuk gabung tim kami!',
        })
        .expect(201);

    const aToB = await invite(a, b);
    const dToA = await invite(d, a);

    const accepted = await request(app.getHttpServer())
      .patch(`/api/invitations/${dToA.body.invitation.id}/respond`)
      .set(auth(a.accessToken))
      .send({ status: 'accepted' })
      .expect(200);
    expect(accepted.body.cancelledOutgoingInvitationsCount).toBe(1);

    // Undangan A → B sudah tidak berlaku, B tidak bisa menerimanya
    await request(app.getHttpServer())
      .patch(`/api/invitations/${aToB.body.invitation.id}/respond`)
      .set(auth(b.accessToken))
      .send({ status: 'accepted' })
      .expect(404);
  });

  it('refresh token dirotasi dan dicabut saat logout', async () => {
    const { refreshToken } = await login('raka@student.ac.id', true);
    const refreshed = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .send({ refreshToken })
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/auth/logout')
      .send({ refreshToken: refreshed.body.refreshToken })
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .send({ refreshToken: refreshed.body.refreshToken })
      .expect(401);
  });
});
