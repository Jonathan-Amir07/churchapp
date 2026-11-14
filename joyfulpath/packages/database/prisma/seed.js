/* eslint-disable no-console */
/**
 * Canonical seed script for Nwesl w Nwasl ll Sama.
 *
 *   npm run db:seed            (from the repo root)
 *
 * It always creates the reference data the application needs to run (levels,
 * achievements). Unless SEED_DEMO=false it also creates one connected demo
 * data set: a class, one account per role, a family, a lesson, a quiz, a task,
 * store rewards and an event.
 *
 * The script is idempotent: running it twice does not duplicate anything.
 * Demo accounts are for local development only. Never seed them in production.
 */
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'password123';
const SEED_DEMO = process.env.SEED_DEMO !== 'false';

const LEVELS = [
  { levelNumber: 1, title: 'Seeker', titleAr: 'باحث', minXp: 0, maxXp: 99 },
  { levelNumber: 2, title: 'Listener', titleAr: 'مستمع', minXp: 100, maxXp: 249 },
  { levelNumber: 3, title: 'Learner', titleAr: 'متعلم', minXp: 250, maxXp: 499 },
  { levelNumber: 4, title: 'Disciple', titleAr: 'تلميذ', minXp: 500, maxXp: 999 },
  { levelNumber: 5, title: 'Servant', titleAr: 'خادم أمين', minXp: 1000, maxXp: 1999 },
  { levelNumber: 6, title: 'Witness', titleAr: 'شاهد', minXp: 2000, maxXp: 3999 },
  { levelNumber: 7, title: 'Light Bearer', titleAr: 'حامل النور', minXp: 4000, maxXp: 1000000 },
];

const ACHIEVEMENTS = [
  {
    key: 'first_steps',
    title: 'الخطوات الأولى',
    description: 'اجمع أول 50 نقطة خبرة',
    category: 'progress',
    criteria: JSON.stringify({ minXp: 50 }),
  },
  {
    key: 'xp_500',
    title: 'تلميذ مجتهد',
    description: 'اجمع 500 نقطة خبرة',
    category: 'progress',
    criteria: JSON.stringify({ minXp: 500 }),
  },
  {
    key: 'xp_1000',
    title: 'خادم أمين',
    description: 'اجمع 1000 نقطة خبرة',
    category: 'progress',
    criteria: JSON.stringify({ minXp: 1000 }),
  },
  {
    key: 'streak_3',
    title: 'مواظب',
    description: 'حافظ على نشاطك 3 أيام متتالية',
    category: 'streak',
    criteria: JSON.stringify({ minStreak: 3 }),
  },
  {
    key: 'streak_7',
    title: 'أسبوع كامل',
    description: 'حافظ على نشاطك 7 أيام متتالية',
    category: 'streak',
    criteria: JSON.stringify({ minStreak: 7 }),
  },
];

async function seedReferenceData() {
  for (const level of LEVELS) {
    await prisma.level.upsert({
      where: { levelNumber: level.levelNumber },
      update: level,
      create: level,
    });
  }
  for (const achievement of ACHIEVEMENTS) {
    await prisma.achievement.upsert({
      where: { key: achievement.key },
      update: achievement,
      create: achievement,
    });
  }
  console.log(`Reference data: ${LEVELS.length} levels, ${ACHIEVEMENTS.length} achievements`);
}

async function upsertUser(passwordHash, data) {
  return prisma.user.upsert({
    where: { username: data.username },
    update: {},
    create: {
      ...data,
      passwordHash,
      locale: 'ar',
      isActive: true,
      accountStatus: 'active',
      isProfileComplete: true,
      forcePasswordChange: false,
    },
  });
}

async function findOrCreate(model, where, data) {
  const existing = await model.findFirst({ where });
  return existing || model.create({ data });
}

