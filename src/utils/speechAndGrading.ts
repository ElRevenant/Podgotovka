import {RecallGrade, TheoryCard} from '../types/study';
import {
  getAutonomousMode,
  getCardQuizPromptAndKeyword,
  getGeminiHeaders,
} from './cardHelpers';

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore browser speech errors
  }
}

export function speakRussianText(
  text: string,
  onStart?: () => void,
  onEnd?: () => void,
  rate = 1.02,
): void {
  if (!isSpeechSynthesisSupported()) {
    onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const cleaned = text
      .replace(/!==|!=/g, ' не равно ')
      .replace(/==/g, ' равно ')
      .replace(/->/g, ' стрелка ')
      .replace(/::=/g, ' определяется как ')
      .replace(/::/g, ' двойное двоеточие ')
      .replace(/&&/g, ' логическое И ')
      .replace(/\|\|/g, ' логическое ИЛИ ')
      .replace(/[«»"`]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = 'ru-RU';
    utterance.rate = Math.max(0.7, Math.min(1.6, rate));

    const voices = window.speechSynthesis.getVoices();
    const ruVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('ru') && v.localService) ??
      voices.find((v) => v.lang.toLowerCase().startsWith('ru'));
    if (ruVoice) {
      utterance.voice = ruVoice;
    }

    utterance.onstart = () => onStart?.();
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();

    window.speechSynthesis.speak(utterance);
  } catch {
    onEnd?.();
  }
}

export function buildCardAnswerSpeechText(card: TheoryCard): string {
  const points = card.answerPoints.join(' ');
  return `Главный тезис: ${card.keyThesis}. Основные пункты ответа: ${points}. На экзамене обратите внимание: ${card.examTip}`;
}

/* Web Speech API SpeechRecognition type declarations */
export interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: {transcript: string};
    };
  };
}

export interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

export interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((e: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
}

export function createSpeechRecognition(): BrowserSpeechRecognition | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) return null;
  try {
    const rec = new Ctor();
    rec.lang = 'ru-RU';
    rec.continuous = true;
    rec.interimResults = true;
    return rec;
  } catch {
    return null;
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(new Error('Failed to read audio blob'));
    reader.readAsDataURL(blob);
  });
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export type MicrophonePermissionState =
  | 'granted'
  | 'prompt'
  | 'denied'
  | 'unknown';

/**
 * Explicitly checks the browser's microphone permission state via the Permissions API.
 */
export async function queryMicrophonePermissionState(): Promise<MicrophonePermissionState> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.permissions ||
    typeof navigator.permissions.query !== 'function'
  ) {
    return 'unknown';
  }
  try {
    const status = await navigator.permissions.query({
      name: 'microphone' as PermissionName,
    });
    if (
      status.state === 'granted' ||
      status.state === 'prompt' ||
      status.state === 'denied'
    ) {
      return status.state;
    }
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

/**
 * Subscribes to live changes in microphone permission state (e.g. when the user
 * grants access in the address bar or browser prompt).
 */
export async function subscribeToMicrophonePermission(
  onChange: (state: MicrophonePermissionState) => void,
): Promise<() => void> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.permissions ||
    typeof navigator.permissions.query !== 'function'
  ) {
    return () => {};
  }
  try {
    const status = await navigator.permissions.query({
      name: 'microphone' as PermissionName,
    });
    onChange(status.state as MicrophonePermissionState);
    const listener = () => {
      onChange(status.state as MicrophonePermissionState);
    };
    status.addEventListener?.('change', listener);
    return () => {
      status.removeEventListener?.('change', listener);
    };
  } catch {
    return () => {};
  }
}

export interface AcquireMicResult {
  stream: MediaStream | null;
  permissionState: MicrophonePermissionState;
  errorName?: string;
}

/**
 * Requests a live audio MediaStream via `navigator.mediaDevices.getUserMedia`
 * with an explicit permission check and multi-step retry mechanism:
 * - Attempt 1: Enhanced voice constraints (echoCancellation, noiseSuppression, autoGainControl)
 * - Attempt 2: Bare `{ audio: true }` fallback after a short settling delay
 * - Attempt 3: Re-checks `queryMicrophonePermissionState()`; if permission was just granted
 *   or is still promptable, waits and retries `{ audio: true }` so recently granted permissions
 *   never fail silently or trigger a false 'access denied' warning.
 */
export async function acquireMicrophoneStreamWithRetry(
  maxAttempts = 3,
  onPermissionChange?: (state: MicrophonePermissionState) => void,
): Promise<AcquireMicResult> {
  let permState = await queryMicrophonePermissionState();
  onPermissionChange?.(permState);

  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== 'function'
  ) {
    return {
      stream: null,
      permissionState: permState,
      errorName: 'NotSupportedError',
    };
  }

  const constraintSequence: MediaStreamConstraints[] = [
    {
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    },
    {audio: true},
    {audio: true},
  ];

  let lastErrorName = '';

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const constraints =
      constraintSequence[Math.min(attempt, constraintSequence.length - 1)];

    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      const hasLiveTrack = stream
        .getAudioTracks()
        .some((t) => t.readyState === 'live' || t.enabled);

      if (hasLiveTrack) {
        onPermissionChange?.('granted');
        return {
          stream,
          permissionState: 'granted',
        };
      }
    } catch (err) {
      const domErr = err as {name?: string};
      lastErrorName = domErr?.name || 'UnknownError';
    }

    // Re-check explicit permission state after an attempt fails
    permState = await queryMicrophonePermissionState();
    onPermissionChange?.(permState);

    // Wait briefly before retrying (gives browser audio subsystem time to settle after user clicks "Allow")
    if (attempt < maxAttempts - 1) {
      await delayMs(280 * (attempt + 1));
    }
  }

  // Final check: if permission is actually 'granted', try one last bare getUserMedia call
  const finalPerm = await queryMicrophonePermissionState();
  onPermissionChange?.(finalPerm);
  if (finalPerm === 'granted') {
    try {
      await delayMs(250);
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      return {
        stream,
        permissionState: 'granted',
      };
    } catch (err) {
      const domErr = err as {name?: string};
      lastErrorName = domErr?.name || lastErrorName;
    }
  }

  return {
    stream: null,
    permissionState: finalPerm,
    errorName: lastErrorName,
  };
}

export interface HybridVoiceRecorderCallbacks {
  initialText: string;
  questionContext?: string;
  onLiveText: (text: string) => void;
  onTranscribingChange?: (isTranscribing: boolean) => void;
  onPermissionStateChange?: (state: MicrophonePermissionState) => void;
  onError: (message: string) => void;
  onStop?: () => void;
}

export interface HybridVoiceRecorderHandle {
  stop: () => Promise<string>;
}

/**
 * Starts a reliable hybrid microphone session:
 * 1. Acquires real microphone stream via `acquireMicrophoneStreamWithRetry` (`getUserMedia` with retry
 *    and explicit permission state checks) and records via `MediaRecorder`.
 * 2. Runs `SpeechRecognition` in parallel for live preview text while speaking, with automatic retry
 *    if `SpeechRecognition` initially fires `not-allowed` right after permission was granted.
 * 3. Never displays a false 'access denied' error when `getUserMedia` or `navigator.permissions`
 *    confirms microphone access is granted.
 */
