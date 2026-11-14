import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Personal study helpers of the Games hub (reading checklist, verse practice).
 * This is practice state kept in the browser only. It never holds XP or points:
 * rewards are always granted and stored by the server.
 */
export interface ReadingPlan {
  id: string;
  title: string;
  titleAr: string;
  chapters: { book: string; chapter: number; read: boolean }[];
  xpReward: number;
  completed: boolean;
}

export interface MemorizedVerse {
  id: string;
  reference: string;
  text: string;
  textAr: string;
  progress: number; // 0 to 100
  isMastered: boolean;
}

interface StudyState {
  readingPlans: ReadingPlan[];
  memorizedVerses: MemorizedVerse[];
  toggleChapterRead: (planId: string, book: string, chapter: number) => void;
  updateVerseProgress: (id: string, progress: number) => void;
}

export const useStudyStore = create<StudyState>()(
  persist(
    (set) => ({
      readingPlans: [
        {
          id: 'plan1',
          title: 'Gospel of Mark - Week 1',
          titleAr: 'إنجيل مرقس - الأسبوع الأول',
          chapters: [1, 2, 3, 4, 5].map((chapter) => ({ book: 'Mark', chapter, read: false })),
          xpReward: 50,
          completed: false,
        },
        {
          id: 'plan2',
          title: 'Genesis Patriarchs',
          titleAr: 'آباء سفر التكوين',
          chapters: [12, 13, 14].map((chapter) => ({ book: 'Genesis', chapter, read: false })),
          xpReward: 40,
          completed: false,
        },
      ],
      memorizedVerses: [
        {
          id: 'v1',
          reference: 'John 3:16',
          text: 'For God so loved the world, that he gave his only Son, that whoever believes in him should not perish but have eternal life.',
          textAr: 'لأَنَّهُ هكَذَا أَحَبَّ اللهُ الْعَالَمَ حَتَّى بَذَلَ ابْنَهُ الْوَحِيدَ، لِكَيْ لاَ يَهْلِكَ كُلُّ مَنْ يُؤْمِنُ بِهِ، بَلْ تَكُونُ لَهُ الْحَيَاةُ الأَبَدِيَّةُ.',
          progress: 0,
          isMastered: false,
        },
        {
          id: 'v2',
          reference: 'Psalm 23:1',
          text: 'The Lord is my shepherd; I shall not want.',
          textAr: 'الرَّبُّ رَاعِيَّ فَلاَ يُعْوِزُنِي شَيْءٌ.',
          progress: 0,
          isMastered: false,
        },
        {
          id: 'v3',
          reference: 'Joshua 1:9',
          text: 'Be strong and courageous. Do not be frightened, and do not be dismayed, for the Lord your God is with you wherever you go.',
          textAr: 'تَقَوَّ وَتَشَجَّعْ! لاَ تَرْهَبْ وَلاَ تَرْتَعِبْ لأَنَّ الرَّبَّ إِلهَكَ مَعَكَ حَيْثُمَا تَذْهَبُ.',
          progress: 0,
          isMastered: false,
        },
      ],

      toggleChapterRead: (planId, book, chapter) =>
        set((state) => ({
          readingPlans: state.readingPlans.map((plan) => {
            if (plan.id !== planId) return plan;
            const chapters = plan.chapters.map((ch) =>
              ch.book === book && ch.chapter === chapter ? { ...ch, read: !ch.read } : ch,
            );
            return { ...plan, chapters, completed: chapters.every((c) => c.read) };
          }),
        })),

      updateVerseProgress: (id, progress) =>
        set((state) => ({
          memorizedVerses: state.memorizedVerses.map((v) =>
            v.id === id ? { ...v, progress, isMastered: progress === 100 } : v,
          ),
        })),
    }),
    { name: 'study-practice' },
  ),
);
