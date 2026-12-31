import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomInt } from 'crypto';
import { Prisma } from '@joyfulpath/database';
import * as xlsx from 'xlsx';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../common/access.service';
import { AuthUser, isSupervisor } from '../common/auth-user';
import { PUBLIC_USER_SELECT } from '../common/user-select';
import {
  BCRYPT_ROUNDS,
  generateTemporaryPassword,
  MIN_PASSWORD_LENGTH,
} from '../common/password.util';
import {
  CreateStudentDto,
  ListStudentsQueryDto,
  MAX_IMPORT_ROWS,
  StudentInputDto,
  UpdateStudentDto,
} from './dto/student.dto';

type Tx = Prisma.TransactionClient;

/** Excel column headers accepted for each field (Arabic first, then English). */
const COLUMNS: Record<keyof StudentInputDto, string[]> = {
  studentName: ['اسم المخدوم', 'الاسم', 'Student Name', 'Name'],
  username: ['اسم المستخدم', 'Username'],
  password: ['كلمة المرور', 'Password'],
  year: ['السنة الدراسية', 'Year'],
  dateOfBirth: ['تاريخ الميلاد', 'Date of Birth'],
  gender: ['النوع', 'Gender'],
  phone: ['رقم الهاتف', 'الهاتف', 'Phone'],
  address: ['العنوان', 'Address'],
  school: ['المدرسة', 'School'],
  motherName: ['اسم الأم', 'Mother Name'],
  motherPhone: ['هاتف الأم', 'Mother Phone'],
  fatherName: ['اسم الأب', 'Father Name'],
  fatherPhone: ['هاتف الأب', 'Father Phone'],
};

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,50}$/;
const PHONE_PATTERN = /^[0-9+\-\s()]{6,20}$/;
const GENDERS: Record<string, string> = {
  male: 'male',
  ذكر: 'male',
  ولد: 'male',
  female: 'female',
  أنثى: 'female',
  انثى: 'female',
  بنت: 'female',
};

export interface PreparedRow extends StudentInputDto {
  /** Row number in the Excel sheet (or position in the submitted list). */
  index: number;
}

export interface RowError {
  index: number;
  studentName: string;
  errors: string[];
}

export interface Credential {
  studentName: string;
  username: string;
  temporaryPassword: string;
}

interface ParentPlan {
  phone: string;
  name?: string;
  relation: 'father' | 'mother';
}

const digitsOnly = (phone: string) => phone.replace(/[^0-9]/g, '');
const clean = (value: unknown): string | undefined => {
  if (value === null || value === undefined) return undefined;
  // eslint-disable-next-line @typescript-eslint/no-base-to-string
  const text = String(value).trim();
  return text === '' ? undefined : text;
};

