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
  MATAN_RK2_QUESTIONS,
  MATAN_TASKS,
  RK_QUESTIONS,
  RK_TASKS,
  TASKS_AND_EXAMPLES,
  THEOINF_QUESTIONS,
  THEOINF_TASKS,
} from '../data';
import {addDaysToDateKey, getLocalDateKey} from './cardHelpers';
import {getCardSRState} from './spacedRepetition';

export const DAILY_ASSIGNED_CARDS_STORAGE_KEY =
  'aip_exam_daily_assigned_cards_v1';

const DAILY_BONUS_QUOTA_STORAGE_KEY = 'aip_exam_daily_bonus_quota_v1';

export type DailyAssignedCardsStore = Record<string, Record<string, number[]>>;
type DailyBonusQuotaStore = Record<string, Record<string, number>>;

export interface AssignedDailyCardItem {
  id: number;
  badgeLabel?: string;
  question: string;
  status: 'unseen' | 'hard' | 'learning' | 'known';
  isKnown: boolean;
  lapses: number;
}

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
  // Concrete assigned cards for today's theory quota
  assignedCardIds: number[];
  assignedCards: AssignedDailyCardItem[];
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

export function loadDailyAssignedCardsStore(): DailyAssignedCardsStore {
  try {
    const raw = localStorage.getItem(DAILY_ASSIGNED_CARDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: DailyAssignedCardsStore = {};
    for (const [dateKey, byCat] of Object.entries(parsed)) {
      if (byCat && typeof byCat === 'object') {
        clean[dateKey] = {};
        for (const [cat, ids] of Object.entries(
          byCat as Record<string, unknown>,
        )) {
          if (Array.isArray(ids)) {
            clean[dateKey][cat] = Array.from(
              new Set(
                ids.filter(
                  (id): id is number =>
                    typeof id === 'number' && Number.isInteger(id),
                ),
              ),
            );
          }
        }
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveDailyAssignedCardsForSubject(
  dateKey: string,
  category: StudyCategory,
  cardIds: number[],
): void {
  try {
    const store = loadDailyAssignedCardsStore();
    const dedup = Array.from(new Set(cardIds));
    store[dateKey] = {
      ...(store[dateKey] ?? {}),
      [category]: dedup,
    };
    localStorage.setItem(
      DAILY_ASSIGNED_CARDS_STORAGE_KEY,
      JSON.stringify(store),
    );
  } catch {
    // ignore storage errors
  }
}

function loadDailyBonusQuota(dateKey: string, category: StudyCategory): number {
  try {
    const raw = localStorage.getItem(DAILY_BONUS_QUOTA_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as DailyBonusQuotaStore;
    const val = parsed?.[dateKey]?.[category];
    return typeof val === 'number' && Number.isFinite(val) && val > 0
      ? Math.round(val)
      : 0;
  } catch {
    return 0;
  }
}

export function setDailyBonusQuota(
  dateKey: string,
  category: StudyCategory,
  bonusCount: number,
): void {
  try {
    const raw = localStorage.getItem(DAILY_BONUS_QUOTA_STORAGE_KEY);
    const parsed: DailyBonusQuotaStore = raw ? JSON.parse(raw) : {};
    parsed[dateKey] = {
      ...(parsed[dateKey] ?? {}),
      [category]: Math.max(0, Math.round(bonusCount)),
    };
    localStorage.setItem(
      DAILY_BONUS_QUOTA_STORAGE_KEY,
      JSON.stringify(parsed),
    );
  } catch {
    // ignore storage errors
  }
}

/**
 * Selects unlearned candidate cards in strict priority order:
 * 1) Hard / error cards (status === 'hard' || lapses > 0)
 * 2) Cards in progress (status === 'learning', one step away from 'known')
 * 3) New cards (status === 'unseen') sequentially by deck/ticket order
 */
export function selectPriorityUnlearnedCards(params: {
  cards: TheoryCard[];
  srMap: Record<number, CardSRState>;
  excludeIds: Set<number>;
  count: number;
  deprioritizeIds?: Set<number>;
}): number[] {
  const {cards, srMap, excludeIds, count, deprioritizeIds} = params;
  if (count <= 0) return [];

  const deckIndexMap = new Map<number, number>();
  cards.forEach((c, idx) => deckIndexMap.set(c.id, idx));

  const tier1HardOrLapses: TheoryCard[] = [];
  const tier2Learning: TheoryCard[] = [];
  const tier3Unseen: TheoryCard[] = [];

  for (const card of cards) {
    if (excludeIds.has(card.id)) continue;
    const sr = getCardSRState(srMap, card.id);
    if (sr.status === 'known') continue;

    if (sr.status === 'hard' || sr.lapses > 0) {
      tier1HardOrLapses.push(card);
    } else if (sr.status === 'learning') {
      tier2Learning.push(card);
    } else {
      tier3Unseen.push(card);
    }
  }

  const deprioPenalty = (id: number) => (deprioritizeIds?.has(id) ? 1 : 0);

  tier1HardOrLapses.sort((a, b) => {
    const pDiff = deprioPenalty(a.id) - deprioPenalty(b.id);
    if (pDiff !== 0) return pDiff;
    const srA = getCardSRState(srMap, a.id);
    const srB = getCardSRState(srMap, b.id);
    if (srB.lapses !== srA.lapses) return srB.lapses - srA.lapses;
    return (deckIndexMap.get(a.id) ?? 0) - (deckIndexMap.get(b.id) ?? 0);
  });

  tier2Learning.sort((a, b) => {
    const pDiff = deprioPenalty(a.id) - deprioPenalty(b.id);
    if (pDiff !== 0) return pDiff;
    const srA = getCardSRState(srMap, a.id);
    const srB = getCardSRState(srMap, b.id);
    if (srB.repetitions !== srA.repetitions) {
      return srB.repetitions - srA.repetitions;
    }
    return (deckIndexMap.get(a.id) ?? 0) - (deckIndexMap.get(b.id) ?? 0);
  });

  tier3Unseen.sort((a, b) => {
    const pDiff = deprioPenalty(a.id) - deprioPenalty(b.id);
    if (pDiff !== 0) return pDiff;
    return (deckIndexMap.get(a.id) ?? 0) - (deckIndexMap.get(b.id) ?? 0);
  });

  const orderedCandidates = [
    ...tier1HardOrLapses,
    ...tier2Learning,
    ...tier3Unseen,
  ];

  return orderedCandidates.slice(0, count).map((c) => c.id);
}

/**
 * Rebuilds today's assigned card pack or adds an extra batch of cards above plan:
 * - If `extraCountToAdd` is provided (or all currently assigned cards are already 'known'),
 *   appends new priority unlearned cards to today's pack.
 * - Otherwise, keeps already-learned ('known') cards from today's pack and refreshes
 *   the remaining unlearned slots with new priority unlearned cards.
 */
export function rebuildOrExtendDailyAssignedCards(params: {
  category: StudyCategory;
  cards: TheoryCard[];
  srMap: Record<number, CardSRState>;
  currentAssignedIds: number[];
  baseQuota: number;
  extraCountToAdd?: number;
  nowMs?: number;
}): number[] {
  const {
    category,
    cards,
    srMap,
    currentAssignedIds,
    baseQuota,
    extraCountToAdd,
    nowMs = Date.now(),
  } = params;
  const todayKey = getLocalDateKey(new Date(nowMs));
  const validCardSet = new Set(cards.map((c) => c.id));
  const cleanCurrent = currentAssignedIds.filter((id) => validCardSet.has(id));

  const knownInCurrent = cleanCurrent.filter(
    (id) => getCardSRState(srMap, id).status === 'known',
  );
  const unlearnedInCurrent = cleanCurrent.filter(
    (id) => getCardSRState(srMap, id).status !== 'known',
  );

  const allCurrentMastered =
    cleanCurrent.length > 0 && unlearnedInCurrent.length === 0;

  if (extraCountToAdd !== undefined || allCurrentMastered) {
    // Extend today's pack with +N extra unlearned cards
    const addCount = Math.max(1, extraCountToAdd ?? Math.max(3, baseQuota));
    const excludeSet = new Set(cleanCurrent);
    const extraPicked = selectPriorityUnlearnedCards({
      cards,
      srMap,
      excludeIds: excludeSet,
      count: addCount,
    });
    const nextPack = [...cleanCurrent, ...extraPicked];
    const nextBonus = Math.max(0, nextPack.length - baseQuota);
    setDailyBonusQuota(todayKey, category, nextBonus);
    saveDailyAssignedCardsForSubject(todayKey, category, nextPack);
    return nextPack;
  }

  // Otherwise, keep cards already mastered today and cycle the unlearned slots
  const targetLen = Math.max(baseQuota, cleanCurrent.length);
  const slotsToFill = Math.max(0, targetLen - knownInCurrent.length);
  const excludeSet = new Set(knownInCurrent);
  const deprioritizeSet = new Set(unlearnedInCurrent);

  const freshUnlearned = selectPriorityUnlearnedCards({
    cards,
    srMap,
    excludeIds: excludeSet,
    count: slotsToFill,
    deprioritizeIds: deprioritizeSet,
  });

  const nextPack = [...knownInCurrent, ...freshUnlearned];
  saveDailyAssignedCardsForSubject(todayKey, category, nextPack);
  return nextPack;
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
    (category === 'rk' || category === 'matan_rk2'
      ? addDaysToDateKey(7)
      : category === 'matan'
        ? addDaysToDateKey(14)
        : category === 'theoinf'
          ? addDaysToDateKey(16)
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
  const cardById = new Map<number, TheoryCard>();
  let knownCards = 0;
  let remainingCards = 0;
  let dueTodayCards = 0;
  let knownReviewedTodayCount = 0;
  let clearedDueTodayFallbackCount = 0;
  let firstUnlearnedDeckCardId: number | undefined;
  let firstDueCardId: number | undefined;

  for (const card of cards) {
    subjectCardIds.add(card.id);
    cardById.set(card.id, card);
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
      if (firstUnlearnedDeckCardId === undefined) {
        firstUnlearnedDeckCardId = card.id;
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
  const learnedTodayIdList = Array.isArray(subjToday.learnedCardIds)
    ? subjToday.learnedCardIds.filter(
        (id) =>
          subjectCardIds.has(id) &&
          getCardSRState(srMap, id).status === 'known',
      )
    : [];
  const rawLearnedToday = Array.isArray(subjToday.learnedCardIds)
    ? learnedTodayIdList.length
    : Math.min(knownReviewedTodayCount, subjToday.newOrHardLearned);
  const learnedTodayCount = Math.min(knownCards, Math.max(0, rawLearnedToday));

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

  // 1) Fixed base daily theory quota from invariant unlearnedAtStartOfDay = remainingCards + learnedTodayCount
  const unlearnedAtStartOfDay = Math.min(
    cards.length,
    remainingCards + learnedTodayCount,
  );
  let baseTargetCardsToday = 0;
  if (unlearnedAtStartOfDay > 0) {
    if (intensityMode === 'manual') {
      baseTargetCardsToday = Math.min(
        cards.length,
        unlearnedAtStartOfDay,
        Math.max(1, manualDailyLimit),
      );
    } else {
      baseTargetCardsToday = Math.min(
        cards.length,
        unlearnedAtStartOfDay,
        Math.max(
          1,
          Math.ceil((unlearnedAtStartOfDay / effectiveStudyDays) * multiplier),
        ),
      );
    }
  }

  const bonusQuota = loadDailyBonusQuota(todayKey, category);
  const desiredPackSize = Math.min(
    cards.length,
    unlearnedAtStartOfDay,
    baseTargetCardsToday + bonusQuota,
  );

  // Reconcile and persist today's concrete assigned card IDs for this subject
  const store = loadDailyAssignedCardsStore();
  const savedForSubj = (store[todayKey]?.[category] ?? []).filter((id) =>
    subjectCardIds.has(id),
  );

  let assignedCardIds = [...savedForSubj];
  let needsSave =
    savedForSubj.length !== (store[todayKey]?.[category] ?? []).length;

  // If the student learned a card today outside the pack while untouched slots remain, include it
  for (const learnedId of learnedTodayIdList) {
    if (!assignedCardIds.includes(learnedId)) {
      if (assignedCardIds.length < desiredPackSize) {
        assignedCardIds.unshift(learnedId);
        needsSave = true;
      } else {
        // Swap with the last unlearned card in assignedCardIds so the pack size stays constant
        for (let i = assignedCardIds.length - 1; i >= 0; i--) {
          if (getCardSRState(srMap, assignedCardIds[i]).status !== 'known') {
            assignedCardIds[i] = learnedId;
            needsSave = true;
            break;
          }
        }
      }
    }
  }

  if (assignedCardIds.length < desiredPackSize) {
    const excludeSet = new Set(assignedCardIds);
    const addedIds = selectPriorityUnlearnedCards({
      cards,
      srMap,
      excludeIds: excludeSet,
      count: desiredPackSize - assignedCardIds.length,
    });
    if (addedIds.length > 0) {
      assignedCardIds = [...assignedCardIds, ...addedIds];
      needsSave = true;
    }
  } else if (assignedCardIds.length > desiredPackSize) {
    // User reduced the daily limit: keep all already-known cards in the pack plus top remaining up to desiredPackSize
    const knownInPack = assignedCardIds.filter(
      (id) => getCardSRState(srMap, id).status === 'known',
    );
    const unlearnedInPack = assignedCardIds.filter(
      (id) => getCardSRState(srMap, id).status !== 'known',
    );
    const allowedUnlearned = Math.max(0, desiredPackSize - knownInPack.length);
    assignedCardIds = [
      ...knownInPack,
      ...unlearnedInPack.slice(0, allowedUnlearned),
    ];
    needsSave = true;
  }

  if (needsSave) {
    saveDailyAssignedCardsForSubject(todayKey, category, assignedCardIds);
  }

  const assignedCards: AssignedDailyCardItem[] = assignedCardIds
    .map((id): AssignedDailyCardItem | null => {
      const card = cardById.get(id);
      if (!card) return null;
      const sr = getCardSRState(srMap, id);
      return {
        id: card.id,
        badgeLabel: card.badgeLabel,
        question: card.question,
        status: sr.status,
        isKnown: sr.status === 'known',
        lapses: sr.lapses,
      };
    })
    .filter((item): item is AssignedDailyCardItem => item !== null);

  const assignedKnownCount = assignedCards.filter((c) => c.isKnown).length;
  const targetCardsToday = assignedCards.length;
  const doneCardsToday = Math.min(
    targetCardsToday,
    Math.max(assignedKnownCount, learnedTodayCount),
  );

  const firstUnlearnedAssignedId = assignedCards.find((c) => !c.isKnown)?.id;
  const firstUnlearnedCardId =
    firstUnlearnedAssignedId ??
    assignedCards[0]?.id ??
    firstUnlearnedDeckCardId;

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
    assignedCardIds,
    assignedCards,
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
  const matanRk2Cards = [
    ...MATAN_RK2_QUESTIONS,
    ...customCards.filter((c) => c.category === 'matan_rk2'),
  ];
  const rkCards = [
    ...RK_QUESTIONS,
    ...customCards.filter((c) => c.category === 'rk'),
  ];
  const theoinfCards = [
    ...THEOINF_QUESTIONS,
    ...customCards.filter((c) => c.category === 'theoinf'),
  ];
  const examCards = [
    ...EXAM_QUESTIONS,
    ...customCards.filter(
      (c) =>
        c.category !== 'rk' &&
        c.category !== 'matan' &&
        c.category !== 'matan_rk2' &&
        c.category !== 'theoinf' &&
        !String(c.category ?? '').startsWith('custom_'),
    ),
  ];

  const plans: SubjectDailyPlanResult[] = [
    computeSubjectDailyPlan({
      category: 'theoinf',
      shortTitle: 'ТИ',
      fullTitle: 'ТИ · Экзамен (Теоретическая информатика)',
      cards: theoinfCards,
      tasks: THEOINF_TASKS,
      srMap,
      taskMastery,
      activityLog,
      plannerSettings,
      nowMs,
    }),
    computeSubjectDailyPlan({
      category: 'matan_rk2',
      shortTitle: 'Матан · РК 2',
      fullTitle: 'Матан · РК 2 (Теория, 33 вопроса)',
      cards: matanRk2Cards,
      tasks: [],
      srMap,
      taskMastery,
      activityLog,
      plannerSettings,
      nowMs,
    }),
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
      shortTitle: 'Ангем · РК 2',
      fullTitle: 'Ангем · РК 2 (Матрицы и СЛАУ)',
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
