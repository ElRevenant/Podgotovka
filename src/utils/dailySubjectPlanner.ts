import {
  CardSRState,
  CustomSubject,
  DailyActivityMap,
  StudyCategory,
  StudyPlannerSettings,
  SubjectDailyActivity,
  SubjectPlanIntensityMode,
  TaskCard,
  TaskMasteryStatus,
  TheoryCard,
} from '../types/study';
import {
  EXAM_QUESTIONS,
  MATAN_QUESTIONS,
  MATAN_TASKS,
  RK_QUESTIONS,
  RK_TASKS,
  TASKS_AND_EXAMPLES,
} from '../data';
import {addDaysToDateKey, getLocalDateKey} from './cardHelpers';
import {getCardSRState} from './spacedRepetition';

export interface SubjectDailyPlanResult {
  category: StudyCategory;
  shortTitle: string;
  fullTitle: string;
  examDateIso: string;
  examDateShortLabel: string;
  daysLeft: number;
  effectiveStudyDays: number;
  isPastDue: boolean;
  intensityMode: SubjectPlanIntensityMode;
  manualDailyLimit: number;
  // Totals and remaining stock
  totalCards: number;
  knownCards: number;
  remainingCards: number;
  dueTodayCards: number;
  totalTasks: number;
  solvedTasks: number;
  remainingTasks: number;
  // Today's completed counts for this subject
  doneCardsToday: number;
  doneReviewsToday: number;
  doneTasksToday: number;
  doneFocusMinutesToday: number;
  // Today's specific targets (including already completed today)
  targetCardsToday: number;
  targetDueToday: number;
  targetTasksToday: number;
  // Progress percentages (0..100)
  cardsProgressPct: number;
  dueProgressPct: number;
  tasksProgressPct: number;
  overallPlanProgressPct: number;
  // Estimated time in minutes for today's remaining + total plan
  estimatedTotalMinutesToday: number;
  estimatedRemainingMinutesToday: number;
  // First actionable items for 1-click navigation
  firstUnlearnedCardId?: number;
  firstDueCardId?: number;
  firstUnsolvedTaskId?: string;
}

const EMPTY_SUBJECT_ACTIVITY: SubjectDailyActivity = {
  newOrHardLearned: 0,
  reviews: 0,
  tasksSolved: 0,
  focusMinutes: 0,
};

export function formatShortRuDate(dateIso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
  if (!match) return dateIso;
  return `${match[3]}.${match[2]}`;
}

