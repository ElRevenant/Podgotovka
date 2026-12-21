import {TaskCard} from '../types/study';

export const TASKS_AND_EXAMPLES: TaskCard[] = [
  {
    id: 'exam-task-1',
    difficulty: 5,
    estimatedMinutes: 25,
    difficultyReason: 'Подпрограмма, сортировка строк и ГОСТ-схема',
    kind: 'exam',
    badgeNumber: 'Задача 1',
    title: 'Сортировка строк матрицы по возрастанию сумм их элементов',
    chapter: 'Экзаменационные задачи',
    problemStatement:
      'Разработать алгоритм подпрограммы, упорядочивающей строки матрицы по возрастанию сумм их элементов. Написать текст подпрограммы и тестирующей её основной программы. Ввод данных и вывод результатов выполнить в основной программе. Использовать массивы, описанные по правилам языка С. Изобразить схемы алгоритмов основной программы и подпрограммы.',
    algorithmSummary:
      'Вычисляем сумму каждой строки матрицы в вспомогательном массиве сумм (или функцией RowSum), затем сортируем индексы/строки простым выбором или обменом (пузырьком): при перестановке двух строк переставляются все столбцы 0..m−1 и соответствующие элементы массива сумм.',
    explanationSteps: [
      {
        title: '1. Организация массивов по правилам языка Си',
        detail:
          'В основной программе объявляем двумерный массив int A[MAX_N][MAX_M] (например, MAX_N = 10, MAX_M = 10) и вводим фактические размеры n и m, а также элементы матрицы с клавиатуры через scanf. Вся работа с вводом/выводом сосредоточена строго в main().',
      },
      {
        title: '2. Подсчёт сумм строк (идея из Ex03_05 и Ex04_03a)',
        detail:
          'В подпрограмме sortRowsBySum(int a[][MAX_M], int n, int m) заводим одномерный массив сумм int sums[MAX_N]. Для каждой строки i от 0 до n−1 суммируем a[i][j] по j = 0..m−1. На слайде Ex03_05 показан аналогичный цикл подсчёта сумм строк, а в Ex04_03a — передача строки матрицы как одномерного массива.',
      },
      {
        title: '3. Сортировка строк с синхронной перестановкой',
        detail:
          'Сортируем строки методом пузырька (или простого выбора) по значениям sums[i]: если sums[j] > sums[j + 1], меняем местами sums[j] и sums[j + 1], а затем в цикле по k = 0..m−1 меняем местами элементы a[j][k] и a[j + 1][k].',
      },
      {
        title: '4. Схемы алгоритмов по ГОСТ 19.701-90',
        detail:
          'В схеме основной программы вызов sortRowsBySum(A, n, m) изображается блоком «Предопределённый процесс» (прямоугольник с двойными боковыми гранями). Сама подпрограмма оформляется отдельной схемой с двумя вложенными циклами (подсчёт сумм и обменная сортировка строк).',
      },
    ],
    code: `#include <stdio.h>

#define MAX_N 10
#define MAX_M 10

void sortRowsBySum(int a[][MAX_M], int n, int m) {
    int sums[MAX_N];
    for (int i = 0; i < n; i++) {
        sums[i] = 0;
        for (int j = 0; j < m; j++) {
            sums[i] += a[i][j];
        }
    }

    for (int pass = 0; pass < n - 1; pass++) {
        for (int i = 0; i < n - 1 - pass; i++) {
            if (sums[i] > sums[i + 1]) {
                int tmpSum = sums[i];
                sums[i] = sums[i + 1];
                sums[i + 1] = tmpSum;

                for (int k = 0; k < m; k++) {
                    int tmp = a[i][k];
                    a[i][k] = a[i + 1][k];
                    a[i + 1][k] = tmp;
                }
            }
        }
    }
}

int main(void) {
    int a[MAX_N][MAX_M];
    int n, m;

    printf("Введите число строк и столбцов (<= 10): ");
    scanf("%d %d", &n, &m);

    printf("Введите элементы матрицы %dx%d:\\n", n, m);
    for (int i = 0; i < n; i++)
        for (int j = 0; j < m; j++)
            scanf("%d", &a[i][j]);

    sortRowsBySum(a, n, m);

    printf("Матрица после сортировки строк по возрастанию сумм:\\n");
    for (int i = 0; i < n; i++) {
        int s = 0;
        for (int j = 0; j < m; j++) {
            printf("%5d", a[i][j]);
            s += a[i][j];
        }
        printf("  | сумма = %d\\n", s);
    }
    return 0;
}`,
    expectedOutput: `Введите число строк и столбцов (<= 10): 3 3
Введите элементы матрицы 3x3:
10 5 2
1 2 1
4 3 3
Матрица после сортировки строк по возрастанию сумм:
    1    2    1  | сумма = 4
    4    3    3  | сумма = 10
   10    5    2  | сумма = 17`,
    gostFlowchartId: 'exam-task-1',
    slides: [
      {lectureId: 'exam', page: 2, label: 'Формулировка задачи 1 в билете', isAnswerSlide: true},
      {lectureId: 'lec3', page: 18, label: 'Слайд-ответ Ex03_05: сумма строк матрицы', isAnswerSlide: true},
      {lectureId: 'lec4', page: 18, label: 'Передача матрицы и строки в подпрограмму (Ex04_03a)'},
      {lectureId: 'lec4', page: 30, label: 'Терминал-ответ работы с матрицей (Ex04_07)', isAnswerSlide: true},
    ],
  },
  {
    id: 'exam-task-2',
    difficulty: 5,
    estimatedMinutes: 25,
    difficultyReason: 'Разбор слов, крайние случаи и ГОСТ-схема',
    kind: 'exam',
    badgeNumber: 'Задача 2',
    title: 'Поиск в строке слов, начинающихся и заканчивающихся одной буквой',
    chapter: 'Экзаменационные задачи',
    problemStatement:
      'Разработать алгоритм подпрограммы, которая в строке, состоящей из слов, разделённых одним пробелом, определяет слова, начинающиеся и заканчивающиеся одной буквой. Написать текст подпрограммы и тестирующей её основной программы, которая вводит и обрабатывает несколько строк. Ввод данных и вывод результатов выполнить в основной программе. Использовать строки, описанные по правилам языка С. Изобразить схемы алгоритмов основной программы и подпрограммы.',
    algorithmSummary:
      'В main() вводим K строк (fgets с удалением \\n); подпрограмма просматривает строку посимвольно (или через strtok на копии), выделяет границы [start..end] каждого слова и проверяет s[start] == s[end], записывая найденные слова в выходную строку или массив индексов для печати в main().',
    explanationSteps: [
      {
        title: '1. Строгий запрет на ввод/вывод внутри подпрограммы',
        detail:
          'По условию весь ввод и вывод выполняется в main(). Значит, подпрограмма не должна вызывать printf внутри себя: она принимает исходную C-строку const char *src, формирует результирующую C-строку char *out (либо массив указателей/индексов слов) и возвращает количество найденных слов.',
      },
      {
        title: '2. Выделение слов без порчи исходной строки',
        detail:
          'Слова разделены ровно одним пробелом. Идём индексом i от 0 до \'\\0\': пропускаем пробел, фиксируем начало слова start = i, идём пока s[i] != \' \' && s[i] != \'\\0\', тогда последний символ слова end = i − 1. Такой алгоритм (в духе Ex03_09) не портит исходную строку и не зависит от strtok.',
      },
      {
        title: '3. Критерий совпадения первой и последней буквы',
        detail:
          'Если start <= end и src[start] == src[end] (при необходимости регистронезависимо через tolower((unsigned char)src[start]) == tolower((unsigned char)src[end])), копируем символы от start до end в буфер результата out через пробел и увеличиваем счётчик count.',
      },
      {
        title: '4. Обработка нескольких строк в main()',
        detail:
          'В основной программе считываем количество строк k (и очищаем буфер ввода до \\n), затем в цикле k раз читаем строку fgets(line, sizeof(line), stdin), убираем хвостовой \'\\n\', вызываем findSameEnds(line, result) и выводим ответ.',
      },
    ],
    code: `#include <stdio.h>
#include <string.h>
#include <ctype.h>

int findSameEnds(const char *src, char *out) {
    int i = 0, outPos = 0, count = 0;

    while (src[i] != '\\0') {
        while (src[i] == ' ') i++;
        if (src[i] == '\\0') break;

        int start = i;
        while (src[i] != ' ' && src[i] != '\\0') i++;
        int end = i - 1;

        if (tolower((unsigned char)src[start]) == tolower((unsigned char)src[end])) {
            if (outPos > 0) out[outPos++] = ' ';
            for (int k = start; k <= end; k++) {
                out[outPos++] = src[k];
            }
            count++;
        }
    }
    out[outPos] = '\\0';
    return count;
}

int main(void) {
    int k;
    char line[256], res[256];

    printf("Количество строк: ");
    scanf("%d", &k);
    getchar(); // убрать '\\n' после числа

    for (int s = 0; s < k; s++) {
        printf("Строка %d: ", s + 1);
        fgets(line, sizeof(line), stdin);
        line[strcspn(line, "\\r\\n")] = '\\0';

        int found = findSameEnds(line, res);
        if (found > 0)
            printf("Найдено (%d): %s\\n", found, res);
        else
            printf("Подходящих слов нет\\n");
    }
    return 0;
}`,
    expectedOutput: `Количество строк: 2
Строка 1: Anna test level okno rotor
Найдено (4): Anna level okno rotor
Строка 2: dom kot mir
Подходящих слов нет`,
    gostFlowchartId: 'exam-task-2',
    slides: [
      {lectureId: 'exam', page: 2, label: 'Формулировка задачи 2 в билете', isAnswerSlide: true},
      {lectureId: 'lec3', page: 54, label: 'Слайд-ответ Ex03_09: посимвольный разбор строки', isAnswerSlide: true},
      {lectureId: 'lec3', page: 58, label: 'Обработка строк в цикле (Ex03_10)', isAnswerSlide: true},
      {lectureId: 'lec4', page: 19, label: 'Передача строки в подпрограмму (Ex04_04)'},
    ],
  },
  {
    id: 'ex-01-01',
    difficulty: 1,
    estimatedMinutes: 5,
    difficultyReason: 'Короткий цикл алгоритма Евклида',
    kind: 'lecture',
    badgeNumber: 'Ex01_01',
    title: 'Наибольший общий делитель двух чисел (алгоритм Евклида)',
    chapter: 'Глава 1 · Простейшие конструкции и ввод-вывод',
    problemStatement:
      'Найти НОД двух целых положительных чисел методом последовательного вычитания (Евклида).',
    algorithmSummary:
      'Пока два числа не равны между собой, из большего вычитаем меньшее; после завершения цикла любое из них является НОД.',
    explanationSteps: [
      {
        title: '1. Схема алгоритма и условие цикла',
        detail:
          'Итерационный цикл с предусловием while (a != b) постепенно уменьшает разность чисел, сохраняя их общий делитель.',
      },
      {
        title: '2. Разветвление внутри цикла',
        detail:
          'На каждом шаге если a > b, заменяем a = a − b, иначе b = b − a. Как только a == b, выходим и печатаем результат.',
      },
    ],
    code: `#include <stdio.h>
int main() {
    int a, b;
    scanf("%d %d", &a, &b);
    while (a != b) {
        if (a > b) a -= b;
        else b -= a;
    }
    printf("НОД = %d\\n", a);
    return 0;
}`,
    expectedOutput: `a = 48, b = 18 -> НОД = 6`,
    slides: [
      {lectureId: 'lec1', page: 25, label: 'Слайд-ответ с кодом и окном терминала (Ex01_01)', isAnswerSlide: true},
      {lectureId: 'lec1', page: 24, label: 'Схема алгоритма НОД по ГОСТ'},
    ],
  },
  {
    id: 'ex-01-02',
    difficulty: 1,
    estimatedMinutes: 4,
    difficultyReason: 'Базовое форматирование через iomanip',
    kind: 'lecture',
    badgeNumber: 'Ex01_02',
    title: 'Потоковый ввод-вывод C++ с манипуляторами iomanip',
    chapter: 'Глава 1 · Простейшие конструкции и ввод-вывод',
    problemStatement:
      'Вывести таблицу значений в разных системах счисления и форматах точности с использованием setw, setprecision и fixed.',
    algorithmSummary:
      'Манипулятор setw действует строго на одно поле вывода, тогда как fixed, setprecision и hex меняют состояние потока до отмены.',
    explanationSteps: [
      {
        title: '1. Различие одноразовых и постоянных манипуляторов',
        detail:
          'На сл. 68–69 показано, почему setw(10) нужно повторять перед каждым столбцом, а setprecision(3) сохраняется для всех последующих чисел.',
      },
      {
        title: '2. Проверка вывода в терминале',
        detail:
          'На слайде 69 приведён реальный снимок консоли с выровненными колонками и переключением систем счисления.',
      },
    ],
    code: `#include <iostream>
#include <iomanip>
using namespace std;
int main() {
    int n = 42;
    double x = 3.14159;
    cout << setw(6) << n << hex << setw(6) << n << dec << endl;
    cout << fixed << setprecision(2) << setw(8) << x << endl;
    return 0;
}`,
    expectedOutput: `    42    2a
    3.14`,
    slides: [
      {lectureId: 'lec1', page: 69, label: 'Слайд-ответ терминала (Ex01_02)', isAnswerSlide: true},
      {lectureId: 'lec1', page: 68, label: 'Исходный код Ex01_02'},
    ],
  },
  {
    id: 'ex-02-04',
    difficulty: 3,
    estimatedMinutes: 11,
    difficultyReason: 'Рекуррентный член ряда с точностью ε',
    kind: 'lecture',
    badgeNumber: 'Ex02_04',
    title: 'Сумма бесконечного ряда с заданной точностью ε (рекуррентная формула)',
    chapter: 'Глава 2 · Управляющие конструкции',
    problemStatement:
      'Вычислить сумму сходящегося ряда с точностью eps без повторного вычисления факториалов и степеней на каждом шаге.',
    algorithmSummary:
      'Выводят рекуррентное соотношение a_{n} = a_{n−1} · q(x, n) и суммируют члены в цикле while (fabs(a) > eps), сравнивая итог с точной функцией.',
    explanationSteps: [
      {
        title: '1. Рекуррентный переход вместо факториала',
        detail:
          'Вычисление n! в лоб вызывает быстрое переполнение и лишние операции. Рекуррентное домножение очередного члена избавляет от факториала.',
      },
      {
        title: '2. Контроль точности на слайде ответа',
        detail:
          'На слайде 21 приведено сравнение вычисленной суммы ряда и эталонного значения из <cmath> в терминале.',
      },
    ],
    code: `double sum = 0.0, term = 1.0;
int n = 1;
while (fabs(term) > eps) {
    sum += term;
    term = term * (-x * x) / ((2 * n - 1) * (2 * n));
    n++;
}`,
    expectedOutput: `Точное значение и сумма ряда совпадают в пределах eps = 1e-6`,
    slides: [
      {lectureId: 'lec2', page: 21, label: 'Слайд-ответ: сравнение результатов в терминале', isAnswerSlide: true},
      {lectureId: 'lec2', page: 17, label: 'Постановка и схема Ex02_04'},
      {lectureId: 'lec2', page: 20, label: 'Текст программы Ex02_04'},
    ],
  },
  {
    id: 'ex-02-05',
    difficulty: 3,
    estimatedMinutes: 12,
    difficultyReason: 'Удвоение шага интеграла по δ',
    kind: 'lecture',
    badgeNumber: 'Ex02_05',
    title: 'Определённый интеграл методом прямоугольников с точностью δ',
    chapter: 'Глава 2 · Управляющие конструкции',
    problemStatement:
      'Вычислить интеграл с заданной точностью δ путём последовательного удвоения числа разбиений n = 2n.',
    algorithmSummary:
      'Считаем S1 при стартовом n, затем в цикле do-while сохраняем S1 = S2, удваиваем n, пересчитываем S2 и проверяем |S1 − S2| >= δ.',
    explanationSteps: [
      {
        title: '1. Переход от неструктурной схемы к структурной',
        detail:
          'Слайды 24–25 наглядно сопоставляют неструктурную схему с обратным скачком и чистую структурную сокращённую схему.',
      },
      {
        title: '2. Ответ в терминале',
        detail:
          'Слайд 28 демонстрирует число итераций, шаг разбиения и итоговое значение интеграла в окне вывода.',
      },
    ],
    code: `do {
    s1 = s2;
    n *= 2;
    h = (b - a) / n;
    s2 = 0;
    for (int i = 0; i < n; i++) s2 += f(a + i * h) * h;
} while (fabs(s1 - s2) >= delta);`,
    expectedOutput: `n = 640, Integral = 0.746824 (|S1 - S2| < delta)`,
    slides: [
      {lectureId: 'lec2', page: 28, label: 'Слайд-ответ терминала (Ex02_05)', isAnswerSlide: true},
      {lectureId: 'lec2', page: 25, label: 'Структурная схема алгоритма'},
      {lectureId: 'lec2', page: 26, label: 'Текст программы Ex02_05'},
    ],
  },
  {
    id: 'ex-03-04',
    difficulty: 2,
    estimatedMinutes: 6,
    difficultyReason: 'Три варианта линейного поиска',
    kind: 'lecture',
    badgeNumber: 'Ex03_04',
    title: 'Три реализации поискового цикла в массиве',
    chapter: 'Глава 3 · Массивы, указатели, строки и структуры',
    problemStatement:
      'Найти первый элемент массива, удовлетворяющий условию поиска, тремя способами: структурным полным, неструктурным (break) и классическим структурным while.',
    algorithmSummary:
      'Эталонная структурная форма: while (i < n && !cond(a[i])) i++; с обязательной проверкой границ i < n на первом месте.',
    explanationSteps: [
      {
        title: '1. Сравнение 3 подходов (сл. 14–16)',
        detail:
          'Вариант 1 проходит массив до конца с флагом; Вариант 2 рвёт цикл оператором break; Вариант 3 объединяет границу и условие в заголовке while.',
      },
      {
        title: '2. Порядок операндов в &&',
        detail:
          'Благодаря короткому вычислению логического И, при i == n вторая часть a[i] не выполняется, что исключает обращение за пределы массива.',
      },
    ],
    code: `int i = 0;
while (i < n && a[i] >= 0) i++;
if (i < n) printf("Найден на позиции %d\\n", i);
else printf("Не найден\\n");`,
    expectedOutput: `Индекс первого найденного элемента или сообщение об отсутствии`,
    slides: [
      {lectureId: 'lec3', page: 16, label: 'Слайд-ответ: классический структурный цикл', isAnswerSlide: true},
      {lectureId: 'lec3', page: 15, label: 'Неструктурный вариант с break'},
      {lectureId: 'lec3', page: 14, label: 'Структурный полный вариант'},
    ],
  },
  {
    id: 'ex-03-05',
    difficulty: 2,
    estimatedMinutes: 6,
    difficultyReason: 'Двойной цикл суммирования строк',
    kind: 'lecture',
    badgeNumber: 'Ex03_05',
    title: 'Суммирование элементов строк матрицы',
    chapter: 'Глава 3 · Массивы, указатели, строки и структуры',
    problemStatement:
      'Для матрицы размером n × m вычислить сумму элементов каждой строки и вывести матрицу с суммами.',
    algorithmSummary:
      'Внешний цикл по строкам i = 0..n−1 обнуляет аккумулятор s = 0, внутренний цикл по столбцам j = 0..m−1 накапливает s += a[i][j].',
    explanationSteps: [
      {
        title: '1. Сброс аккумулятора перед строкой',
        detail:
          'Критично обнулять переменную суммы перед началом каждой строки (внутри внешнего цикла, но до внутреннего).',
      },
      {
        title: '2. База для Экзаменационной задачи №1',
        detail:
          'Именно этот фрагмент переносится в подпрограмму сортировки строк матрицы по возрастанию их сумм.',
      },
    ],
    code: `for (int i = 0; i < n; i++) {
    int sum = 0;
    for (int j = 0; j < m; j++) sum += a[i][j];
    sums[i] = sum;
}`,
    expectedOutput: `Построчный вывод матрицы и суммы каждой строки в терминале`,
    slides: [
      {lectureId: 'lec3', page: 18, label: 'Слайд-ответ: код и терминал (Ex03_05)', isAnswerSlide: true},
      {lectureId: 'lec3', page: 17, label: 'Блок-схема подсчёта сумм строк'},
    ],
  },
  {
    id: 'ex-03-06',
    difficulty: 3,
    estimatedMinutes: 12,
    difficultyReason: 'Динамический int** и адресная арифметика',
    kind: 'lecture',
    badgeNumber: 'Ex03_06',
    title: 'Динамическая матрица int **a и адресная арифметика',
    chapter: 'Глава 3 · Массивы, указатели, строки и структуры',
    problemStatement:
      'Выделить в куче матрицу заданных во время выполнения размеров n × m, заполнить её и корректно освободить память.',
    algorithmSummary:
      'Сначала выделяется массив из n указателей int*, затем для каждого указателя выделяется строка на m целых; освобождение строго в обратном порядке.',
    explanationSteps: [
      {
        title: '1. Двухэтапное выделение',
        detail:
          'a = new int*[n]; затем в цикле a[i] = new int[m];. Доступ через привычное a[i][j] работает благодаря двойному разыменованию *(*(a + i) + j).',
      },
      {
        title: '2. Безопасное освобождение',
        detail:
          'Сначала освобождаем каждую строку delete[] a[i], и лишь потом сам массив указателей delete[] a.',
      },
    ],
    code: `int **a = new int*[n];
for (int i = 0; i < n; i++) a[i] = new int[m];
// ... обработка a[i][j] ...
for (int i = 0; i < n; i++) delete[] a[i];
delete[] a;`,
    expectedOutput: `Вывод сформированной динамической матрицы в терминале (сл. 35)`,
    slides: [
      {lectureId: 'lec3', page: 35, label: 'Слайд-ответ терминала (Ex03_06)', isAnswerSlide: true},
      {lectureId: 'lec3', page: 33, label: 'Схема памяти динамической матрицы int **a'},
    ],
  },
  {
    id: 'ex-03-09',
    difficulty: 2,
    estimatedMinutes: 8,
    difficultyReason: 'Посимвольная очистка лишних пробелов',
    kind: 'lecture',
    badgeNumber: 'Ex03_09',
    title: 'Удаление лишних пробелов в C-строке (посимвольный разбор)',
    chapter: 'Глава 3 · Массивы, указатели, строки и структуры',
    problemStatement:
      'Преобразовать C-строку, убрав ведущие, завершающие и повторяющиеся пробелы между словами.',
    algorithmSummary:
      'Считываем символы индексом чтения i, переносим в позицию записи j (или новый буфер) с контролем флага пробела/границы слова.',
    explanationSteps: [
      {
        title: '1. Посимвольный разбор границ слов',
        detail:
          'Приём пропуска пробелов и фиксации начала/конца слова напрямую применяется при решении Экзаменационной задачи №2.',
      },
      {
        title: '2. Завершающий нуль-байт',
        detail:
          'По завершении переноса обязательно поставить s[j] = \'\\0\', иначе при печати строки будут выведены старые символы хвоста.',
      },
    ],
    code: `int i = 0, j = 0;
while (s[i] == ' ') i++;
while (s[i] != '\\0') {
    if (s[i] != ' ' || (j > 0 && res[j - 1] != ' '))
        res[j++] = s[i];
    i++;
}
if (j > 0 && res[j - 1] == ' ') j--;
res[j] = '\\0';`,
    expectedOutput: `Исходная строка с лишними пробелами -> очищенная строка без лишних пробелов`,
    slides: [
      {lectureId: 'lec3', page: 54, label: 'Слайд-ответ терминала (Ex03_09)', isAnswerSlide: true},
      {lectureId: 'lec3', page: 53, label: 'Код программы Ex03_09'},
    ],
  },
  {
    id: 'ex-04-07',
    difficulty: 3,
    estimatedMinutes: 13,
    difficultyReason: 'Универсальная функция с развёрткой матриц',
    kind: 'lecture',
    badgeNumber: 'Ex04_07',
    title: 'Универсальная подпрограмма с развёрткой матриц',
    chapter: 'Глава 4 · Модульное программирование и рекурсия',
    problemStatement:
      'Написать одну функцию, обрабатывающую статические двумерные матрицы произвольной размерности p × q.',
    algorithmSummary:
      'Матрицу передают как одномерный указатель &B[0][0], а обращение B[i][j] заменяют линейной индексацией A[i * q + j].',
    explanationSteps: [
      {
        title: '1. Почему нельзя void f(int b[][], ...)',
        detail:
          'Компилятору нужен размер строки q для вычисления смещения. Передача int *a + явные p и q обходит это ограничение для непрерывных массивов.',
      },
      {
        title: '2. Вызов для двух разных матриц',
        detail:
          'На слайде 30 показано выполнение одной функции для матриц 2×3 и 3×4 в одном запуске.',
      },
    ],
    code: `void process(const int *a, int p, int q) {
    for (int i = 0; i < p; i++)
        for (int j = 0; j < q; j++)
            printf("%4d", a[i * q + j]);
}`,
    expectedOutput: `Построчный вывод двух матриц разного размера одной функцией`,
    slides: [
      {lectureId: 'lec4', page: 30, label: 'Слайд-ответ терминала (Ex04_07)', isAnswerSlide: true},
      {lectureId: 'lec4', page: 28, label: 'Формула развёртки многомерных массивов'},
    ],
  },
  {
    id: 'ex-04-09',
    difficulty: 3,
    estimatedMinutes: 12,
    difficultyReason: 'Указатель на функцию при табулировании',
    kind: 'lecture',
    badgeNumber: 'Ex04_09',
    title: 'Табулирование функции с параметром процедурного типа',
    chapter: 'Глава 4 · Модульное программирование и рекурсия',
    problemStatement:
      'Написать универсальную функцию табулирования на отрезке [a, b] с шагом h для любой переданной математической функции y = f(x).',
    algorithmSummary:
      'Используем typedef double (*PF)(double); и передаём имя нужной функции (sin, cos, пользовательской f1) как фактический аргумент.',
    explanationSteps: [
      {
        title: '1. Описание указателя на функцию через typedef',
        detail:
          'typedef делает заголовок подпрограммы табулирования читаемым и гарантирует строгую проверку сигнатуры передаваемой функции.',
      },
      {
        title: '2. Результат в консоли',
        detail:
          'На слайде 37 приведена таблица значений для двух разных функций, выведенная одной функцией.',
      },
    ],
    code: `typedef double (*Func)(double);
void tab(double a, double b, double h, Func f) {
    for (double x = a; x <= b + 1e-9; x += h)
        printf("%6.2f  %10.4f\\n", x, f(x));
}`,
    expectedOutput: `Таблица значений x и f(x) для нескольких переданных функций`,
    slides: [
      {lectureId: 'lec4', page: 37, label: 'Слайд-ответ терминала (Ex04_09)', isAnswerSlide: true},
      {lectureId: 'lec4', page: 36, label: 'Текст программы Ex04_09'},
    ],
  },
  {
    id: 'ex-04-18',
    difficulty: 4,
    estimatedMinutes: 18,
    difficultyReason: 'Древовидная рекурсия и откат состояния',
    kind: 'lecture',
    badgeNumber: 'Ex04_18',
    title: 'Древовидная рекурсия: генерация всех перестановок',
    chapter: 'Глава 4 · Модульное программирование и рекурсия',
    problemStatement:
      'Сгенерировать все n! перестановок массива из n элементов с помощью рекурсии с возвратом.',
    algorithmSummary:
      'Фиксируем позицию k, в цикле ставим на неё каждый из элементов k..n−1, рекурсивно переставляем хвост (k + 1) и откатываем обмен.',
    explanationSteps: [
      {
        title: '1. Ветвление и возврат (backtracking)',
        detail:
          'Второй swap(a[k], a[i]) после рекурсивного вызова восстанавливает порядок перед следующей итерацией цикла.',
      },
      {
        title: '2. Временная диаграмма на сл. 67',
        detail:
          'На слайде 67 показано дерево вызовов и порядок генерации всех 6 перестановок для 3 элементов.',
      },
    ],
    code: `void perm(int a[], int k, int n) {
    if (k == n) { printArr(a, n); return; }
    for (int i = k; i < n; i++) {
        swap(a[k], a[i]);
        perm(a, k + 1, n);
        swap(a[k], a[i]);
    }
}`,
    expectedOutput: `1 2 3 / 1 3 2 / 2 1 3 / 2 3 1 / 3 2 1 / 3 1 2`,
    slides: [
      {lectureId: 'lec4', page: 67, label: 'Слайд-ответ: дерево вызовов и перестановки', isAnswerSlide: true},
      {lectureId: 'lec4', page: 65, label: 'Код Ex04_18'},
    ],
  },
  {
    id: 'ex-05-01',
    difficulty: 4,
    estimatedMinutes: 16,
    difficultyReason: 'Односвязный список и удаление узлов',
    kind: 'lecture',
    badgeNumber: 'Ex05_01',
    title: 'Односвязный стек деталей с удалением по условию',
    chapter: 'Глава 5 · Динамические списки и очереди',
    problemStatement:
      'Создать стек структур, удалить из него все элементы с диаметром меньше 1 и корректно освободить оставшуюся динамическую память.',
    algorithmSummary:
      'Удаление из середины/головы односвязного списка требует хранения указателя на предыдущий узел prev (или отдельной обработки вершины first).',
    explanationSteps: [
      {
        title: '1. Перевязка указателей при удалении',
        detail:
          'При удалении вершины сдвигаем first = first->p; при удалении внутреннего узла cur делаем prev->p = cur->p и только потом delete cur.',
      },
      {
        title: '2. Очистка всего списка перед завершением',
        detail:
          'Слайд 14 показывает цикл полной очистки стека без утечек памяти.',
      },
    ],
    code: `while (first != nullptr && first->diam < 1.0) {
    Node *tmp = first; first = first->p; delete tmp;
}
Node *prev = first;
while (prev != nullptr && prev->p != nullptr) {
    if (prev->p->diam < 1.0) {
        Node *tmp = prev->p; prev->p = tmp->p; delete tmp;
    } else prev = prev->p;
}`,
    expectedOutput: `Исходный стек и очищенный стек без элементов diam < 1`,
    slides: [
      {lectureId: 'lec5', page: 14, label: 'Слайд-ответ: удаление и освобождение стека', isAnswerSlide: true},
      {lectureId: 'lec5', page: 10, label: 'Постановка и создание стека Ex05_01'},
    ],
  },
  {
    id: 'ex-05-02',
    difficulty: 3,
    estimatedMinutes: 12,
    difficultyReason: 'Кольцевой список: условие возврата',
    kind: 'lecture',
    badgeNumber: 'Ex05_02',
    title: 'Кольцевой список и остановка обхода по возврату в голову',
    chapter: 'Глава 5 · Динамические списки и очереди',
    problemStatement:
      'Организовать кольцевой список, где последний узел ссылается на первый, и обойти его без бесконечного зацикливания.',
    algorithmSummary:
      'Так как nullptr в кольцевом списке нет, обход ведут циклом do-while до повторного совпадения текущего указателя с точкой входа head.',
    explanationSteps: [
      {
        title: '1. Замыкание кольца',
        detail:
          'Новый узел вставляется с обновлением замыкающей ссылки last->p = head.',
      },
      {
        title: '2. Ответ в терминале на сл. 18',
        detail:
          'Показан вывод элементов по кольцу и корректное завершение обхода.',
      },
    ],
    code: `if (head != nullptr) {
    Node *cur = head;
    do {
        printf("%d ", cur->data);
        cur = cur->p;
    } while (cur != head);
}`,
    expectedOutput: `Циклический вывод всех узлов кольца ровно по одному разу (сл. 18)`,
    slides: [
      {lectureId: 'lec5', page: 18, label: 'Слайд-ответ терминала (Ex05_02)', isAnswerSlide: true},
      {lectureId: 'lec5', page: 15, label: 'Построение кольцевого списка'},
    ],
  },
  {
    id: 'ex-06-08',
    difficulty: 3,
    estimatedMinutes: 14,
    difficultyReason: 'Двоичный файл и позиционирование fseek',
    kind: 'lecture',
    badgeNumber: 'Ex06_08',
    title: 'Двоичный файл: прямой доступ fseek и обновление записей',
    chapter: 'Глава 6 · Работа с файлами и кодировки',
    problemStatement:
      'Прочитать и выборочно изменить записи фиксированного размера в двоичном файле при помощи fseek и fwrite.',
    algorithmSummary:
      'Смещение i-й структуры в файле равно i * sizeof(Record); после чтения в режиме "rb+" для перезаписи текущей записи возвращаются назад на -sizeof(Record).',
    explanationSteps: [
      {
        title: '1. Позиционирование fseek',
        detail:
          'fseek(f, -(long)sizeof(Rec), SEEK_CUR) отматывает файловый указатель ровно на начало только что прочитанной записи перед записью обновлённой версии.',
      },
      {
        title: '2. Проверка результата на сл. 26',
        detail:
          'Слайд 26 показывает содержимое двоичного файла до и после коррекции записей.',
      },
    ],
    code: `while (fread(&r, sizeof(Rec), 1, f) == 1) {
    if (needUpdate(r)) {
        r.val *= 2;
        fseek(f, -(long)sizeof(Rec), SEEK_CUR);
        fwrite(&r, sizeof(Rec), 1, f);
        fflush(f);
    }
}`,
    expectedOutput: `Таблица записей в двоичном файле после обновления (сл. 26)`,
    slides: [
      {lectureId: 'lec7', page: 26, label: 'Слайд-ответ терминала (Ex06_08)', isAnswerSlide: true},
      {lectureId: 'lec7', page: 25, label: 'Код работы с двоичным файлом'},
    ],
  },
  {
    id: 'ex-06-journal',
    difficulty: 3,
    estimatedMinutes: 13,
    difficultyReason: 'Журнал с тегированным union в файле',
    kind: 'lecture',
    badgeNumber: 'Журнал',
    title: 'Журнальный файл с разнородными записями (struct + union)',
    chapter: 'Глава 6 · Работа с файлами и кодировки',
    problemStatement:
      'Записать и прочитать файл журнала, содержащий записи двух различных форматов в одной структуре.',
    algorithmSummary:
      'Общая структура включает дискриминатор char p и объединение union body; при чтении switch (rec.p) выбирает правильную интерпретацию полей.',
    explanationSteps: [
      {
        title: '1. Единый размер блока в файле',
        detail:
          'Благодаря union все записи имеют одинаковую длину sizeof(base), что сохраняет простоту чтения fread и позиционирования fseek.',
      },
      {
        title: '2. Вывод в терминале (сл. 30)',
        detail:
          'Слайд 30 демонстрирует декодированный вывод разнотипных записей журнала.',
      },
    ],
    code: `struct base {
    char p;
    union { TypeA a; TypeB b; } body;
};`,
    expectedOutput: `Форматированный вывод записей разных типов из одного файла (сл. 30)`,
    slides: [
      {lectureId: 'lec7', page: 30, label: 'Слайд-ответ журнального файла в терминале', isAnswerSlide: true},
      {lectureId: 'lec7', page: 28, label: 'Описание структуры журнального файла'},
    ],
  },
  {
    id: 'ex-05-03',
    difficulty: 4,
    estimatedMinutes: 17,
    difficultyReason: 'BST: рекурсивная вставка и обход',
    kind: 'lecture',
    badgeNumber: 'Ex05_03',
    title: 'Сортированное бинарное дерево: вставка и симметричный обход',
    chapter: 'Глава 8 · Деревья и разбор выражений',
    problemStatement:
      'Построить двоичное дерево поиска из входного набора ключей, вывести его по возрастанию и освободить память.',
    algorithmSummary:
      'Меньшие ключи уходят в left, большие — в right; симметричный обход LNR выводит ключи в отсортированном порядке, а обратный LRN удаляет дерево.',
    explanationSteps: [
      {
        title: '1. Сравнение Add1 и Add2',
        detail:
          'Функция Add1 возвращает новый корень поддерева, а Add2 меняет указатель по ссылке/указателю — оба подхода дают идентичное дерево.',
      },
      {
        title: '2. Ответ и памятка по удалению на сл. 12',
        detail:
          'На слайде 12 показан отсортированный вывод дерева в терминале и правило освобождения Del_Tree.',
      },
    ],
    code: `void printSorted(Tree *t) {
    if (!t) return;
    printSorted(t->left);
    printf("%d ", t->key);
    printSorted(t->right);
}`,
    expectedOutput: `Входная последовательность -> вывод строго по возрастанию (сл. 12)`,
    slides: [
      {lectureId: 'lec8', page: 12, label: 'Слайд-ответ терминала (Ex05_03)', isAnswerSlide: true},
      {lectureId: 'lec8', page: 7, label: 'Функции вставки Add1 / Add2'},
    ],
  },
  {
    id: 'ex-07-02',
    difficulty: 4,
    estimatedMinutes: 18,
    difficultyReason: 'Дерево синтаксического разбора выражения',
    kind: 'lecture',
    badgeNumber: 'Ex07_02',
    title: 'Дерево синтаксического разбора арифметического выражения',
    chapter: 'Глава 8 · Деревья и разбор выражений',
    problemStatement:
      'Построить дерево разбора по строковому арифметическому выражению со скобками и вычислить его значение.',
    algorithmSummary:
      'В корне оказывается самая правая операция минимального приоритета вне скобок; вычисление сводится к рекурсивному постфиксному обходу Calc(t).',
    explanationSteps: [
      {
        title: '1. Учёт скобок и приоритета',
        detail:
          'При проходе по подстроке счётчик глубины скобок пропускает операции внутри (...), выбирая точку разделения минимального приоритета.',
      },
      {
        title: '2. Схема и терминал-ответ (сл. 18–19)',
        detail:
          'Слайд 18 содержит структурную схему, а слайд 19 — готовый результат вычисления выражения в терминале.',
      },
    ],
    code: `// Корень: последняя (самая правая) операция мин. приоритета вне скобок
// Лист: числовая лексема (left == nullptr && right == nullptr)
// Calc: postorder обход (левое, правое, затем применить операцию узла)`,
    expectedOutput: `Построенное дерево и вычисленное значение выражения (сл. 19)`,
    slides: [
      {lectureId: 'lec8', page: 19, label: 'Слайд-ответ терминала (Ex07_02)', isAnswerSlide: true},
      {lectureId: 'lec8', page: 16, label: 'Код Build_Tree'},
      {lectureId: 'lec8', page: 17, label: 'Код вычисления Calc'},
    ],
  },
];