export async function startHybridVoiceRecording(
  callbacks: HybridVoiceRecorderCallbacks,
): Promise<HybridVoiceRecorderHandle | null> {
  const prefix = callbacks.initialText.trim()
    ? `${callbacks.initialText.trim()} `
    : '';
  let liveCommitted = '';
  let liveInterim = '';
  let mediaStream: MediaStream | null = null;
  let mediaRecorder: MediaRecorder | null = null;
  const audioChunks: BlobPart[] = [];
  let recognition: BrowserSpeechRecognition | null = null;
  let recognitionRetried = false;
  let stopped = false;

  // Step 1: Acquire real microphone stream with retry and explicit permission state check
  const micResult = await acquireMicrophoneStreamWithRetry(
    3,
    callbacks.onPermissionStateChange,
  );
  mediaStream = micResult.stream;

  if (mediaStream && typeof MediaRecorder !== 'undefined') {
    const attachDataHandler = (rec: MediaRecorder) => {
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunks.push(ev.data);
        }
      };
    };

    try {
      const preferredMime = MediaRecorder.isTypeSupported(
        'audio/webm;codecs=opus',
      )
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';

      mediaRecorder = preferredMime
        ? new MediaRecorder(mediaStream, {mimeType: preferredMime})
        : new MediaRecorder(mediaStream);
      attachDataHandler(mediaRecorder);
      mediaRecorder.start(250);
    } catch {
      // Fallback: instantiate MediaRecorder with default browser settings so mediaStream is never wasted
      try {
        mediaRecorder = new MediaRecorder(mediaStream);
        attachDataHandler(mediaRecorder);
        mediaRecorder.start(250);
      } catch {
        mediaRecorder = null;
      }
    }
  }

  // Step 2: Also start browser SpeechRecognition if available for instant live preview
  const setupAndStartRecognition = () => {
    const rec = createSpeechRecognition();
    if (!rec) return null;

    rec.onresult = (event) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        if (res.isFinal) {
          finalChunk += `${res[0].transcript} `;
        } else {
          interim += res[0].transcript;
        }
      }
      if (finalChunk) {
        liveCommitted += finalChunk;
      }
      liveInterim = interim;
      const combined = `${prefix}${liveCommitted}${liveInterim}`.trimStart();
      if (combined) {
        callbacks.onLiveText(combined);
      }
    };

    rec.onerror = async (err) => {
      if (stopped) return;

      const hasActiveStream =
        Boolean(mediaStream && mediaStream.active) ||
        Boolean(mediaRecorder && mediaRecorder.state !== 'inactive');

      const latestPerm = await queryMicrophonePermissionState();
      callbacks.onPermissionStateChange?.(latestPerm);

      // If permission was just granted (or MediaRecorder is actively capturing audio),
      // do NOT fail or show a false "access denied" warning!
      if (hasActiveStream || latestPerm === 'granted') {
        if (
          !recognitionRetried &&
          (err.error === 'not-allowed' || err.error === 'service-not-allowed')
        ) {
          recognitionRetried = true;
          await delayMs(350);
          if (!stopped) {
            try {
              recognition = setupAndStartRecognition();
            } catch {
              // MediaRecorder continues capturing audio for server transcription
            }
          }
        }
        return;
      }

      if (err.error === 'not-allowed' || err.error === 'service-not-allowed') {
        callbacks.onError(
          'Доступ к микрофону ещё не подтверждён браузером. Нажмите «Повторить подключение к микрофону» или проверьте значок микрофона в адресной строке.',
        );
      }
    };

    try {
      rec.start();
      return rec;
    } catch {
      return null;
    }
  };

  recognition = setupAndStartRecognition();

  // Step 3: Verify we have at least one active capture path or handle recently granted permission
  const finalPermCheck = await queryMicrophonePermissionState();
  callbacks.onPermissionStateChange?.(finalPermCheck);

  if (!mediaStream && !mediaRecorder && !recognition) {
    if (finalPermCheck === 'granted') {
      callbacks.onError(
        'Разрешение на микрофон получено, но аудиопоток ещё инициализируется. Нажмите «Повторить подключение к микрофону».',
      );
    } else if (
      micResult.errorName === 'NotFoundError' ||
      micResult.errorName === 'DevicesNotFoundError'
    ) {
      callbacks.onError(
        'Аудиоустройство ввода (микрофон) не найдено в системе. Подключите микрофон или введите ответ текстом.',
      );
    } else {
      callbacks.onError(
        'Не удалось открыть микрофон. Если вы только что разрешили доступ в браузере, нажмите «Повторить подключение к микрофону».',
      );
    }
    return null;
  }

  const stop = async (): Promise<string> => {
    if (stopped) {
      return `${prefix}${liveCommitted}${liveInterim}`.trim();
    }
    stopped = true;

    if (recognition) {
      try {
        recognition.onend = null;
        recognition.stop();
      } catch {
        // ignore
      }
      recognition = null;
    }

    let recordedBlob: Blob | null = null;
    let recordedMime = 'audio/webm';

    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      recordedMime = mediaRecorder.mimeType || 'audio/webm';
      await new Promise<void>((resolve) => {
        if (!mediaRecorder) {
          resolve();
          return;
        }
        mediaRecorder.onstop = () => resolve();
        try {
          mediaRecorder.stop();
        } catch {
          resolve();
        }
      });
      if (audioChunks.length > 0) {
        recordedBlob = new Blob(audioChunks, {type: recordedMime});
      }
    }

    if (mediaStream) {
      for (const track of mediaStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      mediaStream = null;
    }

    const browserSpeechText = `${liveCommitted}${liveInterim}`.trim();

    // If Autonomous Mode is enabled or browser SpeechRecognition already produced solid text, use it immediately
    if (getAutonomousMode() || browserSpeechText.length >= 12) {
      const fullText = `${prefix}${browserSpeechText}`.trim();
      if (fullText) {
        callbacks.onLiveText(fullText);
      }
      callbacks.onStop?.();
      return fullText;
    }

    // Otherwise, if we recorded audio via MediaRecorder, transcribe it via server-side Gemini!
    if (recordedBlob && recordedBlob.size > 400) {
      try {
        callbacks.onTranscribingChange?.(true);
        const base64 = await blobToBase64(recordedBlob);
        const resp = await fetch('/api/exam/transcribe', {
          method: 'POST',
          headers: getGeminiHeaders(),
          body: JSON.stringify({
            audioBase64: base64,
            mimeType: recordedMime,
            questionContext: callbacks.questionContext,
          }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as {transcript?: string};
          const serverTranscript = (data.transcript ?? '').trim();
          if (serverTranscript) {
            const finalText = `${prefix}${serverTranscript}`.trim();
            callbacks.onLiveText(finalText);
            callbacks.onTranscribingChange?.(false);
            callbacks.onStop?.();
            return finalText;
          }
        }
      } catch {
        // fallback to whatever browserSpeechText had
      } finally {
        callbacks.onTranscribingChange?.(false);
      }
    }

    const finalFallback = `${prefix}${browserSpeechText}`.trim();
    if (finalFallback) {
      callbacks.onLiveText(finalFallback);
    }
    callbacks.onStop?.();
    return finalFallback;
  };

  return {stop};
}

export interface AnswerRubricBreakdown {
  definitionPct: number;
  proofAndFormulaPct: number;
  edgeCasesPct: number;
}

export interface AnswerEvaluationResult {
  scorePct: number;
  recommendedGrade: RecallGrade;
  verdictTitle: string;
  verdictDetail: string;
  matchedKeywords: string[];
  missedKeywords: string[];
  detectedMistakes?: string[];
  rubric?: AnswerRubricBreakdown;
  followUpQuestion?: string;
  evaluatedBy?: 'professor-ai' | 'local-fallback';
}

/* Rich synonym groups so local evaluation understands natural human phrasing across Матан, Ангем, and АИП C++ */
const SYNONYM_GROUPS: string[][] = [
  // Number sets & real analysis foundations
  [
    'вещественн',
    'действительн',
    'не мним',
    'немним',
    'без мним',
    'не комплексн',
    'числовая прям',
    'числовая ос',
    'числовой прям',
    'числовой ос',
    'рациональн и иррациональн',
    'иррациональн',
    'бесконечные десятичн',
    'множество r',
  ],
  [
    'натуральн',
    'для счета',
    'целые положительн',
    'больше нуля цел',
    'счетные числа',
    '1 2 3',
  ],
  [
    'целые числ',
    'без дробн',
    'отрицательные ноль и положительные',
    'натуральные ноль и противоположные',
  ],
  [
    'рациональн',
    'отношение целых',
    'дробь p/q',
    'в виде дроби',
    'm/n',
    'конечная или периодическая',
  ],
  [
    'комплексн',
    'мнимая единиц',
    'a+bi',
    'мнимая част',
    'действительная и мнимая',
  ],
  [
    'окрестност',
    'интервал вокруг',
    'открытый интервал',
    'x0 - delta',
    'дельта окрестность',
    'проколотая',
    'без самой точки',
  ],
  [
    'супремум',
    'верхняя гран',
    'наименьшая из верхних',
    'точная верхняя',
    'sup',
  ],
  [
    'инфимум',
    'нижняя гран',
    'наибольшая из нижних',
    'точная нижняя',
    'inf',
  ],
  [
    'ограничен',
    'не превосход',
    'существует константа',
    'модуль меньше',
    'лежит в отрезке',
  ],
  [
    'бесконечно мал',
    'бмф',
    'б.м.ф',
    'стремится к нулю',
    'предел равен нулю',
    'предел 0',
    'стремится к 0',
  ],
  [
    'бесконечно больш',
    'ббф',
    'б.б.ф',
    'стремится к бесконечности',
    'предел бесконечность',
    'неограниченно растет',
  ],
  [
    'эквивалентн',
    'отношение стремится к единице',
    'предел отношения равен 1',
    'предел отношения 1',
  ],
  [
    'предел',
    'стремится',
    'окрестность',
    'эпсилон',
    'дельта',
    'сходится',
    'найдется номер',
    'для любого эпсилон',
  ],
  [
    'непрерывн',
    'без разрыв',
    'предел равен значению',
    'предел слева равен пределу справа',
    'разрыв',
    'скачок',
    'устранимый',
  ],
  [
    'производн',
    'приращение',
    'касательн',
    'дифференциал',
    'скорость изменения',
    'предел отношения приращений',
    'тангенс угла наклона',
  ],
  [
    'экстремум',
    'максимум',
    'минимум',
    'производная меняет знак',
    'стационарн',
    'критическая точк',
  ],
  [
    'выпукл',
    'вогнут',
    'перегиб',
    'вторая производн',
    'касательная лежит',
  ],
  [
    'асимптот',
    'расстояние стремится к нулю',
    'вертикальн',
    'наклонн',
    'горизонтальн',
  ],
  [
    'тейлор',
    'маклорен',
    'пеано',
    'остаточный член',
    'многочлен',
    'разложение',
  ],
  [
    'лопиталь',
    'неопределенност',
    'отношение производных',
    'ноль на ноль',
    'бесконечность на бесконечность',
  ],
  [
    'ролл',
    'лагранж',
    'коши',
    'ферма',
    'теорема о среднем',
    'найдется точка c',
  ],
  // Analytic geometry & linear algebra
  [
    'коллинеарн',
    'параллельн',
    'на одной прямой',
    'параллельны одной прямой',
    'пропорциональн',
    'векторное равно нулю',
  ],
  [
    'компланарн',
    'в одной плоскости',
    'параллельны одной плоскости',
    'смешанное равно нулю',
  ],
  [
    'ортогональн',
    'перпендикулярн',
    'угол 90',
    'прямой угол',
    'скалярное равно нулю',
    'скалярное произведение 0',
  ],
  [
    'скалярное произведен',
    'произведение длин на косинус',
    'сумма произведений координат',
    'результат число',
  ],
  [
    'векторное произведен',
    'перпендикулярен обоим',
    'площадь параллелограмма',
    'правая тройка',
    'длина на синус',
  ],
  [
    'смешанное произведен',
    'объем параллелепипеда',
    'определитель из координат',
  ],
  [
    'базис',
    'линейно независим',
    'любой вектор разлагается',
    'единственным образом',
    'разложение по базису',
  ],
  [
    'матриц',
    'строка',
    'столбец',
    'транспонирован',
    'обратная',
    'единичная',
    'прямоугольная таблица',
  ],
  [
    'невырожденн',
    'определитель не равен нулю',
    'детерминант не ноль',
    'det != 0',
    'обратимая',
  ],
  [
    'вырожденн',
    'определитель равен нулю',
    'детерминант 0',
    'det = 0',
    'обратной не существует',
  ],
  [
    'определитель',
    'детерминант',
    'минор',
    'алгебраическое дополнение',
    'ранг',
    'базисный минор',
  ],
  [
    'слау',
    'система уравнений',
    'гаусс',
    'кронекер',
    'капелли',
    'фср',
    'совместна',
    'ранг основной равен расширенной',
  ],
  [
    'квадрик',
    'кривая второго порядка',
    'эллипс',
    'гипербола',
    'парабола',
    'инвариант',
    'поворот осей',
    'канонический вид',
  ],
  [
    'поверхност',
    'метод сечений',
    'цилиндр',
    'конус',
    'поверхность вращения',
    'эллипсоид',
    'параболоид',
    'гиперболоид',
  ],
  // C++ / АИП
  ['массив', 'индекс', 'элементы подряд', 'непрерывная область', 'однотипн'],
  ['указатель', 'хранит адрес', 'адрес', 'разыменование', 'звездочка', 'pointer', 'амперсанд', 'void*'],
  ['ссылка', 'псевдоним', 'второе имя', 'алиас', 'alias', 'reference', 'нельзя перенаправить'],
  ['стек', 'lifo', 'последний пришел первый ушел', 'последним пришел', 'вершина стека', 'push', 'pop'],
  ['очередь', 'fifo', 'первый пришел первый ушел', 'первым пришел', 'начало и конец', 'голова и хвост'],
  ['дек', 'с обоих концов', 'в начало и конец'],
  ['цикл', 'повторение', 'итерация', 'условие выхода', 'тело цикла'],
  ['предусловие', 'сначала проверяется', 'while', 'до выполнения'],
  ['постусловие', 'сначала выполняется', 'do while', 'хотя бы один раз'],
  ['рекурсия', 'вызов самой себя', 'базовый случай', 'базис рекурсии', 'условие остановки'],
  ['структура', 'struct', 'разнотипные поля', 'объединение данных'],
  ['объединение', 'union', 'общая область памяти', 'одно поле'],
  ['динамическая память', 'куча', 'heap', 'new', 'delete', 'malloc', 'free', 'утечка'],
  ['файл', 'поток', 'fstream', 'ifstream', 'ofstream', 'fopen', 'fclose', 'fseek', 'ftell', 'file*'],
  ['дерево', 'корень', 'узел', 'потомок', 'лист', 'левое и правое', 'поддерево', 'обход'],
  ['функция', 'подпрограмма', 'процедура', 'void', 'параметры', 'возвращаемое значение', 'прототип', 'inline'],
  ['синтаксис', 'правила записи', 'форма конструкций', 'рбнф', 'бнф'],
  ['семантика', 'смысл конструкций', 'содержание'],
  ['пространство имен', 'namespace', 'конфликт имен', 'std', 'глобальное'],
];

interface SemanticEquivalenceRule {
  /** Substrings (normalized) that identify this card's topic in question/thesis */
  cardSignals: string[];
  /** Intuitive / mathematically equivalent phrases a student may write */
  studentPatterns: RegExp[];
  /** Minimum fair score granted when the student's answer hits this conceptual equivalence */
  minScore: number;
  /** Short readable matched concept label */
  conceptLabel: string;
}

/**
 * Direct conceptual equivalences so valid intuitive definitions (like
 * "множество R — это любое не мнимое число") are NEVER unfairly marked "Не помню".
 */
const SEMANTIC_EQUIVALENCES: SemanticEquivalenceRule[] = [
  {
    cardSignals: ['вещественн', 'действительн', 'множество r', 'множество чисел r', '\\mathbb{r}'],
    studentPatterns: [
      /не\s*мним/i,
      /без\s+мним/i,
      /не\s+комплексн/i,
      /на\s+числов(ой|ую)\s+(прям|ос)/i,
      /рациональн.*иррациональн|иррациональн.*рациональн/i,
      /любое\s+(обычн|реальн|вещественн|действительн)/i,
      /все\s+(действительн|вещественн|реальн|обычн)/i,
      /бесконечн.*десятичн/i,
    ],
    minScore: 68,
    conceptLabel: 'Интуитивно верное определение множества ℝ (действительные / не мнимые числа)',
  },
  {
    cardSignals: ['натуральн', '\\mathbb{n}'],
    studentPatterns: [
      /для\s+счет/i,
      /цел\w*\s+положительн/i,
      /положительн\w*\s+цел/i,
      /1\s*,?\s*2\s*,?\s*3/i,
    ],
    minScore: 68,
    conceptLabel: 'Верная суть натуральных чисел ℕ',
  },
  {
    cardSignals: ['целые числ', 'множество z', '\\mathbb{z}'],
    studentPatterns: [
      /без\s+дробн/i,
      /отрицательн.*нол.*положительн|натуральн.*нол.*отрицательн/i,
      /натуральн.*противоположн/i,
    ],
    minScore: 68,
    conceptLabel: 'Верная суть множества целых чисел ℤ',
  },
  {
    cardSignals: ['рациональн', 'множество q', '\\mathbb{q}'],
    studentPatterns: [
      /в\s+виде\s+дроб/i,
      /отношен\w*\s+(двух\s+)?цел/i,
      /p\s*\/\s*q|m\s*\/\s*n/i,
      /периодическ\w*\s+десятичн/i,
    ],
    minScore: 68,
    conceptLabel: 'Верная суть множества рациональных чисел ℚ',
  },
  {
    cardSignals: ['иррациональн'],
    studentPatterns: [
      /нельзя\s+(представить|записать)\s+(в\s+виде\s+)?дроб/i,
      /не\s+представим\w*\s+дроб/i,
      /бесконечн\w*\s+непериодическ/i,
    ],
    minScore: 68,
    conceptLabel: 'Верная суть иррациональных чисел',
  },
  {
    cardSignals: ['бесконечно мал', 'б.м.ф', 'бмф'],
    studentPatterns: [
      /стремит\w*\s+к\s*(0|нул)/i,
      /предел\s+(равен\s+|=\s*)?(0|нул)/i,
    ],
    minScore: 66,
    conceptLabel: 'Верная суть б.м.ф. (предел равен 0)',
  },
  {
    cardSignals: ['бесконечно больш', 'б.б.ф', 'ббф'],
    studentPatterns: [
      /стремит\w*\s+к\s*бесконечн/i,
      /предел\s+(равен\s+|=\s*)?бесконечн/i,
      /неограничен\w*\s+(раст|возраста|увелич)/i,
    ],
    minScore: 66,
    conceptLabel: 'Верная суть б.б.ф. (стремится к бесконечности)',
  },
  {
    cardSignals: ['непрерывн'],
    studentPatterns: [
      /предел\s+(равен|совпадает)\s+.*значен/i,
      /без\s+(разрыв|скачк|отрыва)/i,
      /односторонн\w*\s+предел\w*\s+равн/i,
    ],
    minScore: 64,
    conceptLabel: 'Верное понимание непрерывности функции',
  },
  {
    cardSignals: ['ортогональн'],
    studentPatterns: [
      /перпендикулярн/i,
      /угол\s*(равен\s*|=\s*)?90|прям\w*\s+угол/i,
      /скалярн\w*\s+(произведен\w*\s+)?(равн\w*\s+|=\s*)?(0|нул)/i,
    ],
    minScore: 68,
    conceptLabel: 'Верное понимание ортогональности',
  },
  {
    cardSignals: ['коллинеарн'],
    studentPatterns: [
      /параллельн/i,
      /на\s+одной\s+прям/i,
      /координат\w*\s+пропорциональн/i,
    ],
    minScore: 68,
    conceptLabel: 'Верное понимание коллинеарности',
  },
  {
    cardSignals: ['компланарн'],
    studentPatterns: [
      /в\s+одной\s+плоскост/i,
      /параллельн\w*\s+одной\s+плоскост/i,
      /смешанн\w*\s+(произведен\w*\s+)?(равн\w*\s+|=\s*)?(0|нул)/i,
    ],
    minScore: 68,
    conceptLabel: 'Верное понимание компланарности',
  },
  {
    cardSignals: ['невырожденн'],
    studentPatterns: [
      /(определитель|детерминант|det)\s*(не\s*равен|!=|≠)\s*(0|нул)/i,
    ],
    minScore: 68,
    conceptLabel: 'Верное условие невырожденности (det ≠ 0)',
  },
  {
    cardSignals: ['вырожденн'],
    studentPatterns: [
      /(определитель|детерминант|det)\s*(равен|=)\s*(0|нул)/i,
    ],
    minScore: 68,
    conceptLabel: 'Верное условие вырожденности (det = 0)',
  },
  {
    cardSignals: ['ссылка', 'ссылки'],
    studentPatterns: [
      /второе\s+имя|псевдоним|алиас|alias/i,
      /нельзя\s+перенаправ/i,
    ],
    minScore: 66,
    conceptLabel: 'Верное определение ссылки (псевдоним / второе имя)',
  },
  {
    cardSignals: ['указатель', 'указатели'],
    studentPatterns: [
      /хранит\s+адрес|содержит\s+адрес|переменная.*адрес/i,
    ],
    minScore: 66,
    conceptLabel: 'Верное определение указателя (хранит адрес)',
  },
  {
    cardSignals: ['стек', 'lifo'],
    studentPatterns: [
      /последн\w*\s+(приш|заш|вош).*перв\w*\s+(уш|выш)/i,
      /lifo/i,
      /с\s+одного\s+конц/i,
    ],
    minScore: 66,
    conceptLabel: 'Верный принцип стека (LIFO)',
  },
  {
    cardSignals: ['очеред', 'fifo'],
    studentPatterns: [
      /перв\w*\s+(приш|заш|вош).*перв\w*\s+(уш|выш)/i,
      /fifo/i,
      /в\s+конец.*из\s+начал/i,
    ],
    minScore: 66,
    conceptLabel: 'Верный принцип очереди (FIFO)',
  },
];

const STOP_WORDS = new Set([
  'это',
  'или',
  'для',
  'при',
  'как',
  'что',
  'где',
  'если',
  'тогда',
  'которая',
  'которые',
  'который',
  'которое',
  'которой',
  'которых',
  'используется',
  'позволяет',
  'представляет',
  'называется',
  'называют',
  'является',
  'являются',
  'такое',
  'такой',
  'такие',
  'таких',
  'такого',
  'между',
  'через',
  'после',
  'перед',
  'всегда',
  'может',
  'можно',
  'нужно',
  'быть',
  'сформулировать',
  'сформулируйте',
  'доказать',
  'докажите',
  'записать',
  'запишите',
  'дать',
  'дайте',
  'привести',
  'приведите',
  'перечислить',
  'перечислите',
  'определить',
  'определите',
  'найти',
  'найдите',
  'показать',
  'покажите',
  'вывести',
  'выведите',
  'теорема',
  'теорему',
  'теоремы',
  'свойство',
  'свойства',
  'свойствах',
  'определение',
  'определения',
  'признак',
  'критерий',
  'формула',
  'формулу',
  'формулы',
  'понятие',
  'понятия',
  'пример',
  'примеры',
  'вопрос',
  'билет',
  'ответ',
  'ответе',
  'пункт',
  'случай',
  'случае',
  'любой',
  'любая',
  'любое',
  'любых',
  'любого',
  'каждый',
  'каждая',
  'каждое',
  'каждого',
  'всякий',
  'всякая',
  'некоторый',
  'некоторая',
  'некоторое',
  'также',
  'снова',
  'опять',
  'этой',
  'этого',
  'этот',
  'этих',
  'эту',
  'иначе',
  'говоря',
  'иными',
  'словами',
  'пусть',
  'имеет',
  'имеют',
  'будет',
  'будут',
  'обратите',
  'внимание',
  'обязательно',
  'многие',
  'студенты',
  'часто',
  'забывают',
  'помните',
  'запомните',
  'важно',
  'типовой',
  'вариант',
  'балл',
  'балла',
  'утверждение',
  'следствие',
  'частности',
  'назовите',
  'укажите',
]);

/**
 * Valid 3-character technical/math acronyms and domain terms.
 * Single/double/triple variables and indices like a, b, c, e, i, x, ai, x1, c1, a1 are excluded.
 */
const ALLOWED_SHORT_TERMS = new Set([
  'фср',
  'бмф',
  'ббф',
  'ооп',
  'бнф',
  'стек',
  'дек',
  'куча',
  'ранг',
  'узел',
  'лист',
  'цикл',
  'файл',
  'new',
  'for',
  'int',
  'sin',
  'cos',
  'tan',
  'ctg',
  'log',
  'exp',
  'lim',
  'det',
  'sup',
  'inf',
]);

function normalizeWord(w: string): string {
  return w
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"“”„'`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getStem(word: string): string {
  const norm = normalizeWord(word);
  if (norm.startsWith('canon_') || norm.startsWith('formula_')) {
    return norm;
  }
  if (/^[a-z0-9_]+$/.test(norm)) {
    return norm;
  }
  if (norm.length >= 8) return norm.slice(0, 6);
  if (norm.length >= 6) return norm.slice(0, 5);
  if (norm.length >= 4) return norm.slice(0, 4);
  return norm;
}

/**
 * Canonicalizes mathematical formulas from LaTeX, plain text, and spoken Russian into unified formula tokens.
 */
export function normalizeFormulaToken(rawText: string): string[] {
  const lower = (rawText || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/−|–|—/g, '-');
  const tokens = new Set<string>();

  // 1. det A != 0 / \det A \neq 0 / определитель не равен нулю / невырожденная / \Delta != 0
  if (
    /(?:\\det|det|\|a\||\\delta|delta|Δ|дельта)\s*[a-zа-я0-9_()]*\s*(?:!=|!==|\\neq|\\ne|≠|<>)\s*0/i.test(
      lower,
    ) ||
    /(?:определител[а-я]*|детерминант[а-я]*|дельта|delta|Δ)\s+(?:матриц[а-я]*\s+)?(?:не\s+рав[а-я]+\s+(?:нулю|0)|отличен\s+от\s+нуля|!= ?0)/i.test(
      lower,
    ) ||
    /невырожденн[а-я]+/i.test(lower)
  ) {
    tokens.add('formula_det_nonzero');
  }

  // 2. det A = 0 / определитель равен нулю / вырожденная
  if (
    /(?:\\det|det|\|a\||\\delta|delta|Δ)\s*[a-zа-я0-9_()]*\s*=\s*0(?![0-9])/i.test(
      lower,
    ) ||
    /(?:определител[а-я]*|детерминант[а-я]*)\s+(?:матриц[а-я]*\s+)?рав[а-я]+\s+(?:нулю|0)/i.test(
      lower,
    ) ||
    /(?:^|\s)вырожденн[а-я]+/i.test(lower)
  ) {
    tokens.add('formula_det_zero');
  }

  // 3. rang A = rang(A|b) / критерий Кронекера — Капелли
  if (
    /(?:rang|rank|rg|\\operatorname\{rang\})\s*\(?a\)?\s*=\s*(?:rang|rank|rg|\\operatorname\{rang\})\s*(?:\(\s*a\s*(?:\||\\mid)\s*b\s*\)|\\tilde\{?a\}?|a\s*расш|ã)/i.test(
      lower,
    ) ||
    /ранг[а-я]*\s+(?:основн[а-я]*\s+)?(?:матриц[а-я]*\s+)?(?:a\s+)?рав[а-я]+\s+ранг[а-я]*\s+расширенн[а-я]*/i.test(
      lower,
    ) ||
    /ранг[а-я]*\s+основн[а-я]*\s+и\s+расширенн[а-я]*\s+(?:матриц[а-я]*\s+)?(?:равн[а-я]*|совпада[а-я]*)/i.test(
      lower,
    )
  ) {
    tokens.add('formula_kronecker_capelli');
  }

  // 4. n - r / n - rang A / размерность ФСР
  if (
    /\bn\s*-\s*(?:r|rg\s*\(?a\)?|rang\s*\(?a\)?|rank\s*\(?a\)?)\b/i.test(
      lower,
    ) ||
    /(?:числ[а-я]*\s+(?:неизвестн[а-я]*|переменн[а-я]*)\s+минус\s+ранг|эн\s+минус\s+эр|n\s+минус\s+r)/i.test(
      lower,
    )
  ) {
    tokens.add('formula_fsr_dim');
  }

  // 5. (AB)^-1 = B^-1 A^-1
  if (
    /\(\s*a\s*(?:\\cdot|\*|·)?\s*b\s*\)\s*(?:\^\{?-1\}?|⁻¹)\s*=\s*b\s*(?:\^\{?-1\}?|⁻¹)\s*(?:\\cdot|\*|·)?\s*a\s*(?:\^\{?-1\}?|⁻¹)/i.test(
      lower,
    ) ||
    /обратн[а-я]*\s+(?:матриц[а-я]*\s+)?(?:к\s+произведени[а-я]*|произведени[а-я]*)\s+[a-zа-я\s]*в\s+обратном\s+порядке/i.test(
      lower,
    ) ||
    /бэ\s+в\s+минус\s+первой\s+(?:умножить\s+на\s+|на\s+)?а\s+в\s+минус\s+первой/i.test(
      lower,
    )
  ) {
    tokens.add('formula_inv_product');
  }

  // 6. (AB)^T = B^T A^T
  if (
    /\(\s*a\s*(?:\\cdot|\*|·)?\s*b\s*\)\s*(?:\^\{?t\}?|ᵀ)\s*=\s*b\s*(?:\^\{?t\}?|ᵀ)\s*(?:\\cdot|\*|·)?\s*a\s*(?:\^\{?t\}?|ᵀ)/i.test(
      lower,
    ) ||
    /транспонирован[а-я]*\s+[a-zа-я\s]*в\s+обратном\s+порядке/i.test(lower) ||
    /бэ\s+транспонирован[а-я]*\s+(?:умножить\s+на\s+|на\s+)?а\s+транспонирован[а-я]*/i.test(
      lower,
    )
  ) {
    tokens.add('formula_transpose_product');
  }

  // 7. A^-1 = (1/det A) A* (обратная матрица через присоединённую/союзную)
  if (
    /a\s*(?:\^\{?-1\}?|⁻¹)\s*=\s*(?:1\s*\/\s*(?:det\s*\(?a\)?|\\det\s*a|\|a\||Δ|delta)|\\frac\{1\}\{(?:\\det\s*a|det\s*a|\|a\|)\})\s*(?:\\cdot|\*|·)?\s*a\s*\*?/i.test(
      lower,
    ) ||
    /(?:присоединенн[а-я]+|союзн[а-я]+|взаимн[а-я]+)\s+матриц[а-я]*[a-zа-я\s,]*(?:деленн[а-я]+|разделить)\s+на\s+(?:определител|детерминант|det)/i.test(
      lower,
    ) ||
    /алгебраическ[а-я]+\s+дополнени[а-я]*[a-zа-я\s,]*транспонирован[а-я]*[a-zа-я\s,]*(?:определител|детерминант)/i.test(
      lower,
    )
  ) {
    tokens.add('formula_inverse_adjugate');
  }

  // 8. Формулы Крамера: x_j = \Delta_j / \Delta
  if (
    /x_?\{?[ij1-9k]\}?\s*=\s*(?:\\delta|delta|Δ|дельта)_?\{?[ij1-9k]\}?\s*\/\s*(?:\\delta|delta|Δ|дельта)/i.test(
      lower,
    ) ||
    /\\frac\{\s*(?:\\delta|Δ)_?\{?[ij1-9k]\}?\s*\}\{\s*(?:\\delta|Δ)\s*\}/i.test(
      lower,
    ) ||
    /дельта\s+(?:житое|итое|житый|итый|j|i)\s+(?:разделить|делить|поделить)\s+на\s+(?:главный\s+определитель\s+)?дельта/i.test(
      lower,
    )
  ) {
    tokens.add('formula_cramer');
  }

  // 9. Ax = 0 (однородная СЛАУ) vs Ax = b (неоднородная СЛАУ)
  if (/\ba\s*[\*·]?\s*x[_^012()']*\s*=\s*(?:0|θ|нулю)\b/i.test(lower)) {
    tokens.add('formula_ax_eq_0');
  }
  if (/\ba\s*[\*·]?\s*x[_^012()']*\s*=\s*b\b/i.test(lower)) {
    tokens.add('formula_ax_eq_b');
  }
  if (
    /\b(?:rang|rank|rg|ранг)\s*\(?a\)?\s*<\s*n\b/i.test(lower) ||
    /ранг[а-я]*\s+(?:матриц[а-я]*\s+)?меньше\s+числ[а-я]*\s+неизвестн/i.test(
      lower,
    )
  ) {
    tokens.add('formula_rang_lt_n');
  }
  if (/\ba\s*[\*·]?\s*b\s*(?:!=|≠|\\neq)\s*b\s*[\*·]?\s*a\b/i.test(lower)) {
    tokens.add('formula_ab_neq_ba');
  }

  // 10. Remarkable limits & equivalents: sin x ~ x, 1 - cos x ~ x^2/2, ln(1+x) ~ x, e^x - 1 ~ x, (1+x)^a - 1 ~ ax
  if (
    /(?:\\sin|sin)\s*x\s*(?:~|\\sim|≈|=)\s*x/i.test(lower) ||
    /(?:\\sin|sin)\s*x\s*\/\s*x\s*(?:->|\\to|=)\s*1/i.test(lower) ||
    /синус\s+(?:икс\s+)?(?:эквивалент[а-я]*|разделить\s+на)\s+икс/i.test(
      lower,
    )
  ) {
    tokens.add('formula_asymp_sin');
  }
  if (
    /1\s*-\s*(?:\\cos|cos)\s*x\s*(?:~|\\sim|≈|=)\s*(?:x\^2\s*\/\s*2|\\frac\{x\^2\}\{2\})/i.test(
      lower,
    ) ||
    /(?:единиц[а-я]*|один)\s+минус\s+косинус[а-я\s]*икс\s+(?:в\s+квадрате|квадрат)\s+(?:пополам|делить\s+на\s+два|на\s+2)/i.test(
      lower,
    )
  ) {
    tokens.add('formula_asymp_cos');
  }
  if (/(?:\\ln|ln)\s*\(\s*1\s*\+\s*x\s*\)\s*(?:~|\\sim|≈|=)\s*x/i.test(lower)) {
    tokens.add('formula_asymp_ln');
  }
  if (/e\s*\^\{?x\}?\s*-\s*1\s*(?:~|\\sim|≈|=)\s*x/i.test(lower)) {
    tokens.add('formula_asymp_exp');
  }
  if (
    /\(\s*1\s*\+\s*x\s*\)\s*\^\{?(?:a|alpha|\\alpha)\}?\s*-\s*1\s*(?:~|\\sim|≈|=)\s*(?:a|alpha|\\alpha)\s*x/i.test(
      lower,
    )
  ) {
    tokens.add('formula_asymp_pow');
  }

  // 11. Lagrange, Rolle/Fermat, Continuity
  if (
    /f\s*\(\s*b\s*\)\s*-\s*f\s*\(\s*a\s*\)\s*=\s*f'\s*\(\s*[cξ]\s*\)\s*(?:\\cdot|\*|·)?\s*\(\s*b\s*-\s*a\s*\)/i.test(
      lower,
    ) ||
    /\(\s*f\s*\(\s*b\s*\)\s*-\s*f\s*\(\s*a\s*\)\s*\)\s*\/\s*\(\s*b\s*-\s*a\s*\)\s*=\s*f'\s*\(\s*[cξ]\s*\)/i.test(
      lower,
    )
  ) {
    tokens.add('formula_lagrange');
  }
  if (
    /f'\s*\(\s*(?:x_?0|[cξ])\s*\)\s*=\s*0/i.test(lower) ||
    /производн[а-я]*\s+(?:в\s+точке\s+)?равн[а-я]*\s+(?:нулю|0)/i.test(lower)
  ) {
    tokens.add('formula_rolle_fermat');
  }
  if (
    /(?:\\lim|lim)[_{}\s\\to\->x0a-z]*f\s*\(\s*x\s*\)\s*=\s*f\s*\(\s*x_?0\s*\)/i.test(
      lower,
    ) ||
    /предел\s+(?:функции\s+)?(?:в\s+точке\s+)?равен\s+значени[а-я]+\s+функции/i.test(
      lower,
    )
  ) {
    tokens.add('formula_continuity');
  }

  return Array.from(tokens);
}

/**
 * Extracts meaningful word tokens of length >= 4 (plus approved 3-letter domain terms and canonical formula tokens),
 * NEVER matching 1–2 char single letters/fragments (`a`, `b`, `c`, `e`, `i`, `ai`).
 */
function extractMeaningfulWords(
  text: string,
  excludeStems?: Set<string>,
): string[] {
  const norm = normalizeWord(text);
  const rawMatches = norm.match(/[a-zа-я0-9_]+/g) ?? [];
  const result: string[] = [];

  for (const w of rawMatches) {
    if (STOP_WORDS.has(w)) continue;

    const isCanonOrFormula =
      w.startsWith('canon_') || w.startsWith('formula_');
    const isAllowedShort = ALLOWED_SHORT_TERMS.has(w);
    const isFullWord =
      /^[а-я]{4,}$/.test(w) ||
      (/^[a-z]{4,}$/.test(w) &&
        !/^(?:math|frac|cdot|left|right|text|operatorname)$/.test(w));

    if (!isCanonOrFormula && !isAllowedShort && !isFullWord) {
      continue;
    }

    const stem = getStem(w);
    if (STOP_WORDS.has(stem)) continue;
    if (excludeStems && excludeStems.has(stem)) continue;

    result.push(w);
  }

  return result;
}

/**
 * Extracts all word stems from `card.question`.
 */
function extractQuestionStopStems(questionText: string): Set<string> {
  const norm = normalizeWord(questionText);
  const tokens = norm.match(/[a-zа-я]{3,}/g) ?? [];
  const stems = new Set<string>();
  for (const tok of tokens) {
    stems.add(tok);
    stems.add(getStem(tok));
  }
  return stems;
}

/**
 * Word-boundary token stem matcher:
 * Russian words of length >= 4 match ONLY by the start of a whole word token (`userTokens.some(t => t.startsWith(stem))`).
 * Single letters and short 1–2 char fragments NEVER match Russian word stems.
 */
function matchesUserTokenStem(
  targetWordOrStem: string,
  userTokens: string[],
  userStems: Set<string>,
): boolean {
  const stem = getStem(targetWordOrStem);
  if (!stem) return false;
  if (stem.startsWith('canon_') || stem.startsWith('formula_')) {
    return userStems.has(stem);
  }
  if (stem.length <= 2) {
    return false;
  }
  if (stem.length === 3 && !ALLOWED_SHORT_TERMS.has(stem)) {
    return false;
  }
  if (userStems.has(stem)) return true;

  for (const tok of userTokens) {
    if (tok.length <= 2) continue;
    if (tok === stem || tok === targetWordOrStem) return true;
    if (tok.length >= 4 && stem.length >= 4) {
      if (tok.startsWith(stem) || stem.startsWith(tok)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Checks whether a synonym phrase (1 or more words) matches whole tokens in `tokenList`.
 */
function phraseMatchesTokens(
  phrase: string,
  tokens: string[],
  tokenStems: Set<string>,
  excludeStems?: Set<string>,
): boolean {
  const phraseWords = extractMeaningfulWords(phrase, excludeStems);
  if (phraseWords.length === 0) return false;
  return phraseWords.every((pw) => matchesUserTokenStem(pw, tokens, tokenStems));
}

/**
 * Two-Way Math Formula ↔ Spoken Russian Canonicalizer.
 * Converts symbolic / LaTeX formulas and spoken microphone transcripts into unified semantic tokens
 * so a student can write `det A != 0` or say «определитель не равен нулю» and match identically.
 */
export function canonicalizeMathAndSpeech(rawText: string): string {
  const lower = (rawText || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/−|–|—/g, '-');

  const formulaTokens = normalizeFormulaToken(rawText);
  const extras: string[] = [...formulaTokens];

  if (formulaTokens.includes('formula_det_nonzero')) {
    extras.push('canon_det_nonzero определитель невырожденная обратима');
  }
  if (formulaTokens.includes('formula_det_zero')) {
    extras.push('canon_det_zero определитель вырожденная');
  }
  if (formulaTokens.includes('formula_kronecker_capelli')) {
    extras.push(
      'canon_kronecker_capelli ранг основной матрицы равен рангу расширенной матрицы совместна кронекера капелли',
    );
  }
  if (formulaTokens.includes('formula_fsr_dim')) {
    extras.push(
      'canon_fsr_dim число неизвестных минус ранг матрицы свободных переменных фср фундаментальная',
    );
  }
  if (formulaTokens.includes('formula_inv_product')) {
    extras.push(
      'canon_inv_reverse произведение обратных матриц обратном порядке',
    );
  }
  if (formulaTokens.includes('formula_transpose_product')) {
    extras.push(
      'canon_transpose_reverse произведение транспонированных матриц обратном порядке',
    );
  }
  if (formulaTokens.includes('formula_inverse_adjugate')) {
    extras.push(
      'canon_inverse_adjugate присоединенная союзная матрица алгебраических дополнений транспонированная деленная определитель',
    );
  }
  if (formulaTokens.includes('formula_cramer')) {
    extras.push(
      'canon_cramer формулы крамера отношение вспомогательного определителя главному определителю замена столбца свободных членов',
    );
  }
  if (formulaTokens.includes('formula_asymp_sin')) {
    extras.push(
      'canon_sin_equiv синус эквивалентен первый замечательный предел отношение синуса аргументу единице',
    );
  }
  if (formulaTokens.includes('formula_asymp_cos')) {
    extras.push(
      'canon_cos_equiv один минус косинус эквивалентен квадрат пополам',
    );
  }
  if (formulaTokens.includes('formula_lagrange')) {
    extras.push(
      'canon_lagrange приращение функции равно производной промежуточной точке умноженной длину отрезка лагранжа',
    );
  }
  if (formulaTokens.includes('formula_rolle_fermat')) {
    extras.push(
      'canon_deriv_zero производная точке равна нулю стационарная точка необходимое условие экстремума ферма ролля',
    );
  }
  if (formulaTokens.includes('formula_continuity')) {
    extras.push(
      'canon_continuity предел функции точке равен значению функции непрерывна',
    );
  }

  if (
    /\(\s*1\s*\+\s*(?:1\s*\/\s*[xn]|[xn])\s*\)\s*\^\{?(?:[xn]|1\s*\/\s*[xn])\}?/i.test(
      lower,
    ) ||
    /один\s+плюс\s+(?:одна\s+иксовая|икс)\s+в\s+степени\s+(?:икс|одна\s+иксовая)/i.test(
      lower,
    ) ||
    /неопределенност[а-я]*\s+(?:вида\s+)?(?:1|единиц[а-я]*)\s+в\s+степени\s+бесконечност/i.test(
      lower,
    )
  ) {
    extras.push(
      'canon_second_remarkable второй замечательный предел экспонента единица степени бесконечность',
    );
  }

  if (
    /(?:\\forall|∀|для\s+любого|для\s+каждого)\s*(?:\\varepsilon|\\epsilon|ε|эпсилон)\s*(?:>\s*0|больше\s+нуля)/i.test(
      lower,
    ) ||
    /(?:\\exists|∃|существует|найдется)\s*(?:\\delta|δ|дельта)\s*(?:>\s*0|больше\s+нуля)/i.test(
      lower,
    )
  ) {
    extras.push(
      'canon_eps_delta эпсилон больше нуля существует дельта больше нуля предел коши',
    );
  }

  if (
    /0\s*<\s*\|x\s*-\s*x_?0\|\s*<\s*(?:\\delta|δ|delta)/i.test(lower) ||
    /проколот[а-я]*\s+(?:дельта\s+)?окрестност[а-я]*/i.test(lower) ||
    /модул[а-я]*\s+икс\s+минус\s+икс\s+ноль\s+меньше\s+дельта\s+и\s+больше\s+нуля/i.test(
      lower,
    )
  ) {
    extras.push(
      'canon_punctured_nbhd проколотая дельта окрестность точки модуль разности строго больше нуля меньше дельта',
    );
  }

  if (
    /\bo\s*\(\s*(?:\(x\s*-\s*x_?0\)|x)\s*\^\{?[0-9n]+\}?\s*\)/i.test(lower) ||
    /о\s+мало[а-я]*\s+от\s+икс/i.test(lower)
  ) {
    extras.push(
      'canon_peano_o малое степени остаточный член форме пеано',
    );
  }

  return `${lower} ${extras.join(' ')}`.trim();
}

interface ExamTrapContradictionRule {
  id: string;
  cardSignals: string[];
  contradictionPatterns: RegExp[];
  explanation: string;
}

/**
 * Dictionary of critical exam misconceptions across Матан, Ангем РК 2, and АИП C/C++.
 */
const EXAM_TRAP_CONTRADICTIONS: ExamTrapContradictionRule[] = [
  // ==================== МАТАН ====================
  {
    id: 'matan_continuity_implies_diff',
    cardSignals: ['дифференцируем', 'непрерывн', 'производн'],
    contradictionPatterns: [
      /из\s+непрерывност[а-я]*\s+следует\s+дифференцируемост/i,
      /(?:любая|каждая|всякая)\s+непрерывн[а-я]+\s+функци[а-я]*\s+(?:является\s+)?дифференцируем/i,
      /если\s+(?:функция\s+)?непрерывн[а-я]+[,]?\s+то\s+(?:она\s+)?(?:обязательно\s+|всегда\s+)?(?:дифференцируем|имеет\s+производн)/i,
    ],
    explanation:
      'Грубая ловушка Матана: из дифференцируемости следует непрерывность, но НЕ наоборот! Контрпример: функция y = |x| непрерывна в точке x = 0, но производной в ней не имеет.',
  },
  {
    id: 'matan_fermat_sufficient',
    cardSignals: ['ферма', 'экстремум', 'стационарн', 'достаточн'],
    contradictionPatterns: [
      /(?:равенство\s+производной\s+нулю|f'\s*\(?x_?0?\)?\s*=\s*0)\s+(?:—\s*|это\s+)?достаточн[а-я]+\s+услови[а-я]+\s+экстремум/i,
      /если\s+производн[а-я]+\s+равн[а-я]+\s+(?:нулю|0)[,]?\s+то\s+(?:это\s+)?(?:всегда|обязательно|точно)\s+экстремум/i,
    ],
    explanation:
      'Ловушка теоремы Ферма: равенство f′(x₀) = 0 — это только НЕОБХОДИМОЕ, но не достаточное условие экстремума (контрпример: у функции y = x³ в точке x = 0 производная равна 0, но экстремума там нет — это точка перегиба).',
  },
  {
    id: 'matan_bounded_converges',
    cardSignals: ['ограниченн', 'сходящ', 'последовательност'],
    contradictionPatterns: [
      /(?:любая|каждая|всякая)\s+ограниченн[а-я]+\s+последовательност[а-я]*\s+(?:всегда\s+|обязательно\s+)?сходитс/i,
      /из\s+ограниченност[а-я]*\s+(?:последовательност[а-я]*\s+)?следует\s+сходимост/i,
    ],
    explanation:
      'Ловушка теории пределов: всякая сходящаяся последовательность ограничена, но обратное НЕВЕРНО! Например, последовательность xₙ = (−1)ⁿ ограничена, но предела не имеет.',
  },
  {
    id: 'matan_discontinuity_first_kind_infinite',
    cardSignals: ['разрыв', 'первого рода', '1 го рода', 'устраним'],
    contradictionPatterns: [
      /(?:разрыв[а-я]*\s+(?:первого|1(?:-го)?)\s+рода|устраним[а-я]+\s+разрыв)[a-zа-я\s,]*предел[а-я]*\s+рав[а-я]+\s+бесконечност/i,
      /если\s+(?:один\s+из\s+)?предел[а-я]*\s+бесконеч[а-я]+[,]?\s+то\s+это\s+(?:устраним[а-я]+|разрыв\s+(?:первого|1)\s+рода)/i,
    ],
    explanation:
      'Ошибка в классификации точек разрыва: для разрыва I рода (включая устранимый) ОБА односторонних предела обязаны существовать и быть КОНЕЧНЫМИ. Если хотя бы один предел бесконечен или не существует — это разрыв II рода.',
  },
  {
    id: 'matan_lhopital_any_limit',
    cardSignals: ['лопитал', 'неопределенност'],
    contradictionPatterns: [
      /правил[а-я]*\s+лопитал[а-я]*\s+можно\s+примен[а-я]+\s+без\s+неопределенност/i,
      /лопитал[а-я]*\s+работает\s+для\s+любых\s+пределов\s+дробей/i,
    ],
    explanation:
      'Ловушка правила Лопиталя — Бернулли: дифференцировать числитель и знаменатель можно ТОЛЬКО при наличии неопределённости вида 0/0 или ∞/∞.',
  },

  // ==================== АНГЕМ И ЛИНАЛ (РК 2) ====================
  {
    id: 'rk_matrix_mult_commutative',
    cardSignals: ['умножен', 'произведен', 'матриц', 'коммутатив'],
    contradictionPatterns: [
      /умножени[а-я]*\s+матриц\s+коммутативн/i,
      /матриц[а-я]*\s+(?:при\s+умножении\s+)?(?:всегда\s+)?можно\s+переставлят/i,
      /\ba\s*b\s*=\s*b\s*a\s+для\s+любых\s+матриц/i,
    ],
    explanation:
      'Критический капкан линейной алгебры: умножение матриц в общем случае НЕ коммутативно (AB ≠ BA)!',
  },
  {
    id: 'rk_singular_matrix_invertible',
    cardSignals: ['обратн', 'вырожденн', 'невырожденн', 'определител'],
    contradictionPatterns: [
      /вырожденн[а-я]+\s+матриц[а-я]*\s+имеет\s+обратн/i,
      /обратн[а-я]+\s+матриц[а-я]*\s+существует\s+(?:если|при|когда)\s+(?:определител[а-я]*\s+рав[а-я]+\s+(?:нулю|0)|det\s*a\s*=\s*0)/i,
    ],
    explanation:
      'Фундаментальная ошибка: обратная матрица A⁻¹ существует тогда и только тогда, когда матрица НЕвырождена (det A ≠ 0). При det A = 0 обратной матрицы не существует!',
  },
  {
    id: 'rk_kronecker_capelli_unequal_ranks',
    cardSignals: ['кронекер', 'капелл', 'совместн', 'ранг'],
    contradictionPatterns: [
      /систем[а-я]*\s+совместн[а-я]+[,]?\s+если\s+ранг[а-я]*\s+(?:основной\s+и\s+расширенной\s+)?не\s+равн/i,
      /ранг\s+основн[а-я]*\s+(?:меньше|больше|не\s+равен)\s+ранг[а-я]*\s+расширенн[а-я]*[a-zа-я\s,—-]*систем[а-я]*\s+совместн/i,
    ],
    explanation:
      'Ошибка в теореме Кронекера — Капелли: СЛАУ совместна тогда и только тогда, когда ранг основной матрицы РАВЕН рангу расширенной: rang A = rang(A|b).',
  },
  {
    id: 'rk_dot_vs_cross_product_type',
    cardSignals: ['скалярн', 'векторн', 'смешанн', 'произведен'],
    contradictionPatterns: [
      /скалярн[а-я]+\s+произведени[а-я]*\s+(?:—\s*|это\s+)?вектор/i,
      /векторн[а-я]+\s+произведени[а-я]*\s+(?:—\s*|это\s+|равно\s+)?(?:числ[а-я]+|скаляр)/i,
      /ортогональн[а-я]+[a-zа-я\s,]*если\s+векторн[а-я]+\s+произведени[а-я]*\s+равн[а-я]+\s+(?:нулю|0)/i,
      /коллинеарн[а-я]+[a-zа-я\s,]*если\s+скалярн[а-я]+\s+произведени[а-я]*\s+равн[а-я]+\s+(?:нулю|0)/i,
    ],
    explanation:
      'Путаница между скалярным и векторным произведением: скалярное произведение (a, b) даёт ЧИСЛО и равно 0 при ортогональности (a ⊥ b), а векторное [a, b] даёт ВЕКТОР и равно нулевому вектору при коллинеарности (a ∥ b).',
  },

  // ==================== АИП C / C++ ====================
  {
    id: 'aip_array_one_indexed',
    cardSignals: ['массив', 'индекс'],
    contradictionPatterns: [
      /индексац[а-я]*\s+(?:массив[а-я]*\s+)?(?:в\s+c(?:\+\+)?\s+)?начинается\s+с\s+(?:1|единиц)/i,
      /первый\s+элемент\s+массива\s+имеет\s+индекс\s+1/i,
    ],
    explanation:
      'В языках C и C++ индексация массивов всегда начинается с НУЛЯ: допустимые индексы от 0 до N − 1.',
  },
  {
    id: 'aip_malloc_calls_constructor',
    cardSignals: ['malloc', 'free', 'new', 'delete', 'конструктор', 'деструктор'],
    contradictionPatterns: [
      /malloc\s+вызывает\s+конструктор/i,
      /free\s+вызывает\s+деструктор/i,
      /new\s+не\s+вызывает\s+конструктор/i,
    ],
    explanation:
      'Ловушка по динамической памяти C/C++: функции C malloc() и free() работают только с «сырыми» байтами и НЕ вызывают конструкторы/деструкторы!',
  },
  {
    id: 'aip_return_local_pointer',
    cardSignals: ['указател', 'ссылк', 'локальн', 'стек', 'возврат'],
    contradictionPatterns: [
      /безопасно\s+возвращать\s+(?:указатель|ссылку)\s+на\s+локальн[а-я]+\s+переменн/i,
      /локальн[а-я]+\s+(?:автоматическ[а-я]+\s+)?переменн[а-я]+\s+(?:на\s+стеке\s+)?сохраняется\s+после\s+(?:выхода|завершения)\s+функци/i,
    ],
    explanation:
      'Критическая ошибка памяти C/C++: локальные переменные уничтожаются при выходе из функции, возврат указателя или ссылки на них создаёт висячий указатель (Dangling Pointer).',
  },
  {
    id: 'aip_no_virtual_destructor_needed',
    cardSignals: ['виртуальн', 'деструктор', 'полиморфизм', 'наследован'],
    contradictionPatterns: [
      /виртуальн[а-я]+\s+деструктор\s+не\s+(?:нужен|обязателен|требуется)\s+при\s+удалени[а-я]*\s+через\s+указатель\s+на\s+базов/i,
      /без\s+virtual\s+вызовется\s+деструктор\s+производного\s+класса\s+через\s+базовый\s+указатель/i,
    ],
    explanation:
      'Ловушка ООП C++: при удалении объекта производного класса через указатель на базовый класс без virtual-деструктора произойдёт утечка ресурсов наследника и Undefined Behavior.',
  },
  {
    id: 'aip_private_accessible_in_derived',
    cardSignals: ['private', 'protected', 'public', 'инкапсуляц', 'наследован'],
    contradictionPatterns: [
      /private\s+(?:поля|члены|методы)\s+доступны\s+(?:напрямую\s+)?в\s+(?:классе[- ]наследнике|производном\s+классе)/i,
      /к\s+private\s+можно\s+обращаться\s+снаружи\s+класса\s+без\s+friend/i,
    ],
    explanation:
      'Ошибка спецификаторов доступа C++: члены private недоступны даже в классах-наследниках (для этого используется protected).',
  },
];

/**
 * Checks the student's answer for explicit factual errors and exam-trap contradictions:
 * 1) Homogeneous (Ax = 0) vs Non-homogeneous (Ax = B) SLAE conflict
 * 2) Direct order A^-1 B^-1 or A^T B^T on matrix product inverse/transpose cards
 * 3) Replacing equivalents in sums/differences without negation
 * 4) Stack/Queue FIFO/LIFO swap, C-string comparison via ==, max = 0 initialization
 * 5) General negation polarity inversions.
 */
function detectExamContradictions(
  card: TheoryCard,
  userAnswer: string,
): string[] {
  const detected: string[] = [];
  const rawLower = (userAnswer || '').toLowerCase().replace(/ё/g, 'е');
  const questionLower = card.question.toLowerCase().replace(/ё/g, 'е');
  const thesisLower = card.keyThesis.toLowerCase().replace(/ё/g, 'е');
  const cardContext = normalizeWord(
    `${card.question} ${card.keyThesis} ${card.answerPoints.join(' ')} ${card.examTip ?? ''}`,
  );

  // 1. Homogeneous SLAE (Ax = 0) vs Non-homogeneous SLAE (Ax = B / Ax = b)
  const isHomogeneousCard =
    (/(?:^|\s)однородн[а-я]*/i.test(questionLower) &&
      !/неоднородн[а-я]*/i.test(questionLower)) ||
    (/(?:^|\s)однородн[а-я]*/i.test(thesisLower) &&
      !/неоднородн[а-я]*/i.test(thesisLower) &&
      /\ba\s*[\*·]?\s*x\s*=\s*0\b/i.test(thesisLower));

  if (isHomogeneousCard && /\ba\s*[\*·]?\s*x\s*=\s*b\b/i.test(rawLower)) {
    const hasNegationOrContrast =
      /неоднородн|не\s+явля|неверн|нельзя|не\s+выполня|не\s+работа/i.test(
        rawLower,
      );
    if (!hasNegationOrContrast) {
      detected.push(
        'Фактическая ошибка: однородная СЛАУ имеет вид Ax = 0 (нулевой столбец свободных членов), а Ax = B — это неоднородная СЛАУ, для которой сумма решений решением не является.',
      );
    }
  }

  // 2. Order of matrix product inverse (AB)^-1 or transpose (AB)^T
  const isProductInverseOrTransposeCard =
    /(?:обратн[а-я]+|транспонирован[а-я]+)[a-zа-я\s,]*произведен/i.test(
      `${questionLower} ${thesisLower}`,
    ) ||
    /\(\s*a\s*[\*·]?\s*b\s*\)\s*(?:\^\{?-1\}?|\^\{?t\}?|⁻¹|ᵀ)/i.test(
      `${questionLower} ${thesisLower} ${card.mathFormulaLatex ?? ''}`,
    );

  if (isProductInverseOrTransposeCard) {
    const writesDirectOrderFormula =
      /\ba\s*(?:\^\{?-1\}?|⁻¹)\s*(?:\\cdot|\*|·)?\s*b\s*(?:\^\{?-1\}?|⁻¹)/i.test(
        rawLower,
      ) ||
      /\ba\s*(?:\^\{?t\}?|ᵀ)\s*(?:\\cdot|\*|·)?\s*b\s*(?:\^\{?t\}?|ᵀ)/i.test(
        rawLower,
      ) ||
      /(?:обратн[а-я]+|транспонирован[а-я]+)\s+к\s+произведени[а-я]+\s+равн[а-я]+\s+произведени[а-я]+\s+в\s+(?:том\s+же|прямом)\s+порядке/i.test(
        rawLower,
      );
    const hasNotEqualGuard = /!=|!==|≠|\\neq|не\s+равн|неверн|ошибк/i.test(
      rawLower,
    );
    if (writesDirectOrderFormula && !hasNotEqualGuard) {
      detected.push(
        'Фактическая ошибка в порядке сомножителей: при обращении или транспонировании произведения матриц порядок меняется на обратный: (AB)⁻¹ = B⁻¹A⁻¹ и (AB)ᵀ = BᵀAᵀ.',
      );
    }
  }

  // 3. Replacing equivalents in a sum or difference (Matan)
  const isEquivLimitCard =
    /эквивалентн[а-я]*/i.test(`${questionLower} ${thesisLower}`) &&
    /бесконечно\s+мал|предел/i.test(cardContext);
  if (isEquivLimitCard) {
    const mentionsSumOrDiffReplacement =
      /(?:в|при)\s+(?:алгебраической\s+)?(?:сумм[а-я]+|разност[а-я]+|сложени[а-я]+|вычитани[а-я]+)/i.test(
        rawLower,
      ) && /замен[а-я]*|подстав[а-я]*|примен[а-я]*|эквивалентн/i.test(rawLower);
    const hasForbidGuard =
      /нельзя|запрещен|неверн|не\s+всегда|опасн|ошибк|только\s+в\s+произведен|кроме/i.test(
        rawLower,
      );
    if (mentionsSumOrDiffReplacement && !hasForbidGuard) {
      detected.push(
        'Фактическая ошибка: заменять бесконечно малые на эквивалентные под знаком предела безопасно только в произведении и частном (в сумме или разности при взаимном уничтожении главных членов это ведёт к ошибке).',
      );
    }
  }

  // 4. Stack / Queue (FIFO vs LIFO), C-strings == comparison, and max = 0 initialization (AIP)
  const isStackOnlyCard =
    /\bстек[а-я]*\b/i.test(questionLower) && !/очеред[а-я]*/i.test(questionLower);
  if (
    isStackOnlyCard &&
    /\bfifo\b|перв[а-я]+\s+(?:приш[а-я]+|заш[а-я]+)[a-zа-я\s,—-]*перв[а-я]+\s+(?:уш[а-я]+|выш[а-я]+)/i.test(
      rawLower,
    ) &&
    !/не\s+fifo|а\s+очеред|очеред[а-я]*\s+—?\s*fifo/i.test(rawLower)
  ) {
    detected.push(
      'Фактическая ошибка: стек работает по принципу LIFO (последним пришёл — первым ушёл), а принцип FIFO относится к очереди.',
    );
  }

  const isQueueOnlyCard =
    /\bочеред[а-я]*\b/i.test(questionLower) && !/\bстек[а-я]*\b/i.test(questionLower);
  if (
    isQueueOnlyCard &&
    /\blifo\b|последн[а-я]+\s+(?:приш[а-я]+|заш[а-я]+)[a-zа-я\s,—-]*перв[а-я]+\s+(?:уш[а-я]+|выш[а-я]+)/i.test(
      rawLower,
    ) &&
    !/не\s+lifo|а\s+стек|стек[а-я]*\s+—?\s*lifo/i.test(rawLower)
  ) {
    detected.push(
      'Фактическая ошибка: очередь работает по принципу FIFO (первым пришёл — первым ушёл), а принцип LIFO относится к стеку.',
    );
  }

  const isCStringCard = /c-строк|char\s*\*|strcmp|нуль-терминатор/i.test(
    cardContext,
  );
  if (
    isCStringCard &&
    /(?:сравн[а-я]+\s+(?:строк[а-я]*\s+)?(?:через|оператором|с\s+помощью)\s*==|\bstr1?\s*==\s*str2?\b)/i.test(
      rawLower,
    ) &&
    !/нельзя|неверн|ошибк|адрес|указател|strcmp/i.test(rawLower)
  ) {
    detected.push(
      'Фактическая ошибка: C-строки (char*) нельзя сравнивать оператором == (он сравнивает только адреса указателей, а для посимвольного сравнения используется функция strcmp).',
    );
  }

  if (
    /\bmax\s*=\s*0\b|максимум[а-я]*\s+(?:инициализир[а-я]+\s+|приравн[а-я]+\s+)?(?:нулем|нулю|0)/i.test(
      rawLower,
    ) &&
    !/нельзя|неверн|ошибк|отрицательн/i.test(rawLower)
  ) {
    detected.push(
      'Фактическая ошибка: инициализировать максимум нулём (max = 0) нельзя, так как для массива из отрицательных чисел алгоритм вернёт неверный результат (нужно брать первый элемент a[0] или INT_MIN).',
    );
  }

  // 5. Curated exam trap dictionary
  for (const rule of EXAM_TRAP_CONTRADICTIONS) {
    const relevantToCard = rule.cardSignals.some((sig) =>
      cardContext.includes(normalizeWord(sig)),
    );
    if (!relevantToCard) continue;

    if (
      rule.contradictionPatterns.some((rx) => rx.test(rawLower)) &&
      !detected.includes(rule.explanation)
    ) {
      detected.push(rule.explanation);
    }
  }

  // 6. General negation polarity inversion detector on key affirmative properties
  const polarityChecks: {
    cardMustContain: RegExp;
    cardMustNotContain: RegExp;
    studentForbiddenNegation: RegExp;
    message: string;
  }[] = [
    {
      cardMustContain: /непрерывн[а-я]+\s+на\s+отрезке/i,
      cardMustNotContain: /не\s+обязана\s+быть\s+непрерывн/i,
      studentForbiddenNegation:
        /(?:не\s+обязательно|не\s+требуется|не\s+нужна|без)\s+непрерывност/i,
      message:
        'Нарушено условие теоремы: здесь непрерывность функции на отрезке [a, b] является обязательным условием (если его отбросить, теорема перестаёт выполняться).',
    },
    {
      cardMustContain: /дифференцируем[а-я]+\s+на\s+интервале/i,
      cardMustNotContain: /не\s+дифференцируем/i,
      studentForbiddenNegation:
        /(?:не\s+обязательно|не\s+требуется|не\s+нужна|может\s+быть\s+не)\s+дифференцируем/i,
      message:
        'Нарушено условие теоремы: дифференцируемость на интервале (a, b) — строго обязательное требование.',
    },
    {
      cardMustContain: /единственн[а-я]+\s+(?:предел|решени)/i,
      cardMustNotContain: /не\s+единственн/i,
      studentForbiddenNegation:
        /(?:не\s+единственн|может\s+иметь\s+(?:два|несколько)\s+предел)/i,
      message:
        'Фактическое противоречие эталону: предел (или решение в невырожденном случае) строго ЕДИНСТВЕНЕН.',
    },
  ];

  const rawCardFull =
    `${card.question} ${card.keyThesis} ${card.answerPoints.join(' ')}`.toLowerCase();
  for (const p of polarityChecks) {
    if (
      p.cardMustContain.test(rawCardFull) &&
      !p.cardMustNotContain.test(rawCardFull) &&
      p.studentForbiddenNegation.test(rawLower) &&
      !detected.includes(p.message)
    ) {
      detected.push(p.message);
    }
  }

  return detected;
}

/**
 * Strips editorial boilerplate from `card.examTip` and builds a clean, natural follow-up question from the professor.
 */
function buildNaturalFollowUpQuestion(
  card: TheoryCard,
  detectedMistakes: string[],
  missedKeywords: string[],
  edgeCasesPct: number,
): string {
  const questionLower = card.question.toLowerCase().replace(/ё/g, 'е');
  const tipRaw = (card.examTip ?? '').trim();

  if (detectedMistakes.length > 0) {
    if (/Ax\s*=\s*B/i.test(detectedMistakes[0])) {
      return 'Уточняющий вопрос по граничным случаям: почему для однородной системы Ax = 0 сумма двух решений всегда является решением, а для неоднородной СЛАУ Ax = b (при b ≠ 0) сумма двух решений решением уже не является?';
    }
    return `Уточняющий вопрос экзаменатора на исправление ошибки: сформулируйте точное математическое условие и поясните, почему в вашем ответе возникло противоречие (${detectedMistakes[0].replace(/\.$/, '')})?`;
  }

  // If edgeCasesPct < 70% and card has examTip, ask about the essence of examTip
  if (edgeCasesPct < 70 && tipRaw) {
    if (
      (/(?:^|\s)однородн[а-я]*/i.test(questionLower) &&
        !/неоднородн[а-я]*/i.test(questionLower) &&
        /слау|систем/i.test(questionLower)) ||
      /для\s+неоднородной\s+слау\s+ax\s*=\s*b/i.test(tipRaw)
    ) {
      return 'Уточняющий вопрос по граничным случаям: сохранится ли свойство линейности решений для неоднородной СЛАУ Ax = b (при b ≠ 0), если сложить два её решения x₁ и x₂?';
    }

    const cleanedTip = tipRaw
      .replace(
        /^(?:обратите\s+внимание|на\s+экзамене\s+часто\s+спрашивают|на\s+экзамене|запомните|помните|важно|типичная\s+ошибка|ловушка(?:\s+экзамена)?|совет)\s*[:!—-]\s*/i,
        '',
      )
      .replace(
        /этот\s+вопрос\s+входит\s+в\s+типовой\s+вариант[^.!]*[.!]\s*/i,
        '',
      )
      .replace(/^(?:обязательно|не\s+забудьте)\s+/i, '')
      .replace(/[!]+$/g, '.')
      .trim();

    if (cleanedTip.endsWith('?')) {
      return `Уточняющий вопрос по граничным случаям: ${cleanedTip}`;
    }
    if (cleanedTip.length > 10) {
      const headless = cleanedTip.replace(/[.]+$/, '');
      return `Уточняющий вопрос по граничным случаям: как вы поясните и обоснуете на примере следующий нюанс — ${headless}?`;
    }
  }

  // If examTip is already disclosed (or absent), ask about the first missed point from missedKeywords
  if (missedKeywords.length > 0) {
    const cleanMissed = missedKeywords[0]
      .replace(
        /^(?:свойство|утверждение|шаг|пункт)\s*\d*\s*(?:\([^)]*\))?\s*[:.—-]?\s*/i,
        '',
      )
      .replace(/^[0-9]+[).]\s*/, '')
      .replace(/^•\s*/, '')
      .replace(/\.\.\.$/, '')
      .replace(/[.]+$/, '')
      .trim();
    return `Уточняющий вопрос экзаменатора по пропущенному пункту: раскройте подробнее и обоснуйте тезис — «${cleanMissed}».`;
  }

  return '';
}

/**
 * Multi-layer autonomous semantic evaluator for oral & written answers.
 * Strictly implements:
 * 1) Word-boundary stem matching (`userTokens`) + canonical math tokens (`userMathTokens`) + Question-Echo / Letter-Spam protection
 * 2) High score support for concise, mathematically exact formula answers (`normalizeFormulaToken`)
 * 3) True clause concept coverage without `Math.min(words.length, 5)` denominator distortion
 * 4) Reliable factual error & exam-trap detector capped at `<= 30%`
 * 5) Honest 3-scale rubric (`definitionPct`, `proofAndFormulaPct`, `edgeCasesPct` starting at 0%)
 * 6) Clean, natural professor `followUpQuestion`.
 */
export function evaluateStudentAnswer(
  card: TheoryCard,
  userAnswer: string,
): AnswerEvaluationResult {
  const rawTrimmed = (userAnswer || '').trim();
  const canonicalUser = canonicalizeMathAndSpeech(rawTrimmed);
  const cleanUser = normalizeWord(canonicalUser);

  if (!rawTrimmed || !cleanUser) {
    return {
      scorePct: 0,
      recommendedGrade: 'again',
      verdictTitle: 'В ответ тишина — рекомендуется «1 · Не помню»',
      verdictDetail:
        'Пока вы ничего не ответили. На экзамене лучше начать хотя бы своими словами: объясните суть определения, теоремы или запишите ключевую формулу.',
      matchedKeywords: [],
      missedKeywords: [],
      detectedMistakes: [],
      rubric: {
        definitionPct: 0,
        proofAndFormulaPct: 0,
        edgeCasesPct: 0,
      },
      evaluatedBy: 'local-fallback',
    };
  }

  // Step 0: Detect explicit factual contradictions & exam traps
  const detectedMistakes = detectExamContradictions(card, rawTrimmed);

  // Step 1: Separate student answer into word tokens (`userTokens`) and canonical math expressions (`userMathTokens`)
  const questionStopStems = extractQuestionStopStems(card.question);
  const userMathTokens = normalizeFormulaToken(rawTrimmed);
  const userMathSet = new Set(userMathTokens);

  // Word tokens (all meaningful words >= 4 chars or in ALLOWED_SHORT_TERMS; 1-2 char fragments are never included)
  const userAllTokens = extractMeaningfulWords(canonicalUser);
  const userAllStems = new Set(userAllTokens.map(getStem));

  // Non-question word tokens (words not present in card.question)
  const userNewTokens = extractMeaningfulWords(canonicalUser, questionStopStems);
  const userNewStems = new Set(userNewTokens.map(getStem));

  // Reference body tokens (excluding words from card.question)
  const kwObj = getCardQuizPromptAndKeyword(card);
  const fullCardTextRaw = `${card.question} ${kwObj.keyword} ${card.keyThesis} ${card.answerPoints.join(' ')} ${card.mathFormulaLatex ?? ''} ${card.codeSnippet?.code ?? ''} ${card.examTip ?? ''}`;
  const fullCardContext = normalizeWord(
    canonicalizeMathAndSpeech(fullCardTextRaw),
  );

  const referenceAnswerRaw = `${kwObj.keyword} ${card.keyThesis} ${card.answerPoints.join(' ')} ${card.mathFormulaLatex ?? ''} ${card.codeSnippet?.code ?? ''}`;
  const cardTargetFormulas = normalizeFormulaToken(referenceAnswerRaw);
  const matchedTargetFormulas = cardTargetFormulas.filter((f) =>
    userMathSet.has(f),
  );

  const referenceNewWords = extractMeaningfulWords(
    canonicalizeMathAndSpeech(referenceAnswerRaw),
    questionStopStems,
  );
  const referenceNewStems = new Set(referenceNewWords.map(getStem));

  // Count how many NEW meaningful concepts from the reference answer (outside card.question) the student named
  let newReferenceWordHits = 0;
  for (const st of userNewStems) {
    if (st.startsWith('formula_') || st.startsWith('canon_')) continue;
    if (matchesUserTokenStem(st, referenceNewWords, referenceNewStems)) {
      newReferenceWordHits++;
    } else {
      for (const grp of SYNONYM_GROUPS) {
        if (
          grp.some((g) =>
            phraseMatchesTokens(
              g,
              referenceNewWords,
              referenceNewStems,
              questionStopStems,
            ),
          ) &&
          grp.some((g) =>
            phraseMatchesTokens(
              g,
              userNewTokens,
              userNewStems,
              questionStopStems,
            ),
          )
        ) {
          newReferenceWordHits++;
          break;
        }
      }
    }
  }

  // Check raw token length distribution to catch single-letter spam (`C A B E 0 AX = B ai i`)
  const rawWhitespaceTokens = rawTrimmed
    .split(/\s+/)
    .map((t) => t.replace(/^[.,;:!?()"«»[\]{}]+|[.,;:!?()"«»[\]{}]+$/g, ''))
    .filter(Boolean);
  const shortTokensCount = rawWhitespaceTokens.filter(
    (t) => t.length <= 2,
  ).length;
  const shortTokenRatio =
    rawWhitespaceTokens.length > 0
      ? shortTokensCount / rawWhitespaceTokens.length
      : 1;

  const hasValidTargetFormula =
    matchedTargetFormulas.length > 0 && detectedMistakes.length === 0;

  // Rule 1.3: Question-Echo & Letter-Spam Protection
  // If the student only repeated words from card.question and/or typed random 1-2 char symbols
  // (new meaningful words from reference < 2 AND no valid target formula of the card):
  const isQuestionEchoOrLetterSpam =
    (newReferenceWordHits < 2 && !hasValidTargetFormula) ||
    (shortTokenRatio > 0.55 && newReferenceWordHits < 3 && !hasValidTargetFormula);

  // Only allow question words to count as auxiliary support if the student ALSO provided new concepts or target formulas
  const effectiveExcludeStems = isQuestionEchoOrLetterSpam
    ? questionStopStems
    : questionStopStems;
  const activeUserTokens = userNewTokens;
  const activeUserStems = userNewStems;

  // Step 2: Check direct conceptual equivalences & concise exact formula answers (Point 2)
  let semanticFloorScore = 0;
  const semanticHits: string[] = [];

  if (!isQuestionEchoOrLetterSpam && detectedMistakes.length === 0) {
    for (const rule of SEMANTIC_EQUIVALENCES) {
      const cardMatches = rule.cardSignals.some((sig) =>
        fullCardContext.includes(normalizeWord(sig)),
      );
      if (!cardMatches) continue;
      if (rule.studentPatterns.some((rx) => rx.test(cleanUser))) {
        semanticFloorScore = Math.max(semanticFloorScore, rule.minScore);
        semanticHits.push(rule.conceptLabel);
      }
    }

    // Concise, mathematically exact formula answer floor (Point 2.2)
    if (hasValidTargetFormula) {
      if (
        matchedTargetFormulas.length >= 2 ||
        (matchedTargetFormulas.length >= 1 && newReferenceWordHits >= 3)
      ) {
        semanticFloorScore = Math.max(semanticFloorScore, 82);
      } else if (
        matchedTargetFormulas.length >= 1 &&
        newReferenceWordHits >= 1
      ) {
        semanticFloorScore = Math.max(semanticFloorScore, 75);
      }
    }
  }

  // Step 3: Evaluate coverage of `keyThesis` and `answerPoints[i]` (Point 3 — no Math.min(words.length, 5)!)
  const allClauses = [card.keyThesis, ...card.answerPoints.slice(0, 4)];
  const matchedKeywords: string[] = [...semanticHits];
  const missedKeywords: string[] = [];
  let thesisCoverage = 0;
  let proofPointsWeightedSum = 0;
  const totalProofPoints = Math.max(1, card.answerPoints.slice(0, 4).length);

  for (let idx = 0; idx < allClauses.length; idx++) {
    const clause = allClauses[idx];
    const clauseCanon = canonicalizeMathAndSpeech(clause);
    const clauseFormulas = normalizeFormulaToken(clause);

    // Extract meaningful non-question words in this clause (fallback to all clause words only if clause has <2 non-question words)
    let clauseWords = extractMeaningfulWords(
      clauseCanon,
      effectiveExcludeStems,
    );
    const useAllTokensFallback = clauseWords.length < 2;
    if (useAllTokensFallback) {
      clauseWords = extractMeaningfulWords(clauseCanon);
    }

    const uniqueClauseStems: string[] = [];
    const seenInClause = new Set<string>();
    for (const cw of clauseWords) {
      const st = getStem(cw);
      if (!seenInClause.has(st)) {
        seenInClause.add(st);
        uniqueClauseStems.push(st);
      }
    }

    if (uniqueClauseStems.length === 0) continue;

    const tokensToCheck = useAllTokensFallback ? userAllTokens : activeUserTokens;
    const stemsToCheck = useAllTokensFallback ? userAllStems : activeUserStems;

    let hits = 0;
    for (const stem of uniqueClauseStems) {
      let matched = matchesUserTokenStem(stem, tokensToCheck, stemsToCheck);
      if (!matched) {
        for (const group of SYNONYM_GROUPS) {
          const clauseHasGroup = group.some((g) =>
            phraseMatchesTokens(
              g,
              clauseWords,
              seenInClause,
              useAllTokensFallback ? undefined : questionStopStems,
            ),
          );
          const userHasGroup =
            clauseHasGroup &&
            group.some((g) =>
              phraseMatchesTokens(
                g,
                tokensToCheck,
                stemsToCheck,
                useAllTokensFallback ? undefined : questionStopStems,
              ),
            );
          if (userHasGroup) {
            matched = true;
            break;
          }
        }
      }
      if (matched) hits++;
    }

    // Check if the clause has a canonical formula that the student wrote accurately
    const clauseFormulaMatched =
      clauseFormulas.length > 0 &&
      clauseFormulas.some((cf) => userMathSet.has(cf)) &&
      detectedMistakes.length === 0;

    // True coverage share without Math.min(words.length, 5)
    let ratio = hits / Math.max(1, uniqueClauseStems.length);
    if (clauseFormulaMatched && hits >= 1) {
      ratio = Math.max(ratio, 0.55);
    }

    const shortLabel =
      clause.length > 96
        ? `${clause.slice(0, 93).replace(/\s+\S*$/, '').trim()}...`
        : clause;

    // Point 3.3 thresholds:
    // - >= 45% (or exact formula + concept): fully disclosed -> matchedKeywords
    // - 20..44%: partial score contribution, AND placed in missedKeywords so student sees it's incomplete
    // - < 20%: 0 score contribution, placed in missedKeywords
    let clauseContribution = 0;
    if (!isQuestionEchoOrLetterSpam && ratio >= 0.45) {
      clauseContribution = Math.min(1, 0.75 + ratio * 0.35);
      matchedKeywords.push(shortLabel);
    } else if (!isQuestionEchoOrLetterSpam && ratio >= 0.2) {
      clauseContribution = ratio;
      missedKeywords.push(shortLabel);
    } else {
      clauseContribution = 0;
      missedKeywords.push(shortLabel);
    }

    if (idx === 0) {
      thesisCoverage = Math.min(1, ratio >= 0.45 ? Math.max(ratio, 0.78) : ratio >= 0.2 ? ratio : 0);
    } else {
      proofPointsWeightedSum += clauseContribution;
    }
  }

  // Step 4: Calculate 3-Layer Rubric Breakdown (Point 5)
  // 5.1: Определение (definitionPct) — percentage of disclosure of card.keyThesis
  let definitionPct = Math.min(
    100,
    Math.round(Math.max(thesisCoverage * 100, semanticFloorScore)),
  );

  // 5.2: Доказательство / Формула (proofAndFormulaPct) — average disclosure of answerPoints and target formula/code
  const avgAnswerPointsPct =
    (proofPointsWeightedSum / Math.max(1, totalProofPoints)) * 100;
  const formulaOrCodeRaw = `${card.mathFormulaLatex ?? ''} ${card.codeSnippet?.code ?? ''}`.trim();
  let formulaOrCodePct = avgAnswerPointsPct;
  if (formulaOrCodeRaw) {
    if (cardTargetFormulas.length > 0 && hasValidTargetFormula) {
      formulaOrCodePct = Math.max(
        avgAnswerPointsPct,
        Math.round(
          (matchedTargetFormulas.length / cardTargetFormulas.length) * 100,
        ),
      );
    } else {
      const codeWords = extractMeaningfulWords(
        canonicalizeMathAndSpeech(formulaOrCodeRaw),
        questionStopStems,
      );
      const uniqueCodeStems = Array.from(new Set(codeWords.map(getStem)));
      if (uniqueCodeStems.length > 0) {
        let codeHits = 0;
        for (const cst of uniqueCodeStems) {
          if (matchesUserTokenStem(cst, activeUserTokens, activeUserStems)) {
            codeHits++;
          }
        }
        formulaOrCodePct = Math.round(
          (codeHits / uniqueCodeStems.length) * 100,
        );
      }
    }
  }

  let proofAndFormulaPct = Math.min(
    100,
    Math.round(
      Math.max(
        avgAnswerPointsPct * 0.65 + formulaOrCodePct * 0.35,
        hasValidTargetFormula ? semanticFloorScore * 0.9 : 0,
      ),
    ),
  );

  // 5.3: Условия / Ловушки (edgeCasesPct) — NEVER 100% by default! Base value = 0%.
  let edgeCasesPct = 0;
  const tipWords = extractMeaningfulWords(
    canonicalizeMathAndSpeech(card.examTip ?? ''),
    questionStopStems,
  );
  const uniqueTipStems = Array.from(new Set(tipWords.map(getStem)));
  let tipHits = 0;
  for (const tst of uniqueTipStems) {
    if (matchesUserTokenStem(tst, activeUserTokens, activeUserStems)) {
      tipHits++;
    }
  }
  const tipRatio =
    uniqueTipStems.length > 0 ? tipHits / uniqueTipStems.length : 0;

  if (!isQuestionEchoOrLetterSpam && detectedMistakes.length === 0) {
    if (tipHits >= 2 && tipRatio >= 0.25) {
      // Student explicitly mentioned boundary condition / nuance from examTip -> 70..100%
      edgeCasesPct = Math.min(
        100,
        Math.round(70 + Math.min(1, tipRatio / 0.6) * 30),
      );
    } else if (definitionPct >= 75 && proofAndFormulaPct >= 70) {
      // Student didn't touch examTip, but fully and accurately disclosed the main theory -> neutral 50%
      edgeCasesPct = 50;
    } else if (tipHits === 1) {
      edgeCasesPct = 30;
    } else {
      edgeCasesPct = 0;
    }
  }

  // Step 5: Compute overall scorePct before mistake/echo caps
  const disclosedClausesCount = matchedKeywords.length - semanticHits.length;
  const disclosedClauseBonus = Math.min(20, disclosedClausesCount * 6);
  const rawCombinedScore = Math.round(
    definitionPct * 0.44 +
      proofAndFormulaPct * 0.44 +
      edgeCasesPct * 0.12 +
      disclosedClauseBonus,
  );
  let scorePct = Math.min(
    100,
    Math.max(rawCombinedScore, semanticFloorScore),
  );

  // Step 6: Apply Question-Echo / Letter-Spam guard (Point 1.3)
  if (isQuestionEchoOrLetterSpam) {
    const echoCap = newReferenceWordHits === 1 ? 12 : 0;
    scorePct = Math.min(15, echoCap);
    definitionPct = Math.min(15, echoCap);
    proofAndFormulaPct = Math.min(15, echoCap);
    edgeCasesPct = 0;

    const rubric: AnswerRubricBreakdown = {
      definitionPct,
      proofAndFormulaPct,
      edgeCasesPct,
    };

    const followUpQuestion = buildNaturalFollowUpQuestion(
      card,
      detectedMistakes,
      missedKeywords,
      edgeCasesPct,
    );

    const mistakePrefix =
      detectedMistakes.length > 0 ? `${detectedMistakes[0]} ` : '';

    return {
      scorePct,
      recommendedGrade: 'again',
      verdictTitle:
        'В ответе перечислены только слова из самого вопроса или отдельные символы без раскрытия сути.',
      verdictDetail: `${mistakePrefix}В ответе перечислены только слова из самого вопроса или отдельные символы без раскрытия сути. Сформулируйте утверждение теоремы, определение или запишите целевую математическую формулу.`,
      matchedKeywords: [],
      missedKeywords: missedKeywords.slice(0, 3),
      detectedMistakes,
      rubric,
      followUpQuestion,
      evaluatedBy: 'local-fallback',
    };
  }

  // Step 7: Apply Factual Mistake cap (Point 4.5 — scorePct <= 30%, edgeCasesPct = 0%)
  if (detectedMistakes.length > 0) {
    const prePenaltyScore = scorePct;
    scorePct = Math.min(scorePct, 28);
    definitionPct = Math.min(definitionPct, 35);
    proofAndFormulaPct = Math.min(proofAndFormulaPct, 30);
    edgeCasesPct = 0;

    const rubric: AnswerRubricBreakdown = {
      definitionPct,
      proofAndFormulaPct,
      edgeCasesPct,
    };

    const followUpQuestion = buildNaturalFollowUpQuestion(
      card,
      detectedMistakes,
      missedKeywords,
      edgeCasesPct,
    );

    const gradeOnMistake: RecallGrade =
      prePenaltyScore >= 55 && newReferenceWordHits >= 4 ? 'hard' : 'again';

    return {
      scorePct,
      recommendedGrade: gradeOnMistake,
      verdictTitle:
        gradeOnMistake === 'hard'
          ? 'Поймана ловушка экзаменатора — не выше «2 · Сложно»'
          : 'Фактическая ошибка в условии — «1 · Не помню»',
      verdictDetail: `${detectedMistakes[0]} На экзамене за такое утверждение сразу снижают балл — исправьте его в доп. вопросе ниже или сверьтесь с эталоном.`,
      matchedKeywords: matchedKeywords.slice(0, 3),
      missedKeywords: missedKeywords.slice(0, 3),
      detectedMistakes,
      rubric,
      followUpQuestion,
      evaluatedBy: 'local-fallback',
    };
  }

  const rubric: AnswerRubricBreakdown = {
    definitionPct,
    proofAndFormulaPct,
    edgeCasesPct,
  };

  const followUpQuestion = buildNaturalFollowUpQuestion(
    card,
    detectedMistakes,
    missedKeywords,
    edgeCasesPct,
  );

  if (scorePct >= 74) {
    return {
      scorePct,
      recommendedGrade: 'easy',
      verdictTitle: 'Зачтено уверенно — «4 · Легко»',
      verdictDetail:
        'Отлично! Своими словами, но саму суть, формулы и ключевые условия ты объяснил верно. На экзамене за такой ответ ставится уверенный плюс.',
      matchedKeywords: matchedKeywords.slice(0, 4),
      missedKeywords: missedKeywords.slice(0, 2),
      detectedMistakes: [],
      rubric,
      followUpQuestion,
      evaluatedBy: 'local-fallback',
    };
  }

  if (scorePct >= 48) {
    return {
      scorePct,
      recommendedGrade: 'good',
      verdictTitle: 'Суть понята верно — «3 · Хорошо»',
      verdictDetail:
        semanticHits.length > 0
          ? 'По смыслу ответ верный! Ты дал понятное определение или ключевую формулу. Для максимального балла на устной защите ответь на уточняющий вопрос ниже.'
          : 'Главная мысль верная, видно, что тему ты понимаешь. На экзамене ответ засчитывается, но можно поднять оценку до «Легко», ответив на доп. вопрос.',
      matchedKeywords: matchedKeywords.slice(0, 4),
      missedKeywords: missedKeywords.slice(0, 3),
      detectedMistakes: [],
      rubric,
      followUpQuestion,
      evaluatedBy: 'local-fallback',
    };
  }

  if (scorePct >= 22) {
    return {
      scorePct,
      recommendedGrade: 'hard',
      verdictTitle: 'Мысль в верную сторону, но неполно — «2 · Сложно»',
      verdictDetail:
        'Ты зацепил верное направление, но для уверенного ответа на экзамене не хватает полной формулировки и условий. Попробуй защитить доп. вопрос ниже.',
      matchedKeywords: matchedKeywords.slice(0, 3),
      missedKeywords: missedKeywords.slice(0, 3),
      detectedMistakes: [],
      rubric,
      followUpQuestion,
      evaluatedBy: 'local-fallback',
    };
  }

  return {
    scorePct,
    recommendedGrade: 'again',
    verdictTitle: 'Так билет пока не сдать — «1 · Не помню»',
    verdictDetail:
      'В ответе пока не раскрыта суть вопроса. Разбери главный тезис на обороте карточки и попробуй объяснить его своими словами.',
    matchedKeywords: matchedKeywords.slice(0, 2),
    missedKeywords: missedKeywords.slice(0, 3),
    detectedMistakes: [],
    rubric,
    followUpQuestion,
    evaluatedBy: 'local-fallback',
  };
}

/**
 * Calls the server-side Gemini Professor evaluator (`/api/exam/evaluate`)
 * for a strict, fair, human oral-exam assessment, falling back to `evaluateStudentAnswer` if offline or in Autonomous Mode.
 * If the local question-echo guard or factual contradiction detector triggers, it strictly enforces the local penalty.
 */
export async function evaluateStudentAnswerWithProfessor(
  card: TheoryCard,
  userAnswer: string,
): Promise<AnswerEvaluationResult> {
  const clean = userAnswer.trim();
  const localBaseline = evaluateStudentAnswer(card, clean);
  if (
    !clean ||
    getAutonomousMode() ||
    (localBaseline.detectedMistakes &&
      localBaseline.detectedMistakes.length > 0) ||
    localBaseline.verdictTitle.startsWith(
      'В ответе перечислены только слова из самого вопроса',
    )
  ) {
    return localBaseline;
  }

  try {
    const resp = await fetch('/api/exam/evaluate', {
      method: 'POST',
      headers: getGeminiHeaders(),
      body: JSON.stringify({
        card: {
          id: card.id,
          chapter: card.chapter,
          question: card.question,
          keyThesis: card.keyThesis,
          answerPoints: card.answerPoints,
          examTip: card.examTip,
          codeSnippet: card.codeSnippet,
        },
        userAnswer: clean,
      }),
    });

    if (resp.ok) {
      const data = (await resp.json()) as AnswerEvaluationResult;
      if (data && typeof data.verdictTitle === 'string') {
        return {
          ...data,
          detectedMistakes:
            data.detectedMistakes ?? localBaseline.detectedMistakes,
          rubric: data.rubric ?? localBaseline.rubric,
        };
      }
    }
  } catch {
    // Fall back to local evaluator on network error
  }

  return localBaseline;
}

export interface FollowUpEvaluationResult {
  passed: boolean;
  updatedScorePct: number;
  recommendedGrade: RecallGrade;
  professorReply: string;
}

/**
 * Evaluates a student's 1-round answer to the examiner's follow-up question (`/api/exam/followup`),
 * verifying real semantic coverage of `card.examTip` and missed points (never passing random letters or generic filler).
 */
export async function evaluateFollowUpWithProfessor(
  card: TheoryCard,
  initialAnswer: string,
  followUpQuestion: string,
  followUpAnswer: string,
  initialScorePct: number,
): Promise<FollowUpEvaluationResult> {
  const clean = followUpAnswer.trim();
  if (!clean) {
    return {
      passed: false,
      updatedScorePct: initialScorePct,
      recommendedGrade: initialScorePct >= 55 ? 'good' : 'hard',
      professorReply:
        'Ответ на дополнительный вопрос пуст — попробуйте сформулировать короткое пояснение по сути вопроса.',
    };
  }

  // 1) Must not contain a factual contradiction
  const followUpContradictions = detectExamContradictions(card, clean);
  if (followUpContradictions.length > 0) {
    return {
      passed: false,
      updatedScorePct: Math.min(initialScorePct, 30),
      recommendedGrade: 'hard',
      professorReply: `В уточнении допущена фактическая неточность: ${followUpContradictions[0]}`,
    };
  }

  // 2) Verify semantic match against card.examTip and missed points (rejecting letter spam or question echo)
  const questionStopStems = extractQuestionStopStems(card.question);
  const canonFollowUp = canonicalizeMathAndSpeech(clean);
  const studentWords = extractMeaningfulWords(canonFollowUp, questionStopStems);
  const studentStems = new Set(studentWords.map(getStem));
  const studentFormulas = normalizeFormulaToken(clean);

  const targetContext = canonicalizeMathAndSpeech(
    `${card.examTip ?? ''} ${card.answerPoints.join(' ')} ${card.mathFormulaLatex ?? ''} ${card.codeSnippet?.code ?? ''}`,
  );
  const targetWords = extractMeaningfulWords(targetContext, questionStopStems);
  const targetStems = new Set(targetWords.map(getStem));
  const targetFormulas = new Set(normalizeFormulaToken(targetContext));

  let semanticTargetHits = 0;
  for (const st of studentStems) {
    if (matchesUserTokenStem(st, targetWords, targetStems)) {
      semanticTargetHits++;
    } else {
      for (const grp of SYNONYM_GROUPS) {
        if (
          grp.some((g) =>
            phraseMatchesTokens(
              g,
              targetWords,
              targetStems,
              questionStopStems,
            ),
          ) &&
          grp.some((g) =>
            phraseMatchesTokens(
              g,
              studentWords,
              studentStems,
              questionStopStems,
            ),
          )
        ) {
          semanticTargetHits++;
          break;
        }
      }
    }
  }

  const matchedFollowUpFormula = studentFormulas.some((f) =>
    targetFormulas.has(f),
  );

  // Reject random letters or generic filler that has no real overlap with examTip / reference points
  if (semanticTargetHits < 2 && !matchedFollowUpFormula) {
    return {
      passed: false,
      updatedScorePct: initialScorePct,
      recommendedGrade:
        initialScorePct >= 50
          ? 'good'
          : initialScorePct >= 25
            ? 'hard'
            : 'again',
      professorReply:
        'В ответе пока нет ключевых понятий, формул или граничных условий, о которых спрашивалось в дополнительном вопросе. Сверьтесь с эталоном и ловушкой экзамена на обороте карточки.',
    };
  }

  if (!getAutonomousMode()) {
    try {
      const resp = await fetch('/api/exam/followup', {
        method: 'POST',
        headers: getGeminiHeaders(),
        body: JSON.stringify({
          card: {
            id: card.id,
            question: card.question,
            keyThesis: card.keyThesis,
            answerPoints: card.answerPoints,
            examTip: card.examTip,
          },
          initialAnswer,
          followUpQuestion,
          followUpAnswer: clean,
          initialScorePct,
        }),
      });

      if (resp.ok) {
        const data = (await resp.json()) as FollowUpEvaluationResult;
        if (data && typeof data.professorReply === 'string') {
          return data;
        }
      }
    } catch {
      // Graceful local fallback if server is unavailable
    }
  }

  const combinedCheck = evaluateStudentAnswer(
    card,
    `${initialAnswer} ${clean}`,
  );
  const passed =
    semanticTargetHits >= 2 ||
    (matchedFollowUpFormula && semanticTargetHits >= 1);

  const updatedScorePct = passed
    ? Math.min(100, Math.max(initialScorePct + 15, combinedCheck.scorePct))
    : initialScorePct;
  const recommendedGrade: RecallGrade =
    updatedScorePct >= 78
      ? 'easy'
      : updatedScorePct >= 50
        ? 'good'
        : updatedScorePct >= 25
          ? 'hard'
          : 'again';

  return {
    passed,
    updatedScorePct,
    recommendedGrade,
    professorReply: passed
      ? `Отлично! Уточнение по существу принято (раскрыто смысловых маркеров: ${Math.max(1, semanticTargetHits)}) — итоговая оценка повышена до «${
          recommendedGrade === 'easy'
            ? '4 · Легко'
            : recommendedGrade === 'good'
              ? '3 · Хорошо'
              : '2 · Сложно'
        }».`
      : 'В ответе пока нет ключевых терминов или условий, о которых спрашивалось в дополнительном вопросе. Сверьтесь с эталоном и ловушкой экзамена на обороте карточки.',
  };
}