function splitName(fullName: string) {
  const parts = fullName.trim().split(/\s+/);
  return {
    firstName: parts[0],
    // Arabic names: the rest of the name is the father's / family name.
    lastName: parts.slice(1).join(' ') || parts[0],
  };
}

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
  ) {}

  // ─── Reading ───────────────────────────────────────────────────────────────

  async findAllStudents(user: AuthUser, query: ListStudentsQueryDto) {
    const and: Prisma.UserWhereInput[] = [
      await this.access.visibleStudentsWhere(user),
    ];

    if (query.search) {
      const term = { contains: query.search, mode: 'insensitive' as const };
      and.push({
        OR: [
          { firstName: term },
          { lastName: term },
          { displayName: term },
          { username: term },
          { phone: term },
        ],
      });
    }
    if (query.classId) {
      await this.access.assertCanReadClass(user, query.classId);
      and.push({
        classMembers: {
          some: { classId: query.classId, role: 'student', isActive: true },
        },
      });
    }

    const where: Prisma.UserWhereInput = { AND: and };
    const skip = query.skip ?? 0;
    const take = query.take ?? 50;

    const [total, students] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          username: true,
          firstName: true,
          lastName: true,
          displayName: true,
          phone: true,
          school: true,
          schoolYear: true,
          totalXp: true,
          totalPoints: true,
          currentStreak: true,
          lastActiveAt: true,
          currentLevel: {
            select: { levelNumber: true, title: true, titleAr: true },
          },
          classMembers: {
            where: {
              role: 'student',
              isActive: true,
              class: { deletedAt: null },
            },
            select: { class: { select: { id: true, name: true } } },
          },
          family: {
            select: {
              father: { select: { displayName: true, phone: true } },
              mother: { select: { displayName: true, phone: true } },
            },
          },
        },
        orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
        skip,
        take,
      }),
    ]);

    return {
      data: students.map(({ classMembers, ...s }) => ({
        ...s,
        classes: classMembers.map((m) => m.class),
      })),
      total,
      skip,
      take,
    };
  }

  /**
   * Everything a supervisor, the student's instructor or the student's parent
   * needs on one screen: profile, family, classes, attendance, progress,
   * points and rewards.
   */
  async findStudentDetail(user: AuthUser, id: string) {
    await this.access.assertCanAccessStudent(user, id);

    const student = await this.prisma.user.findUnique({
      where: { id },
      select: {
        ...PUBLIC_USER_SELECT,
        family: {
          select: {
            id: true,
            name: true,
            father: {
              select: { id: true, displayName: true, phone: true, email: true },
            },
            mother: {
              select: { id: true, displayName: true, phone: true, email: true },
            },
          },
        },
        classMembers: {
          where: {
            role: 'student',
            isActive: true,
            class: { deletedAt: null },
          },
          select: {
            joinedAt: true,
            class: {
              select: {
                id: true,
                name: true,
                gradeLevel: true,
                members: {
                  where: { role: 'instructor', isActive: true },
                  select: {
                    user: {
                      select: { id: true, displayName: true, phone: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!student) throw new NotFoundException('Student not found');

    const [
      attendanceByStatus,
      recentAttendance,
      lessonsCompleted,
      quizAttempts,
      taskSubmissions,
      achievements,
      redemptions,
      pointsHistory,
    ] = await Promise.all([
      this.prisma.attendance.groupBy({
        by: ['status'],
        where: { userId: id },
        _count: { _all: true },
      }),
      this.prisma.attendance.findMany({
        where: { userId: id },
        orderBy: { date: 'desc' },
        take: 12,
        select: {
          id: true,
          date: true,
          status: true,
          class: { select: { name: true } },
        },
      }),
      this.prisma.lessonProgress.findMany({
        where: { userId: id, status: 'completed' },
        orderBy: { completedAt: 'desc' },
        take: 20,
        select: {
          completedAt: true,
          lesson: { select: { id: true, title: true, xpReward: true } },
        },
      }),
      this.prisma.quizAttempt.findMany({
        where: { studentId: id, answersSnapshot: { not: '{}' } },
        orderBy: { completedAt: 'desc' },
        take: 20,
        select: {
          id: true,
          percentage: true,
          passed: true,
          completedAt: true,
          quiz: { select: { id: true, title: true } },
        },
      }),
      this.prisma.taskSubmission.findMany({
        where: { studentId: id },
        orderBy: { submittedAt: 'desc' },
        take: 20,
        select: {
          id: true,
          status: true,
          submittedAt: true,
          xpAwarded: true,
          pointsAwarded: true,
          task: { select: { id: true, title: true } },
        },
      }),
      this.prisma.studentAchievement.findMany({
        where: { userId: id },
        orderBy: { earnedAt: 'desc' },
        select: {
          earnedAt: true,
          achievement: {
            select: { key: true, title: true, description: true },
          },
        },
      }),
      this.prisma.rewardRedemption.findMany({
        where: { userId: id },
        orderBy: { requestedAt: 'desc' },
        take: 20,
        select: {
          id: true,
          status: true,
          requestedAt: true,
          reward: { select: { title: true, costPoints: true, metadata: true } },
        },
      }),
      this.prisma.pointsTransaction.findMany({
        where: { userId: id },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          amount: true,
          type: true,
          source: true,
          description: true,
          createdAt: true,
        },
      }),
    ]);

    const counts: Record<string, number> = {};
    for (const row of attendanceByStatus) counts[row.status] = row._count._all;
    const totalSessions = Object.values(counts).reduce((a, b) => a + b, 0);
    const present = counts.present ?? 0;

    const { classMembers, family, ...profile } = student;
    return {
      ...profile,
      family: family ? { id: family.id, name: family.name } : null,
      parents: [
        family?.father ? { relation: 'father', ...family.father } : null,
        family?.mother ? { relation: 'mother', ...family.mother } : null,
      ].filter(Boolean),
      classes: classMembers.map((m) => ({
        id: m.class.id,
        name: m.class.name,
        gradeLevel: m.class.gradeLevel,
        joinedAt: m.joinedAt,
        instructors: m.class.members.map((i) => i.user),
      })),
      attendance: {
        present,
        absent: counts.absent ?? 0,
        late: counts.late ?? 0,
        excused: counts.excused ?? 0,
        total: totalSessions,
        rate:
          totalSessions > 0 ? Math.round((present / totalSessions) * 100) : 0,
        recent: recentAttendance.map((a) => ({
          id: a.id,
          date: a.date,
          status: a.status,
          className: a.class.name,
        })),
      },
      progress: {
        lessonsCompleted: lessonsCompleted.map((l) => ({
          ...l.lesson,
          completedAt: l.completedAt,
        })),
        quizAttempts: quizAttempts.map((q) => ({
          id: q.id,
          quizId: q.quiz.id,
          title: q.quiz.title,
          percentage: Number(q.percentage),
          passed: q.passed,
          completedAt: q.completedAt,
        })),
        taskSubmissions: taskSubmissions.map((t) => ({
          id: t.id,
          taskId: t.task.id,
          title: t.task.title,
          status: t.status,
          submittedAt: t.submittedAt,
          xpAwarded: t.xpAwarded,
          pointsAwarded: t.pointsAwarded,
        })),
      },
      achievements: achievements.map((a) => ({
        ...a.achievement,
        earnedAt: a.earnedAt,
      })),
      redemptions: redemptions.map((r) => {
        let titleAr: string | undefined;
        try {
          titleAr = JSON.parse(r.reward.metadata || '{}').titleAr;
        } catch {
          titleAr = undefined;
        }
        return {
          id: r.id,
          status: r.status,
          requestedAt: r.requestedAt,
          title: r.reward.title,
          titleAr,
          costPoints: r.reward.costPoints,
        };
      }),
      pointsHistory,
    };
  }

  // ─── Validation shared by the preview, single create and import ────────────

  /**
   * Validates rows against each other and against the database. Returns the
   * rows that can be imported and, for the rest, the reasons they cannot.
   */
  private async validateRows(rows: PreparedRow[]) {
    const errorsByIndex = new Map<number, string[]>();
    const addError = (index: number, message: string) => {
      const list = errorsByIndex.get(index) ?? [];
      list.push(message);
      errorsByIndex.set(index, list);
    };

    const requested = rows
      .map((r) => r.username?.toLowerCase())
      .filter((u): u is string => !!u);
    const taken = new Set(
      (
        await this.prisma.user.findMany({
          where: { username: { in: requested, mode: 'insensitive' } },
          select: { username: true },
        })
      ).map((u) => u.username.toLowerCase()),
    );

    const seenUsernames = new Set<string>();
    const seenStudents = new Set<string>();

    for (const row of rows) {
      if (!row.studentName || row.studentName.trim().length < 2) {
        addError(row.index, 'اسم المخدوم مطلوب');
      }
      if (row.username) {
        const lower = row.username.toLowerCase();
        if (!USERNAME_PATTERN.test(row.username)) {
          addError(
            row.index,
            'اسم المستخدم يجب أن يكون من 3 إلى 50 حرفاً إنجليزياً أو رقماً',
          );
        } else if (taken.has(lower)) {
          addError(row.index, `اسم المستخدم "${row.username}" مستخدم من قبل`);
        } else if (seenUsernames.has(lower)) {
          addError(row.index, `اسم المستخدم "${row.username}" مكرر في الملف`);
        }
        seenUsernames.add(lower);
      }
      if (row.password && row.password.length < MIN_PASSWORD_LENGTH) {
        addError(
          row.index,
          `كلمة المرور يجب ألا تقل عن ${MIN_PASSWORD_LENGTH} أحرف`,
        );
      }
      if (row.dateOfBirth) {
        const dob = new Date(row.dateOfBirth);
        if (Number.isNaN(dob.getTime()) || dob > new Date()) {
          addError(row.index, 'تاريخ الميلاد غير صحيح');
        }
      }
      for (const [field, label] of [
        ['phone', 'رقم الهاتف'],
        ['motherPhone', 'هاتف الأم'],
        ['fatherPhone', 'هاتف الأب'],
      ] as const) {
        const value = row[field];
        if (value && !PHONE_PATTERN.test(value)) {
          addError(row.index, `${label} غير صحيح`);
        }
      }

      // The same child listed twice in one file (same name + same parent phone).
      const parentPhone = row.fatherPhone || row.motherPhone;
      if (row.studentName && parentPhone) {
        const key = `${row.studentName.trim()}|${digitsOnly(parentPhone)}`;
        if (seenStudents.has(key)) {
          addError(row.index, 'هذا المخدوم مكرر في الملف');
        }
        seenStudents.add(key);
      }
    }

    // Children that already exist: same name inside the family of that phone.
    const phoneRows = rows.filter(
      (r) => r.studentName && (r.fatherPhone || r.motherPhone),
    );
    if (phoneRows.length > 0) {
      const phones = [
        ...new Set(
          phoneRows.flatMap((r) =>
            [r.fatherPhone, r.motherPhone].filter((p): p is string => !!p),
          ),
        ),
      ];
      const parents = await this.prisma.user.findMany({
        where: {
          role: 'parent',
          phone: { in: phones },
          familyId: { not: null },
        },
        select: { phone: true, familyId: true },
      });
      const familyByPhone = new Map(parents.map((p) => [p.phone, p.familyId]));
      const familyIds = [...new Set(parents.map((p) => p.familyId as string))];
      const existingChildren = familyIds.length
        ? await this.prisma.user.findMany({
            where: {
              role: 'student',
              deletedAt: null,
              familyId: { in: familyIds },
            },
            select: { familyId: true, displayName: true },
          })
        : [];
      const existingKeys = new Set(
        existingChildren.map((c) => `${c.familyId}|${c.displayName.trim()}`),
      );
      for (const row of phoneRows) {
        const familyId =
          familyByPhone.get(row.fatherPhone ?? '') ??
          familyByPhone.get(row.motherPhone ?? '');
        if (
          familyId &&
          existingKeys.has(`${familyId}|${row.studentName.trim()}`)
        ) {
          addError(row.index, 'هذا المخدوم مسجل من قبل في نفس الأسرة');
        }
      }
    }

    const validRows: PreparedRow[] = [];
    const invalidRows: (PreparedRow & { errors: string[] })[] = [];
    for (const row of rows) {
      const errors = errorsByIndex.get(row.index);
      if (errors) invalidRows.push({ ...row, errors });
      else validRows.push(row);
    }
    return { validRows, invalidRows };
  }

  // ─── Excel preview ─────────────────────────────────────────────────────────

  async parseExcelFile(buffer: Buffer) {
    let sheetRows: Record<string, unknown>[];
    try {
      const workbook = xlsx.read(buffer, { type: 'buffer', cellDates: true });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      sheetRows = xlsx.utils.sheet_to_json(worksheet, {
        raw: false,
        defval: null,
        dateNF: 'yyyy-mm-dd',
      });
    } catch {
      throw new BadRequestException(
        'تعذر قراءة الملف. تأكد أنه ملف Excel صحيح.',
      );
    }

    if (!sheetRows || sheetRows.length === 0) {
      throw new BadRequestException('الملف فارغ.');
    }
    if (sheetRows.length > MAX_IMPORT_ROWS) {
      throw new BadRequestException(
        `الحد الأقصى ${MAX_IMPORT_ROWS} صف في الملف الواحد.`,
      );
    }

    const rows: PreparedRow[] = sheetRows.map((raw, i) => {
      // Header names are matched after trimming, so stray spaces do not matter.
      const byHeader = new Map(
        Object.entries(raw).map(([k, v]) => [k.trim().toLowerCase(), v]),
      );
      const pick = (field: keyof StudentInputDto) => {
        for (const header of COLUMNS[field]) {
          const value = clean(byHeader.get(header.toLowerCase()));
          if (value !== undefined) return value;
        }
        return undefined;
      };

      const genderRaw = pick('gender');
      const dobRaw = pick('dateOfBirth');
      let dateOfBirth: string | undefined;
      if (dobRaw) {
        const parsed = new Date(dobRaw);
        // Keep the raw text when it cannot be parsed so validation reports it.
        dateOfBirth = Number.isNaN(parsed.getTime())
          ? dobRaw
          : parsed.toISOString().slice(0, 10);
      }

      return {
        index: i + 2, // +1 for the header row, +1 because Excel rows start at 1
        studentName: pick('studentName') ?? '',
        username: pick('username'),
        password: pick('password'),
        year: pick('year'),
        dateOfBirth,
        gender: genderRaw ? GENDERS[genderRaw.toLowerCase()] : undefined,
        phone: pick('phone'),
        address: pick('address'),
        school: pick('school'),
        motherName: pick('motherName'),
        motherPhone: pick('motherPhone'),
        fatherName: pick('fatherName'),
        fatherPhone: pick('fatherPhone'),
      };
    });

    const { validRows, invalidRows } = await this.validateRows(rows);
    return {
      total: rows.length,
      validCount: validRows.length,
      invalidCount: invalidRows.length,
      validRows,
      invalidRows,
    };
  }

  /** Empty template with the Arabic column headers and one example row. */
  buildImportTemplate(): Buffer {
    const headers = (Object.keys(COLUMNS) as (keyof StudentInputDto)[]).map(
      (field) => COLUMNS[field][0],
    );
    const example = [
      'مارك ماجد يوسف',
      '',
      '',
      'الصف الخامس الابتدائي',
      '2015-03-12',
      'ذكر',
      '01000000000',
      'شارع الكنيسة',
      'مدرسة النصر',
      'مريم سمير',
      '01000000001',
      'ماجد يوسف',
      '01000000002',
    ];
    const sheet = xlsx.utils.aoa_to_sheet([headers, example]);
    sheet['!cols'] = headers.map(() => ({ wch: 22 }));
    const workbook = xlsx.utils.book_new();
    if (!workbook.Workbook) workbook.Workbook = {};
    workbook.Workbook.Views = [{ RTL: true }];
    xlsx.utils.book_append_sheet(workbook, sheet, 'المخدومين');
    return xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  }

  // ─── Creating students ─────────────────────────────────────────────────────

  private async assertTargetClass(user: AuthUser, classId?: string) {
    if (!classId) {
      if (!isSupervisor(user.role)) {
        throw new BadRequestException(
          'يجب اختيار الفصل: الخادم يضيف المخدومين إلى فصوله فقط.',
        );
      }
      return;
    }
    await this.access.assertCanManageClass(user, classId);
  }

  private generateUsername(studentName: string, used: Set<string>): string {
    // Arabic names have no Latin letters, so the base falls back to "st".
    const latin = studentName
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 12);
    const base = latin.length >= 2 ? latin : 'st';
    for (let attempt = 0; attempt < 1000; attempt += 1) {
      const digits = attempt < 50 ? 4 : 6;
      const candidate = `${base}${randomInt(10 ** (digits - 1), 10 ** digits)}`;
      if (!used.has(candidate)) {
        used.add(candidate);
        return candidate;
      }
    }
    throw new ConflictException('Could not generate a unique username');
  }

  /**
   * Creates every row in ONE transaction: either all students are created or
   * none are. Password hashing happens before the transaction to keep it short.
   */
  private async createStudents(rows: PreparedRow[], classId?: string) {
    // 1. Usernames
    const used = new Set(
      (await this.prisma.user.findMany({ select: { username: true } })).map(
        (u) => u.username.toLowerCase(),
      ),
    );
    for (const row of rows)
      if (row.username) used.add(row.username.toLowerCase());

    // 2. Which parents already exist (matched by phone number)
    const parentPlans = new Map<string, ParentPlan>();
    for (const row of rows) {
      if (row.fatherPhone && !parentPlans.has(row.fatherPhone)) {
        parentPlans.set(row.fatherPhone, {
          phone: row.fatherPhone,
          name: row.fatherName,
          relation: 'father',
        });
      }
      if (row.motherPhone && !parentPlans.has(row.motherPhone)) {
        parentPlans.set(row.motherPhone, {
          phone: row.motherPhone,
          name: row.motherName,
          relation: 'mother',
        });
      }
    }
    const existingParents = await this.prisma.user.findMany({
      where: { role: 'parent', phone: { in: [...parentPlans.keys()] } },
      select: { phone: true },
    });
    const existingPhones = new Set(existingParents.map((p) => p.phone));

    // 3. Hash every password up front
    const students = await Promise.all(
      rows.map(async (row) => {
        const username =
          row.username ?? this.generateUsername(row.studentName, used);
        const password = row.password ?? generateTemporaryPassword();
        return {
          row,
          username,
          password,
          passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
        };
      }),
    );
    const newParents = new Map<
      string,
      ParentPlan & { username: string; password: string; passwordHash: string }
    >();
    for (const plan of parentPlans.values()) {
      if (existingPhones.has(plan.phone)) continue;
      let username = `p${digitsOnly(plan.phone)}`;
      if (used.has(username)) username = this.generateUsername('p', used);
      used.add(username);
      const password = generateTemporaryPassword();
      newParents.set(plan.phone, {
        ...plan,
        username,
        password,
        passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
      });
    }

    // 4. One transaction for everything
    const parentCredentials: Credential[] = [];
    await this.prisma.$transaction(
      async (tx) => {
        const parentIdByPhone = new Map<string, string>();

        const resolveParent = async (phone?: string) => {
          if (!phone) return null;
          const cached = parentIdByPhone.get(phone);
          if (cached) return cached;

          const existing = await tx.user.findFirst({
            where: { role: 'parent', phone },
            select: { id: true },
          });
          if (existing) {
            parentIdByPhone.set(phone, existing.id);
            return existing.id;
          }

          const plan = newParents.get(phone)!;
          const fallbackName =
            plan.relation === 'father' ? 'ولي الأمر' : 'ولية الأمر';
          const name = splitName(plan.name || fallbackName);
          const created = await tx.user.create({
            data: {
              username: plan.username,
              passwordHash: plan.passwordHash,
              firstName: name.firstName,
              lastName: name.lastName,
              displayName: plan.name || fallbackName,
              phone,
              role: 'parent',
              gender: plan.relation === 'father' ? 'male' : 'female',
              isActive: true,
              accountStatus: 'active',
              isProfileComplete: true,
              forcePasswordChange: true,
            },
            select: { id: true },
          });
          parentCredentials.push({
            studentName: plan.name || fallbackName,
            username: plan.username,
            temporaryPassword: plan.password,
          });
          parentIdByPhone.set(phone, created.id);
          return created.id;
        };

        for (const { row, username, passwordHash } of students) {
          const fatherId = await resolveParent(row.fatherPhone);
          const motherId = await resolveParent(row.motherPhone);
          const familyId = await this.resolveFamily(
            tx,
            row,
            fatherId,
            motherId,
          );

          const name = splitName(row.studentName);
          const student = await tx.user.create({
            data: {
              username,
              passwordHash,
              firstName: name.firstName,
              lastName: name.lastName,
              displayName: row.studentName.trim(),
              role: 'student',
              gender: row.gender,
              dateOfBirth: row.dateOfBirth ? new Date(row.dateOfBirth) : null,
              phone: row.phone,
              address: row.address,
              school: row.school,
              schoolYear: row.year,
              locale: 'ar',
              isActive: true,
              accountStatus: 'active',
              isProfileComplete: false,
              forcePasswordChange: true,
              familyId,
            },
            select: { id: true },
          });

          if (classId) {
            await tx.classMember.create({
              data: { classId, userId: student.id, role: 'student' },
            });
          }
        }
      },
      { maxWait: 10_000, timeout: 120_000 },
    );

    return {
      students: students.map<Credential>((s) => ({
        studentName: s.row.studentName,
        username: s.username,
        temporaryPassword: s.password,
      })),
      parents: parentCredentials,
    };
  }

  /**
   * Finds or creates the family for a student and makes sure both parents carry
   * its familyId. familyId is the single field permission checks rely on.
   */
  private async resolveFamily(
    tx: Tx,
    row: PreparedRow,
    fatherId: string | null,
    motherId: string | null,
  ): Promise<string | null> {
    if (!fatherId && !motherId) return null;

    const parentIds = [fatherId, motherId].filter((id): id is string => !!id);
    let family = await tx.family.findFirst({
      where: {
        OR: [
          ...(fatherId ? [{ fatherId }] : []),
          ...(motherId ? [{ motherId }] : []),
          { children: { some: { id: { in: parentIds } } } },
        ],
      },
    });

    if (!family) {
      family = await tx.family.create({
        data: {
          name: `أسرة ${row.fatherName || row.motherName || row.studentName}`,
          fatherId,
          motherId,
        },
      });
    } else {
      const patch: Prisma.FamilyUncheckedUpdateInput = {};
      if (fatherId && !family.fatherId) patch.fatherId = fatherId;
      if (motherId && !family.motherId) patch.motherId = motherId;
      if (Object.keys(patch).length > 0) {
        await tx.family.update({ where: { id: family.id }, data: patch });
      }
    }

    await tx.user.updateMany({
      where: { id: { in: parentIds }, familyId: null },
      data: { familyId: family.id },
    });
    return family.id;
  }

  async createStudent(dto: CreateStudentDto, user: AuthUser) {
    const { classId, ...input } = dto;
    await this.assertTargetClass(user, classId);

    const { invalidRows } = await this.validateRows([{ ...input, index: 1 }]);
    if (invalidRows.length > 0) {
      throw new BadRequestException(invalidRows[0].errors);
    }

    const created = await this.createStudents(
      [{ ...input, index: 1 }],
      classId,
    );
    return { student: created.students[0], parents: created.parents };
  }

  async executeImport(
    rows: StudentInputDto[],
    user: AuthUser,
    classId?: string,
  ) {
    await this.assertTargetClass(user, classId);

    const prepared: PreparedRow[] = rows.map((row, i) => ({
      ...row,
      index: i + 1,
    }));
    const { invalidRows } = await this.validateRows(prepared);
    if (invalidRows.length > 0) {
      // All-or-nothing: nothing is written while any row is invalid.
      throw new BadRequestException({
        message: 'بعض الصفوف غير صالحة. لم يتم استيراد أي مخدوم.',
        invalidRows: invalidRows.map<RowError>((r) => ({
          index: r.index,
          studentName: r.studentName,
          errors: r.errors,
        })),
      });
    }

    const created = await this.createStudents(prepared, classId);
    return {
      successful: created.students.length,
      failed: 0,
      results: created.students,
      parents: created.parents,
      errors: [],
    };
  }

  // ─── Updating and deleting ─────────────────────────────────────────────────

  async updateStudent(id: string, dto: UpdateStudentDto, user: AuthUser) {
    await this.access.assertCanAccessStudent(user, id);
    const { year, dateOfBirth, ...rest } = dto;
    return this.prisma.user.update({
      where: { id },
      data: {
        ...rest,
        ...(year !== undefined ? { schoolYear: year } : {}),
        ...(dateOfBirth !== undefined
          ? { dateOfBirth: new Date(dateOfBirth) }
          : {}),
      },
      select: PUBLIC_USER_SELECT,
    });
  }

  /**
   * Soft delete. The account is archived and can no longer log in, while
   * attendance, progress, points and rewards history are all preserved.
   */
  async removeStudent(id: string, user: AuthUser) {
    await this.access.assertCanAccessStudent(user, id);
    await this.prisma.user.update({
      where: { id },
      data: {
        isActive: false,
        accountStatus: 'archived',
        deletedAt: new Date(),
      },
    });
    return { id, deleted: true };
  }
}
