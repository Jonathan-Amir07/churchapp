import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import * as xlsx from 'xlsx';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * End-to-end tests against a real PostgreSQL test database (see e2e-env.js).
 * They exercise the HTTP API exactly as the web app does: cookie login, role
 * permissions, and the business rules that must hold on the backend.
 */
const PASSWORD = 'password123';
type Agent = ReturnType<typeof request.agent>;

describe('API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let server: any;

  const agents: Record<string, Agent> = {};
  const ids: Record<string, string> = {};
  let classId: string;

  const login = async (username: string, password = PASSWORD) => {
    const agent = request.agent(server);
    const res = await agent
      .post('/api/auth/login')
      .send({ username, password });
    return { agent, res };
  };

  const userByName = (username: string) =>
    prisma.user.findUniqueOrThrow({ where: { username } });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);

    for (const role of ['admin', 'priest', 'instructor', 'parent', 'student']) {
      const { agent, res } = await login(`test_${role}`);
      expect(res.status).toBe(200);
      agents[role] = agent;
      ids[role] = res.body.user.id;
    }
    ids.student2 = (await userByName('test_student2')).id;
    agents.student2 = (await login('test_student2')).agent;
    classId = (
      await prisma.class.findFirstOrThrow({
        where: { name: 'فصل الملاك ميخائيل' },
      })
    ).id;
  });

  afterAll(async () => {
    await app.close();
  });

  // ─── Authentication ────────────────────────────────────────────────────────

  describe('authentication', () => {
    it('sets an HttpOnly cookie on login', async () => {
      const { res } = await login('test_student');
      const cookie = String(res.headers['set-cookie']);
      expect(cookie).toContain('ACCESS_TOKEN=');
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Lax');
    });

    it('rejects a wrong password with a generic message', async () => {
      const { res } = await login('test_student', 'wrong-password');
      expect(res.status).toBe(401);
      expect(res.body.message).toBe('Invalid credentials');
      const unknown = await login('no_such_user', 'whatever-123');
      expect(unknown.res.status).toBe(401);
      expect(unknown.res.body.message).toBe('Invalid credentials');
    });

    it('requires authentication for protected routes', async () => {
      await request(server).get('/api/users/me').expect(401);
      await request(server).get('/api/students').expect(401);
    });

    it('rejects a token signed with the old hardcoded secret', async () => {
      const forged = await new JwtService().signAsync(
        { sub: ids.admin, username: 'test_admin', role: 'admin' },
        { secret: 'super-secret-jwt-key' },
      );
      await request(server)
        .get('/api/users/me')
        .set('Authorization', `Bearer ${forged}`)
        .expect(401);
    });

    it('never returns password hashes', async () => {
      const me = await agents.admin.get('/api/users/me').expect(200);
      expect(me.body.passwordHash).toBeUndefined();
      expect(me.body.pinHash).toBeUndefined();

      const list = await agents.admin.get('/api/users?limit=50').expect(200);
      expect(list.body.data.length).toBeGreaterThan(0);
      expect(JSON.stringify(list.body)).not.toContain('passwordHash');
    });

    it('clears the cookie on logout', async () => {
      const { agent } = await login('test_student');
      await agent.get('/api/users/me').expect(200);
      await agent.post('/api/auth/logout').expect(200);
      await agent.get('/api/users/me').expect(401);
    });
  });

  // ─── Privilege escalation ──────────────────────────────────────────────────

  describe('privilege escalation is blocked', () => {
    it('ignores role / XP / points sent to complete-profile', async () => {
      await agents.student
        .patch('/api/users/complete-profile')
        .send({
          school: 'مدرسة النصر',
          role: 'admin',
          totalXp: 99999,
          totalPoints: 99999,
        })
        .expect(200);

      const student = await userByName('test_student');
      expect(student.role).toBe('student');
      expect(student.totalXp).toBe(0);
      expect(student.totalPoints).toBe(0);
      expect(student.school).toBe('مدرسة النصر');
      expect(student.isProfileComplete).toBe(true);
    });

    it('does not let a parent or student edit other accounts', async () => {
      for (const role of ['parent', 'student', 'instructor']) {
        await agents[role]
          .patch(`/api/users/${ids.admin}`)
          .send({ role: 'student' })
          .expect(403);
      }
      expect((await userByName('test_admin')).role).toBe('admin');
    });

    it('does not let a priest change an admin account', async () => {
      await agents.priest
        .patch(`/api/users/${ids.admin}`)
        .send({ isActive: false })
        .expect(403);
      await agents.priest
        .post(`/api/users/${ids.admin}/reset-password`)
        .send({})
        .expect(403);
    });

    it('lets only an admin create an admin', async () => {
      await agents.priest
        .post('/api/users')
        .send({
          username: 'sneaky_admin',
          firstName: 'A',
          lastName: 'B',
          role: 'admin',
        })
        .expect(403);
    });
  });

  // ─── Role scoping ──────────────────────────────────────────────────────────

  describe('role scoping', () => {
    let otherClassId: string;
    let otherStudentId: string;

    beforeAll(async () => {
      // A second class the demo instructor is NOT assigned to.
      const cls = await agents.admin
        .post('/api/classes')
        .send({ name: 'فصل مارجرجس' })
        .expect(201);
      otherClassId = cls.body.id;

      const created = await agents.admin
        .post('/api/students')
        .send({
          studentName: 'كيرلس هاني',
          classId: otherClassId,
          fatherName: 'هاني فؤاد',
          fatherPhone: '01111111111',
        })
        .expect(201);
      otherStudentId = (await userByName(created.body.student.username)).id;
    });

    it('instructor sees only students of assigned classes', async () => {
      const res = await agents.instructor.get('/api/students').expect(200);
      const visible = res.body.data.map((s: any) => s.id);
      expect(visible).toEqual(
        expect.arrayContaining([ids.student, ids.student2]),
      );
      expect(visible).not.toContain(otherStudentId);

      await agents.instructor
        .get(`/api/students/${otherStudentId}`)
        .expect(404);
      await agents.instructor.get(`/api/classes/${otherClassId}`).expect(403);
      await agents.instructor
        .get(`/api/students?classId=${otherClassId}`)
        .expect(403);
    });

    it('instructor cannot add, import or delete outside assigned classes', async () => {
      await agents.instructor
        .post('/api/students')
        .send({ studentName: 'بدون فصل' })
        .expect(400);
      await agents.instructor
        .post('/api/students')
        .send({ studentName: 'فصل آخر', classId: otherClassId })
        .expect(403);
      await agents.instructor
        .post('/api/students/import/execute')
        .send({ rows: [{ studentName: 'فصل آخر' }], classId: otherClassId })
        .expect(403);
      await agents.instructor
        .delete(`/api/students/${otherStudentId}`)
        .expect(404);
    });

    it('an assigned instructor gains access; unassigning removes it', async () => {
      await agents.admin
        .post(`/api/classes/${otherClassId}/instructors/${ids.instructor}`)
        .expect(201);
      await agents.instructor
        .get(`/api/students/${otherStudentId}`)
        .expect(200);

      await agents.admin
        .delete(`/api/classes/${otherClassId}/instructors/${ids.instructor}`)
        .expect(200);
      await agents.instructor
        .get(`/api/students/${otherStudentId}`)
        .expect(404);
    });

    it('parent sees only their own children', async () => {
      const children = await agents.parent
        .get('/api/parents/children')
        .expect(200);
      expect(children.body.map((c: any) => c.id).sort()).toEqual(
        [ids.student, ids.student2].sort(),
      );

      await agents.parent.get(`/api/students/${ids.student}`).expect(200);
      await agents.parent.get(`/api/students/${otherStudentId}`).expect(404);
      await agents.parent.get('/api/students').expect(403);
    });

    it('student sees only themselves', async () => {
      await agents.student.get(`/api/students/${ids.student}`).expect(200);
      await agents.student.get(`/api/students/${ids.student2}`).expect(404);
      await agents.student.get(`/api/users/${ids.student2}`).expect(404);
      await agents.student.get('/api/analytics/dashboard').expect(403);
    });

    it('priest can supervise everything', async () => {
      const overview = await agents.priest
        .get('/api/analytics/supervision')
        .expect(200);
      expect(overview.body.classes.length).toBeGreaterThanOrEqual(2);
      expect(overview.body.instructors.length).toBeGreaterThanOrEqual(1);

      const search = await agents.priest
        .get(`/api/students?search=${encodeURIComponent('كيرلس')}`)
        .expect(200);
      expect(search.body.data).toHaveLength(1);

      const detail = await agents.priest
        .get(`/api/students/${otherStudentId}`)
        .expect(200);
      expect(detail.body.parents[0]).toMatchObject({
        relation: 'father',
        phone: '01111111111',
      });
      expect(detail.body.classes[0].name).toBe('فصل مارجرجس');
      expect(detail.body.attendance).toBeDefined();

      const families = await agents.priest
        .get('/api/priests/families')
        .expect(200);
      expect(families.body.length).toBeGreaterThanOrEqual(2);
    });
  });

  // ─── Student management ────────────────────────────────────────────────────

  describe('student management', () => {
    it('instructor adds a student who must change the temporary password', async () => {
      const created = await agents.instructor
        .post('/api/students')
        .send({
          studentName: 'يوستينا رامي',
          classId,
          motherName: 'نرمين عادل',
          motherPhone: '01222222222',
        })
        .expect(201);

      const { username, temporaryPassword } = created.body.student;
      expect(temporaryPassword).toHaveLength(10);
      expect(created.body.parents).toHaveLength(1);
      // Plaintext passwords are never stored.
      const row = await userByName(username);
      expect(row.passwordHash).not.toContain(temporaryPassword);
      expect(row.passwordHash.startsWith('$2')).toBe(true);

      const first = await login(username, temporaryPassword);
      expect(first.res.status).toBe(200);
      expect(first.res.body.user.forcePasswordChange).toBe(true);

      await first.agent
        .post('/api/auth/change-password')
        .send({
          currentPassword: 'not-the-password',
          newPassword: 'NewPass-2026',
        })
        .expect(400);
      await first.agent
        .post('/api/auth/change-password')
        .send({
          currentPassword: temporaryPassword,
          newPassword: 'NewPass-2026',
        })
        .expect(200);

      expect((await login(username, temporaryPassword)).res.status).toBe(401);
      const second = await login(username, 'NewPass-2026');
      expect(second.res.status).toBe(200);
      expect(second.res.body.user.forcePasswordChange).toBe(false);

      // The new parent can log in and sees exactly this child.
      const parent = created.body.parents[0];
      const parentLogin = await login(
        parent.username,
        parent.temporaryPassword,
      );
      const children = await parentLogin.agent
        .get('/api/parents/children')
        .expect(200);
      expect(children.body).toHaveLength(1);
      expect(children.body[0].displayName).toBe('يوستينا رامي');
    });

    it('soft-deletes a student and keeps their history', async () => {
      const created = await agents.instructor
        .post('/api/students')
        .send({ studentName: 'مخدوم مؤقت', classId })
        .expect(201);
      const { username, temporaryPassword } = created.body.student;
      const student = await userByName(username);

      await agents.instructor
        .post('/api/attendance/manual')
        .send({
          classId,
          records: [{ studentId: student.id, status: 'present' }],
        })
        .expect(201);

      await agents.instructor.delete(`/api/students/${student.id}`).expect(200);

      const after = await userByName(username);
      expect(after.deletedAt).not.toBeNull();
      expect(after.isActive).toBe(false);
      // History is preserved.
      expect(
        await prisma.attendance.count({ where: { userId: student.id } }),
      ).toBe(1);
      // The account can no longer log in and disappears from lists.
      expect((await login(username, temporaryPassword)).res.status).toBe(401);
      const list = await agents.admin.get('/api/students?take=200').expect(200);
      expect(list.body.data.map((s: any) => s.id)).not.toContain(student.id);
    });
  });

  // ─── Excel import ──────────────────────────────────────────────────────────

  describe('Excel import', () => {
    const buildWorkbook = (rows: Record<string, string>[]) => {
      const workbook = xlsx.utils.book_new();
      xlsx.utils.book_append_sheet(
        workbook,
        xlsx.utils.json_to_sheet(rows),
        'Sheet1',
      );
      return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    };

    it('previews valid and invalid rows without writing anything', async () => {
      const before = await prisma.user.count();
      const file = buildWorkbook([
        {
          'اسم المخدوم': 'أبانوب سامح',
          'هاتف الأب': '01333333333',
          'اسم الأب': 'سامح نبيل',
        },
        {
          'اسم المخدوم': 'فيرينا سامح',
          'هاتف الأب': '01333333333',
          'اسم الأب': 'سامح نبيل',
        },
        { 'اسم المخدوم': '', 'هاتف الأب': '01333333333' },
        { 'اسم المخدوم': 'مستخدم مكرر', 'اسم المستخدم': 'test_student' },
      ]);

      const res = await agents.instructor
        .post('/api/students/import/preview')
        .attach('file', file, 'students.xlsx')
        .expect(201);

      expect(res.body.total).toBe(4);
      expect(res.body.validCount).toBe(2);
      expect(res.body.invalidCount).toBe(2);
      expect(res.body.invalidRows[0].errors.length).toBeGreaterThan(0);
      expect(await prisma.user.count()).toBe(before);
    });

    it('rejects non-xlsx files', async () => {
      await agents.admin
        .post('/api/students/import/preview')
        .attach('file', Buffer.from('a,b'), 'students.csv')
        .expect(400);
    });

    it('imports nothing when any row is invalid (all-or-nothing)', async () => {
      const before = await prisma.user.count();
      await agents.instructor
        .post('/api/students/import/execute')
        .send({
          classId,
          rows: [
            { studentName: 'صف صالح' },
            { studentName: 'اسم مستخدم مأخوذ', username: 'test_admin' },
          ],
        })
        .expect(400);
      expect(await prisma.user.count()).toBe(before);
    });

    it('imports 100 students into the class in one operation', async () => {
      const rows = Array.from({ length: 100 }, (_, i) => ({
        studentName: `مخدوم رقم ${i + 1}`,
        year: 'الصف الخامس',
        // 50 families with two children each
        fatherName: `أب رقم ${Math.floor(i / 2) + 1}`,
        fatherPhone: `0150000${String(Math.floor(i / 2)).padStart(4, '0')}`,
      }));

      const res = await agents.instructor
        .post('/api/students/import/execute')
        .send({ classId, rows })
        .expect(201);

      expect(res.body.successful).toBe(100);
      expect(res.body.results).toHaveLength(100);
      expect(res.body.parents).toHaveLength(50);
      const usernames = res.body.results.map((r: any) => r.username);
      expect(new Set(usernames).size).toBe(100);

      const members = await prisma.classMember.count({
        where: {
          classId,
          role: 'student',
          user: { username: { in: usernames } },
        },
      });
      expect(members).toBe(100);

      // Siblings share one family, and the generated credentials work.
      const sample = res.body.results[0];
      const { agent } = await login(sample.username, sample.temporaryPassword);
      const me = await agent.get('/api/users/me').expect(200);
      expect(me.body.familyId).toBeTruthy();
      expect(
        await prisma.user.count({
          where: { familyId: me.body.familyId, role: 'student' },
        }),
      ).toBe(2);

      // Importing the same file again is refused: no duplicates.
      await agents.instructor
        .post('/api/students/import/execute')
        .send({ classId, rows: rows.slice(0, 2) })
        .expect(400);
    });
  });

  // ─── Gamification ──────────────────────────────────────────────────────────

  describe('gamification: XP is granted once', () => {
    const xpOf = async (id: string) =>
      (await prisma.user.findUniqueOrThrow({ where: { id } })).totalXp;
    const pointsOf = async (id: string) =>
      (await prisma.user.findUniqueOrThrow({ where: { id } })).totalPoints;

    it('awards lesson XP exactly once, even when replayed', async () => {
      const lesson = await prisma.lesson.findFirstOrThrow({
        where: { classId },
      });
      const before = await xpOf(ids.student);

      await agents.student
        .post(`/api/lessons/${lesson.id}/complete`)
        .expect(201);
      await agents.student
        .post(`/api/lessons/${lesson.id}/complete`)
        .expect(201);
      await Promise.all(
        Array.from({ length: 5 }, () =>
          agents.student.post(`/api/lessons/${lesson.id}/complete`),
        ),
      );

      expect(await xpOf(ids.student)).toBe(before + lesson.xpReward);
      expect(
        await prisma.xpEntry.count({
          where: { userId: ids.student, source: 'lesson', sourceId: lesson.id },
        }),
      ).toBe(1);

      const summary = await agents.student
        .get('/api/gamification/me')
        .expect(200);
      expect(summary.body.xp).toBe(before + lesson.xpReward);
      expect(summary.body.stats.lessonsCompleted).toBe(1);
      expect(summary.body.level.number).toBeGreaterThanOrEqual(1);
    });

    it('awards quiz XP once and hides correct answers from students', async () => {
      const quiz = await prisma.quiz.findFirstOrThrow({
        where: { classId },
        include: { questions: { include: { answers: true } } },
      });
      const view = await agents.student2.get(`/api/quizzes/${quiz.id}`);
      expect(JSON.stringify(view.body)).not.toContain('isCorrect');

      const answers = quiz.questions.map((q) => ({
        questionId: q.id,
        answer: q.answers.find((a) => a.isCorrect)!.id,
      }));
      const before = await xpOf(ids.student2);

      for (let i = 0; i < 2; i += 1) {
        const attempt = await agents.student2
          .post(`/api/quizzes/${quiz.id}/start`)
          .expect(201);
        const result = await agents.student2
          .post(`/api/quizzes/attempts/${attempt.body.id}/submit`)
          .send({ answers })
          .expect(201);
        expect(result.body.passed).toBe(true);
        // Submitting the same attempt again is refused.
        await agents.student2
          .post(`/api/quizzes/attempts/${attempt.body.id}/submit`)
          .send({ answers })
          .expect(400);
      }

      expect(await xpOf(ids.student2)).toBe(before + quiz.xpReward);
    });

    it('awards task XP once when the instructor approves', async () => {
      const task = await prisma.task.findFirstOrThrow({ where: { classId } });
      const before = await xpOf(ids.student);

      await agents.student
        .post(`/api/tasks/${task.id}/submit`)
        .send({ content: 'حفظت المزمور الأول' })
        .expect(201);
      const submission = await prisma.taskSubmission.findFirstOrThrow({
        where: { taskId: task.id, studentId: ids.student },
      });

      // A student cannot review, and a reviewer cannot exceed the task reward.
      await agents.student
        .patch(`/api/tasks/submissions/${submission.id}/review`)
        .send({ status: 'approved' })
        .expect(403);
      await agents.instructor
        .patch(`/api/tasks/submissions/${submission.id}/review`)
        .send({ status: 'approved', xpAwarded: 5000, feedback: 'ممتاز' })
        .expect(200);
      await agents.instructor
        .patch(`/api/tasks/submissions/${submission.id}/review`)
        .send({ status: 'approved' })
        .expect(200);

      expect(await xpOf(ids.student)).toBe(before + task.xpReward);
    });

    it('awards attendance XP once per class day', async () => {
      const before = await xpOf(ids.student2);
      const body = {
        classId,
        records: [{ studentId: ids.student2, status: 'present' }],
      };
      await agents.instructor
        .post('/api/attendance/manual')
        .send(body)
        .expect(201);
      await agents.instructor
        .post('/api/attendance/manual')
        .send(body)
        .expect(201);

      expect(await xpOf(ids.student2)).toBe(before + 20);
      expect(
        await prisma.attendance.count({
          where: { userId: ids.student2, classId },
        }),
      ).toBe(1);

      const mine = await agents.student2.get('/api/attendance/me').expect(200);
      expect(mine.body.present).toBe(1);
    });

    it('handles store requests: spend, reject with one refund, accept', async () => {
      const reward = await prisma.reward.findFirstOrThrow({
        where: { costPoints: 50 },
      });
      await prisma.user.update({
        where: { id: ids.student },
        data: { totalPoints: 60 },
      });

      const first = await agents.student
        .post(`/api/store/redeem/${reward.id}`)
        .expect(201);
      expect(await pointsOf(ids.student)).toBe(10);
      // Not enough points for a second one.
      await agents.student.post(`/api/store/redeem/${reward.id}`).expect(400);
      // Staff cannot redeem for themselves; students cannot review.
      await agents.instructor
        .post(`/api/store/redeem/${reward.id}`)
        .expect(403);
      await agents.student
        .patch(`/api/store/redemptions/${first.body.id}/reject`)
        .expect(403);

      const pending = await agents.instructor
        .get('/api/store/redemptions/pending')
        .expect(200);
      expect(pending.body.map((r: any) => r.id)).toContain(first.body.id);

      await agents.instructor
        .patch(`/api/store/redemptions/${first.body.id}/reject`)
        .expect(200);
      expect(await pointsOf(ids.student)).toBe(60);
      // A second reject must not refund again.
      await agents.instructor
        .patch(`/api/store/redemptions/${first.body.id}/reject`)
        .expect(400);
      expect(await pointsOf(ids.student)).toBe(60);

      const second = await agents.student
        .post(`/api/store/redeem/${reward.id}`)
        .expect(201);
      await agents.instructor
        .patch(`/api/store/redemptions/${second.body.id}/fulfill`)
        .expect(200);
      await agents.instructor
        .patch(`/api/store/redemptions/${second.body.id}/reject`)
        .expect(400);
      expect(await pointsOf(ids.student)).toBe(10);

      const mine = await agents.student
        .get('/api/store/redemptions/mine')
        .expect(200);
      expect(mine.body.map((r: any) => r.status).sort()).toEqual([
        'fulfilled',
        'rejected',
      ]);
    });
  });

  // ─── Events and classes ────────────────────────────────────────────────────

  describe('events and classes', () => {
    it('counts one RSVP per user', async () => {
      const event = await prisma.event.findFirstOrThrow();
      await agents.student.post(`/api/events/${event.id}/rsvp`).expect(201);
      await agents.student.post(`/api/events/${event.id}/rsvp`).expect(201);
      await agents.parent.post(`/api/events/${event.id}/rsvp`).expect(201);

      const after = await prisma.event.findUniqueOrThrow({
        where: { id: event.id },
      });
      expect(after.currentRsvp).toBe(event.currentRsvp + 2);

      const list = await agents.student.get('/api/events').expect(200);
      expect(list.body.find((e: any) => e.id === event.id).hasRsvp).toBe(true);

      await agents.student.post('/api/events').send({}).expect(403);
    });

    it('archives a class without destroying its history', async () => {
      const cls = await agents.admin
        .post('/api/classes')
        .send({ name: 'فصل للأرشفة' })
        .expect(201);
      const lesson = await agents.admin
        .post('/api/lessons')
        .send({ classId: cls.body.id, title: 'درس', content: 'محتوى' })
        .expect(201);

      await agents.instructor.delete(`/api/classes/${cls.body.id}`).expect(403);
      await agents.admin.delete(`/api/classes/${cls.body.id}`).expect(200);

      const list = await agents.admin.get('/api/classes').expect(200);
      expect(list.body.map((c: any) => c.id)).not.toContain(cls.body.id);
      expect(await prisma.lesson.count({ where: { id: lesson.body.id } })).toBe(
        1,
      );
      expect(
        (await prisma.class.findUniqueOrThrow({ where: { id: cls.body.id } }))
          .deletedAt,
      ).not.toBeNull();
    });
  });

  // ─── Announcements, prayer privacy and the store limit ─────────────────────

  describe('announcements, prayers and the monthly store limit', () => {
    it('posts announcements, limited to own classes', async () => {
      const mine = await agents.instructor
        .post('/api/announcements')
        .send({ title: 'T', content: 'C', classId })
        .expect(201);
      expect(mine.body.authorId).toBe(ids.instructor);

      const other = await agents.admin
        .post('/api/classes')
        .send({ name: 'announcement-other' })
        .expect(201);
      await agents.instructor
        .post('/api/announcements')
        .send({ title: 'T', content: 'C', classId: other.body.id })
        .expect(403);
    });

    it('hides private prayers from instructors of other classes', async () => {
      // A parent is in no class, so the instructor must not see this one.
      const hidden = await agents.parent
        .post('/api/prayer-requests')
        .send({ type: 'prayer', body: 'private-parent', isPrivate: true })
        .expect(201);
      const ours = await agents.student
        .post('/api/prayer-requests')
        .send({ type: 'prayer', body: 'private-student', isPrivate: true })
        .expect(201);

      const list = async (who: string) =>
        (await agents[who].get('/api/prayer-requests').expect(200)).body.map(
          (r: any) => r.id,
        );
      expect(await list('instructor')).toContain(ours.body.id);
      expect(await list('instructor')).not.toContain(hidden.body.id);
      expect(await list('priest')).toContain(hidden.body.id);
      expect(await list('student2')).not.toContain(ours.body.id);

      await agents.instructor
        .patch(`/api/prayer-requests/${hidden.body.id}`)
        .send({ isAddressed: true })
        .expect(404);

      await agents.instructor
        .patch(`/api/prayer-requests/${ours.body.id}`)
        .send({ response: 'praying' })
        .expect(200);
      const seen = await agents.student.get('/api/prayer-requests').expect(200);
      const row = seen.body.find((r: any) => r.id === ours.body.id);
      expect(row.responses.map((r: any) => r.message)).toEqual(['praying']);
      expect(row.student).toBeUndefined();
    });

    it('allows two reward requests a month, not counting rejected ones', async () => {
      await prisma.rewardRedemption.deleteMany({
        where: { userId: ids.student2 },
      });
      await prisma.user.update({
        where: { id: ids.student2 },
        data: { totalPoints: 1000 },
      });
      const reward = await prisma.reward.findFirstOrThrow({
        where: { costPoints: 50 },
      });
      const redeem = () =>
        agents.student2.post(`/api/store/redeem/${reward.id}`);

      const first = await redeem().expect(201);
      await redeem().expect(201);
      await redeem().expect(400);
      const refused = await prisma.user.findUniqueOrThrow({
        where: { id: ids.student2 },
      });
      expect(refused.totalPoints).toBe(900);

      await agents.admin
        .patch(`/api/store/redemptions/${first.body.id}/reject`)
        .expect(200);
      await redeem().expect(201);
    });
  });
});
