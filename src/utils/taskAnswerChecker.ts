import {MATAN_EXAM_TICKET_TASKS} from '../data/matanExamTickets';
import {MATAN_RK2_TASKS} from '../data/matanRk2Tasks';
import {THEOINF_HOMEWORK_TASKS} from '../data/theoinfHomeworkTasks';

export interface TaskAnswerCheckResult {
  isCorrect: boolean;
  feedback: string;
}

export interface TaskAnswerHint {
  placeholder: string;
  formatHint: string;
}

function normalizeMathString(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[−–—]/g, '-')
    .replace(/ё/g, 'е')
    .replace(/λ/g, 'lambda')
    .replace(/≠/g, '!=')
    .replace(/θ/g, '0')
    .replace(/,/g, '.')
    .trim();
}

/**
 * Extracts ordered numeric values (integers, decimals, and fractions like -1/2 or 2/3)
 * from a free-form student answer string.
 */
function extractNumbers(raw: string): number[] {
  const normalized = raw
    .replace(/[−–—]/g, '-')
    .replace(/(\d),(\d)/g, '$1.$2');
  // Strip variable subscripts like x1, x_2, c1, e_1 so they aren't parsed as answer numbers
  const withoutSubscripts = normalized.replace(
    /\b([xceam]|ранг|rang|det|λ|lambda)_?\d+\b/gi,
    ' ',
  );
  const tokens = withoutSubscripts.match(/-?\d+(?:\.\d+)?(?:\s*\/\s*-?\d+(?:\.\d+)?)?/g);
  if (!tokens) return [];

  const nums: number[] = [];
  for (const tok of tokens) {
    if (tok.includes('/')) {
      const [aStr, bStr] = tok.split('/').map((s) => s.trim());
      const a = Number(aStr);
      const b = Number(bStr);
      if (Number.isFinite(a) && Number.isFinite(b) && b !== 0) {
        nums.push(a / b);
      }
    } else {
      const v = Number(tok);
      if (Number.isFinite(v)) nums.push(v);
    }
  }
  return nums;
}

function approxEq(a: number, b: number, eps = 1e-3): boolean {
  return Math.abs(a - b) <= eps;
}

function arraysMatch(actual: number[], expected: number[], eps = 1e-3): boolean {
  if (actual.length !== expected.length) return false;
  return expected.every((val, idx) => approxEq(actual[idx], val, eps));
}

/**
 * Diagnoses common mathematical mistakes on numeric answers:
 * - Sign error (actual === -expected)
 * - Factor of 2 / lost 2! error (actual === expected * 2 or expected / 2)
 * - Factor of 6 / lost 3! error in Taylor/Maclaurin
 */
export function diagnoseSingleNumericMistake(
  nums: number[],
  expected: number,
  fallbackHint: string,
): string {
  if (nums.length === 0 || Math.abs(expected) < 1e-6) {
    return fallbackHint;
  }
  if (nums.some((n) => approxEq(n, -expected, Math.max(1e-3, Math.abs(expected) * 0.02)))) {
    return `Ошибка только в ЗНАКЕ (получено противоположное число)! Проверьте минус перед слагаемым в разложении Тейлора, знак определителя или раскрытие |x| = −x. ${fallbackHint}`;
  }
  if (
    nums.some(
      (n) =>
        approxEq(n, expected * 2, Math.max(1e-3, Math.abs(expected) * 0.03)) ||
        approxEq(n, expected / 2, Math.max(1e-3, Math.abs(expected) * 0.015)),
    )
  ) {
    return `Ваш ответ отличается ровно в 2 раза! Проверьте, не потеряли ли вы деление на 2! = 2 (например, в эквивалентности 1 − cos u ~ u²/2 или во втором члене формулы Маклорена). ${fallbackHint}`;
  }
  if (
    nums.some(
      (n) =>
        approxEq(n, expected * 6, Math.max(1e-3, Math.abs(expected) * 0.04)) ||
        approxEq(n, expected / 6, Math.max(1e-3, Math.abs(expected) * 0.015)),
    )
  ) {
    return `Ответ отличается ровно в 6 раз (3! = 6)! Проверьте знаменатель 3! = 6 в разложении sin u = u − u³/6 + o(u³). ${fallbackHint}`;
  }
  return fallbackHint;
}

function isNonZeroVector(v: number[]): boolean {
  return v.some((x) => Math.abs(x) > 1e-4);
}

function satisfiesHomogeneousSystem(matrixA: number[][], v: number[]): boolean {
  for (const row of matrixA) {
    let dot = 0;
    for (let j = 0; j < row.length; j++) {
      dot += row[j] * (v[j] ?? 0);
    }
    if (Math.abs(dot) > 1e-2) return false;
  }
  return true;
}

function areTwoVectorsIndependent(u: number[], v: number[]): boolean {
  if (!isNonZeroVector(u) || !isNonZeroVector(v)) return false;
  for (let i = 0; i < u.length; i++) {
    for (let j = i + 1; j < u.length; j++) {
      if (Math.abs(u[i] * v[j] - u[j] * v[i]) > 1e-3) {
        return true;
      }
    }
  }
  return false;
}

function matrixRank2D(rows: number[][]): number {
  const m = rows.map((r) => [...r]);
  const rowCount = m.length;
  const colCount = m[0]?.length ?? 0;
  let r = 0;
  for (let c = 0; c < colCount && r < rowCount; c++) {
    let pivot = r;
    for (let i = r + 1; i < rowCount; i++) {
      if (Math.abs(m[i][c]) > Math.abs(m[pivot][c])) pivot = i;
    }
    if (Math.abs(m[pivot][c]) < 1e-4) continue;
    [m[r], m[pivot]] = [m[pivot], m[r]];
    const pv = m[r][c];
    for (let j = c; j < colCount; j++) m[r][j] /= pv;
    for (let i = 0; i < rowCount; i++) {
      if (i !== r && Math.abs(m[i][c]) > 1e-4) {
        const factor = m[i][c];
        for (let j = c; j < colCount; j++) m[i][j] -= factor * m[r][j];
      }
    }
    r++;
  }
  return r;
}

const TASK_HINTS: Record<string, TaskAnswerHint> = {
  'rk-base-1': {
    placeholder: 'Например: 0 0; 0 0 или нулевая матрица',
    formatHint: 'Введите 4 элемента матрицы 2×2 построчно через пробел или напишите «0» / «нулевая».',
  },
  'rk-base-2': {
    placeholder: 'Например: 2',
    formatHint: 'Введите ранг матрицы (число).',
  },
  'rk-base-3': {
    placeholder: 'Например: 2',
    formatHint: 'Введите ранг матрицы (число).',
  },
  'rk-base-4': {
    placeholder: 'Например: -7 4; -25 14',
    formatHint: 'Введите 4 элемента матрицы X (2×2) построчно через пробел.',
  },
  'rk-base-5': {
    placeholder: 'Например: 3 4; 4 6',
    formatHint: 'Введите 4 элемента матрицы X (2×2) построчно через пробел.',
  },
  'rk-base-6': {
    placeholder: 'Например: 1/18 * (7 -5 1; 1 7 -5; -5 1 7) или 7/18 -5/18 1/18 ...',
    formatHint: 'Введите множитель 1/18 и 9 элементов A* построчно (или все 9 дробей A⁻¹).',
  },
  'rk-base-7': {
    placeholder: 'Например: (-9, 7, 1, 0); (-1, 0, 0, 2)',
    formatHint: 'Введите координаты двух векторов ФСР (8 чисел подряд — проверяется любой верный базис!).',
  },
  'rk-base-8': {
    placeholder: 'Например: 1 1 1',
    formatHint: 'Введите значения x₁, x₂, x₃ через пробел.',
  },
  'rk-adv-1': {
    placeholder: 'Например: 5e1 - 3e2 или c1 = 5, c2 = -3',
    formatHint: 'Введите коэффициенты разложения x⁰ = c₁e₁ + c₂e₂ (два числа: c₁ и c₂).',
  },
  'rk-adv-2': {
    placeholder: 'Например: (1, 3, 0, 7, 0); (2, 0, 3, 23, 0); (-5, 0, 0, -32, 3)',
    formatHint: 'Введите координаты 3 векторов ФСР (15 чисел — принимается любой верный базис!).',
  },
  'rk-adv-3': {
    placeholder: 'Например: 2',
    formatHint: 'Введите наименьшее возможное число уравнений m_min.',
  },
  'rk-ticket-1': {
    placeholder: 'Например: E или 1 0 0; 0 1 0; 0 0 1',
    formatHint: 'Введите 9 элементов матрицы A² построчно или напишите «E» / «единичная».',
  },
  'rk-ticket-2': {
    placeholder: 'Например: 25 36; 7 10',
    formatHint: 'Введите 4 элемента матрицы X (2×2) построчно через пробел.',
  },
  'rk-ticket-3': {
    placeholder: 'Например: (-1, 0, 1, 0); (0, -1, 0, 1)',
    formatHint: 'Введите координаты двух векторов ФСР (8 чисел — проверяется любой верный базис!).',
  },
  'rk-ticket-4': {
    placeholder: 'Например: (2/3, 0, -2) + c(1, 1, -5)',
    formatHint: 'Введите частное решение (3 числа) и направляющий вектор ФСР (3 числа) — всего 6 чисел.',
  },
  'rk-ticket-5': {
    placeholder: 'Например: (5, 5, 0, 0) + c1(-2, 0, 1, 0) + c2(0, -2, 0, 1)',
    formatHint: 'Введите частное решение (4 числа) и два вектора ФСР (8 чисел) — всего 12 чисел.',
  },
  'rk-ticket-6': {
    placeholder: 'Например: при lambda = -3 ранг 2, иначе 3',
    formatHint: 'Укажите критическое значение λ и оба значения ранга (например: «λ = -3 -> 2, иначе 3»).',
  },
  // Математический анализ — Комплект №1 (Пределы)
  'matan-1-1': {
    placeholder: 'Например: 4',
    formatHint: 'Введите числовое значение предела.',
  },
  'matan-1-2': {
    placeholder: 'Например: -3',
    formatHint: 'Введите числовое значение предела (внимательно со знаком при x → −∞!).',
  },
  'matan-1-3': {
    placeholder: 'Например: 1/2 или 0.5',
    formatHint: 'Введите число или дробь (например: 1/2).',
  },
  'matan-1-4': {
    placeholder: 'Например: e^(2/pi)',
    formatHint: 'Введите выражение вида e^(2/pi) или десятичное приближение (~1.89).',
  },
  'matan-1-5': {
    placeholder: 'Например: 8',
    formatHint: 'Введите числовое значение предела.',
  },
  'matan-1-6': {
    placeholder: 'Например: e^(-2/9)',
    formatHint: 'Введите выражение вида e^(-2/9) или показатель степени -2/9.',
  },
  'matan-1-7': {
    placeholder: 'Например: -5/2 или -2.5',
    formatHint: 'Введите число или дробь (внимательно со знаком при x → −∞!).',
  },
  'matan-1-8': {
    placeholder: 'Например: 18/pi^2',
    formatHint: 'Введите выражение вида 18/pi^2 или десятичное приближение (~1.82).',
  },
  'matan-1-9': {
    placeholder: 'Например: e^(4/3)',
    formatHint: 'Введите выражение вида e^(4/3) или показатель степени 4/3.',
  },
  // Комплект №2 (Сравнение б.м. и б.б.)
  'matan-2-1': {
    placeholder: 'Например: одного порядка, 3/4',
    formatHint: 'Укажите предел отношения (3/4) и/или вывод («одного порядка»).',
  },
  'matan-2-2': {
    placeholder: 'Например: 4 или порядок 4, x^4',
    formatHint: 'Введите порядок роста k (число).',
  },
  'matan-2-3': {
    placeholder: 'Например: 1/8',
    formatHint: 'Введите порядок малости k (дробь или десятичное число).',
  },
  'matan-2-4': {
    placeholder: 'Например: одного порядка, ln(2/3)',
    formatHint: 'Укажите «одного порядка» или предел отношения ln(2/3).',
  },
  'matan-2-5': {
    placeholder: 'Например: 2 (или 1/2 x^2)',
    formatHint: 'Введите порядок малости k (число).',
  },
  'matan-2-6': {
    placeholder: 'Например: 3 (или 1/2 x^3)',
    formatHint: 'Введите порядок малости k (число).',
  },
  'matan-2-7': {
    placeholder: 'Например: -1/3 (x-1)^2, k = 2',
    formatHint: 'Введите порядок малости k = 2 и/или коэффициент −1/3.',
  },
  'matan-2-8': {
    placeholder: 'Например: -2x^2, k = 2',
    formatHint: 'Введите главную часть −2x² или порядок роста k = 2.',
  },
  'matan-2-9': {
    placeholder: 'Например: -2x^2, k = 2',
    formatHint: 'Введите главную часть −2x² или порядок малости k = 2.',
  },
  // Комплект №3 (Непрерывность и разрывы)
  'matan-3-1': {
    placeholder: 'Например: -1 II род, 0 I род, 1 I род',
    formatHint: 'Перечислите точки разрыва (−1, 0, 1) — желательно с указанием рода.',
  },
  'matan-3-2': {
    placeholder: 'Например: 2 устранимый (4/5), -3 II род',
    formatHint: 'Укажите обе точки разрыва (2 и −3) и их род.',
  },
  'matan-3-3': {
    placeholder: 'Например: -1 и 1, оба II рода',
    formatHint: 'Укажите обе точки разрыва (−1 и 1) и род разрыва (II род).',
  },
  'matan-3-4': {
    placeholder: 'Например: 0 (I род), pi непрерывна',
    formatHint: 'Укажите точку разрыва x = 0 (I род) и непрерывность в x = π.',
  },
  'matan-3-5': {
    placeholder: 'Например: x = 3, I род',
    formatHint: 'Укажите точку разрыва (3) и её род (I род).',
  },
  'matan-3-6': {
    placeholder: 'Например: 3',
    formatHint: 'Введите числовое значение параметра a.',
  },
  'matan-3-7': {
    placeholder: 'Например: 0 (I род), 1 (II род), 2 непрерывна',
    formatHint: 'Укажите точки разрыва 0 и 1 (в x = 2 функция непрерывна!).',
  },
  'matan-3-8': {
    placeholder: 'Например: x = 4, I род, скачок pi',
    formatHint: 'Укажите точку разрыва x = 4 и её род (I род, скачок π).',
  },
  'matan-3-9': {
    placeholder: 'Например: x = 5, устранимый, f(5) = 10',
    formatHint: 'Укажите точку разрыва (5) и доопределение (10).',
  },
  // Комплект №4 (Касательная и Тейлор)
  'matan-4-1': {
    placeholder: 'Например: (-1, 1) и (1, 1), y = 2x+3, y = -2x+3',
    formatHint: 'Укажите абсциссы точек пересечения (−1 и 1) или коэффициенты касательных.',
  },
  'matan-4-2': {
    placeholder: 'Например: (1, 0), y = x - 1',
    formatHint: 'Укажите точку касания (1, 0) и/или уравнение y = x − 1.',
  },
  'matan-4-3': {
    placeholder: 'Например: 2',
    formatHint: 'Введите числовое значение предела.',
  },
  'matan-4-4': {
    placeholder: 'Например: 1/3',
    formatHint: 'Введите числовое значение предела (дробь 1/3).',
  },
  'matan-4-5': {
    placeholder: 'Например: 1 - (x-1) + (x-1)^2 - (x-1)^3',
    formatHint: 'Укажите коэффициенты разложения (1, −1, 1, −1) или сам многочлен по (x−1).',
  },
  'matan-4-6': {
    placeholder: 'Например: -1/12',
    formatHint: 'Введите числовое значение предела (дробь −1/12).',
  },
  // Комплект №5 (Монотонность и выпуклость)
  'matan-5-1': {
    placeholder: 'Например: x_max = 0, x_min = 4^(1/3) (или 1.59)',
    formatHint: 'Укажите точки экстремума: x_max = 0 и x_min = ∛4.',
  },
  'matan-5-2': {
    placeholder: 'Например: x_min = 0, f = 0',
    formatHint: 'Укажите точку минимума (0).',
  },
  'matan-5-3': {
    placeholder: 'Например: -1 и 1',
    formatHint: 'Укажите абсциссы точек перегиба (−1 и 1).',
  },
  'matan-5-4': {
    placeholder: 'Например: x_max = 0, x_min = 2',
    formatHint: 'Укажите точки экстремума (0 и 2).',
  },
  'matan-5-5': {
    placeholder: 'Например: x_max = -1, x_min = 1',
    formatHint: 'Укажите точки экстремума (−1 и 1).',
  },
  'matan-5-6': {
    placeholder: 'Например: 1 - sqrt(2) и 1 + sqrt(2)',
    formatHint: 'Укажите точки экстремума 1 ± √2 (или приближённо −0.41 и 2.41).',
  },
};