export function computeSubjectDailyPlan(params: {
  category: StudyCategory;
  shortTitle: string;
  fullTitle: string;
  cards: TheoryCard[];
  tasks: TaskCard[];
  srMap: Record<number, CardSRState>;
  taskMastery: Record<string, TaskMasteryStatus>;
  activityLog: DailyActivityMap;
  plannerSettings: StudyPlannerSettings;
  nowMs?: number;
}): SubjectDailyPlanResult {
  const {
    category,
    shortTitle,
    fullTitle,
    cards,
    tasks,
    srMap,
    taskMastery,
    activityLog,
    plannerSettings,
    nowMs = Date.now(),
  } = params;

  const todayKey = getLocalDateKey(new Date(nowMs));
  const examDateIso =
    plannerSettings.examDates[category] ??
    (category === 'rk'
      ? addDaysToDateKey(7)
      : category === 'matan'
        ? addDaysToDateKey(14)
        : addDaysToDateKey(21));

  const todayMidnight = new Date(`${todayKey}T00:00:00`).getTime();
  const targetMidnight = new Date(`${examDateIso}T00:00:00`).getTime();
  const rawDays = Math.ceil((targetMidnight - todayMidnight) / 86400000);
  const isPastDue = Number.isFinite(rawDays) && rawDays < 0;
  const daysLeft = Math.max(0, Number.isFinite(rawDays) ? rawDays : 14);
  // Reserve 1 day before the exam for pure final review
  const effectiveStudyDays = Math.max(1, daysLeft - 1);

  const intensityMode: SubjectPlanIntensityMode =
    plannerSettings.intensityModesBySubject?.[category] ?? 'even';
  const manualDailyLimit =
    plannerSettings.dailyGoalsBySubject?.[category] ??
    plannerSettings.dailyGoal ??
    15;

  const todayEntry = activityLog[todayKey];
  const subjToday: SubjectDailyActivity =
    todayEntry?.bySubject?.[category] ?? EMPTY_SUBJECT_ACTIVITY;

  let knownCards = 0;
  let remainingCards = 0;
  let dueTodayCards = 0;
  let firstUnlearnedCardId: number | undefined;
  let firstDueCardId: number | undefined;

  for (const card of cards) {
    const sr = getCardSRState(srMap, card.id);
    if (sr.status === 'known') {
      knownCards++;
    } else {
      remainingCards++;
      if (firstUnlearnedCardId === undefined) {
        firstUnlearnedCardId = card.id;
      }
    }

    const isDueOrHard =
      sr.status === 'hard' ||
      (sr.status !== 'unseen' &&
        sr.nextReviewAt !== undefined &&
        sr.nextReviewAt <= nowMs);
    if (isDueOrHard) {
      dueTodayCards++;
      if (firstDueCardId === undefined) {
        firstDueCardId = card.id;
      }
    }
  }

  let solvedTasks = 0;
  let remainingTasks = 0;
  let firstUnsolvedTaskId: string | undefined;

  for (const task of tasks) {
    const st = taskMastery[task.id] ?? 'unsolved';
    if (st === 'solved') {
      solvedTasks++;
    } else {
      remainingTasks++;
      if (firstUnsolvedTaskId === undefined) {
        firstUnsolvedTaskId = task.id;
      }
    }
  }

  const doneCardsToday = subjToday.newOrHardLearned;
  const doneReviewsToday = subjToday.reviews;
  const doneTasksToday = subjToday.tasksSolved;
  const doneFocusMinutesToday = subjToday.focusMinutes;

  const multiplier = intensityMode === 'boost' ? 1.3 : 1.0;

  // 1) Target new/unmastered cards to learn today (including those already learned today)
  let rawNeededCardsLeftToday = Math.ceil(
    (remainingCards / effectiveStudyDays) * multiplier,
  );
  if (intensityMode === 'manual') {
    rawNeededCardsLeftToday = Math.max(
      0,
      Math.min(remainingCards, manualDailyLimit - doneCardsToday),
    );
  }
  const targetCardsToday =
    remainingCards === 0 && doneCardsToday === 0
      ? 0
      : Math.max(doneCardsToday, doneCardsToday + rawNeededCardsLeftToday);

  // 2) Target SM-2 due/hard cards to repeat today (including reviews already done today)
  const targetDueToday =
    dueTodayCards === 0 && doneReviewsToday === 0
      ? 0
      : doneReviewsToday + dueTodayCards;

  // 3) Target tasks to solve today (including tasks already solved today)
  let rawNeededTasksLeftToday =
    remainingTasks > 0
      ? Math.ceil((remainingTasks / effectiveStudyDays) * multiplier)
      : 0;
  if (intensityMode === 'manual' && remainingTasks > 0) {
    rawNeededTasksLeftToday = Math.min(
      remainingTasks,
      Math.max(1, Math.round(manualDailyLimit * 0.25) - doneTasksToday),
    );
    rawNeededTasksLeftToday = Math.max(0, rawNeededTasksLeftToday);
  }
  const targetTasksToday =
    tasks.length === 0
      ? 0
      : remainingTasks === 0 && doneTasksToday === 0
        ? 0
        : Math.max(doneTasksToday, doneTasksToday + rawNeededTasksLeftToday);

  const cardsProgressPct =
    targetCardsToday === 0
      ? 100
      : Math.min(100, Math.round((doneCardsToday / targetCardsToday) * 100));

  const dueProgressPct =
    targetDueToday === 0
      ? 100
      : Math.min(100, Math.round((doneReviewsToday / targetDueToday) * 100));

  const tasksProgressPct =
    targetTasksToday === 0
      ? 100
      : Math.min(100, Math.round((doneTasksToday / targetTasksToday) * 100));

  const totalTargetUnits =
    targetCardsToday + targetDueToday + targetTasksToday * 2;
  const totalDoneUnits =
    Math.min(doneCardsToday, targetCardsToday) +
    Math.min(doneReviewsToday, targetDueToday) +
    Math.min(doneTasksToday, targetTasksToday) * 2;

  const overallPlanProgressPct =
    totalTargetUnits === 0
      ? 100
      : Math.min(100, Math.round((totalDoneUnits / totalTargetUnits) * 100));

  const estimatedTotalMinutesToday = Math.ceil(
    targetCardsToday * 1.5 + targetDueToday * 0.8 + targetTasksToday * 6,
  );

  const leftCardsToday = Math.max(0, targetCardsToday - doneCardsToday);
  const leftDueToday = Math.max(0, targetDueToday - doneReviewsToday);
  const leftTasksToday = Math.max(0, targetTasksToday - doneTasksToday);

  const estimatedRemainingMinutesToday = Math.ceil(
    leftCardsToday * 1.5 + leftDueToday * 0.8 + leftTasksToday * 6,
  );

  return {
    category,
    shortTitle,
    fullTitle,
    examDateIso,
    examDateShortLabel: formatShortRuDate(examDateIso),
    daysLeft,
    effectiveStudyDays,
    isPastDue,
    intensityMode,
    manualDailyLimit,
    totalCards: cards.length,
    knownCards,
    remainingCards,
    dueTodayCards,
    totalTasks: tasks.length,
    solvedTasks,
    remainingTasks,
    doneCardsToday,
    doneReviewsToday,
    doneTasksToday,
    doneFocusMinutesToday,
    targetCardsToday,
    targetDueToday,
    targetTasksToday,
    cardsProgressPct,
    dueProgressPct,
    tasksProgressPct,
    overallPlanProgressPct,
    estimatedTotalMinutesToday,
    estimatedRemainingMinutesToday,
    firstUnlearnedCardId,
    firstDueCardId,
    firstUnsolvedTaskId,
  };
}

