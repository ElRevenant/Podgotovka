import {useEffect, useState} from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Layers,
  RotateCcw,
  Sliders,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  StudyCategory,
  SubjectPlanIntensityMode,
} from '../types/study';
import {SubjectDailyPlanResult} from '../utils/dailySubjectPlanner';

interface SubjectDailyPlanBarProps {
  activePlan: SubjectDailyPlanResult;
  allPlans: SubjectDailyPlanResult[];
  onChangeExamDate: (category: StudyCategory, dateIso: string) => void;
  onChangeIntensityMode: (
    category: StudyCategory,
    mode: SubjectPlanIntensityMode,
  ) => void;
  onChangeManualLimit?: (category: StudyCategory, limit: number) => void;
  onStartLearnNorm: (firstCardId?: number) => void;
  onRebuildAssignedCards?: () => void;
  onStartRepeatDue: (firstDueCardId?: number) => void;
  onStartSolveTasks: (firstUnsolvedTaskId?: string) => void;
  onSelectCategory?: (category: StudyCategory) => void;
  defaultShowAllSummary?: boolean;
}

export function SubjectDailyPlanBar({
  activePlan,
  allPlans,
  onChangeExamDate,
  onChangeIntensityMode,
  onChangeManualLimit,
  onStartLearnNorm,
  onRebuildAssignedCards,
  onStartRepeatDue,
  onStartSolveTasks,
  onSelectCategory,
  defaultShowAllSummary = false,
}: SubjectDailyPlanBarProps) {
  const [showAllSubjects, setShowAllSubjects] = useState(defaultShowAllSummary);
  const [manualDraft, setManualDraft] = useState(
    String(activePlan.manualDailyLimit),
  );

  useEffect(() => {
    setManualDraft(String(activePlan.manualDailyLimit));
  }, [activePlan.category, activePlan.manualDailyLimit]);

  const cardsDone =
    activePlan.targetCardsToday === 0 ||
    activePlan.doneCardsToday >= activePlan.targetCardsToday;
  const dueDone =
    activePlan.targetDueToday === 0 ||
    activePlan.doneReviewsToday >= activePlan.targetDueToday;
  const tasksDone =
    activePlan.targetTasksToday === 0 ||
    activePlan.doneTasksToday >= activePlan.targetTasksToday;

  const allCompletedToday = cardsDone && dueDone && tasksDone;

  return (
    <div className="mt-3 pt-3 border-t border-slate-200/75 dark:border-white/[0.07] space-y-2.5">
      {/* Header Row: Title, Exam Date Picker, Intensity Mode & All-Subjects Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
            <Calendar className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
            <span>
              План на сегодня · {activePlan.shortTitle}
            </span>
          </span>

          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold border ${
              activePlan.isPastDue
                ? 'bg-rose-500/15 border-rose-400/35 text-rose-700 dark:text-rose-300'
                : activePlan.daysLeft <= 3
                  ? 'bg-amber-500/15 border-amber-400/35 text-amber-800 dark:text-amber-300'
                  : 'bg-cyan-500/10 border-cyan-500/25 text-cyan-800 dark:text-cyan-200'
            }`}
          >
            {activePlan.isPastDue
              ? 'экзамен прошёл'
              : `до сдачи: ${activePlan.daysLeft} дн. (дата: ${activePlan.examDateShortLabel})`}
          </span>

          {/* 1-click inline exam date picker for active subject */}
          <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-[#9CA3AF]">
            <span className="sr-only">Дата экзамена</span>
            <input
              type="date"
              aria-label={`Дата сдачи предмета ${activePlan.shortTitle}`}
              value={activePlan.examDateIso}
              onChange={(e) => {
                if (e.target.value) {
                  onChangeExamDate(activePlan.category, e.target.value);
                }
              }}
              className="prism-input h-6 px-1.5 text-[11px] font-mono rounded-md text-slate-800 dark:text-[#E2E8F0] cursor-pointer"
              title="Изменить дату экзамена/РК для пересчёта дневной нормы"
            />
          </label>

          {/* Estimated study time badge */}
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono bg-slate-100 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.07] text-slate-600 dark:text-[#9CA3AF]"
            title="Расчётное время выполнения дневной нормы по этому предмету (1.5 мин/новая карточка, 0.8 мин/повтор SM-2, точная оценка времени по каждой задаче)"
          >
            <Clock className="h-3 w-3 text-emerald-500 shrink-0" />
            <span>
              {activePlan.estimatedRemainingMinutesToday > 0
                ? `~${activePlan.estimatedRemainingMinutesToday} мин осталось (всего ~${activePlan.estimatedTotalMinutesToday} мин)`
                : `Норма дня закрыта (~${activePlan.estimatedTotalMinutesToday} мин)`}
            </span>
          </span>
        </div>

        {/* Right Controls: Intensity selector + All subjects summary toggle */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div
            className="inline-flex items-center rounded-lg border border-slate-200/80 dark:border-white/[0.08] bg-slate-100/80 dark:bg-white/[0.03] p-0.5 text-[11px]"
            role="group"
            aria-label="Режим интенсивности плана предмета"
          >
            <button
              type="button"
              onClick={() => onChangeIntensityMode(activePlan.category, 'even')}
              className={`px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                activePlan.intensityMode === 'even'
                  ? 'bg-white dark:bg-cyan-500/20 text-cyan-800 dark:text-cyan-200 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-[#9CA3AF] hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Равномерное распределение оставшихся карточек и задач до даты экзамена (с 1 резервным днём на повторение)"
            >
              Равномерный
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeIntensityMode(activePlan.category, 'boost')
              }
              className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                activePlan.intensityMode === 'boost'
                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-[#9CA3AF] hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Ударный темп (+30% к дневной норме, чтобы закрыть весь предмет заранее)"
            >
              <Flame className="h-3 w-3 text-amber-500" />
              <span>Ударный +30%</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setManualDraft(String(activePlan.manualDailyLimit));
                onChangeIntensityMode(activePlan.category, 'manual');
              }}
              className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer ${
                activePlan.intensityMode === 'manual'
                  ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-[#9CA3AF] hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Свой ручной лимит карточек на день для этого предмета"
            >
              <Sliders className="h-2.5 w-2.5" />
              <span>Свой лимит</span>
            </button>
          </div>

          {activePlan.intensityMode === 'manual' && onChangeManualLimit && (
            <input
              type="number"
              min={1}
              max={100}
              value={manualDraft}
              onChange={(e) => {
                setManualDraft(e.target.value);
                const n = Number(e.target.value);
                if (Number.isFinite(n) && n >= 1 && n <= 100) {
                  onChangeManualLimit(activePlan.category, Math.round(n));
                }
              }}
              className="prism-input w-14 h-6 px-1.5 text-[11px] font-mono font-semibold text-center rounded-md text-slate-900 dark:text-white"
              title="Ручной дневной лимит карточек для этого предмета (1–100)"
            />
          )}

          <button
            type="button"
            onClick={() => setShowAllSubjects((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
              showAllSubjects
                ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-800 dark:text-cyan-200'
                : 'bg-slate-100/80 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-[#D1D5DB] hover:border-cyan-400/40'
            }`}
          >
            <Layers className="h-3 w-3 text-cyan-500 shrink-0" />
            <span>Сводка по всем предметам ({allPlans.length})</span>
            {showAllSubjects ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </button>
        </div>
      </div>

      {/* 3 Concrete Daily Check-Indicators with Progress Bars & 1-Click Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {/* 1. Theory (New / Unlearned cards norm) */}
        <div
          className={`rounded-xl border px-3 py-2 flex flex-col justify-between gap-1.5 transition-colors ${
            cardsDone
              ? 'border-emerald-400/35 bg-emerald-500/[0.06]'
              : 'border-slate-200/80 dark:border-white/[0.07] bg-white/60 dark:bg-white/[0.02]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-[#E5E7EB]">
              {cardsDone ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              ) : (
                <BookOpen className="h-3.5 w-3.5 text-cyan-500 shrink-0" />
              )}
              <span>1. Теория (учить)</span>
            </span>
            <span className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
              {activePlan.doneCardsToday} / {activePlan.targetCardsToday}{' '}
              <span className="text-[10px] font-normal text-slate-500 dark:text-[#9CA3AF]">
                карт.
              </span>
            </span>
          </div>

          <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-white/[0.07] overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                cardsDone ? 'bg-emerald-500' : 'bg-cyan-500'
              }`}
              style={{width: `${activePlan.cardsProgressPct}%`}}
            />
          </div>

          {activePlan.assignedCards.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              {activePlan.assignedCards.map((item) => {
                const isHard =
                  !item.isKnown && (item.status === 'hard' || item.lapses > 0);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onStartLearnNorm(item.id)}
                    title={`${item.badgeLabel ? item.badgeLabel + ' · ' : ''}${item.question} (${
                      item.isKnown
                        ? 'Выучено ✓'
                        : isHard
                          ? 'Сложная / с ошибками'
                          : item.status === 'learning'
                            ? 'В процессе (остался 1 шаг)'
                            : 'Новая карточка'
                    }) — нажмите, чтобы открыть в сегодняшней пачке`}
                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold border transition-colors cursor-pointer ${
                      item.isKnown
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/25'
                        : isHard
                          ? 'bg-amber-500/15 border-amber-400/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25'
                          : 'bg-cyan-500/12 border-cyan-400/35 text-cyan-800 dark:text-cyan-200 hover:bg-cyan-500/22'
                    }`}
                  >
                    <span>№{item.id}</span>
                    {item.isKnown && <span>✓</span>}
                  </button>
                );
              })}

              {onRebuildAssignedCards && activePlan.remainingCards > 0 && (
                <button
                  type="button"
                  onClick={onRebuildAssignedCards}
                  title={
                    cardsDone
                      ? 'Взять сверх плана ещё одну порцию следующих невыученных карточек'
                      : 'Пересобрать оставшиеся невыученные карточки сегодняшней пачки'
                  }
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-medium border border-slate-200/80 dark:border-white/[0.1] bg-slate-100/80 dark:bg-white/[0.04] text-slate-600 dark:text-[#9CA3AF] hover:text-cyan-700 dark:hover:text-cyan-300 hover:border-cyan-400/40 transition-colors cursor-pointer"
                >
                  <span>Пересобрать пачку</span>
                  <RotateCcw className="h-2.5 w-2.5" />
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-500 dark:text-[#9CA3AF] truncate">
              Осталось до экзамена: {activePlan.remainingCards} из{' '}
              {activePlan.totalCards}
            </span>
            <button
              type="button"
              onClick={() => onStartLearnNorm(activePlan.firstUnlearnedCardId)}
              className="inline-flex items-center gap-1 font-semibold text-cyan-700 dark:text-cyan-300 hover:underline shrink-0 cursor-pointer"
            >
              <span>{cardsDone ? 'Открыть норму' : 'Учить норму'}</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* 2. Spaced Repetition SM-2 Due Today */}
        <div
          className={`rounded-xl border px-3 py-2 flex flex-col justify-between gap-1.5 transition-colors ${
            dueDone
              ? 'border-emerald-400/35 bg-emerald-500/[0.06]'
              : 'border-amber-400/35 bg-amber-500/[0.05]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-[#E5E7EB]">
              {dueDone ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5 text-amber-500 shrink-0" />
              )}
              <span>2. Повтор SM-2</span>
            </span>
            <span className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
              {activePlan.doneReviewsToday} / {activePlan.targetDueToday}{' '}
              <span className="text-[10px] font-normal text-slate-500 dark:text-[#9CA3AF]">
                шт.
              </span>
            </span>
          </div>

          <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-white/[0.07] overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                dueDone ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
              style={{width: `${activePlan.dueProgressPct}%`}}
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-500 dark:text-[#9CA3AF] truncate">
              {activePlan.dueTodayCards > 0
                ? `Ждут повтора сейчас: ${activePlan.dueTodayCards} шт.`
                : 'Все срочные повторы закрыты'}
            </span>
            <button
              type="button"
              onClick={() => onStartRepeatDue(activePlan.firstDueCardId)}
              className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300 hover:underline shrink-0 cursor-pointer"
            >
              <span>Повторить</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* 3. Practical Tasks Norm */}
        <div
          className={`rounded-xl border px-3 py-2 flex flex-col justify-between gap-1.5 transition-colors ${
            tasksDone
              ? 'border-emerald-400/35 bg-emerald-500/[0.06]'
              : 'border-slate-200/80 dark:border-white/[0.07] bg-white/60 dark:bg-white/[0.02]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-[#E5E7EB]">
              {tasksDone ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              ) : (
                <Wrench className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
              )}
              <span>3. Практика (задачи)</span>
            </span>
            <span className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
              {activePlan.totalTasks > 0 ? (
                <>
                  {activePlan.doneTasksToday} / {activePlan.targetTasksToday}{' '}
                  <span className="text-[10px] font-normal text-slate-500 dark:text-[#9CA3AF]">
                    зад.
                  </span>
                </>
              ) : (
                <span className="text-[11px] font-normal text-slate-400">
                  только теория
                </span>
              )}
            </span>
          </div>

          <div className="w-full h-1.5 rounded-full bg-slate-200/80 dark:bg-white/[0.07] overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                tasksDone ? 'bg-emerald-500' : 'bg-indigo-500'
              }`}
              style={{width: `${activePlan.tasksProgressPct}%`}}
            />
          </div>

          {activePlan.assignedTasks.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              {activePlan.assignedTasks.map((item) => {
                const dotTone =
                  item.difficulty <= 2
                    ? 'bg-emerald-500'
                    : item.difficulty === 3
                      ? 'bg-amber-500'
                      : 'bg-rose-500';
                const shortBadge = item.badgeNumber
                  .replace(/\s*\([^)]*\)/g, '')
                  .replace(/^Билет\s+(\d+)\s*·\s*№(\d+)/, 'Б$1·$2')
                  .replace(/^База\s*№/, 'Б')
                  .replace(/^Задача\s+/, 'З')
                  .replace(/^РК\s*(\d+)\s*·\s*Зад\.\s*(\d+)/, 'РК$1·$2')
                  .trim();
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onStartSolveTasks(item.id)}
                    title={`${item.badgeNumber} · ${item.title} · Сложность ${item.difficulty}/5 (~${item.estimatedMinutes} мин)${
                      item.difficultyReason ? ` — ${item.difficultyReason}` : ''
                    }${item.isSolved ? ' · Решено ✓' : ''}`}
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold border transition-colors cursor-pointer ${
                      item.isSolved
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/25'
                        : item.difficulty >= 4
                          ? 'bg-rose-500/12 border-rose-400/35 text-rose-800 dark:text-rose-200 hover:bg-rose-500/22'
                          : 'bg-indigo-500/12 border-indigo-400/35 text-indigo-800 dark:text-indigo-200 hover:bg-indigo-500/22'
                    }`}
                  >
                    <span className="truncate max-w-[76px]">{shortBadge}</span>
                    <span
                      className="inline-flex items-center gap-0.5 shrink-0"
                      aria-label={`Сложность ${item.difficulty} из 5`}
                    >
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <span
                          key={lvl}
                          className={`h-1 w-1 rounded-full ${
                            lvl <= item.difficulty
                              ? dotTone
                              : 'bg-slate-300 dark:bg-white/20'
                          }`}
                        />
                      ))}
                    </span>
                    {item.isSolved && <span>✓</span>}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-500 dark:text-[#9CA3AF] truncate">
              {activePlan.totalTasks > 0
                ? `${
                    activePlan.assignedTasksMinutesToday > 0
                      ? `~${activePlan.assignedTasksMinutesToday} мин · `
                      : ''
                  }Решено: ${activePlan.solvedTasks}/${activePlan.totalTasks}`
                : 'Задачи не требуются'}
            </span>
            {activePlan.totalTasks > 0 && (
              <button
                type="button"
                onClick={() =>
                  onStartSolveTasks(activePlan.firstUnsolvedTaskId)
                }
                className="inline-flex items-center gap-1 font-semibold text-indigo-700 dark:text-indigo-300 hover:underline shrink-0 cursor-pointer"
              >
                <span>Решать задачи</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {allCompletedToday && (
        <div className="rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-3 py-1.5 text-[11px] text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Sparkles className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            <span>
              Дневная норма по предмету «{activePlan.shortTitle}» полностью
              выполнена! Так вы закроете 100% программы за день до экзамена.
            </span>
          </span>
          {!showAllSubjects && allPlans.length > 1 && (
            <button
              type="button"
              onClick={() => setShowAllSubjects(true)}
              className="font-semibold underline shrink-0 cursor-pointer"
            >
              Проверить остальные предметы →
            </button>
          )}
        </div>
      )}

      {/* Expandable Comparison Table across ALL Subjects (Матан, Ангем, АИП, Custom) */}
      {showAllSubjects && (
        <div className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/90 dark:bg-[#0B111D]/90 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Сводка дневного плана по всем предметам сессии (чтобы ни один предмет не просел)
            </span>
            <span className="text-[11px] font-mono text-slate-500 dark:text-[#9CA3AF]">
              Суммарно на сегодня: ~
              {allPlans.reduce(
                (acc, p) => acc + p.estimatedRemainingMinutesToday,
                0,
              )}{' '}
              мин осталось
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-white/[0.08] text-[11px] text-slate-500 dark:text-[#9CA3AF]">
                  <th className="py-1.5 pr-2 font-semibold">Предмет</th>
                  <th className="py-1.5 px-2 font-semibold">Дата экзамена</th>
                  <th className="py-1.5 px-2 font-semibold">Теория сегодня</th>
                  <th className="py-1.5 px-2 font-semibold">Повтор SM-2</th>
                  <th className="py-1.5 px-2 font-semibold">Задачи сегодня</th>
                  <th className="py-1.5 px-2 font-semibold">Оценка времени</th>
                  <th className="py-1.5 pl-2 font-semibold text-right">
                    Выполнение
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.05] font-mono">
                {allPlans.map((plan) => {
                  const isCurrent = plan.category === activePlan.category;
                  return (
                    <tr
                      key={plan.category}
                      className={
                        isCurrent
                          ? 'bg-cyan-500/[0.07] dark:bg-cyan-500/[0.09]'
                          : 'hover:bg-slate-200/40 dark:hover:bg-white/[0.02]'
                      }
                    >
                      <td className="py-1.5 pr-2 font-sans">
                        <button
                          type="button"
                          onClick={() => onSelectCategory?.(plan.category)}
                          className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white hover:text-cyan-600 dark:hover:text-cyan-300 cursor-pointer"
                        >
                          <span>{plan.shortTitle}</span>
                          {isCurrent && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] bg-cyan-500/20 text-cyan-700 dark:text-cyan-300">
                              активен
                            </span>
                          )}
                        </button>
                      </td>
                      <td className="py-1.5 px-2">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="date"
                            value={plan.examDateIso}
                            onChange={(e) => {
                              if (e.target.value) {
                                onChangeExamDate(plan.category, e.target.value);
                              }
                            }}
                            className="prism-input h-6 px-1.5 text-[11px] font-mono rounded text-slate-800 dark:text-slate-200 cursor-pointer"
                          />
                          <span className="text-[11px] text-slate-500 dark:text-[#9CA3AF]">
                            ({plan.daysLeft} дн.)
                          </span>
                        </div>
                      </td>
                      <td className="py-1.5 px-2">
                        <span
                          className={
                            plan.doneCardsToday >= plan.targetCardsToday
                              ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                              : 'text-slate-800 dark:text-slate-200'
                          }
                        >
                          {plan.doneCardsToday}/{plan.targetCardsToday} карт.
                        </span>{' '}
                        <span className="text-[10px] text-slate-400">
                          (ост. {plan.remainingCards})
                        </span>
                      </td>
                      <td className="py-1.5 px-2">
                        <span
                          className={
                            plan.doneReviewsToday >= plan.targetDueToday
                              ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                              : 'text-amber-700 dark:text-amber-300 font-semibold'
                          }
                        >
                          {plan.doneReviewsToday}/{plan.targetDueToday} шт.
                        </span>
                      </td>
                      <td className="py-1.5 px-2">
                        {plan.totalTasks > 0 ? (
                          <>
                            <span
                              className={
                                plan.doneTasksToday >= plan.targetTasksToday
                                  ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                                  : 'text-slate-800 dark:text-slate-200'
                              }
                            >
                              {plan.doneTasksToday}/{plan.targetTasksToday} зад.
                            </span>{' '}
                            <span className="text-[10px] text-slate-400">
                              (ост. {plan.remainingTasks})
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-1.5 px-2 text-[11px] text-slate-600 dark:text-[#9CA3AF]">
                        ~{plan.estimatedRemainingMinutesToday} мин
                      </td>
                      <td className="py-1.5 pl-2 text-right">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            plan.overallPlanProgressPct >= 100
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'bg-cyan-500/15 text-cyan-800 dark:text-cyan-200'
                          }`}
                        >
                          {plan.overallPlanProgressPct}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