export function getTaskAnswerHint(taskId: string): TaskAnswerHint | null {
  if (TASK_HINTS[taskId]) return TASK_HINTS[taskId];
  const ticketTask = MATAN_EXAM_TICKET_TASKS.find((t) => t.id === taskId);
  if (ticketTask) {
    const kindHint =
      ticketTask.kind === 'matan-1'
        ? 'Введите числовое или символьное значение предела (например: -1, 1/2, e^2).'
        : ticketTask.kind === 'matan-2'
          ? 'Укажите порядок малости/роста k или вывод («одного порядка», «выше порядок»).'
          : ticketTask.kind === 'matan-3'
            ? 'Перечислите точки разрыва (и при желании их род: I род, II род, устранимый).'
            : ticketTask.kind === 'matan-4'
              ? 'Укажите найденный предел, уравнение касательной или коэффициенты разложения.'
              : 'Укажите точки экстремума / перегиба или уравнения асимптот.';
    return {
      placeholder: 'Введите ваш ответ (числа, дроби или выражение)...',
      formatHint: kindHint,
    };
  }
  const rk2Task = MATAN_RK2_TASKS.find((t) => t.id === taskId);
  if (rk2Task) {
    const rk2Hint =
      rk2Task.expectedAnswerHint ??
      (rk2Task.kind === 'matan-rk2-1'
        ? 'Укажите ключевые экстремумы, точки перегиба и асимптоты.'
        : rk2Task.kind === 'matan-rk2-2'
          ? 'Запишите первые ненулевые члены разложения по Маклорену.'
          : 'Введите значение предела (число, дробь, e^(...), +∞ или «не существует»).');
    return {
      placeholder:
        rk2Task.kind === 'matan-rk2-3'
          ? 'Например: 1/12, 2, e^(1/24), +∞, не существует'
          : 'Введите ваш ответ...',
      formatHint: rk2Hint,
    };
  }
  const hwTask = THEOINF_HOMEWORK_TASKS.find((t) => t.id === taskId);
  if (hwTask) {
    return {
      placeholder: 'Введите ответ...',
      formatHint: hwTask.expectedAnswerHint ?? 'Введите ответ по условию задачи.',
    };
  }
  return null;
}

