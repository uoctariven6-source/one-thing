// public/js/core/logic.js — ONE THING 공용 순수 로직 (서버 lib/state.js 와 브라우저가 함께 쓴다)
// 날짜·집중 시간 계산·스크린 타임 비교·폰 두기 연속일 등 상태와 무관한 계산만 둔다.

export const APP_NAME = 'one-thing';
export const APP_VERSION = '1.0.0';

export const DEFAULT_SETTINGS = {
  theme: 'light',
  weeklyGoalMin: 120, // 주 2시간
  monthlyGoalMin: 480, // 월 8시간
  focusDefault: 60, // 오늘의 1시간 집중 세션
};

export const SACRIFICE_PRESETS = ['수면 줄이기', '유튜브·쇼츠', '약속 줄이기', '새 게임', '드라마·예능', '주말 늦잠'];
export const PARK_SPOTS = ['다른 방', '거실 충전기', '서랍', '잠금 상자'];
export const STEP_STATUSES = ['normal', 'caution', 'bottleneck'];
export const CHECKINS = ['yes', 'some', 'no'];
export const DURATION_PRESETS = [60, 30, 25];
export const DRILL_MAX = 5;
export const WEEKS_PER_MONTH = 4; // 이 앱의 계산 규칙: 한 달 = 4주 (예: 8시간/월 → 2시간/주)
export const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'];

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidDateKey(k) {
  if (typeof k !== 'string') return false;
  const m = DATE_RE.exec(k);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** epoch ms → 'YYYY-MM-DD' (Asia/Seoul 기준) */
export function dateKeyKst(ms = Date.now()) {
  return new Date(ms + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

export function todayKst() {
  return dateKeyKst(Date.now());
}

/** 'YYYY-MM-DD' → UTC 자정 epoch ms (날짜 산수 전용) */
export function dateMs(dateKey) {
  const m = DATE_RE.exec(String(dateKey || ''));
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function addDays(dateKey, n) {
  const ms = dateMs(dateKey);
  if (!Number.isFinite(ms)) return dateKey;
  return new Date(ms + n * 86400000).toISOString().slice(0, 10);
}

/** b - a (일수). 같은 날 0 */
export function daysBetween(a, b) {
  const ma = dateMs(a), mb = dateMs(b);
  if (!Number.isFinite(ma) || !Number.isFinite(mb)) return 0;
  return Math.round((mb - ma) / 86400000);
}

/** 그 주 월요일 (월~일 주간) */
export function startOfWeek(dateKey) {
  const ms = dateMs(dateKey);
  if (!Number.isFinite(ms)) return dateKey;
  const dow = new Date(ms).getUTCDay(); // 0=일
  const back = dow === 0 ? 6 : dow - 1;
  return addDays(dateKey, -back);
}

export function weekDates(dateKey) {
  const start = startOfWeek(dateKey);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function monthKeyOf(dateKey) {
  return String(dateKey || '').slice(0, 7);
}

export function weekdayKo(dateKey) {
  const ms = dateMs(dateKey);
  if (!Number.isFinite(ms)) return '';
  return WEEKDAY_KO[new Date(ms).getUTCDay()];
}

/** 분 → "2시간", "1시간 30분", "45분", "0분" */
export function formatDuration(min) {
  const n = Math.max(0, Math.round(Number(min) || 0));
  if (n < 60) return `${n}분`;
  const h = Math.floor(n / 60), m = n % 60;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

/** 초 → "MM:SS" (100분 미만) 또는 "HH:MM:SS" (타이머 표시) */
export function formatClock(totalSec) {
  const s = Math.max(0, Math.round(Number(totalSec) || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const p = (v) => String(v).padStart(2, '0');
  if (h === 0 || (h === 1 && m < 40)) return `${p(h * 60 + m)}:${p(sec)}`;
  return `${p(h)}:${p(m)}:${p(sec)}`;
}

/** 날짜 키 → "2027.01.01" */
export function formatDateKo(dateKey) {
  const m = DATE_RE.exec(String(dateKey || ''));
  return m ? `${m[1]}.${m[2]}.${m[3]}` : '';
}

export function formatDateShort(dateKey) {
  const m = DATE_RE.exec(String(dateKey || ''));
  return m ? `${Number(m[2])}.${Number(m[3])}` : '';
}

function clampInt(v, lo, hi, dflt = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

/**
 * 시간 계산기: 작업당 소요 시간(분) × 추가 필요 횟수(월)
 * → 월 필요 시간, 주 필요 시간(월 ÷ 4), 집중 계획(주 N회 × M분)
 * 예: 240분 × 2회 = 480분/월 → 120분/주 → 주 2회 × 1시간
 */
export function focusMath(minutesPerRun, extraRunsPerMonth) {
  const perRun = clampInt(minutesPerRun, 0, 1440, 0);
  const runs = clampInt(extraRunsPerMonth, 0, 500, 0);
  const monthlyMin = perRun * runs;
  const weeklyMinExact = monthlyMin / WEEKS_PER_MONTH;
  const weeklyMin = Math.round(weeklyMinExact);
  let sessionsPerWeek = 0, perSessionMin = 0, planLabel = '—';
  if (weeklyMin > 0) {
    sessionsPerWeek = Math.max(1, Math.ceil(weeklyMin / 60));
    perSessionMin = Math.max(1, Math.round(weeklyMin / sessionsPerWeek));
    planLabel = `주 ${sessionsPerWeek}회 × ${formatDuration(perSessionMin)}`;
  }
  return {
    minutesPerRun: perRun,
    extraRunsPerMonth: runs,
    monthlyMin,
    weeklyMin,
    weeklyMinExact,
    sessionsPerWeek,
    perSessionMin,
    planLabel,
    monthlyLabel: formatDuration(monthlyMin),
    weeklyLabel: formatDuration(weeklyMin),
    formula: `${perRun}분 × ${runs}회 = ${monthlyMin}분/월 ÷ ${WEEKS_PER_MONTH}주 = ${weeklyMin}분/주`,
  };
}

/** 이번 주·이번 달 집중 시간 집계 (세션 배열 → 분/퍼센트) */
export function focusRollup(sessions, todayKey, settings = {}) {
  const weeklyGoalMin = clampInt(settings.weeklyGoalMin, 10, 5000, DEFAULT_SETTINGS.weeklyGoalMin);
  const monthlyGoalMin = clampInt(settings.monthlyGoalMin, 30, 20000, DEFAULT_SETTINGS.monthlyGoalMin);
  const weekStart = startOfWeek(todayKey);
  const weekSet = new Set(weekDates(todayKey));
  const month = monthKeyOf(todayKey);
  let weekMin = 0, monthMin = 0, weekCount = 0, totalMin = 0;
  for (const s of Array.isArray(sessions) ? sessions : []) {
    const d = s && s.date;
    const mins = Math.max(0, Math.round(Number(s && s.actualMin) || 0));
    totalMin += mins;
    if (weekSet.has(d)) { weekMin += mins; weekCount += 1; }
    if (monthKeyOf(d) === month) monthMin += mins;
  }
  const pct = (v, goal) => Math.max(0, Math.min(100, Math.round((v / Math.max(1, goal)) * 100)));
  return {
    weekStart, weekMin, monthMin, weekCount, totalMin, sessionCount: Array.isArray(sessions) ? sessions.length : 0,
    weeklyGoalMin, monthlyGoalMin,
    weekPct: pct(weekMin, weeklyGoalMin), monthPct: pct(monthMin, monthlyGoalMin),
    weekLeftMin: Math.max(0, weeklyGoalMin - weekMin), monthLeftMin: Math.max(0, monthlyGoalMin - monthMin),
  };
}

/** 이번 주 안에 기록된 세션만 (최신순 정렬 포함) */
export function sessionsInWeek(sessions, todayKey) {
  const order = new Map(weekDates(todayKey).map((d, i) => [d, i]));
  return (Array.isArray(sessions) ? sessions : [])
    .filter((s) => order.has(s.date))
    .sort((a, b) => order.get(a.date) - order.get(b.date) || String(a.startedAt || '').localeCompare(String(b.startedAt || '')));
}

/** 스크린 타임 비교: 주 필요 시간 vs 쇼츠·SNS 주 사용 시간 */
export function screenComparison(weeklyNeedMin, shortsMinPerWeek) {
  const need = Math.max(0, Math.round(Number(weeklyNeedMin) || 0));
  const shorts = clampInt(shortsMinPerWeek, 0, 10080, 0);
  const max = Math.max(need, shorts, 1);
  const needPct = Math.round((need / max) * 100);
  const shortsPct = Math.round((shorts / max) * 100);
  let message = '두 값을 입력하면 비교가 시작됩니다.';
  let ratioPct = null;
  if (need > 0 && shorts > 0) {
    ratioPct = Math.round((need / shorts) * 100);
    if (shorts > need) message = `쇼츠에 쓴 시간의 ${ratioPct}%만 이쪽으로 옮기면 됩니다.`;
    else if (shorts === need) message = '쇼츠에 쓴 시간만큼이면 이미 충분합니다.';
    else message = '이미 필요한 시간보다 쇼츠를 적게 쓰고 있습니다.';
  } else if (need > 0 && shorts === 0) {
    message = '이번 주 쇼츠·SNS 기록이 없습니다. 그대로 흘러갑니다.';
  } else if (need === 0 && shorts > 0) {
    message = '03 병목 찾기에서 시간 계산을 채우면 필요한 시간이 여기 놓입니다.';
  }
  return {
    needMin: need, shortsMin: shorts,
    needLabel: formatDuration(need), shortsLabel: formatDuration(shorts),
    needPct, shortsPct, ratioPct, max,
    diffMin: shorts - need,
    dailyNeedMin: Math.round(need / 7),
    message,
  };
}

/** 폰 두기(물리 차단) 연속일 */
export function phoneParkStreak(phonePark, todayKey) {
  const log = phonePark && typeof phonePark.log === 'object' && phonePark.log ? phonePark.log : {};
  const todayDone = Boolean(log[todayKey]);
  let cursor = todayDone ? todayKey : addDays(todayKey, -1);
  let streak = 0;
  // 비정상적으로 긴 로그를 돌지 않도록 최대 400일까지만 센다
  for (let i = 0; i < 400; i++) {
    if (log[cursor]) { streak += 1; cursor = addDays(cursor, -1); } else break;
  }
  const week = weekDates(todayKey);
  const last7 = week.map((d) => ({ date: d, done: Boolean(log[d]), weekday: weekdayKo(d), isToday: d === todayKey }));
  const weekDone = last7.filter((x) => x.done).length;
  return { streak, todayDone, last7, weekDone };
}

/** 목표 진행 일수 (시작일 포함 오늘까지, 최소 1일) */
export function goalDayCount(goal, todayKey) {
  if (!goal || !goal.startedAt) return 0;
  return Math.max(1, daysBetween(goal.startedAt, todayKey) + 1);
}

/** 병목의 최종 행동: 왜? 체인의 마지막 답 (없으면 병목 단계 제목) */
export function bottleneckAction(state) {
  const drill = state && state.bottleneck && Array.isArray(state.bottleneck.drill) ? state.bottleneck.drill : [];
  if (drill.length > 0) {
    const last = drill[drill.length - 1];
    if (last && last.answer) return { text: last.answer, source: 'drill' };
  }
  const steps = state && state.bottleneck && Array.isArray(state.bottleneck.steps) ? state.bottleneck.steps : [];
  const b = steps.find((s) => s.status === 'bottleneck');
  if (b) return { text: b.title, source: 'step' };
  return null;
}

/** 집중 세션 선택지: 최종 행동 + 병목 단계 + 주의 단계 순 */
export function actionOptions(state) {
  const opts = [];
  const seen = new Set();
  const push = (text, source) => {
    const t = String(text || '').trim();
    if (!t || seen.has(t)) return;
    seen.add(t);
    opts.push({ text: t, source });
  };
  const drill = state && state.bottleneck && Array.isArray(state.bottleneck.drill) ? state.bottleneck.drill : [];
  if (drill.length > 0) push(drill[drill.length - 1].answer, 'drill');
  for (const s of (state && state.bottleneck && state.bottleneck.steps) || []) {
    if (s.status === 'bottleneck') push(s.title, 'bottleneck');
  }
  for (const s of (state && state.bottleneck && state.bottleneck.steps) || []) {
    if (s.status === 'caution') push(s.title, 'caution');
  }
  return opts;
}

export const CHECKIN_LABEL = { yes: '예', some: '조금', no: '아니오' };
export const STATUS_LABEL = { normal: '정상', caution: '주의', bottleneck: '병목' };
