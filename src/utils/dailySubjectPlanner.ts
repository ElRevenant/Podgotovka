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

export function isCardDueNow(
  sr: CardSRState,
  nowMs: number = Date.now(),
): boolean {
  return (
    sr.status === 'hard' ||
    (sr.status !== 'unseen' &&
      sr.nextReviewAt !== undefined &&
      sr.nextReviewAt <= nowMs)
  );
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

  const subjectCardIds = new Set<number>();
  let knownCards = 0;
  let remainingCards = 0;
  let dueTodayCards = 0;
  let knownReviewedTodayCount = 0;
  let clearedDueTodayFallbackCount = 0;
  let firstUnlearnedCardId: number | undefined;
  let firstDueCardId: number | undefined;

  for (const card of cards) {
    subjectCardIds.add(card.id);
    const sr = getCardSRState(srMap, card.id);
    const reviewedToday =
      sr.lastReviewedAt !== undefined && sr.lastReviewedAt >= todayMidnight;

    if (sr.status === 'known') {
      knownCards++;
      if (reviewedToday) {
        knownReviewedTodayCount++;
      }
    } else {
      remainingCards++;
      if (firstUnlearnedCardId === undefined) {
        firstUnlearnedCardId = card.id;
      }
    }

    const isDueOrHard = isCardDueNow(sr, nowMs);
    if (isDueOrHard) {
      dueTodayCards++;
      if (firstDueCardId === undefined) {
        firstDueCardId = card.id;
      }
    } else if (
      reviewedToday &&
      (sr.lastGrade === 'good' || sr.lastGrade === 'easy') &&
      sr.repetitions >= 2
    ) {
      clearedDueTodayFallbackCount++;
    }
  }

  const subjectTaskIds = new Set<string>();
  let solvedTasks = 0;
  let remainingTasks = 0;
  let firstUnsolvedTaskId: string | undefined;

  for (const task of tasks) {
    subjectTaskIds.add(task.id);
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

  // 1) Unique cards that transitioned from !== 'known' to 'known' today and are still 'known'
  const rawLearnedToday = Array.isArray(subjToday.learnedCardIds)
    ? subjToday.learnedCardIds.filter(
        (id) =>
          subjectCardIds.has(id) &&
          getCardSRState(srMap, id).status === 'known',
      ).length
    : Math.min(knownReviewedTodayCount, subjToday.newOrHardLearned);
  const doneCardsToday = Math.min(knownCards, Math.max(0, rawLearnedToday));

  // 2) Unique SM-2 due/hard cards that were cleared with 'good'/'easy' today and are no longer due
  const rawReviewsClearedToday = Array.isArray(subjToday.clearedReviewCardIds)
    ? subjToday.clearedReviewCardIds.filter(
        (id) =>
          subjectCardIds.has(id) &&
          !isCardDueNow(getCardSRState(srMap, id), nowMs),
      ).length
    : Math.min(clearedDueTodayFallbackCount, subjToday.reviews);
  const doneReviewsToday = Math.max(0, rawReviewsClearedToday);

  // 3) Unique tasks of this subject that transitioned to 'solved' today (strictly bounded by solvedTasks)
  const rawTasksSolvedToday = Array.isArray(subjToday.solvedTaskIds)
    ? subjToday.solvedTaskIds.filter(
        (id) =>
          subjectTaskIds.has(id) && (taskMastery[id] ?? 'unsolved') === 'solved',
      ).length
    : subjToday.tasksSolved;
  const doneTasksToday = Math.min(
    solvedTasks,
    Math.max(0, rawTasksSolvedToday),
  );

  const doneFocusMinutesToday = subjToday.focusMinutes;

  const multiplier = intensityMode === 'boost' ? 1.3 : 1.0;

  // 1) Fixed daily theory quota from invariant unlearnedAtStartOfDay = remainingCards + doneCardsToday
  const unlearnedAtStartOfDay = Math.min(
    cards.length,
    remainingCards + doneCardsToday,
  );
  let targetCardsToday = 0;
  if (unlearnedAtStartOfDay > 0) {
    if (intensityMode === 'manual') {
      targetCardsToday = Math.min(
        cards.length,
        unlearnedAtStartOfDay,
        Math.max(1, manualDailyLimit),
      );
    } else {
      targetCardsToday = Math.min(
        cards.length,
        unlearnedAtStartOfDay,
        Math.max(
          1,
          Math.ceil((unlearnedAtStartOfDay / effectiveStudyDays) * multiplier),
        ),
      );
    }
  }

  // 2) Fixed daily SM-2 review quota: reviewsClearedToday + currentDueNowCount
  const targetDueToday = doneReviewsToday + dueTodayCards;

  // 3) Fixed daily tasks quota from invariant unsolvedAtStartOfDay = remainingTasks + doneTasksToday
  const unsolvedAtStartOfDay = Math.min(
    tasks.length,
    remainingTasks + doneTasksToday,
  );
  let targetTasksToday = 0;
  if (tasks.length > 0 && unsolvedAtStartOfDay > 0) {
    if (intensityMode === 'manual') {
      targetTasksToday = Math.min(
        unsolvedAtStartOfDay,
        Math.max(1, Math.round(manualDailyLimit * 0.25)),
      );
    } else {
      targetTasksToday = Math.min(
        unsolvedAtStartOfDay,
        Math.max(
          1,
          Math.ceil((unsolvedAtStartOfDay / effectiveStudyDays) * multiplier),
        ),
      );
    }
  }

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
