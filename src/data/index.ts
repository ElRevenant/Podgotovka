import {EXAM_QUESTIONS_PART_1} from './examQuestionsPart1';
import {EXAM_QUESTIONS_PART_2} from './examQuestionsPart2';
import {EXAM_QUESTIONS_LECTURE_EXTRAS} from './examQuestionsExtra';
import {AIP_TEXTBOOK_QUESTIONS} from './aipTextbookQuestions';
import {AIP_COMPENDIUM_QUESTIONS} from './aipCompendiumQuestions';
import {TASKS_AND_EXAMPLES as BASE_TASKS_AND_EXAMPLES} from './tasksAndExamples';
import {AIP_TEXTBOOK_TASKS} from './aipTextbookTasks';
import {RK_THEORY_QUESTIONS} from './rkQuestions';
import {RK_TASKS, RK_TASK_FLASHCARDS} from './rkTasks';
import {MATAN_THEOREMS} from './matanQuestionsTheorems';
import {MATAN_DEFINITIONS} from './matanQuestionsDefs';
import {MATAN_METODICHKA_CARDS} from './matanMetodichkaCards';
import {MATAN_RK2_CARDS} from './matanRk2Cards';
import {MATAN_RK2_TASKS} from './matanRk2Tasks';
import {MATAN_TASKS as BASE_MATAN_TASKS} from './matanTasks';
import {
  MATAN_EXAM_TICKET_TASKS,
  MATAN_OFFICIAL_TICKETS,
  MatanOfficialTicketSpec,
} from './matanExamTickets';
import {THEOINF_QUESTIONS_PART_1} from './theoinfQuestionsPart1';
import {THEOINF_QUESTIONS_PART_2} from './theoinfQuestionsPart2';
import {THEOINF_QUESTIONS_PART_3} from './theoinfQuestionsPart3';
import {THEOINF_EXAM_TICKETS_26} from './theoinfExamTickets26';
import {THEOINF_TASKS as BASE_THEOINF_TASKS} from './theoinfTasks';
import {THEOINF_HOMEWORK_TASKS} from './theoinfHomeworkTasks';
import {QuestionChapter, TaskCard, TheoryCard} from '../types/study';

export {LECTURES, LECTURE_MAP} from './lectures';
export {AIP_TEXTBOOK_QUESTIONS} from './aipTextbookQuestions';
export {AIP_COMPENDIUM_QUESTIONS} from './aipCompendiumQuestions';
export {AIP_TEXTBOOK_TASKS} from './aipTextbookTasks';
export {RK_THEORY_QUESTIONS} from './rkQuestions';
export {RK_TASKS, RK_TASK_FLASHCARDS} from './rkTasks';
export {MATAN_THEOREMS} from './matanQuestionsTheorems';
export {MATAN_DEFINITIONS} from './matanQuestionsDefs';
export {MATAN_METODICHKA_CARDS} from './matanMetodichkaCards';
export {MATAN_RK2_CARDS} from './matanRk2Cards';
export {MATAN_RK2_TASKS} from './matanRk2Tasks';
export {THEOINF_QUESTIONS_PART_1} from './theoinfQuestionsPart1';
export {THEOINF_QUESTIONS_PART_2} from './theoinfQuestionsPart2';
export {THEOINF_QUESTIONS_PART_3} from './theoinfQuestionsPart3';
export {THEOINF_EXAM_TICKETS_26} from './theoinfExamTickets26';
export {THEOINF_HOMEWORK_TASKS} from './theoinfHomeworkTasks';
export {MATAN_EXAM_TICKET_TASKS, MATAN_OFFICIAL_TICKETS};
export type {MatanOfficialTicketSpec};

export const TASKS_AND_EXAMPLES: TaskCard[] = [
  ...BASE_TASKS_AND_EXAMPLES,
  ...AIP_TEXTBOOK_TASKS,
];

export const MATAN_TASKS: TaskCard[] = [
  ...BASE_MATAN_TASKS,
  ...MATAN_EXAM_TICKET_TASKS,
];

export const THEOINF_TASKS: TaskCard[] = [
  ...THEOINF_HOMEWORK_TASKS,
  ...BASE_THEOINF_TASKS,
];

/** Official 50 exam questions from the exam sheet (IDs 1..50) */
export const OFFICIAL_EXAM_QUESTIONS: TheoryCard[] = [
  ...EXAM_QUESTIONS_PART_1,
  ...EXAM_QUESTIONS_PART_2,
];