async function seedDemoData() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const firstLevel = await prisma.level.findUnique({ where: { levelNumber: 1 } });

  const admin = await upsertUser(passwordHash, {
    username: 'test_admin',
    firstName: 'مينا',
    lastName: 'عادل',
    displayName: 'مينا عادل',
    role: 'admin',
    phone: '01000000001',
  });
  const priest = await upsertUser(passwordHash, {
    username: 'test_priest',
    firstName: 'أبونا',
    lastName: 'بيشوي',
    displayName: 'أبونا بيشوي',
    role: 'priest',
    phone: '01000000002',
  });
  const instructor = await upsertUser(passwordHash, {
    username: 'test_instructor',
    firstName: 'مريم',
    lastName: 'سمير',
    displayName: 'مريم سمير',
    role: 'instructor',
    phone: '01000000003',
  });
  const parent = await upsertUser(passwordHash, {
    username: 'test_parent',
    firstName: 'ماجد',
    lastName: 'يوسف',
    displayName: 'ماجد يوسف',
    role: 'parent',
    phone: '01000000004',
  });
  const student = await upsertUser(passwordHash, {
    username: 'test_student',
    firstName: 'مارك',
    lastName: 'ماجد',
    displayName: 'مارك ماجد',
    role: 'student',
    schoolYear: 'الصف الخامس الابتدائي',
    dateOfBirth: new Date('2015-03-12'),
    currentLevelId: firstLevel ? firstLevel.id : null,
  });
  const student2 = await upsertUser(passwordHash, {
    username: 'test_student2',
    firstName: 'مارينا',
    lastName: 'ماجد',
    displayName: 'مارينا ماجد',
    role: 'student',
    schoolYear: 'الصف الخامس الابتدائي',
    dateOfBirth: new Date('2015-09-02'),
    currentLevelId: firstLevel ? firstLevel.id : null,
  });

  // Family: the parent is the father, and every member (parent included)
  // carries the same familyId. That single field is what permission checks use.
  const family = await findOrCreate(
    prisma.family,
    { fatherId: parent.id },
    { name: 'أسرة ماجد يوسف', fatherId: parent.id },
  );
  await prisma.user.updateMany({
    where: { id: { in: [parent.id, student.id, student2.id] } },
    data: { familyId: family.id },
  });

  const cls = await findOrCreate(
    prisma.class,
    { name: 'فصل الملاك ميخائيل' },
    {
      name: 'فصل الملاك ميخائيل',
      description: 'فصل مدارس الأحد للصف الخامس الابتدائي',
      gradeLevel: 'الصف الخامس',
      academicYear: '2026-2027',
      createdBy: admin.id,
    },
  );

  for (const [userId, role] of [
    [instructor.id, 'instructor'],
    [student.id, 'student'],
    [student2.id, 'student'],
  ]) {
    await prisma.classMember.upsert({
      where: { classId_userId: { classId: cls.id, userId } },
      update: {},
      create: { classId: cls.id, userId, role },
    });
  }

  const lesson = await findOrCreate(
    prisma.lesson,
    { classId: cls.id, title: 'مثل الزارع' },
    {
      classId: cls.id,
      title: 'مثل الزارع',
      description: 'نتعلم من مثل الزارع كيف نستقبل كلمة الله في قلوبنا.',
      content:
        '<p>خرج الزارع ليزرع، وفيما هو يزرع سقط بعض على الطريق، وبعض على الأماكن المحجرة، وبعض على الشوك، وبعض على الأرض الجيدة فأعطى ثمراً.</p><p>الأرض الجيدة هي القلب الذي يسمع الكلمة ويحفظها.</p>',
      bibleReferences: JSON.stringify(['متى 13: 1-23']),
      category: 'أمثال السيد المسيح',
      xpReward: 50,
      pointsReward: 10,
      status: 'published',
      publishedAt: new Date(),
      createdBy: instructor.id,
    },
  );

  const quiz = await findOrCreate(
    prisma.quiz,
    { classId: cls.id, title: 'اختبار مثل الزارع' },
    {
      classId: cls.id,
      lessonId: lesson.id,
      title: 'اختبار مثل الزارع',
      description: 'اختبر فهمك لدرس مثل الزارع.',
      quizType: 'standard',
      maxAttempts: 3,
      passingScore: 70,
      xpReward: 50,
      pointsReward: 10,
      status: 'published',
      createdBy: instructor.id,
    },
  );

  const questionCount = await prisma.question.count({ where: { quizId: quiz.id } });
  if (questionCount === 0) {
    const questions = [
      {
        text: 'ماذا تمثل الأرض الجيدة في مثل الزارع؟',
        answers: [
          ['القلب الذي يسمع الكلمة ويحفظها', true],
          ['الطريق المزدحم', false],
          ['الأرض المليئة بالشوك', false],
        ],
      },
      {
        text: 'في أي إنجيل ورد مثل الزارع؟',
        answers: [
          ['إنجيل متى', true],
          ['سفر التكوين', false],
          ['سفر المزامير', false],
        ],
      },
    ];
    for (let i = 0; i < questions.length; i += 1) {
      await prisma.question.create({
        data: {
          quizId: quiz.id,
          questionType: 'MCQ',
          questionText: questions[i].text,
          pointsValue: 10,
          orderIndex: i,
          answers: {
            create: questions[i].answers.map(([answerText, isCorrect], orderIndex) => ({
              answerText,
              isCorrect,
              orderIndex,
            })),
          },
        },
      });
    }
  }

  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 7);
  await findOrCreate(
    prisma.task,
    { classId: cls.id, title: 'حفظ المزمور الأول' },
    {
      classId: cls.id,
      lessonId: lesson.id,
      title: 'حفظ المزمور الأول',
      description: 'احفظ المزمور الأول وسمّعه في الفصل أو اكتب ما حفظته.',
      taskType: 'memorization',
      xpReward: 30,
      pointsReward: 5,
      dueDate,
      status: 'published',
      createdBy: instructor.id,
    },
  );

  const rewards = [
    {
      title: 'Coptic cross keychain',
      description: 'A carved wooden cross keychain',
      costPoints: 50,
      inventoryCount: 20,
      meta: { titleAr: 'ميدالية صليب قبطي', descriptionAr: 'صليب خشبي محفور', icon: 'stars' },
    },
    {
      title: 'Pocket Agpeya',
      description: 'Pocket-size Book of Hours',
      costPoints: 100,
      inventoryCount: 10,
      meta: { titleAr: 'أجبية جيب', descriptionAr: 'كتاب صلوات السواعي بحجم الجيب', icon: 'menu_book' },
    },
  ];
  for (const reward of rewards) {
    await findOrCreate(
      prisma.reward,
      { title: reward.title },
      {
        title: reward.title,
        description: reward.description,
        type: 'physical',
        costXp: 0,
        costPoints: reward.costPoints,
        inventoryCount: reward.inventoryCount,
        metadata: JSON.stringify(reward.meta),
      },
    );
  }

  const eventDate = new Date();
  eventDate.setDate(eventDate.getDate() + 14);
  await findOrCreate(
    prisma.event,
    { title: 'يوم روحي لمدارس الأحد' },
    {
      title: 'يوم روحي لمدارس الأحد',
      description: 'يوم روحي وترفيهي لكل فصول مدارس الأحد.',
      type: 'spiritual_day',
      date: eventDate,
      time: '09:00',
      endTime: '17:00',
      location: 'قاعة الكنيسة',
      maxCapacity: 100,
      isPublic: true,
    },
  );

  console.log('Demo data ready. Accounts (development only):');
  for (const u of [admin, priest, instructor, parent, student, student2]) {
    console.log(`  ${u.role.padEnd(10)} ${u.username}`);
  }
  console.log(`  password: ${DEMO_PASSWORD}`);
}

async function main() {
  await seedReferenceData();
  if (SEED_DEMO) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Refusing to seed demo accounts with NODE_ENV=production. Set SEED_DEMO=false.',
      );
    }
    await seedDemoData();
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