export function checkRkTaskAnswer(
  taskId: string,
  rawInput: string,
): TaskAnswerCheckResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      isCorrect: false,
      feedback: 'Сначала введите ваш ответ в поле выше.',
    };
  }

  const norm = normalizeMathString(trimmed);
  const nums = extractNumbers(trimmed);

  switch (taskId) {
    case 'rk-base-1': {
      const isZeroMatrix =
        arraysMatch(nums, [0, 0, 0, 0]) ||
        arraysMatch(nums, [0]) ||
        norm.includes('нулев') ||
        norm === 'o' ||
        norm === '0';
      return isZeroMatrix
        ? {
            isCorrect: true,
            feedback: 'Верно! AB = BA = 2E, поэтому AB − BA = Θ (нулевая матрица 2×2).',
          }
        : {
            isCorrect: false,
            feedback:
              'Не совпало. Проверьте произведения AB и BA — оба равны 2E, значит их разность нулевая.',
          };
    }

    case 'rk-base-2':
    case 'rk-base-3': {
      const hasTwo = nums.length > 0 && approxEq(nums[0], 2);
      return hasTwo
        ? {
            isCorrect: true,
            feedback: 'Верно! rang A = 2. Не забудьте на РК явно выписать один ненулевой минор 2-го порядка.',
          }
        : {
            isCorrect: false,
            feedback:
              'Ранг другой. После приведения к ступенчатому виду остаётся ровно две ненулевые строки.',
          };
    }

    case 'rk-base-4': {
      const ok = arraysMatch(nums, [-7, 4, -25, 14]);
      if (ok) {
        return {
          isCorrect: true,
          feedback: 'Точно в цель! X = B · A⁻¹ = ((−7, 4), (−25, 14)).',
        };
      }
      // Wrong-side multiplication: A^-1 * B = ((3, -2), (-5, 4))
      if (
        arraysMatch(nums, [3, -2, -5, 4]) ||
        arraysMatch(nums, [6, -4, -10, 8])
      ) {
        return {
          isCorrect: false,
          feedback:
            'Классическая ошибка порядка матриц! В уравнении X · A = B матрица A стоит СПРАВА от X, поэтому умножать на A⁻¹ нужно тоже СПРАВА: X = B · A⁻¹, а вы вычислили A⁻¹ · B (умножили слева).',
        };
      }
      // Forgot to divide by det A = 2
      if (arraysMatch(nums, [-14, 8, -50, 28])) {
        return {
          isCorrect: false,
          feedback:
            'Порядок умножения B · A* верный, но вы забыли разделить элементы на определитель det A = 2!',
        };
      }
      // Sign error on det A
      if (arraysMatch(nums, [7, -4, 25, -14])) {
        return {
          isCorrect: false,
          feedback:
            'Ошибка только в знаке всех элементов! Проверьте знак определителя: det A = 3·4 − 2·5 = +2.',
        };
      }
      return {
        isCorrect: false,
        feedback:
          'Не совпало. Убедитесь, что умножали на A⁻¹ СПРАВА (X = B · A⁻¹), а не слева, и разделили на det A = 2.',
      };
    }

    case 'rk-base-5': {
      const ok = arraysMatch(nums, [3, 4, 4, 6]);
      if (ok) {
        return {
          isCorrect: true,
          feedback: 'Верно! X = A⁻¹ · B = ((3, 4), (4, 6)).',
        };
      }
      // Wrong-side multiplication: B * A^-1 = ((40, -23), (54, -31))
      if (
        arraysMatch(nums, [40, -23, 54, -31]) ||
        arraysMatch(nums, [-40, 23, -54, 31])
      ) {
        return {
          isCorrect: false,
          feedback:
            'Ловушка некоммутативности матриц! В уравнении A · X = B матрица A стоит СЛЕВА от X, поэтому умножать на A⁻¹ нужно строго СЛЕВА: X = A⁻¹ · B, а вы умножили справа (B · A⁻¹).',
        };
      }
      // Sign error on det A = -1
      if (arraysMatch(nums, [-3, -4, -4, -6])) {
        return {
          isCorrect: false,
          feedback:
            'Ошибка только в знаке! Определитель det A = 3·(−2) − (−1)·5 = −6 + 5 = −1 (вы забыли разделить на −1).',
        };
      }
      return {
        isCorrect: false,
        feedback:
          'Не совпало. Проверьте знак det A = −1 и порядок умножения (A⁻¹ стоит СЛЕВА от B).',
      };
    }

    case 'rk-base-6': {
      const expected = [7 / 18, -5 / 18, 1 / 18, 1 / 18, 7 / 18, -5 / 18, -5 / 18, 1 / 18, 7 / 18];
      const expectedAdj = [7, -5, 1, 1, 7, -5, -5, 1, 7];
      const directMatch = arraysMatch(nums, expected, 0.01);
      const factoredMatch =
        nums.length === 10 &&
        approxEq(nums[0], 1 / 18, 0.01) &&
        arraysMatch(nums.slice(1), expectedAdj, 0.01);
      const detAndAdjMatch =
        nums.length === 10 &&
        approxEq(nums[0], 18, 0.01) &&
        arraysMatch(nums.slice(1), expectedAdj, 0.01);

      if (directMatch || factoredMatch || detAndAdjMatch) {
        return {
          isCorrect: true,
          feedback: 'Отлично! Обратная матрица A⁻¹ = (1/18)·A* вычислена верно (и транспонирование не забыто!).',
        };
      }
      // Detect forgotten transpose
      const untransposedAdj = [7, 1, -5, -5, 7, 1, 1, -5, 7];
      if (
        (nums.length === 10 && arraysMatch(nums.slice(1), untransposedAdj, 0.01)) ||
        arraysMatch(
          nums,
          untransposedAdj.map((v) => v / 18),
          0.01,
        )
      ) {
        return {
          isCorrect: false,
          feedback:
            'Классическая ловушка! Алгебраические дополнения найдены верно, но вы забыли ТРАНСПОНИРОВАТЬ матрицу A*!',
        };
      }
      return {
        isCorrect: false,
        feedback:
          'Не совпало. Проверьте det A = 18 и знаки алгебраических дополнений (−1)^(i+j) с последующим транспонированием.',
      };
    }

    case 'rk-base-7': {
      if (nums.length !== 8) {
        return {
          isCorrect: false,
          feedback:
            'Нужно ввести 8 чисел — координаты двух векторов ФСР из ℝ⁴ (например: (-9, 7, 1, 0); (-1, 0, 0, 2)).',
        };
      }
      const v1 = nums.slice(0, 4);
      const v2 = nums.slice(4, 8);
      const A = [
        [2, 3, -3, 1],
        [4, 5, 1, 2],
      ];
      if (
        satisfiesHomogeneousSystem(A, v1) &&
        satisfiesHomogeneousSystem(A, v2) &&
        areTwoVectorsIndependent(v1, v2)
      ) {
        return {
          isCorrect: true,
          feedback:
            'Блестяще! Оба вектора удовлетворяют однородной системе и линейно независимы — это корректная ФСР.',
        };
      }
      return {
        isCorrect: false,
        feedback:
          'Проверка подстановкой Ae = 0 (или линейная независимость) не прошла. Перепроверьте выражение x₁ и x₂ через свободные переменные.',
      };
    }

    case 'rk-base-8': {
      const ok = arraysMatch(nums, [1, 1, 1]);
      return ok
        ? {
            isCorrect: true,
            feedback: 'Верно! Единственное решение: x₁ = 1, x₂ = 1, x₃ = 1.',
          }
        : {
            isCorrect: false,
            feedback:
              'Не совпало. Сложите 2-е и 3-е уравнения: −x₁ = −1 ⇒ x₁ = 1, затем подставьте обратно.',
          };
    }

    case 'rk-adv-1': {
      const ok = arraysMatch(nums, [5, -3]);
      return ok
        ? {
            isCorrect: true,
            feedback: 'Верно! x⁰ = 5e₁ − 3e₂ (c₁ = 5, c₂ = −3).',
          }
        : {
            isCorrect: false,
            feedback:
              'Не совпало. Проверьте систему по первым двум координатам: c₁ + 2c₂ = −1 и −c₁ + c₂ = −8.',
          };
    }

    case 'rk-adv-2': {
      if (nums.length !== 15) {
        return {
          isCorrect: false,
          feedback:
            'Размерность ФСР равна n − r = 5 − 2 = 3, поэтому введите 15 чисел (3 вектора по 5 координат).',
        };
      }
      const v1 = nums.slice(0, 5);
      const v2 = nums.slice(5, 10);
      const v3 = nums.slice(10, 15);
      const A = [
        [1, 2, 7, -1, -9],
        [4, 1, 5, -1, -4],
        [7, 0, 3, -1, 1],
        [-3, 1, 2, 0, -5],
      ];
      if (
        satisfiesHomogeneousSystem(A, v1) &&
        satisfiesHomogeneousSystem(A, v2) &&
        satisfiesHomogeneousSystem(A, v3) &&
        matrixRank2D([v1, v2, v3]) === 3
      ) {
        return {
          isCorrect: true,
          feedback:
            'Великолепно! Все 3 вектора удовлетворяют системе и линейно независимы — это полноценная ФСР.',
        };
      }
      return {
        isCorrect: false,
        feedback:
          'Как минимум один вектор не удовлетворяет СЛАУ или векторы линейно зависимы. Подставьте ваши векторы в первые два уравнения для самопроверки.',
      };
    }

    case 'rk-adv-3': {
      const ok = nums.length > 0 && approxEq(nums[0], 2);
      return ok
        ? {
            isCorrect: true,
            feedback:
              'Верно! Наименьшее число уравнений m_min = rang A = n − k = 4 − 2 = 2.',
          }
        : {
            isCorrect: false,
            feedback:
              'Подсказка: в векторе n = 4 неизвестных и k = 2 независимых параметра c₁, c₂. По формуле r = n − k найдите минимальное число уравнений.',
          };
    }

    case 'rk-ticket-1': {
      const isIdentity =
        arraysMatch(nums, [1, 0, 0, 0, 1, 0, 0, 0, 1]) ||
        norm === 'e' ||
        norm === 'i' ||
        norm === 'a^2=e' ||
        norm.includes('единич');
      return isIdentity
        ? {
            isCorrect: true,
            feedback: 'Верно! A² = E (единичная матрица 3×3).',
          }
        : {
            isCorrect: false,
            feedback:
              'Не совпало. Проверьте умножение «строка на столбец» — матрица A инволютивна, должно получиться E.',
          };
    }

    case 'rk-ticket-2': {
      const ok = arraysMatch(nums, [25, 36, 7, 10]);
      if (ok) {
        return {
          isCorrect: true,
          feedback: 'Верно! X = A⁻¹ · B = ((25, 36), (7, 10)).',
        };
      }
      // Wrong-side multiplication B * A^-1 = ((6, 11), (16, 29))
      if (arraysMatch(nums, [6, 11, 16, 29])) {
        return {
          isCorrect: false,
          feedback:
            'Ошибка стороны умножения! В уравнении A · X = B нужно умножать на A⁻¹ СЛЕВА (X = A⁻¹ · B), а вы вычислили B · A⁻¹.',
        };
      }
      if (arraysMatch(nums, [-25, -36, -7, -10])) {
        return {
          isCorrect: false,
          feedback:
            'Ошибка только в знаке! Проверьте: det A = 2·4 − (−7)·(−1) = 8 − 7 = +1.',
        };
      }
      return {
        isCorrect: false,
        feedback:
          'Не совпало. Проверьте A⁻¹ = ((4, 7), (1, 2)) (так как det A = 1) и умножение A⁻¹ слева на B.',
      };
    }

    case 'rk-ticket-3': {
      if (nums.length !== 8) {
        return {
          isCorrect: false,
          feedback:
            'Введите 8 чисел — два вектора ФСР по 4 координаты (например: (-1, 0, 1, 0); (0, -1, 0, 1)).',
        };
      }
      const v1 = nums.slice(0, 4);
      const v2 = nums.slice(4, 8);
      const A = [
        [2, -1, 2, -1],
        [-1, 1, -1, 1],
      ];
      if (
        satisfiesHomogeneousSystem(A, v1) &&
        satisfiesHomogeneousSystem(A, v2) &&
        areTwoVectorsIndependent(v1, v2)
      ) {
        return {
          isCorrect: true,
          feedback: 'Верно! Оба вектора образуют линейно независимую ФСР данной однородной СЛАУ.',
        };
      }
      return {
        isCorrect: false,
        feedback:
          'Не прошла проверка Ae = 0 или линейная независимость. Сложите оба уравнения: сразу получится x₁ + x₃ = 0.',
      };
    }

    case 'rk-ticket-4': {
      if (nums.length !== 6) {
        return {
          isCorrect: false,
          feedback:
            'Введите 6 чисел: 3 координаты частного решения x⁰ и 3 координаты вектора ФСР e₁ (например: (2/3, 0, -2) + c(1, 1, -5)).',
        };
      }
      const x0 = nums.slice(0, 3);
      const e1 = nums.slice(3, 6);
      const eq1 = 3 * x0[0] + 2 * x0[1] + x0[2];
      const eq2 = 3 * x0[0] + 7 * x0[1] + 2 * x0[2];
      const A = [
        [3, 2, 1],
        [3, 7, 2],
      ];
      if (
        approxEq(eq1, 0, 0.02) &&
        approxEq(eq2, -2, 0.02) &&
        isNonZeroVector(e1) &&
        satisfiesHomogeneousSystem(A, e1)
      ) {
        return {
          isCorrect: true,
          feedback:
            'Точно! Ваше частное решение удовлетворяет СЛАУ, а направляющий вектор принадлежит ФСР однородной системы.',
        };
      }
      return {
        isCorrect: false,
        feedback:
          'Проверка подстановкой не прошла. Убедитесь, что x⁰ даёт правую часть (0, −2), а вектор e₁ обнуляет левую часть.',
      };
    }

    case 'rk-ticket-5': {
      if (nums.length !== 12) {
        return {
          isCorrect: false,
          feedback:
            'Введите 12 чисел: частное решение x⁰ (4 числа) и два вектора ФСР e₁, e₂ (8 чисел).',
        };
      }
      const x0 = nums.slice(0, 4);
      const e1 = nums.slice(4, 8);
      const e2 = nums.slice(8, 12);
      const A = [
        [1, 1, 2, 2],
        [1, 3, 2, 6],
        [1, -1, 2, -2],
        [1, -3, 2, -6],
      ];
      const b = [10, 20, 0, -10];
      const x0Valid = A.every((row, i) => {
        const val = row.reduce((acc, c, j) => acc + c * x0[j], 0);
        return approxEq(val, b[i], 0.02);
      });
      if (
        x0Valid &&
        satisfiesHomogeneousSystem(A, e1) &&
        satisfiesHomogeneousSystem(A, e2) &&
        areTwoVectorsIndependent(e1, e2)
      ) {
        return {
          isCorrect: true,
          feedback:
            'Отлично! Частное решение и оба вектора ФСР полностью верны (принят любой эквивалентный выбор свободных переменных).',
        };
      }
      return {
        isCorrect: false,
        feedback:
          'Проверка подстановкой не прошла. Проверьте уравнения x₂ + 2x₄ = 5 и x₁ + 2x₃ = 5.',
      };
    }

    case 'rk-ticket-6': {
      const hasMinusThree = nums.some((n) => approxEq(n, -3));
      const hasTwo = nums.some((n) => approxEq(n, 2));
      const hasThree = nums.some((n) => approxEq(n, 3));
      if (hasMinusThree && hasTwo && hasThree) {
        return {
          isCorrect: true,
          feedback: 'Верно! При λ = −3 ранг равен 2, а при λ ≠ −3 ранг равен 3.',
        };
      }
      if (hasMinusThree && nums.length === 1) {
        return {
          isCorrect: true,
          feedback:
            'Критическое значение λ = −3 найдено верно! На РК обязательно допишите оба случая: при λ = −3 rang A = 2, при λ ≠ −3 rang A = 3.',
        };
      }
      return {
        isCorrect: false,
        feedback:
          'Перепроверьте элементарные преобразования строк: в 3-й строке после обнуления должно получиться λ + 3.',
      };
    }

    // ======================== МАТАН · КОМПЛЕКТ №1 (ПРЕДЕЛЫ) ========================
    case 'matan-1-1': {
      const ok = nums.some((n) => approxEq(n, 4));
      return ok
        ? {isCorrect: true, feedback: 'Верно! Предел равен 1 + 3 = 4.'}
        : {
            isCorrect: false,
            feedback: 'Не совпало. Проверьте вынесение x из-под корней: ∛(x²·x) = x, поэтому x/x + 3x/x = 1 + 3 = 4.',
          };
    }

    case 'matan-1-2': {
      const ok = nums.some((n) => approxEq(n, -3));
      if (nums.some((n) => approxEq(n, 3)) && !ok) {
        return {
          isCorrect: false,
          feedback: 'Поймались на классической ловушке! При x → −∞ имеем √(x²) = |x| = −x, поэтому ответ со знаком МИНУС: −3.',
        };
      }
      return ok
        ? {isCorrect: true, feedback: 'Точно! Вы учли |x| = −x при x → −∞ и получили −3.'}
        : {isCorrect: false, feedback: 'Не совпало. Домножьте на сопряжённую сумму корней и учтите √(x²) = −x при x → −∞.'};
    }

    case 'matan-1-3': {
      const ok = nums.some((n) => approxEq(n, 0.5));
      if (ok) {
        return {
          isCorrect: true,
          feedback:
            'Верно! tg x − sin x ~ x³/2, знаменатель ln(1+x³) ~ x³, предел равен 1/2.',
        };
      }
      return {
        isCorrect: false,
        feedback: diagnoseSingleNumericMistake(
          nums,
          0.5,
          'Разложите tg x − sin x = sin x·(1 − cos x)/cos x ~ x³/2.',
        ),
      };
    }

    case 'matan-1-4': {
      const hasSymbolic =
        (norm.includes('e') && (norm.includes('2/pi') || norm.includes('2/π'))) ||
        nums.some((n) => approxEq(n, Math.exp(2 / Math.PI), 0.03));
      if (hasSymbolic) {
        return {
          isCorrect: true,
          feedback: 'Блестяще! После замены t = x − 1 получается e^(2/π).',
        };
      }
      // Check if student entered the exponent 2/pi without base e
      if (
        !norm.includes('e') &&
        (norm.includes('2/pi') ||
          norm.includes('2/π') ||
          nums.some((n) => approxEq(n, 2 / Math.PI, 0.03)))
      ) {
        return {
          isCorrect: false,
          feedback:
            'Почти! Вы абсолютно верно нашли предел показателя степени k = 2/π, но по второму замечательному пределу (1^∞) ответ равен экспоненте e^(2/π)!',
        };
      }
      return {
        isCorrect: false,
        feedback:
          'Не совпало. Используйте замену t = x − 1 → 0 и формулу приведения tg(π/2 + πt/2) = −ctg(πt/2).',
      };
    }

    case 'matan-1-5': {
      const ok = nums.some((n) => approxEq(n, 8));
      return ok
        ? {
            isCorrect: true,
            feedback: 'Верно! Отношение старших коэффициентов 2⁶ / 2³ = 8.',
          }
        : {
            isCorrect: false,
            feedback: diagnoseSingleNumericMistake(
              nums,
              8,
              'Вынесите x¹⁸: отношение старших коэффициентов равно 2⁶ / 2³.',
            ),
          };
    }

    case 'matan-1-6': {
      const hasSymbolic =
        (norm.includes('e') &&
          (norm.includes('-2/9') || norm.includes('-0.22'))) ||
        nums.some((n) => approxEq(n, Math.exp(-2 / 9), 0.02));
      if (hasSymbolic) {
        return {
          isCorrect: true,
          feedback:
            'Верно! Основание 1 − 4(1 − cos x)/cos x ~ 1 − 2x², показатель 1/(9x²) ⇒ e^(−2/9).',
        };
      }
      if (!norm.includes('e') && nums.some((n) => approxEq(n, -2 / 9, 0.01))) {
        return {
          isCorrect: false,
          feedback:
            'Вы верно нашли предел показателя степени k = −2/9, но для неопределённости 1^∞ ответ нужно записать с основанием экспоненты: e^(−2/9)!',
        };
      }
      if (nums.some((n) => approxEq(n, 2 / 9, 0.01))) {
        return {
          isCorrect: false,
          feedback:
            'Ошибка в знаке показателя и забыто основание e! В основании 5 − 4/cos x = 1 − 4(1 − cos x)/cos x стоит знак МИНУС, поэтому ответ e^(−2/9).',
        };
      }
      if (nums.some((n) => approxEq(n, -4 / 9, 0.01))) {
        return {
          isCorrect: false,
          feedback:
            'Вы забыли деление на 2! = 2 в эквивалентности 1 − cos x ~ x²/2 (получили −4/9 вместо −2/9) и основание экспоненты e^(−2/9)!',
        };
      }
      return {
        isCorrect: false,
        feedback:
          'Не совпало. Выделите 1 в основании: 5 − 4/cos x = 1 − 4(1 − cos x)/cos x, затем 1 − cos x ~ x²/2.',
      };
    }

    case 'matan-1-7': {
      const ok = nums.some((n) => approxEq(n, -2.5));
      if (nums.some((n) => approxEq(n, 2.5)) && !ok) {
        return {
          isCorrect: false,
          feedback:
            'Ловушка Методички Ч.1! При x → −∞ имеем √(x²) = |x| = −x, поэтому ответ отрицательный: −5/2.',
        };
      }
      return ok
        ? {
            isCorrect: true,
            feedback:
              'Точно! 10 / (−(2 + 2)) = −5/2 — знак модуля учтён верно.',
          }
        : {
            isCorrect: false,
            feedback:
              'Не совпало. Домножьте на сопряжённую сумму корней и вынесите |x| = −x из знаменателя.',
          };
    }

    case 'matan-1-8': {
      const piSq = Math.PI * Math.PI;
      const hasSymbolic =
        (norm.includes('18') && (norm.includes('pi') || norm.includes('π'))) ||
        nums.some((n) => approxEq(n, 18 / piSq, 0.03));
      if (hasSymbolic) {
        return {
          isCorrect: true,
          feedback:
            'Верно! После замены t = x − 1 получаем (3t)² / ((πt)²/2) = 18/π².',
        };
      }
      if (
        (norm.includes('9') && (norm.includes('pi') || norm.includes('π'))) ||
        nums.some((n) => approxEq(n, 9 / piSq, 0.03))
      ) {
        return {
          isCorrect: false,
          feedback:
            'Ответ отличается ровно в 2 раза (9/π² вместо 18/π²)! Вы потеряли деление на 2 в знаменателе 1 − cos(πt) ~ (πt)²/2.',
        };
      }
      return {
        isCorrect: false,
        feedback:
          'Сделайте замену t = x − 1: arcsin²(3t) ~ 9t², а 1 + cos(π + πt) = 1 − cos(πt) ~ π²t²/2.',
      };
    }

    case 'matan-1-9': {
      const hasSymbolic =
        (norm.includes('e') &&
          (norm.includes('4/3') || norm.includes('1.33'))) ||
        nums.some((n) => approxEq(n, Math.exp(4 / 3), 0.04));
      if (hasSymbolic) {
        return {
          isCorrect: true,
          feedback:
            'Блестяще! После разложения x − 8 по разности кубов показатель стремится к 12/9 = 4/3 ⇒ e^(4/3).',
        };
      }
      if (!norm.includes('e') && nums.some((n) => approxEq(n, 4 / 3, 0.01))) {
        return {
          isCorrect: false,
          feedback:
            'Вы верно нашли предел показателя степени k = 4/3, но в неопределённости 1^∞ ответ равен e^(4/3) (не забудьте основание e!).',
        };
      }
      return {
        isCorrect: false,
        feedback:
          'Выделите 1 в основании ((x−8)/(x+1)) и разложите x − 8 = (∛x − 2)(∛(x²) + 2∛x + 4).',
      };
    }

    // ======================== МАТАН · КОМПЛЕКТ №2 (СРАВНЕНИЕ Б.М./Б.Б.) ========================
    case 'matan-2-1': {
      const ok =
        nums.some((n) => approxEq(n, 0.75)) ||
        norm.includes('одного порядка') ||
        norm.includes('одинакового');
      return ok
        ? {isCorrect: true, feedback: 'Верно! Предел отношения равен (1/4)/(1/3) = 3/4 ⇒ б.м.ф. одного порядка.'}
        : {isCorrect: false, feedback: 'Не совпало. Замена t = x − 1 даёт (1/4)t и (1/3)t, их отношение равно 3/4.'};
    }

    case 'matan-2-2': {
      const ok = nums.some((n) => approxEq(n, 4));
      return ok
        ? {isCorrect: true, feedback: 'Верно! Старшая степень x⁵ / x = x⁴ ⇒ порядок роста k = 4.'}
        : {isCorrect: false, feedback: 'Не совпало. Сравните старшие степени числителя (x⁵) и знаменателя (√(x²) = x).'};
    }

    case 'matan-2-3': {
      const ok = nums.some((n) => approxEq(n, 0.125));
      return ok
        ? {isCorrect: true, feedback: 'Отлично! При x → +0 главная часть равна √(√(√x)) = x^(1/8), порядок k = 1/8.'}
        : {isCorrect: false, feedback: 'Не совпало. При x → +0 наименьшая степень главнее: √x → x^(1/4) → x^(1/8).'};
    }

    case 'matan-2-4': {
      const ok =
        norm.includes('одного порядка') ||
        norm.includes('ln(2/3)') ||
        norm.includes('ln2-ln3') ||
        norm.includes('ln 2 - ln 3') ||
        nums.some((n) => approxEq(n, Math.log(2 / 3), 0.02));
      return ok
        ? {isCorrect: true, feedback: 'Верно! Предел отношения равен ln(2/3) ≠ 0 ⇒ б.м.ф. одного порядка.'}
        : {isCorrect: false, feedback: 'Не совпало. Используйте aˣ − 1 ~ x ln a: 2ˣ − 3ˣ ~ x ln(2/3).'};
    }

    case 'matan-2-5': {
      const ok = nums.some((n) => approxEq(n, 2));
      return ok
        ? {isCorrect: true, feedback: 'Верно! sin(1 − cos x) ~ 1 − cos x ~ (1/2)x² ⇒ порядок малости k = 2.'}
        : {isCorrect: false, feedback: 'Не совпало. 1 − cos x ~ x²/2, а синус от б.м.ф. эквивалентен самому аргументу.'};
    }

    case 'matan-2-6': {
      const ok = nums.some((n) => approxEq(n, 3));
      return ok
        ? {isCorrect: true, feedback: 'Верно! tg x − sin x ~ (1/2)x³ ⇒ порядок малости k = 3.'}
        : {isCorrect: false, feedback: 'Не совпало. Вынесите sin x: sin x · (1 − cos x)/cos x ~ x · x²/2 = (1/2)x³.'};
    }

    case 'matan-2-7': {
      const hasOrder = nums.some((n) => approxEq(n, 2));
      const hasCoeff = nums.some((n) => approxEq(n, -1 / 3, 0.01));
      return hasOrder || hasCoeff
        ? {isCorrect: true, feedback: 'Верно! Числитель −(x − 1)², знаменатель → 3, значит главная часть −(1/3)(x − 1)², порядок k = 2.'}
        : {isCorrect: false, feedback: 'Сверните числитель 2x − 1 − x² = −(x − 1)² и подставьте x = 1 в знаменатель x² + 2.'};
    }

    case 'matan-2-8': {
      const hasOrder = nums.some((n) => approxEq(n, 2));
      const hasCoeff = nums.some((n) => approxEq(n, -2));
      return hasOrder || hasCoeff
        ? {isCorrect: true, feedback: 'Верно! (2x⁵)/(−x³) = −2x² ⇒ главная часть −2x², порядок роста б.б.ф. k = 2.'}
        : {isCorrect: false, feedback: 'При x → ∞ знаменатель 1 − x³ ~ −x³, откуда главная часть дроби равна −2x² (k = 2).'};
    }

    case 'matan-2-9': {
      const hasOrder = nums.some((n) => approxEq(n, 2));
      const hasCoeff = nums.some((n) => approxEq(n, -2));
      return hasOrder || hasCoeff
        ? {isCorrect: true, feedback: 'Отлично! ln(1 + 2x) − 2x = −2x² + o(x²) ⇒ главная часть −2x², порядок малости k = 2.'}
        : {isCorrect: false, feedback: 'Разложите ln(1 + 2x) = 2x − (2x)²/2 + o(x²): после вычитания 2x остаётся −2x² (k = 2).'};
    }

    // ======================== МАТАН · КОМПЛЕКТ №3 (РАЗРЫВЫ) ========================
    case 'matan-3-1': {
      const hasAll =
        nums.some((n) => approxEq(n, -1)) &&
        nums.some((n) => approxEq(n, 0)) &&
        nums.some((n) => approxEq(n, 1));
      return hasAll
        ? {
            isCorrect: true,
            feedback:
              'Верно! Все 3 точки найдены: x = −1 (II род), x = 0 (I род, скачок), x = 1 (I род, скачок π у arctg).',
          }
        : {
            isCorrect: false,
            feedback: 'Проверьте все три подозрительные точки: x = −1, x = 0 (стык) и x = 1 (знаменатель под arctg).',
          };
    }

    case 'matan-3-2': {
      const hasBoth = nums.some((n) => approxEq(n, 2)) && nums.some((n) => approxEq(n, -3));
      return hasBoth
        ? {isCorrect: true, feedback: 'Верно! x = 2 — устранимый разрыв I рода (предел 4/5), x = −3 — разрыв II рода.'}
        : {isCorrect: false, feedback: 'Найдите оба корня знаменателя x² + x − 6 = (x − 2)(x + 3).'};
    }

    case 'matan-3-3': {
      const hasBoth =
        (nums.some((n) => approxEq(n, 1)) && nums.some((n) => approxEq(n, -1))) ||
        norm.includes('+-1') ||
        norm.includes('±1');
      return hasBoth
        ? {isCorrect: true, feedback: 'Верно! В обеих точках x = ±1 один из односторонних пределов равен −∞ (II род).'}
        : {isCorrect: false, feedback: 'Проверьте оба нуля знаменателя показателя: x² − 1 = 0 ⇒ x = −1 и x = 1.'};
    }

    case 'matan-3-4': {
      const hasZero = nums.some((n) => approxEq(n, 0));
      return hasZero
        ? {isCorrect: true, feedback: 'Верно! В x = 0 — разрыв I рода (скачок π/2), а в x = π функция непрерывна.'}
        : {isCorrect: false, feedback: 'Проверьте оба стыка: в x = 0 пределы −π/2 и 0 (разрыв I рода), в x = π оба равны π/4.'};
    }

    case 'matan-3-5': {
      const hasThree = nums.some((n) => approxEq(n, 3));
      return hasThree
        ? {isCorrect: true, feedback: 'Верно! В точке x = 3 левый предел 1, правый 0 ⇒ разрыв I рода (скачок −1).'}
        : {isCorrect: false, feedback: 'Проверьте точку x = 3: при x → 3±0 показатель 1/(x−3) → ±∞.'};
    }

    case 'matan-3-6': {
      const ok = nums.some((n) => approxEq(n, 3));
      return ok
        ? {isCorrect: true, feedback: 'Верно! lim_{x→0} (sin 3x)/x = 3, значит a = 3.'}
        : {isCorrect: false, feedback: 'Вычислите lim_{x→0} (sin 3x)/x по первому замечательному пределу.'};
    }

    case 'matan-3-7': {
      const hasZero = nums.some((n) => approxEq(n, 0));
      const hasOne = nums.some((n) => approxEq(n, 1));
      return hasZero && hasOne
        ? {isCorrect: true, feedback: 'Верно! x = 0 — разрыв I рода (скачок −2), x = 1 — II род, а в x = 2 функция непрерывна!'}
        : {isCorrect: false, feedback: 'Проверьте x = 0 (стык: 1 и −1 ⇒ I род), x = 1 (1/(x−1) ⇒ II род) и x = 2 (1 = 1 ⇒ непрерывна).'};
    }

    case 'matan-3-8': {
      const hasFour = nums.some((n) => approxEq(n, 4));
      const mentionsSecondKind = norm.includes('ii') || norm.includes('2 род') || norm.includes('2-го') || norm.includes('второго');
      if (hasFour && mentionsSecondKind) {
        return {
          isCorrect: false,
          feedback: 'Ловушка! Хотя 1/(x−4) → ±∞, сам arctg имеет КОНЕЧНЫЕ пределы −π/2 и +π/2 — это разрыв I рода со скачком π!',
        };
      }
      return hasFour
        ? {isCorrect: true, feedback: 'Верно! В точке x = 4 оба предела arctg конечны (−π/2 и +π/2) ⇒ разрыв I рода со скачком π.'}
        : {isCorrect: false, feedback: 'Точка разрыва x = 4: вычислите arctg(−∞) = −π/2 и arctg(+∞) = +π/2.'};
    }

    case 'matan-3-9': {
      const hasFive = nums.some((n) => approxEq(n, 5));
      const hasTen = nums.some((n) => approxEq(n, 10));
      return hasFive || hasTen
        ? {isCorrect: true, feedback: 'Верно! x = 5 — устранимый разрыв, доопределение по непрерывности: f(5) = 10.'}
        : {isCorrect: false, feedback: 'Сократите (x−5)(x+5)/(x−5) = x + 5: при x → 5 предел равен 10 (устранимый разрыв).'};
    }

    // ======================== МАТАН · КОМПЛЕКТ №4 (КАСАТЕЛЬНАЯ И ТЕЙЛОР) ========================
    case 'matan-4-1': {
      const ok =
        (nums.some((n) => approxEq(n, -1)) && nums.some((n) => approxEq(n, 1))) ||
        (norm.includes('2x+3') && norm.includes('-2x+3'));
      return ok
        ? {isCorrect: true, feedback: 'Верно! Точки M₁(−1, 1) и M₂(1, 1); касательные y = 2x + 3 и y = −2x + 3.'}
        : {isCorrect: false, feedback: 'Решите e^(1−x²) = 1 ⇒ x = ±1, затем найдите y′ = −2x e^(1−x²).'};
    }

    case 'matan-4-2': {
      const ok =
        (nums.some((n) => approxEq(n, 1)) && nums.some((n) => approxEq(n, 0))) ||
        norm.replace(/\s+/g, '').includes('y=x-1');
      return ok
        ? {isCorrect: true, feedback: 'Верно! Точка касания (1, 0), уравнение касательной y = x − 1.'}
        : {isCorrect: false, feedback: 'Приравняйте производную 1/x к угловому коэффициенту прямой k = 1.'};
    }

    case 'matan-4-3': {
      const ok = nums.some((n) => approxEq(n, 2));
      return ok
        ? {isCorrect: true, feedback: 'Верно! (x³/3) / (x³/6) = 2.'}
        : {
            isCorrect: false,
            feedback: diagnoseSingleNumericMistake(
              nums,
              2,
              'Разложите eˣ, e^(−x) и sin x до x³: (x³/3) / (x³/6) = 2.',
            ),
          };
    }

    case 'matan-4-4': {
      const ok = nums.some((n) => approxEq(n, 1 / 3, 0.01));
      return ok
        ? {
            isCorrect: true,
            feedback: 'Верно! Коэффициент при x³ равен 1/2 − 1/6 = 1/3.',
          }
        : {
            isCorrect: false,
            feedback: diagnoseSingleNumericMistake(
              nums,
              1 / 3,
              'Перемножьте (1 + x + x²/2) и (x − x³/6), собрав все слагаемые при x³.',
            ),
          };
    }

    case 'matan-4-5': {
      const compact = norm.replace(/\s+/g, '');
      const ok =
        arraysMatch(nums, [1, -1, 1, -1]) ||
        compact.includes('1-(x-1)+(x-1)^2-(x-1)^3') ||
        compact.includes('1-t+t^2-t^3');
      return ok
        ? {
            isCorrect: true,
            feedback:
              'Верно! 1/x = 1 − (x − 1) + (x − 1)² − (x − 1)³ + o((x − 1)³).',
          }
        : {
            isCorrect: false,
            feedback:
              'Сделайте замену t = x − 1 и разложите 1/(1 + t) = 1 − t + t² − t³ + o(t³).',
          };
    }

    case 'matan-4-6': {
      const ok = nums.some((n) => approxEq(n, -1 / 12, 0.005));
      return ok
        ? {isCorrect: true, feedback: 'Точно! (1/24 − 1/8) = −2/24 = −1/12.'}
        : {
            isCorrect: false,
            feedback: diagnoseSingleNumericMistake(
              nums,
              -1 / 12,
              'Разложите обе функции до x⁴: cos x имеет +x⁴/24, а e^(−x²/2) имеет +x⁴/8.',
            ),
          };
    }

    // ======================== МАТАН · КОМПЛЕКТ №5 (ИССЛЕДОВАНИЕ ФУНКЦИЙ) ========================
    case 'matan-5-1': {
      const hasZero = nums.some((n) => approxEq(n, 0));
      const hasCubeRoot4 =
        nums.some((n) => approxEq(n, Math.cbrt(4), 0.05)) ||
        norm.includes('4^(1/3)') ||
        norm.includes('cbrt(4)') ||
        norm.includes('∛4');
      return hasZero && hasCubeRoot4
        ? {isCorrect: true, feedback: 'Верно! x_max = 0 и x_min = ∛4 (точка x = 1 — разрыв, не экстремум!).'}
        : {isCorrect: false, feedback: 'Решите f′(x) = x³(x³ − 4)/(x³ − 1)² = 0 ⇒ x = 0 и x = ∛4.'};
    }

    case 'matan-5-2': {
      const ok = nums.some((n) => approxEq(n, 0));
      return ok
        ? {isCorrect: true, feedback: 'Верно! Единственная точка минимума x_min = 0, f(0) = 0.'}
        : {isCorrect: false, feedback: 'Приравняйте f′(x) = 2x/(1 + x²) к нулю.'};
    }

    case 'matan-5-3': {
      const ok =
        (nums.some((n) => approxEq(n, -1)) && nums.some((n) => approxEq(n, 1))) ||
        norm.includes('+-1') ||
        norm.includes('±1');
      return ok
        ? {isCorrect: true, feedback: 'Верно! Точки перегиба x = ±1, ординаты f(±1) = ln 2.'}
        : {isCorrect: false, feedback: 'Решите f″(x) = 2(1 − x²)/(1 + x²)² = 0 ⇒ x = ±1.'};
    }

    case 'matan-5-4': {
      const ok = nums.some((n) => approxEq(n, 0)) && nums.some((n) => approxEq(n, 2));
      return ok
        ? {isCorrect: true, feedback: 'Верно! x_max = 0 (y = 0), x_min = 2 (y = 2); асимптоты x = 1 и y = (1/2)x + 1/2.'}
        : {isCorrect: false, feedback: 'Найдите нули числителя f′(x) = x(x − 2)/(2(x − 1)²).'};
    }

    case 'matan-5-5': {
      const ok =
        (nums.some((n) => approxEq(n, -1)) && nums.some((n) => approxEq(n, 1))) ||
        norm.includes('+-1') ||
        norm.includes('±1');
      return ok
        ? {isCorrect: true, feedback: 'Верно! x_max = −1 (y = −2), x_min = 1 (y = 2); асимптоты x = 0 и y = x.'}
        : {isCorrect: false, feedback: 'Запишите f(x) = x + 1/x и решите f′(x) = 1 − 1/x² = 0.'};
    }

    case 'matan-5-6': {
      const hasSymbolic = norm.includes('sqrt(2)') || norm.includes('√2');
      const hasNumeric =
        nums.some((n) => approxEq(n, 1 - Math.SQRT2, 0.05)) &&
        nums.some((n) => approxEq(n, 1 + Math.SQRT2, 0.05));
      return hasSymbolic || hasNumeric
        ? {isCorrect: true, feedback: 'Верно! x_max = 1 − √2, x_min = 1 + √2.'}
        : {isCorrect: false, feedback: 'Решите числитель производной x² − 2x − 1 = 0 ⇒ x = 1 ± √2.'};
    }

    case 'ti-task-1': {
      const ok = nums.some((n) => approxEq(n, 4)) && nums.some((n) => approxEq(n, 32));
      return ok
        ? {isCorrect: true, feedback: 'Верно! log₂ 16 = 4 вопроса, а 5 вопросов различают 2⁵ = 32 числа.'}
        : {isCorrect: false, feedback: 'Используйте формулу дихотомии k = log₂ N и N = 2^k (ответ: 4 и 32).'};
    }
    case 'ti-task-2': {
      const ok = nums.some((n) => approxEq(n, 0.6, 0.01));
      return ok
        ? {isCorrect: true, feedback: 'Верно! C = I_c / V = 120 / 200 = 0,6.'}
        : {isCorrect: false, feedback: 'Разделите воспринятую информацию I_c = 120 на объём V = 200.'};
    }
    case 'ti-task-3': {
      const ok = nums.some((n) => approxEq(n, 0.375, 0.01));
      return ok
        ? {isCorrect: true, feedback: 'Верно! p = 3/8 = 0,375 (исходы 001, 010, 100 из 8).'}
        : {isCorrect: false, feedback: 'Всего 2³ = 8 исходов; ровно один «орёл» встречается в 3 из них.'};
    }
    case 'ti-task-4': {
      const ok = nums.some((n) => approxEq(n, 1.46, 0.03));
      return ok
        ? {isCorrect: true, feedback: 'Верно! H ≈ 0,500 + 0,528 + 0,431 ≈ 1,46 бит.'}
        : {isCorrect: false, feedback: 'Вычислите H = −(1/2 log₂ 1/2 + 1/3 log₂ 1/3 + 1/6 log₂ 1/6) ≈ 1,46 бит.'};
    }
    case 'ti-task-5': {
      const ok =
        nums.some((n) => approxEq(n, 5.09, 0.12)) ||
        (nums.some((n) => approxEq(n, 5, 0.01)) && !nums.some((n) => approxEq(n, 34)));
      return ok
        ? {isCorrect: true, feedback: 'Верно! I_Хартли = log₂ 34 ≈ 5,09 бит (≈ 5 бит), что больше H_Шеннон ≈ 4,72 бит.'}
        : {isCorrect: false, feedback: 'Вычислите log₂ 34 (чуть больше 5, так как 2⁵ = 32).'};
    }
    case 'ti-task-6': {
      const ok = nums.some((n) => approxEq(n, 900)) || norm.includes('переполн');
      return ok
        ? {isCorrect: true, feedback: 'Верно! a + (b − c) = 900, а (a + b) = 1000 вызывает переполнение 3-разрядной сетки.'}
        : {isCorrect: false, feedback: 'Сначала вычислите 600 + (400 − 100) = 900 и сравните 600 + 400 с максимумом 999.'};
    }
    case 'ti-task-7': {
      const c = norm.replace(/\s+/g, '');
      const ok = c.includes('100011') && c.includes('2af');
      return ok
        ? {isCorrect: true, feedback: 'Верно! 35₁₀ = 100011₂ и 687₁₀ = 2AF₁₆.'}
        : {isCorrect: false, feedback: 'Проверьте оба остаточных деления: 35 на 2 и 687 на 16 (остатки 15 = F, 10 = A).'};
    }
    case 'ti-task-8': {
      const ok = norm.replace(/\s+/g, '').includes('11110001');
      return ok
        ? {isCorrect: true, feedback: 'Верно! 241 = 128 + 64 + 32 + 16 + 1 = 11110001₂.'}
        : {isCorrect: false, feedback: 'Разложите 241 по степеням 2 (128, 64, 32, 16, 8, 4, 2, 1) — не потеряйте три нуля.'};
    }
    case 'ti-task-9': {
      const c = norm.replace(/\s+/g, '');
      const ok = c.includes('315') && c.includes('cd');
      return ok
        ? {isCorrect: true, feedback: 'Верно! 11001101₂ = 315₈ (триады) = CD₁₆ (тетрады).'}
        : {isCorrect: false, feedback: 'Группируйте справа налево: по 3 бита (011 001 101) и по 4 бита (1100 1101).'};
    }
    case 'ti-task-10': {
      const c = norm.replace(/\s+/g, '');
      const ok = c.includes('1565') && c.includes('885') && c.includes('375');
      return ok
        ? {isCorrect: true, feedback: 'Верно! 1101110101₂ = 1565₈ = 885₁₀ = 375₁₆ (и обратно по тетрадам).'}
        : {isCorrect: false, feedback: 'Нужны три значения: 8-ричное (триады), 10-чное (степени 8) и 16-ричное (деление на 16).'};
    }
    case 'ti-task-11': {
      const c = norm.replace(/\s+/g, '');
      const ok = c.includes('0.001');
      return ok
        ? {isCorrect: true, feedback: 'Верно! 0,125₁₀ = 0,001₂ (1/8 = 2⁻³).'}
        : {isCorrect: false, feedback: 'Умножайте дробь на 2 трижды: 0,250 (0) → 0,500 (0) → 1,000 (1) ⇒ 0,001₂.'};
    }
    case 'ti-task-12': {
      const ok = nums.some((n) => approxEq(n, 54.75, 0.01));
      return ok
        ? {isCorrect: true, feedback: 'Верно! 110110,11₂ = 54 + 0,75 = 54,75₁₀ (219/4 = 54,75).'}
        : {isCorrect: false, feedback: 'Целая часть 110110₂ = 54, дробная часть 0,11₂ = 0,5 + 0,25 = 0,75.'};
    }
    case 'ti-task-13': {
      const c = norm.replace(/\s+/g, '');
      const ok =
        c.includes('1.0010') &&
        c.includes('1.0011') &&
        c.includes('11.01010') &&
        c.includes('11.01011');
      return ok
        ? {isCorrect: true, feedback: 'Верно! Все 4 кода ([x]_обр, [x]_доп, [y]_обр^м, [y]_доп^м) найдены без ошибок.'}
        : {isCorrect: false, feedback: 'Проверьте все 4 кода: 1,0010; 1,0011; 11,01010; 11,01011 (в модифицированном коде знак «−» = 11).'};
    }
    case 'ti-task-14': {
      const c = norm.replace(/\s+/g, '');
      const ok = c.includes('c21') && (c.includes('32767') || nums.some((n) => approxEq(n, 32767)));
      return ok
        ? {isCorrect: true, feedback: 'Верно! 3105₁₀ = C21₁₆ (0 000 1100 0010 0001), максимум 2¹⁵ − 1 = 32 767.'}
        : {isCorrect: false, feedback: 'Нужны 16-ричная запись C21 и максимум 2¹⁵ − 1 = 32767 (1 бит уходит на знак!).'};
    }
    case 'ti-task-15': {
      const c = norm.replace(/\s+/g, '');
      const ok = (c.includes('0.101') || c.includes('10100')) && c.includes('11');
      return ok
        ? {isCorrect: true, feedback: 'Верно! N₂ = 0,10100 · 10¹¹ (сдвиг влево на 2 бита, порядок 101₂ − 10₂ = 11₂).'}
        : {isCorrect: false, feedback: 'Сдвиньте мантиссу 0,00101 влево на 2 разряда (0,10100) и уменьшите порядок 101₂ на 2 (11₂).'};
    }
    case 'ti-task-16': {
      const c = norm.replace(/\s+/g, '');
      const ok = c.includes('00.0111') || c.includes('0.0111');
      return ok
        ? {isCorrect: true, feedback: 'Верно! Сумма равна 00,0111 (13 − 6 = 7, переполнения нет).'}
        : {isCorrect: false, feedback: 'В доп. коде перенос 1 отбрасывается, в обр. коде добавляется к мл. разряду — оба дают 00,0111.'};
    }
    case 'ti-task-17': {
      const c = norm.replace(/\s+/g, '');
      const ok = c.includes('1.11110') || c.includes('1.1111') || nums.some((n) => approxEq(n, -30));
      return ok
        ? {isCorrect: true, feedback: 'Верно! Знак 0 ⊕ 1 = 1, модуль 11110₂ (30) ⇒ 1,11110 (−30₁₀).'}
        : {isCorrect: false, feedback: 'Сложите знаки (0 + 1 = 1) и умножьте 0,110 × 0,101 = 0,11110.'};
    }
    case 'ti-task-18': {
      const c = norm.replace(/\s+/g, '');
      const ok = c.includes('0.00110011') || c.includes('0.0011');
      return ok
        ? {isCorrect: true, feedback: 'Верно! 0,00100 : 0,10100 = 0,00110011…₂ (= 0,2₁₀).'}
        : {isCorrect: false, feedback: 'Проверьте первые 4 бита частного: 4/20 = 0,2 = 0,(0011)₂.'};
    }
    case 'ti-task-19': {
      const c = norm.replace(/\s+/g, '');
      const ok =
        (c.includes('0.10010') && c.includes('0.100001110')) ||
        (c.includes('0.1001') && c.includes('1001') && c.includes('101')) ||
        (nums.some((n) => approxEq(n, 18)) && nums.some((n) => approxEq(n, 270)));
      return ok
        ? {isCorrect: true, feedback: 'Верно! 0,10010·10¹⁰¹ (18) и 0,100001110·10¹⁰⁰¹ (270).'}
        : {isCorrect: false, feedback: 'Проверьте сумму (0,10010·10¹⁰¹ = 18) и произведение (0,100001110·10¹⁰⁰¹ = 270).'};
    }
    case 'ti-task-20': {
      const c = norm.replace(/\s+/g, '');
      const hasVars = c.includes('p') && c.includes('q') && c.includes('r');
      const hasImp = c.includes('->') || c.includes('→') || c.includes('=>');
      const hasNeg = c.includes('!') || c.includes('¬') || c.includes('не') || c.includes('~');
      const ok = hasVars && hasImp && hasNeg;
      return ok
        ? {isCorrect: true, feedback: 'Верно! (P ∧ ¬Q) → R (или без скобок по приоритету: P ∧ Q̄ → R).'}
        : {isCorrect: false, feedback: 'В формуле должны быть P, ¬Q, R, конъюнкция и импликация: (P ∧ ¬Q) → R.'};
    }
    case 'ti-task-21': {
      const c = norm.replace(/\s+/g, '');
      const ok =
        arraysMatch(nums, [1, 0, 1]) ||
        c.includes('101') ||
        (c.includes('a=1') && c.includes('b=0') && c.includes('c=1'));
      return ok
        ? {isCorrect: true, feedback: 'Верно! A → B ∨ ¬C ложно в единственной строке f(1, 0, 1) = 0.'}
        : {isCorrect: false, feedback: 'Импликация ложна, когда A = 1 и B ∨ ¬C = 0 (т. е. B = 0 и C = 1).'};
    }
    case 'ti-task-22': {
      const c = norm.replace(/\s+/g, '');
      const hasAll = c.includes('x1') && c.includes('x2') && c.includes('x3');
      const hasOr = c.includes('∨') || c.includes('v') || c.includes('+') || c.includes('|');
      const hasNeg = c.includes('!') || c.includes('¬') || c.includes('~') || c.includes('̄') || c.includes('не');
      const ok = hasAll && hasOr && hasNeg;
      return ok
        ? {isCorrect: true, feedback: 'Верно! Упрощённая форма: F = x̄₁x₂ ∨ x₁x̄₂x₃.'}
        : {isCorrect: false, feedback: 'Склейте f₂ и f₃ (вынеся x̄₁x₂): должно получиться x̄₁x₂ ∨ x₁x̄₂x₃.'};
    }
    case 'ti-task-23': {
      const c = norm.replace(/\s+/g, '');
      const hasAll = c.includes('x1') && c.includes('x2') && c.includes('x3');
      const hasOr = c.includes('∨') || c.includes('v') || c.includes('+') || c.includes('|');
      const ok =
        hasAll &&
        hasOr &&
        (c.includes('x1x3') || c.includes('x1*x3') || c.includes('x1x2') || c.includes('x1*x2'));
      return ok
        ? {isCorrect: true, feedback: 'Верно! Обе равноценные МДНФ: x̄₁x̄₂ ∨ x₂x̄₃ ∨ x₁x₃ и x̄₁x̄₃ ∨ x̄₂x₃ ∨ x₁x₂.'}
        : {isCorrect: false, feedback: 'Упростите до 3 парных конъюнкций (например: !x1!x2 ∨ x2!x3 ∨ x1x3).'};
    }
    case 'ti-task-24': {
      const c = norm.replace(/\s+/g, '');
      const hasPairs =
        (c.includes('xy') || c.includes('x*y') || c.includes('xiy')) &&
        (c.includes('xp') || c.includes('x*p') || c.includes('xip')) &&
        (c.includes('yp') || c.includes('y*p') || c.includes('yip'));
      return hasPairs
        ? {isCorrect: true, feedback: 'Верно! Pᵢ₊₁ = xᵢyᵢ ∨ xᵢPᵢ ∨ yᵢPᵢ (перенос = 1 при хотя бы двух единицах).'}
        : {isCorrect: false, feedback: 'Должны остаться три парные конъюнкции: xy ∨ xP ∨ yP.'};
    }
    case 'ti-task-25': {
      const c = norm.replace(/\s+/g, '');
      const has10 = c.includes('110') || (c.includes('t2') && c.includes('t3'));
      const has21 = c.includes('1011') || (c.includes('t1') && c.includes('t2') && c.includes('t4'));
      return has10 && has21
        ? {isCorrect: true, feedback: 'Верно! k=10: 16−10=6=110₂ (T₂, T₃); k=21: 32−21=11=1011₂ (T₁, T₂, T₄).'}
        : {isCorrect: false, feedback: 'Вычислите d = 2ⁿ − k в двоичной записи: 16−10 = 6 = 110₂ и 32−21 = 11 = 1011₂.'};
    }
    case 'ti-task-26': {
      const ok = nums.some((n) => approxEq(n, 500)) || norm.includes('переполн');
      return ok
        ? {isCorrect: true, feedback: 'Верно! Слева 5·(200 − 100) = 500, а справа произведение 5·200 = 1000 переполняет 3-разрядную сетку.'}
        : {isCorrect: false, feedback: 'Вычислите 5·(200 − 100) = 500 и проверьте, помещается ли 5·200 = 1000 в диапазон 000..999.'};
    }
    case 'ti-task-27': {
      const ok = nums.some((n) => approxEq(n, 1946));
      return ok
        ? {isCorrect: true, feedback: 'Верно! MCMXLVI = 1000 + 900 + 40 + 5 + 1 = 1946.'}
        : {isCorrect: false, feedback: 'Учтите вычитательные пары: CM = 900 и XL = 40 (итого 1000 + 900 + 40 + 6).'};
    }
    case 'ti-task-28': {
      const ok = nums.some((n) => approxEq(n, 101)) && nums.some((n) => approxEq(n, 964));
      return ok
        ? {isCorrect: true, feedback: 'Верно! 145₈ = 101₁₀ и 3C4₁₆ = 964₁₀.'}
        : {isCorrect: false, feedback: 'Проверьте обе суммы: 64 + 32 + 5 = 101 и 3·256 + 12·16 + 4 = 964.'};
    }
    case 'ti-task-29': {
      const c = norm.replace(/\s+/g, '');
      const ok = c.includes('1100101') && c.includes('145') && c.includes('65');
      return ok
        ? {isCorrect: true, feedback: 'Верно! 101₁₀ = 1100101₂ = 145₈ = 65₁₆.'}
        : {isCorrect: false, feedback: 'Нужны три записи числа 101₁₀: двоичная (1100101), восьмеричная (145) и шестнадцатеричная (65).'};
    }
    case 'ti-task-30': {
      const c = norm.replace(/\s+/g, '');
      const ok = c.includes('101110111') && c.includes('101000011001');
      return ok
        ? {isCorrect: true, feedback: 'Верно! 567₈ = 101110111₂ и A19₁₆ = 101000011001₂.'}
        : {isCorrect: false, feedback: 'Проверьте замену 1 = 0001 (тетрада) и 5=101, 6=110, 7=111 (триады).'};
    }
    case 'ti-task-31': {
      const c = norm.replace(/\s+/g, '');
      const ok = c.includes('2740') && c.includes('5264') && c.includes('101010110100');
      return ok
        ? {isCorrect: true, feedback: 'Верно! AB4₁₆ = 2740₁₀ = 5264₈ = 101010110100₂ = AB4₁₆.'}
        : {isCorrect: false, feedback: 'Нужны все три шага: 2740 (10-я), 5264 (8-я) и 101010110100 (2-я).'};
    }

    // ---- ТИ · ДЗ №1 (ti-hw1-1..8) ----
    case 'ti-hw1-1': {
      const c = norm.replace(/\s+/g, '');
      const hasHex = c.includes('6c');
      const hasFrac = c.includes('37.625') || nums.some((n) => approxEq(n, 37.625, 1e-3));
      const hasOctOrBin = c.includes('154') || c.includes('1101100');
      const ok = hasHex && hasFrac;
      return ok
        ? {
            isCorrect: true,
            feedback: hasOctOrBin
              ? 'Верно! A₁₀ = 108 = 154₈ = 1101100₂ = 6C₁₆, и C₂ = 100101,101₂ = 37,625₁₀.'
              : 'Верно! 6C₁₆ и 37,625₁₀ (полная цепочка для A: 154₈ = 1101100₂ = 6C₁₆).',
          }
        : {
            isCorrect: false,
            feedback: 'Укажите 16-ричное представление 108 (6C) и десятичное значение C₂ = 100101,101 (37,625).',
          };
    }
    case 'ti-hw1-2': {
      const c = norm.replace(/\s+/g, '');
      const ok = c.includes('00100010') || nums.some((n) => approxEq(n, 34, 1e-3));
      return ok
        ? {isCorrect: true, feedback: 'Верно! 125 − 91 = 34₁₀ = 00100010₂ (в обоих кодах; в обратном — циклический перенос +1).'}
        : {isCorrect: false, feedback: 'Ожидается 00100010₂ или 34₁₀. Проверьте [−91]_обр = 10100100 и [−91]_доп = 10100101.'};
    }
    case 'ti-hw1-3': {
      const c = norm.replace(/\s+/g, '');
      const hasOverflow = /переполн|overflow|01\s*0000100/.test(norm);
      const hasCode = c.includes('010000100');
      const ok = hasOverflow || hasCode;
      return ok
        ? {isCorrect: true, feedback: 'Верно! В 9-битном М-коде сумма равна 01 0000100₂ — комбинация 01 сигнализирует о переполнении (+132 > +127).'}
        : {isCorrect: false, feedback: 'Ожидается 010000100₂ и/или вывод «переполнение» (31 + 101 = 132 > 127).'};
    }
    case 'ti-hw1-4': {
      const c = norm.replace(/\s+/g, '');
      const ok =
        c.includes('-0.0111') ||
        c.includes('1.0111') ||
        c.includes('-7/16') ||
        nums.some((n) => approxEq(n, -0.4375, 1e-3));
      return ok
        ? {isCorrect: true, feedback: 'Верно! 0,0011₂ − 0,1010₂ = −0,0111₂ = −7/16 = −0,4375₁₀.'}
        : {isCorrect: false, feedback: 'Ожидается −0,0111₂, −7/16 или −0,4375 (3/16 − 10/16 = −7/16).'};
    }
    case 'ti-hw1-5': {
      const c = norm.replace(/\s+/g, '');
      const ok =
        c.includes('0.0100011') ||
        c.includes('70/256') ||
        c.includes('35/128') ||
        nums.some((n) => approxEq(n, 70 / 256, 1e-3));
      return ok
        ? {isCorrect: true, feedback: 'Верно! 0,1110₂ × 0,0101₂ = 0,01000110₂ = 70/256 = 0,2734375₁₀.'}
        : {isCorrect: false, feedback: 'Ожидается 0,01000110₂ (или 70/256 ≈ 0,2734375).'};
    }
    case 'ti-hw1-6': {
      const c = norm.replace(/\s+/g, '');
      const ok =
        c === '1' ||
        c === '1.0' ||
        c === '1.0000' ||
        nums.some((n) => approxEq(n, 1, 1e-3));
      return ok
        ? {isCorrect: true, feedback: 'Верно! 0,0010₂ = 0,00100₂ = 1/8, поэтому частное равно ровно 1.'}
        : {isCorrect: false, feedback: 'Незначащий нуль в конце дроби не меняет её значения: 0,0010₂ : 0,00100₂ = 1.'};
    }
    case 'ti-hw1-7': {
      const c = norm.replace(/\s+/g, '');
      const ok =
        c.includes('0.10011') ||
        c.includes('100110') ||
        nums.some((n) => approxEq(n, 38, 1e-3));
      return ok
        ? {isCorrect: true, feedback: 'Верно! G − H = 0,100110₂ · 2⁶ = 100110₂ = 38₁₀ (51 − 13 = 38).'}
        : {isCorrect: false, feedback: 'Выровняйте порядок H к 6 (0,00110100·2⁶) и вычтите из 0,11001100·2⁶: получится 0,100110₂·2⁶ = 38.'};
    }
    case 'ti-hw1-8': {
      const c = norm.replace(/\s+/g, '');
      const ok =
        c.includes('0.11011') ||
        c.includes('0.(110)') ||
        c.includes('6/7') ||
        nums.some((n) => approxEq(n, 6 / 7, 5e-3));
      return ok
        ? {isCorrect: true, feedback: 'Верно! 0,0110₂ : 0,01110₂ = 0,(110)₂ = 6/7 ≈ 0,8571.'}
        : {isCorrect: false, feedback: 'Ожидается 0,110110₂, 0,(110)₂, 6/7 или ≈ 0,857.'};
    }

    // ---- ТИ · ДЗ №2 (ti-hw2-1..5) ----
    case 'ti-hw2-1': {
      const c = norm.replace(/\s+/g, '');
      const ok =
        c.includes('1.0.0') ||
        c.includes('100') ||
        c.includes('11110111');
      return ok
        ? {isCorrect: true, feedback: 'Верно! F = ¬a ∨ (b ∨ c) ложна только на наборе (1, 0, 0) — 7 единиц и 1 нуль.'}
        : {isCorrect: false, feedback: 'Укажите ложный набор (1,0,0) или вектор 11110111.'};
    }
    case 'ti-hw2-2': {
      const c = norm.replace(/\s+/g, '');
      const okLeft =
        c.includes('0100010001001111') ||
        (/7\s*ед/.test(norm) && /9\s*нул/.test(norm)) ||
        /7\s*ед/.test(norm);
      const okRight =
        c.includes('1111111101001111') ||
        (/13\s*ед/.test(norm) && /3\s*нул/.test(norm)) ||
        /13\s*ед/.test(norm);
      if (okLeft) {
        return {
          isCorrect: true,
          feedback: 'Верно (левоассоциативно (a → b̄) → (c̄ ∧ d)): 0100010001001111 — 7 единиц и 9 нулей.',
        };
      }
      if (okRight) {
        return {
          isCorrect: true,
          feedback: 'Верно (правоассоциативно a → (b̄ → (c̄ ∧ d))): 1111111101001111 — 13 единиц и 3 нуля.',
        };
      }
      return {
        isCorrect: false,
        feedback: 'Введите 0100010001001111 / «7 единиц, 9 нулей» (или 1111111101001111 / «13 единиц, 3 нуля» для правой ассоциативности).',
      };
    }
    case 'ti-hw2-3':
    case 'ti-hw2-4':
    case 'ti-hw2-5': {
      // Canonicalize boolean DNF terms for forgiving formula comparison
      const canonBool = (s: string) =>
        s
          .toLowerCase()
          .replace(/^[fp]\s*\([^)]*\)\s*=/i, '')
          .replace(/^[fp]\s*=/i, '')
          .replace(/([abc])\u0304/g, '!$1')
          .replace(/¬/g, '!')
          .replace(/ā/g, '!a')
          .replace(/not\s+/g, '!')
          .replace(/∨|\|\||\bor\b/g, '+')
          .replace(/∧|&&|\band\b|·|\*/g, '')
          .replace(/[() \t]+/g, '');
      const cleaned = canonBool(rawInput);
      const terms = cleaned
        .split('+')
        .filter(Boolean)
        .map((t) => {
          const lits = t.match(/!?[abc]/g) ?? [];
          return lits.sort().join('');
        })
        .sort()
        .join('+');
      const expectedMap: Record<string, {canon: string; label: string}> = {
        'ti-hw2-3': {canon: '!ac+ab', label: 'P = ¬a·c ∨ a·b'},
        'ti-hw2-4': {canon: '!ac+!ba', label: 'P = ¬a·c ∨ a·¬b'},
        'ti-hw2-5': {canon: '!bc+!ca', label: 'P = ¬b·c ∨ a·¬c'},
      };
      const exp = expectedMap[taskId];
      // Also allow exact substring match for sorted literal pairs
      const ok = terms === exp.canon;
      return ok
        ? {isCorrect: true, feedback: `Верно! Минимальная ДНФ: ${exp.label}.`}
        : {isCorrect: false, feedback: `Проверьте склеивание СДНФ. Ожидается форма вида ${exp.label} (например: !ac + ab).`};
    }

    // ---- Матан · РК 2 · Практика (27 задач) ----
    case 'matan-rk2-3-1': {
      const ok = nums.some((n) => approxEq(n, 1 / 12, 1e-3));
      return ok
        ? {isCorrect: true, feedback: 'Верно! cos x + ch x − 2 = (x⁴/24 + x⁴/24) + o(x⁴) = x⁴/12 + o(x⁴), предел равен 1/12.'}
        : {
            isCorrect: false,
            feedback: diagnoseSingleNumericMistake(
              nums,
              1 / 12,
              'Разложите cos x = 1 − x²/2 + x⁴/24 и ch x = 1 + x²/2 + x⁴/24; сумма коэффициентов при x⁴ равна 1/24 + 1/24.',
            ),
          };
    }
    case 'matan-rk2-3-2': {
      const ok = nums.some((n) => approxEq(n, 0.5, 1e-3));
      return ok
        ? {isCorrect: true, feedback: 'Верно! Предел равен 1/2.'}
        : {
            isCorrect: false,
            feedback: diagnoseSingleNumericMistake(
              nums,
              0.5,
              'Примените правило Лопиталя и эквивалентности: 1 − cos x ~ x²/2, sin 2x ~ 2x.',
            ),
          };
    }
    case 'matan-rk2-3-3':
    case 'matan-rk2-ticket-3': {
      const ok = nums.length > 0 && approxEq(nums[0], 1, 1e-3);
      if (!ok && norm.includes('e') && !norm.includes('e^0')) {
        return {
          isCorrect: false,
          feedback:
            taskId === 'matan-rk2-ticket-3'
              ? 'Ловушка! Здесь x → +∞, а не 0, поэтому это [∞⁰], а не второй замечательный предел. Ответ равен e⁰ = 1.'
              : 'Проверьте предел показателя: sin x · ln x → 0, значит e⁰ = 1.',
        };
      }
      return ok
        ? {
            isCorrect: true,
            feedback:
              taskId === 'matan-rk2-ticket-3'
                ? 'Верно! Показатель ln(1+x)/x → 0, значит предел равен e⁰ = 1.'
                : 'Верно! Показатель sin x · ln x → 0, поэтому x^(sin x) → e⁰ = 1.',
          }
        : {
            isCorrect: false,
            feedback:
              taskId === 'matan-rk2-ticket-3'
                ? 'Не совпало. Прологарифмируйте (1+x)^(1/x) → exp(ln(1+x)/x) и примените Лопиталя при x → +∞.'
                : 'Не совпало. Представьте x^(sin x) = exp(sin x · ln x) и вычислите предел ln x / (1/x).',
          };
    }
    case 'matan-rk2-3-4': {
      const c = norm.replace(/\s+/g, '');
      const hasE = c.includes('e');
      const okNum =
        nums.some((n) => approxEq(n, 1 / 24, 1e-3)) ||
        nums.some((n) => approxEq(n, Math.exp(1 / 24), 2e-3));
      if (!hasE && nums.some((n) => approxEq(n, 1 / 24, 1e-3))) {
        return {
          isCorrect: false,
          feedback:
            'Вы верно нашли предел показателя степени k = 1/24, но в неопределённости [1^∞] ответ равен e^(1/24)!',
        };
      }
      return (hasE && okNum) || nums.some((n) => approxEq(n, Math.exp(1 / 24), 1e-3))
        ? {isCorrect: true, feedback: 'Верно! α(x) = x⁴/24 + o(x⁴), поэтому предел равен e^(1/24).'}
        : {
            isCorrect: false,
            feedback:
              'Разложите cos x + sin(x²/2) − 1 до x⁴: квадратные члены −x²/2 и +x²/2 сокращаются, остаётся x⁴/24.',
          };
    }
    case 'matan-rk2-3-5': {
      const ok = nums.length > 0 && approxEq(nums[0], 2, 1e-3);
      return ok
        ? {isCorrect: true, feedback: 'Верно! Выносим 2ˣ: 2·(1 + x/2ˣ)^(1/x) → 2.'}
        : {isCorrect: false, feedback: 'Вынесите старшее слагаемое 2ˣ за скобки из-под степени 1/x.'};
    }
    case 'matan-rk2-3-6': {
      const c = norm.replace(/\s+/g, '');
      const ok =
        c.includes('+∞') ||
        c.includes('+inf') ||
        c === '∞' ||
        c === 'inf' ||
        norm.includes('плюс бескон') ||
        (norm.includes('бескон') && !norm.includes('-бескон') && !c.startsWith('-'));
      return ok
        ? {isCorrect: true, feedback: 'Верно! После замены t = 1/x → +∞ получаем lim e^t / t = +∞.'}
        : {isCorrect: false, feedback: 'Сделайте замену t = 1/x → +∞: экспонента растёт быстрее t, ответ +∞.'};
    }
    case 'matan-rk2-3-7': {
      const ok = nums.some((n) => approxEq(n, 1 / 3, 1e-3));
      return ok
        ? {isCorrect: true, feedback: 'Верно! x² − sin² x = x⁴/3 + o(x⁴), предел равен 1/3.'}
        : {
            isCorrect: false,
            feedback: diagnoseSingleNumericMistake(
              nums,
              1 / 3,
              'Приведите к общему знаменателю и разложите sin² x = x² − x⁴/3 + o(x⁴).',
            ),
          };
    }
    case 'matan-rk2-3-8': {
      const ok =
        norm.includes('не существ') ||
        norm.includes('несуществ') ||
        norm.includes('нет') ||
        norm.includes('разн') ||
        (norm.includes('+') && norm.includes('-') && (norm.includes('∞') || norm.includes('inf')));
      return ok
        ? {
            isCorrect: true,
            feedback: 'Верно! Дробь ~ x³/x⁴ = 1/x, поэтому справа +∞, слева −∞ — двусторонний предел НЕ существует.',
          }
        : {
            isCorrect: false,
            feedback:
              'Осторожно! В числителе x³ + o(x³), а в знаменателе x⁴ + o(x⁴). Проверьте односторонние пределы ±1/x при x → 0±0!',
          };
    }
    case 'matan-rk2-3-9': {
      const ok = nums.length > 0 && approxEq(nums[0], 9, 1e-3);
      return ok
        ? {isCorrect: true, feedback: 'Верно! Выносим 3ˣ: 3^(2x/(x+3))·(1 + x/3ˣ)^(2/(x+3)) → 3² = 9.'}
        : {isCorrect: false, feedback: 'Вынесите 3ˣ из-под степени 2/(x+3) и вычислите 3^lim(2x/(x+3)).'};
    }

    default: {
      const rk2Task = MATAN_RK2_TASKS.find((t) => t.id === taskId);
      if (rk2Task && rk2Task.expectedOutput) {
        const cIn = norm.replace(/\s+/g, '').replace(/[·*]/g, '');
        const kwOk =
          rk2Task.gradingKeywords &&
          rk2Task.gradingKeywords.filter((kw) => cIn.includes(normalizeMathString(kw).replace(/\s+/g, ''))).length >=
            Math.min(2, rk2Task.gradingKeywords.length);
        const expectedNums = extractNumbers(rk2Task.expectedOutput);
        const numOk =
          rk2Task.kind === 'matan-rk2-1' || rk2Task.kind === 'matan-rk2-ticket'
            ? expectedNums.length > 0 &&
              expectedNums.filter((en) => nums.some((un) => approxEq(un, en, 0.05))).length >=
                Math.min(2, expectedNums.length)
            : false;
        const cExp = normalizeMathString(rk2Task.expectedOutput).replace(/\s+/g, '').replace(/[·*]/g, '');
        const maclaurinChecks: Record<string, string[]> = {
          'matan-rk2-2-1': ['2-x/2', 'x^2/16', 'x^3/64'],
          'matan-rk2-2-2': ['x/4', 'x^3/16', 'x^5/64'],
          'matan-rk2-2-3': ['ln2', '5', '15'],
          'matan-rk2-2-4': ['1-2x', '3x^2', '4x^3'],
          'matan-rk2-2-5': ['1/2', 'x^2/4', 'x^4/48'],
          'matan-rk2-2-6': ['ch1', 'sh1'],
          'matan-rk2-2-7': ['ln2', 'x^2', 'x^4'],
          'matan-rk2-2-8': ['9/2', '27/8'],
          'matan-rk2-2-9': ['2x^2', '4/3', '4/15'],
          'matan-rk2-2-10': ['1-x^2', 'x^4/3', '2/45'],
          'matan-rk2-2-11': ['x^2-x^4/3', '2/45'],
          'matan-rk2-2-12': ['x^2+x^4/3', '2/45'],
          'matan-rk2-ticket-2': ['x^2/2', 'x^3/4', 'x^4/8', 'x^5/16', 'x^6/32'],
        };
        const tokens = maclaurinChecks[taskId];
        const macOk = tokens
          ? tokens.filter((tok) => cIn.includes(tok)).length >= Math.min(2, tokens.length)
          : cIn.length >= 3 && cExp.includes(cIn);

        if (kwOk || numOk || macOk) {
          return {
            isCorrect: true,
            feedback: `Верно! Эталонный ответ: ${rk2Task.expectedOutput}`,
          };
        }
        return {
          isCorrect: false,
          feedback: `Ответ пока не совпал с эталоном. Подсказка: ${rk2Task.algorithmSummary}`,
        };
      }

      const ticketTask = MATAN_EXAM_TICKET_TASKS.find((t) => t.id === taskId);
      if (ticketTask && ticketTask.expectedOutput) {
        const expectedNorm = normalizeMathString(ticketTask.expectedOutput);
        const expectedNums = extractNumbers(ticketTask.expectedOutput);
        const compactInput = norm.replace(/\s+/g, '');
        const compactExpected = expectedNorm.replace(/\s+/g, '');

        const symbolicHit =
          (compactExpected.includes('одногопорядка') && norm.includes('одного')) ||
          (compactExpected.includes('бесконечности') &&
            (norm.includes('не существ') || norm.includes('нет') || norm.includes('расход'))) ||
          (compactExpected.includes('касательныхнет') &&
            (norm.includes('нет') || norm.includes('не существ'))) ||
          (compactExpected.includes('асимптотнет') &&
            (norm.includes('нет') || expectedNums.every((en) => nums.some((un) => approxEq(un, en, 0.05))))) ||
          (compactInput.length >= 2 && compactExpected.includes(compactInput));

        const numericHit =
          expectedNums.length > 0 &&
          nums.length > 0 &&
          (expectedNums.every((en) => nums.some((un) => approxEq(un, en, 0.05))) ||
            (nums.length >= 1 &&
              expectedNums.filter((en) => nums.some((un) => approxEq(un, en, 0.05))).length >=
                Math.min(2, expectedNums.length)));

        // Check if expected answer is an exponential e^k (1^infty limit), and student entered k without 'e'
        const expectsExpBase = /^e\^/.test(compactExpected);
        if (
          expectsExpBase &&
          !norm.includes('e') &&
          expectedNums.length === 1 &&
          nums.some((un) => approxEq(un, expectedNums[0], 0.03))
        ) {
          return {
            isCorrect: false,
            feedback: `Вы верно нашли предел показателя степени k = ${expectedNums[0]}, но в неопределённости 1^∞ ответ равен экспоненте e^k (${ticketTask.expectedOutput})!`,
          };
        }

        if (symbolicHit || (numericHit && (!expectsExpBase || norm.includes('e')))) {
          return {
            isCorrect: true,
            feedback: `Верно! Эталонный ответ билета ФН-12: ${ticketTask.expectedOutput}`,
          };
        }

        if (expectedNums.length === 1) {
          return {
            isCorrect: false,
            feedback: diagnoseSingleNumericMistake(
              nums,
              expectedNums[0],
              `Подсказка по методу: ${ticketTask.algorithmSummary}`,
            ),
          };
        }
        return {
          isCorrect: false,
          feedback: `Ответ пока не совпал с эталоном. Подсказка по методу: ${ticketTask.algorithmSummary}`,
        };
      }

      return {
        isCorrect: false,
        feedback: 'Для этой задачи автопроверка пока не подключена — сверьтесь с пошаговым решением.',
      };
    }
  }
}