/** Complete built-in Exam flashcard deck: 50 official exam questions (1..50) + 12 lecture extras (51..62) + 42 C++ textbook control/RK cards (63..104) + 16 AIP/OOP Exam Compendium cards (105..120) */
export const EXAM_QUESTIONS: TheoryCard[] = [
  ...EXAM_QUESTIONS_PART_1,
  ...EXAM_QUESTIONS_PART_2,
  ...EXAM_QUESTIONS_LECTURE_EXTRAS,
  ...AIP_TEXTBOOK_QUESTIONS,
  ...AIP_COMPENDIUM_QUESTIONS,
];

/** Complete built-in Angeom RK 2 flashcard deck: ONLY matrices, determinants, inverse matrix, rank, СЛАУ, ФСР (IDs 201..232) */
export const RK_QUESTIONS: TheoryCard[] = [...RK_THEORY_QUESTIONS];

/** Complete built-in Matan exam flashcard deck: 49 exam theorems (501..549) + 48 core definitions (551..598) + 18 Metodichka MGTU cards (601..618) */
export const MATAN_QUESTIONS: TheoryCard[] = [
  ...MATAN_THEOREMS,
  ...MATAN_DEFINITIONS,
  ...MATAN_METODICHKA_CARDS,
];

/** Dedicated Matan RK 2 theoretical deck (IDs 701..733) */
export const MATAN_RK2_QUESTIONS: TheoryCard[] = [...MATAN_RK2_CARDS];

/** Complete built-in Theoretical Informatics deck (IDs 1001..1299; Part 1: 1001..1040, Part 2: 1041..1090, Part 3: 1091..1104, Official 26 exam tickets: 1105..1130) */
export const THEOINF_QUESTIONS: TheoryCard[] = [
  ...THEOINF_EXAM_TICKETS_26,
  ...THEOINF_QUESTIONS_PART_1,
  ...THEOINF_QUESTIONS_PART_2,
  ...THEOINF_QUESTIONS_PART_3,
];

export const EXAM_QUESTION_CHAPTERS: QuestionChapter[] = [
  'Глава 1 · Простейшие конструкции и ввод-вывод',
  'Глава 2 · Управляющие конструкции',
  'Глава 3 · Массивы, указатели, строки и структуры',
  'Глава 4 · Модульное программирование и рекурсия',
  'Глава 5 · Динамические списки и очереди',
  'Глава 6 · Работа с файлами и кодировки',
  'Глава 8 · Деревья и разбор выражений',
  'Учебник C++ · Теория и контроль (Гл. 1–8)',
  'Учебник C++ · Рубежный контроль (Модули 1–3)',
  'Конспект ЭКЗАМЕН · АИП и ООП C++ (Вопросы 1–32)',
];

export const RK_QUESTION_CHAPTERS: QuestionChapter[] = [
  'РК 2 · Базовые теоретические вопросы',
  'РК 2 · Теория повышенной сложности (доказательства)',
];

export const MATAN_QUESTION_CHAPTERS: QuestionChapter[] = [
  'Матан · Пределы и б.м.ф. (вопр. 1–15)',
  'Матан · Непрерывность и разрывы (вопр. 16–22)',
  'Матан · Производная и дифференциал (вопр. 23–29)',
  'Матан · Теоремы о среднем, Лопиталь и Тейлор (вопр. 30–42)',
  'Матан · Монотонность, экстремумы и выпуклость (вопр. 43–49)',
  'Матан · Базовые определения (1–48)',
  'Матан · Методички МГТУ (Ч.1–3 · алгоритмы и таблицы)',
];

export const MATAN_RK2_QUESTION_CHAPTERS: QuestionChapter[] = [
  'Матан · РК 2 · Теория (вопр. 1–33)',
];

export const THEOINF_QUESTION_CHAPTERS: QuestionChapter[] = [
  'ТИ · Официальные билеты (вопр. 1–26)',
  'ТИ · Введение и свойства информации (§1.1)',
  'ТИ · Измерение, Хартли и Шеннон (§1.2–1.3)',
  'ТИ · Энтропия и информация (§1.4)',
  'ТИ · Данные и структуры данных (§1.5)',
  'ТИ · Системы счисления и переводы (§2.1–2.2)',
  'ТИ · Машинные коды и разрядная сетка (§2.3–2.4)',
  'ТИ · Компьютерная арифметика (§2.5)',
  'ТИ · Алгебра логики и булевы функции (§3.1–3.4)',
  'ТИ · СДНФ и минимизация ФАЛ (§3.5–3.6)',
  'ТИ · Логические элементы, сумматоры, триггеры и счётчики (§3.7–3.8)',
  'ТИ · Словарь терминов и модели',
  'ТИ · Конспект лекций (нюансы и примеры)',
];

export const QUESTION_CHAPTERS: QuestionChapter[] = EXAM_QUESTION_CHAPTERS;



