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
  MATAN_RK2_TASKS,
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

export const DAILY_ASSIGNED_TASKS_STORAGE_KEY =
  'aip_exam_daily_assigned_tasks_v1';

const DAILY_BONUS_QUOTA_STORAGE_KEY = 'aip_exam_daily_bonus_quota_v1';

export type DailyAssignedCardsStore = Record<string, Record<string, number[]>>;
export type DailyAssignedTasksStore = Record<string, Record<string, string[]>>;
type DailyBonusQuotaStore = Record<string, Record<string, number>>;

export interface AssignedDailyCardItem {
  id: number;
  badgeLabel?: string;
  question: string;
  status: 'unseen' | 'hard' | 'learning' | 'known';
  isKnown: boolean;
  lapses: number;
}

export interface AssignedDailyTaskItem {
  id: string;
  badgeNumber: string;
  title: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  estimatedMinutes: number;
  difficultyReason?: string;
  status: TaskMasteryStatus;
  isSolved: boolean;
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
  // Concrete difficulty-balanced assigned tasks for today's practice quota
  assignedTaskIds: string[];
  assignedTasks: AssignedDailyTaskItem[];
  assignedTasksMinutesToday: number;
  assignedTasksRemainingMinutesToday: number;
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

export function getTaskDifficulty(task: TaskCard): 1 | 2 | 3 | 4 | 5 {
  if (
    task.difficulty === 1 ||
    task.difficulty === 2 ||
    task.difficulty === 3 ||
    task.difficulty === 4 ||
    task.difficulty === 5
  ) {
    return task.difficulty;
  }
  return 3;
}

export function defaultMinutesForDifficulty(
  difficulty: 1 | 2 | 3 | 4 | 5,
): number {
  switch (difficulty) {
    case 1:
      return 4;
    case 2:
      return 7;
    case 3:
      return 12;
    case 4:
      return 17;
    case 5:
      return 24;
  }
}

export function getTaskEstimatedMinutes(task: TaskCard): number {
  if (
    typeof task.estimatedMinutes === 'number' &&
    Number.isFinite(task.estimatedMinutes) &&
    task.estimatedMinutes > 0
  ) {
    return Math.round(task.estimatedMinutes);
  }
  return defaultMinutesForDifficulty(getTaskDifficulty(task));
}

export function loadDailyAssignedTasksStore(): DailyAssignedTasksStore {
  try {
    const raw = localStorage.getItem(DAILY_ASSIGNED_TASKS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: DailyAssignedTasksStore = {};
    for (const [dateKey, byCat] of Object.entries(parsed)) {
      if (byCat && typeof byCat === 'object') {
        clean[dateKey] = {};
        for (const [cat, ids] of Object.entries(
          byCat as Record<string, unknown>,
        )) {
          if (Array.isArray(ids)) {
            clean[dateKey][cat] = Array.from(
              new Set(ids.filter((id): id is string => typeof id === 'string')),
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

export function saveDailyAssignedTasksForSubject(
  dateKey: string,
  category: StudyCategory,
  taskIds: string[],
): void {
  try {
    const store = loadDailyAssignedTasksStore();
    const dedup = Array.from(new Set(taskIds));
    store[dateKey] = {
      ...(store[dateKey] ?? {}),
      [category]: dedup,
    };
    localStorage.setItem(
      DAILY_ASSIGNED_TASKS_STORAGE_KEY,
      JSON.stringify(store),
    );
  } catch {
    // ignore storage errors
  }
}

/**
 * Selects today's unsolved tasks using weighted difficulty balancing:
 * - Distributes total estimatedMinutes evenly across effectiveStudyDays
 * - Progress-aware ordering: easy/base (1–2★) first for warm-up & foundation,
 *   paired with at most 1 hard (4–5★) task per day (or 2 medium 3★) so heavy
 *   tasks never pile up on a single day
 * - Places 5★ "boss" tasks in the middle of the study window, reserving the
 *   final study day before the exam for lighter tasks
 */
export function selectBalancedDailyTasks(params: {
  tasks: TaskCard[];
  taskMastery: Record<string, TaskMasteryStatus>;
  excludeIds: Set<string>;
  targetMinutes: number;
  maxCount: number;
  effectiveStudyDays: number;
}): string[] {
  const {
    tasks,
    taskMastery,
    excludeIds,
    targetMinutes,
    maxCount,
    effectiveStudyDays,
  } = params;
  if (maxCount <= 0) return [];

  const deckIndexMap = new Map<string, number>();
  tasks.forEach((t, idx) => deckIndexMap.set(t.id, idx));

  const candidates = tasks.filter(
    (t) =>
      !excludeIds.has(t.id) && (taskMastery[t.id] ?? 'unsolved') !== 'solved',
  );
  if (candidates.length === 0) return [];
  if (candidates.length <= maxCount && effectiveStudyDays <= 1) {
    return candidates.map((t) => t.id);
  }

  const byDeckOrder = (a: TaskCard, b: TaskCard) => {
    const dDiff = getTaskDifficulty(a) - getTaskDifficulty(b);
    if (dDiff !== 0) return dDiff;
    return (deckIndexMap.get(a.id) ?? 0) - (deckIndexMap.get(b.id) ?? 0);
  };

  const easy = candidates
    .filter((t) => getTaskDifficulty(t) <= 2)
    .sort(byDeckOrder);
  const medium = candidates
    .filter((t) => getTaskDifficulty(t) === 3)
    .sort(byDeckOrder);
  const hard4 = candidates
    .filter((t) => getTaskDifficulty(t) === 4)
    .sort(byDeckOrder);
  const boss5 = candidates
    .filter((t) => getTaskDifficulty(t) === 5)
    .sort(byDeckOrder);

  const hardPool = [...hard4, ...boss5];
  const hardCountTotal = hard4.length + boss5.length;
  // Cap hard (4–5★) tasks per day so they never dump together unless unavoidable
  const maxHardToday =
    hardCountTotal === 0
      ? 0
      : Math.max(1, Math.ceil(hardCountTotal / Math.max(1, effectiveStudyDays)));
  // Reserve pure 5★ boss tasks for the middle of the schedule when there are >= 4 days and easier tasks exist
  const deferBoss5 =
    effectiveStudyDays >= 4 &&
    boss5.length < hardCountTotal &&
    easy.length + medium.length + hard4.length >= maxCount;

  const pickableHard = deferBoss5 ? hard4 : hardPool;
  const fallbackHard = deferBoss5 ? boss5 : [];

  const picked: TaskCard[] = [];
  const pickedIds = new Set<string>();
  let usedMinutes = 0;
  let hardPicked = 0;

  const takeFrom = (pool: TaskCard[], allowOverBudget: boolean): boolean => {
    const idx = pool.findIndex((t) => !pickedIds.has(t.id));
    if (idx === -1) return false;
    const candidate = pool[idx];
    const mins = getTaskEstimatedMinutes(candidate);
    if (
      !allowOverBudget &&
      picked.length > 0 &&
      usedMinutes + mins > targetMinutes * 1.25
    ) {
      return false;
    }
    picked.push(candidate);
    pickedIds.add(candidate.id);
    usedMinutes += mins;
    if (getTaskDifficulty(candidate) >= 4) hardPicked++;
    return true;
  };

  // Step 1: Start with 1–2 easy/base tasks (1–2★) for fast ramp-up & foundation
  takeFrom(easy, true);
  if (picked.length < maxCount && usedMinutes < targetMinutes * 0.55) {
    takeFrom(easy, false);
  }

  // Step 2: Mix in at most 1 hard task (4–5★) if time budget allows and it won't overload the day
  if (
    picked.length < maxCount &&
    hardPicked < maxHardToday &&
    pickableHard.length > 0
  ) {
    const nextHard = pickableHard.find((t) => !pickedIds.has(t.id));
    if (nextHard) {
      const hardMins = getTaskEstimatedMinutes(nextHard);
      if (
        picked.length === 0 ||
        usedMinutes + hardMins <= Math.max(targetMinutes * 1.35, 22)
      ) {
        takeFrom(pickableHard, true);
      }
    }
  }

  // Step 3: Fill remaining slots up to budget/count with medium (3★), then easy (1–2★), then hard
  while (picked.length < maxCount && usedMinutes < targetMinutes) {
    const before = picked.length;
    if (!takeFrom(medium, false)) {
      if (!takeFrom(easy, false)) {
        if (hardPicked < maxHardToday && takeFrom(pickableHard, false)) {
          // picked a hard task
        } else if (hardPicked < maxHardToday && takeFrom(fallbackHard, false)) {
          // picked a fallback boss task
        }
      }
    }
    if (picked.length === before) break;
  }

  // Step 4: Guarantee at least 1 task is assigned if unsolved candidates remain
  if (picked.length === 0) {
    if (!takeFrom(easy, true)) {
      if (!takeFrom(medium, true)) {
        if (!takeFrom(pickableHard, true)) {
          takeFrom(fallbackHard, true);
        }
      }
    }
  }

  // Sort final daily pack gently from easiest to hardest for smooth study momentum
  picked.sort((a, b) => getTaskDifficulty(a) - getTaskDifficulty(b));
  return picked.map((t) => t.id);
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
  const solvedTodayIdList = Array.isArray(subjToday.solvedTaskIds)
    ? subjToday.solvedTaskIds.filter(
        (id) =>
          subjectTaskIds.has(id) && (taskMastery[id] ?? 'unsolved') === 'solved',
      )
    : [];
  const rawTasksSolvedToday = Array.isArray(subjToday.solvedTaskIds)
    ? solvedTodayIdList.length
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

  // 3) Fixed weighted daily tasks quota & persistent difficulty-balanced task pack
  const taskById = new Map<string, TaskCard>();
  for (const t of tasks) {
    taskById.set(t.id, t);
  }

  const unsolvedAtStartOfDay = Math.min(
    tasks.length,
    remainingTasks + doneTasksToday,
  );
  const unsolvedStartMinutes = tasks.reduce((sum, t) => {
    const st = taskMastery[t.id] ?? 'unsolved';
    if (st !== 'solved' || solvedTodayIdList.includes(t.id)) {
      return sum + getTaskEstimatedMinutes(t);
    }
    return sum;
  }, 0);

  let desiredTaskCount = 0;
  let targetTaskMinutesToday = 0;
  if (tasks.length > 0 && unsolvedAtStartOfDay > 0) {
    if (intensityMode === 'manual') {
      desiredTaskCount = Math.min(
        unsolvedAtStartOfDay,
        Math.max(1, Math.round(manualDailyLimit * 0.25)),
      );
      targetTaskMinutesToday = Math.min(
        unsolvedStartMinutes,
        Math.max(10, desiredTaskCount * 12),
      );
    } else {
      targetTaskMinutesToday = Math.min(
        unsolvedStartMinutes,
        Math.max(
          8,
          Math.ceil((unsolvedStartMinutes / effectiveStudyDays) * multiplier),
        ),
      );
      desiredTaskCount = Math.min(
        unsolvedAtStartOfDay,
        Math.max(
          1,
          Math.ceil((unsolvedAtStartOfDay / effectiveStudyDays) * multiplier),
        ),
      );
    }
  }

  const tasksStore = loadDailyAssignedTasksStore();
  const savedTasksForSubj = (tasksStore[todayKey]?.[category] ?? []).filter(
    (id) => subjectTaskIds.has(id),
  );
  let assignedTaskIds = [...savedTasksForSubj];
  let needsTasksSave =
    savedTasksForSubj.length !== (tasksStore[todayKey]?.[category] ?? []).length;

  // Include tasks solved today outside the assigned pack so completion stays accurate
  for (const solvedId of solvedTodayIdList) {
    if (!assignedTaskIds.includes(solvedId)) {
      if (assignedTaskIds.length < desiredTaskCount) {
        assignedTaskIds.unshift(solvedId);
        needsTasksSave = true;
      } else {
        for (let i = assignedTaskIds.length - 1; i >= 0; i--) {
          if ((taskMastery[assignedTaskIds[i]] ?? 'unsolved') !== 'solved') {
            assignedTaskIds[i] = solvedId;
            needsTasksSave = true;
            break;
          }
        }
      }
    }
  }

  if (desiredTaskCount > 0 && assignedTaskIds.length < desiredTaskCount) {
    const usedMinutesAlready = assignedTaskIds.reduce((sum, id) => {
      const t = taskById.get(id);
      return sum + (t ? getTaskEstimatedMinutes(t) : 0);
    }, 0);
    const remainingBudgetMinutes = Math.max(
      0,
      targetTaskMinutesToday - usedMinutesAlready,
    );
    // Only fill more slots if we have none yet or still have meaningful time budget left
    if (assignedTaskIds.length === 0 || remainingBudgetMinutes >= 4) {
      const pickedIds = selectBalancedDailyTasks({
        tasks,
        taskMastery,
        excludeIds: new Set(assignedTaskIds),
        targetMinutes:
          assignedTaskIds.length === 0
            ? targetTaskMinutesToday
            : remainingBudgetMinutes,
        maxCount: desiredTaskCount - assignedTaskIds.length,
        effectiveStudyDays,
      });
      if (pickedIds.length > 0) {
        assignedTaskIds = [...assignedTaskIds, ...pickedIds];
        needsTasksSave = true;
      }
    }
  } else if (assignedTaskIds.length > desiredTaskCount) {
    const solvedInPack = assignedTaskIds.filter(
      (id) => (taskMastery[id] ?? 'unsolved') === 'solved',
    );
    const unsolvedInPack = assignedTaskIds.filter(
      (id) => (taskMastery[id] ?? 'unsolved') !== 'solved',
    );
    const allowedUnsolved = Math.max(0, desiredTaskCount - solvedInPack.length);
    assignedTaskIds = [
      ...solvedInPack,
      ...unsolvedInPack.slice(0, allowedUnsolved),
    ];
    needsTasksSave = true;
  }

  if (needsTasksSave && tasks.length > 0) {
    saveDailyAssignedTasksForSubject(todayKey, category, assignedTaskIds);
  }

  const assignedTasks: AssignedDailyTaskItem[] = assignedTaskIds
    .map((id): AssignedDailyTaskItem | null => {
      const t = taskById.get(id);
      if (!t) return null;
      const st = taskMastery[id] ?? 'unsolved';
      return {
        id: t.id,
        badgeNumber: t.badgeNumber,
        title: t.title,
        difficulty: getTaskDifficulty(t),
        estimatedMinutes: getTaskEstimatedMinutes(t),
        difficultyReason: t.difficultyReason,
        status: st,
        isSolved: st === 'solved',
      };
    })
    .filter((item): item is AssignedDailyTaskItem => item !== null);

  const assignedSolvedCount = assignedTasks.filter((t) => t.isSolved).length;
  const targetTasksToday = assignedTasks.length;
  const resolvedDoneTasksToday = Math.min(
    targetTasksToday,
    Math.max(assignedSolvedCount, doneTasksToday),
  );

  const assignedTasksMinutesToday = assignedTasks.reduce(
    (sum, t) => sum + t.estimatedMinutes,
    0,
  );
  const assignedTasksRemainingMinutesToday = assignedTasks.reduce(
    (sum, t) => sum + (t.isSolved ? 0 : t.estimatedMinutes),
    0,
  );

  const firstUnsolvedAssignedTaskId = assignedTasks.find((t) => !t.isSolved)?.id;
  const resolvedFirstUnsolvedTaskId =
    firstUnsolvedAssignedTaskId ?? assignedTasks[0]?.id ?? firstUnsolvedTaskId;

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
      : Math.min(
          100,
          Math.round((resolvedDoneTasksToday / targetTasksToday) * 100),
        );

  const totalTargetUnits =
    targetCardsToday + targetDueToday + targetTasksToday * 2;
  const totalDoneUnits =
    Math.min(doneCardsToday, targetCardsToday) +
    Math.min(doneReviewsToday, targetDueToday) +
    Math.min(resolvedDoneTasksToday, targetTasksToday) * 2;

  const overallPlanProgressPct =
    totalTargetUnits === 0
      ? 100
      : Math.min(100, Math.round((totalDoneUnits / totalTargetUnits) * 100));

  const estimatedTotalMinutesToday = Math.ceil(
    targetCardsToday * 1.5 + targetDueToday * 0.8 + assignedTasksMinutesToday,
  );

  const leftCardsToday = Math.max(0, targetCardsToday - doneCardsToday);
  const leftDueToday = Math.max(0, targetDueToday - doneReviewsToday);

  const estimatedRemainingMinutesToday = Math.ceil(
    leftCardsToday * 1.5 +
      leftDueToday * 0.8 +
      assignedTasksRemainingMinutesToday,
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
    doneTasksToday: resolvedDoneTasksToday,
    doneFocusMinutesToday,
    targetCardsToday,
    targetDueToday,
    targetTasksToday,
    assignedCardIds,
    assignedCards,
    assignedTaskIds,
    assignedTasks,
    assignedTasksMinutesToday,
    assignedTasksRemainingMinutesToday,
    cardsProgressPct,
    dueProgressPct,
    tasksProgressPct,
    overallPlanProgressPct,
    estimatedTotalMinutesToday,
    estimatedRemainingMinutesToday,
    firstUnlearnedCardId,
    firstDueCardId,
    firstUnsolvedTaskId: resolvedFirstUnsolvedTaskId,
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
      fullTitle: 'Матан · РК 2 (33 теории + 27 задач)',
      cards: matanRk2Cards,
      tasks: MATAN_RK2_TASKS,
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