export function computeAllSubjectsDailyPlans(params: {
  customCards: TheoryCard[];
  customSubjects: CustomSubject[];
  srMap: Record<number, CardSRState>;
  taskMastery: Record<string, TaskMasteryStatus>;
  activityLog: DailyActivityMap;
  plannerSettings: StudyPlannerSettings;
  nowMs?: number;
}): SubjectDailyPlanResult[] {
  const {
    customCards,
    customSubjects,
    srMap,
    taskMastery,
    activityLog,
    plannerSettings,
    nowMs = Date.now(),
  } = params;

  const matanCards = [
    ...MATAN_QUESTIONS,
    ...customCards.filter((c) => c.category === 'matan'),
  ];
  const rkCards = [
    ...RK_QUESTIONS,
    ...customCards.filter((c) => c.category === 'rk'),
  ];
  const examCards = [
    ...EXAM_QUESTIONS,
    ...customCards.filter(
      (c) =>
        c.category !== 'rk' &&
        c.category !== 'matan' &&
        !String(c.category ?? '').startsWith('custom_'),
    ),
  ];

  const plans: SubjectDailyPlanResult[] = [
    computeSubjectDailyPlan({
      category: 'matan',
      shortTitle: 'Матан',
      fullTitle: 'Матан · Экзамен',
      cards: matanCards,
      tasks: MATAN_TASKS,
      srMap,
      taskMastery,
      activityLog,
      plannerSettings,
      nowMs,
    }),
    computeSubjectDailyPlan({
      category: 'rk',
      shortTitle: 'Ангем',
      fullTitle: 'Ангем · РК и Экзамен',
      cards: rkCards,
      tasks: RK_TASKS,
      srMap,
      taskMastery,
      activityLog,
      plannerSettings,
      nowMs,
    }),
    computeSubjectDailyPlan({
      category: 'exam',
      shortTitle: 'АИП C++',
      fullTitle: 'АИП C/C++ · Экзамен',
      cards: examCards,
      tasks: TASKS_AND_EXAMPLES,
      srMap,
      taskMastery,
      activityLog,
      plannerSettings,
      nowMs,
    }),
  ];

  for (const subj of customSubjects) {
    const extra = customCards.filter((c) => c.category === subj.id);
    plans.push(
      computeSubjectDailyPlan({
        category: subj.id,
        shortTitle: subj.shortName,
        fullTitle: subj.name,
        cards: [...subj.cards, ...extra],
        tasks: [],
        srMap,
        taskMastery,
        activityLog,
        plannerSettings,
        nowMs,
      }),
    );
  }

  return plans;
}
