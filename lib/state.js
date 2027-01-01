// lib/state.js — ONE THING 작업공간 상태 문서(JSONB) 기본값·정규화
// 목표·이유·병목·세션 등 모든 데이터는 하나의 JSON 문서로 저장된다.
// 불변 규칙: 활성 목표는 최대 1개, '병목' 표시 단계는 최대 1개.
import {
  APP_NAME, APP_VERSION, DEFAULT_SETTINGS, STEP_STATUSES, CHECKINS, DRILL_MAX,
  todayKst, isValidDateKey, daysBetween, focusMath,
} from '../public/js/core/logic.js';

export { APP_NAME, APP_VERSION };

export function defaultBottleneck() {
  return { steps: [], drill: [], calc: { minutesPerRun: 0, extraRunsPerMonth: 0 } };
}

export function defaultReason() {
  return { surface: '', honest: '', sacrifices: [] };
}

export function defaultState() {
  return {
    schema: 1,
    settings: { ...DEFAULT_SETTINGS },
    goal: null,
    parking: [],
    archive: [],
    bottleneck: defaultBottleneck(),
    screenTime: { shortsMinPerWeek: 0 },
    phonePark: { spot: '', log: {} },
    sessions: [],
  };
}

function str(v, max = 200) {
  if (typeof v !== 'string') return '';
  // 제어 문자 제거 후 길이 제한
  return v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
}

function clampInt(v, lo, hi, dflt = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.max(lo, Math.min(hi, Math.round(n)));
}

function isoOrNow(v) {
  if (typeof v === 'string' && !Number.isNaN(Date.parse(v))) return new Date(v).toISOString();
  return new Date().toISOString();
}

function idOf(v, prefix, seen) {
  let id = typeof v === 'string' ? v.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) : '';
  if (!id || seen.has(id)) id = `${prefix}-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-3)}`;
  seen.add(id);
  return id;
}

function normalizeReason(src) {
  const s = src && typeof src === 'object' && !Array.isArray(src) ? src : {};
  const list = Array.isArray(s.sacrifices) ? s.sacrifices : [];
  const seen = new Set();
  const sacrifices = [];
  for (const raw of list) {
    const t = str(raw, 30);
    if (!t || seen.has(t)) continue;
    seen.add(t);
    sacrifices.push(t);
    if (sacrifices.length >= 12) break;
  }
  return { surface: str(s.surface, 600), honest: str(s.honest, 600), sacrifices };
}

function normalizeGoal(src, seen) {
  if (!src || typeof src !== 'object' || Array.isArray(src)) return null;
  const title = str(src.title, 80);
  if (!title) return null;
  return {
    id: idOf(src.id, 'goal', seen),
    title,
    startedAt: isValidDateKey(src.startedAt) ? src.startedAt : todayKst(),
    createdAt: isoOrNow(src.createdAt),
    reason: normalizeReason(src.reason),
  };
}

function normalizeArchiveReason(src) {
  return normalizeReason(src);
}

export function normalizeState(input) {
  const src = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const out = defaultState();
  const seen = new Set();

  // 설정
  const st = src.settings && typeof src.settings === 'object' ? src.settings : {};
  out.settings = {
    theme: st.theme === 'dark' ? 'dark' : 'light',
    weeklyGoalMin: clampInt(st.weeklyGoalMin, 10, 5000, DEFAULT_SETTINGS.weeklyGoalMin),
    monthlyGoalMin: clampInt(st.monthlyGoalMin, 30, 20000, DEFAULT_SETTINGS.monthlyGoalMin),
    focusDefault: clampInt(st.focusDefault, 5, 180, DEFAULT_SETTINGS.focusDefault),
  };

  // 활성 목표: 최대 1개
  out.goal = normalizeGoal(src.goal, seen);

  // 보류 · 포기 목록
  for (const raw of Array.isArray(src.parking) ? src.parking : []) {
    if (!raw || typeof raw !== 'object') continue;
    const title = str(raw.title, 80);
    if (!title) continue;
    out.parking.push({ id: idOf(raw.id, 'park', seen), title, createdAt: isoOrNow(raw.createdAt) });
    if (out.parking.length >= 200) break;
  }

  // 첫 성공 아카이브
  for (const raw of Array.isArray(src.archive) ? src.archive : []) {
    if (!raw || typeof raw !== 'object') continue;
    const title = str(raw.title, 80);
    if (!title) continue;
    const bn = raw.bottleneck && typeof raw.bottleneck === 'object' ? raw.bottleneck : {};
    out.archive.push({
      id: idOf(raw.id, 'arch', seen),
      title,
      startedAt: isValidDateKey(raw.startedAt) ? raw.startedAt : todayKst(),
      completedAt: isValidDateKey(raw.completedAt) ? raw.completedAt : todayKst(),
      createdAt: isoOrNow(raw.createdAt),
      days: clampInt(raw.days, 1, 9999, 1),
      reason: normalizeArchiveReason(raw.reason),
      bottleneck: {
        stepTitle: str(bn.stepTitle, 80),
        action: str(bn.action, 300),
        planLabel: str(bn.planLabel, 60),
        weeklyMin: clampInt(bn.weeklyMin, 0, 100000, 0),
        monthlyMin: clampInt(bn.monthlyMin, 0, 400000, 0),
      },
      focusMin: clampInt(raw.focusMin, 0, 1000000, 0),
    });
    if (out.archive.length >= 200) break;
  }

  // 병목 지도
  const bnSrc = src.bottleneck && typeof src.bottleneck === 'object' ? src.bottleneck : {};
  let bottleneckTaken = false;
  for (const raw of Array.isArray(bnSrc.steps) ? bnSrc.steps : []) {
    if (!raw || typeof raw !== 'object') continue;
    const title = str(raw.title, 80);
    if (!title) continue;
    let status = STEP_STATUSES.includes(raw.status) ? raw.status : 'normal';
    if (status === 'bottleneck') {
      // 병목은 딱 하나만: 이미 있으면 주의로 내린다
      if (bottleneckTaken) status = 'caution';
      else bottleneckTaken = true;
    }
    out.bottleneck.steps.push({ id: idOf(raw.id, 'step', seen), title, status, createdAt: isoOrNow(raw.createdAt) });
    if (out.bottleneck.steps.length >= 40) break;
  }
  const drillSeen = new Set();
  for (const raw of Array.isArray(bnSrc.drill) ? bnSrc.drill : []) {
    if (!raw || typeof raw !== 'object') continue;
    const answer = str(raw.answer, 400);
    if (!answer) continue;
    out.bottleneck.drill.push({ id: idOf(raw.id, 'why', drillSeen), answer, createdAt: isoOrNow(raw.createdAt) });
    if (out.bottleneck.drill.length >= DRILL_MAX) break;
  }
  const calc = bnSrc.calc && typeof bnSrc.calc === 'object' ? bnSrc.calc : {};
  out.bottleneck.calc = {
    minutesPerRun: clampInt(calc.minutesPerRun, 0, 1440, 0),
    extraRunsPerMonth: clampInt(calc.extraRunsPerMonth, 0, 500, 0),
  };

  // 스크린 타임
  const sc = src.screenTime && typeof src.screenTime === 'object' ? src.screenTime : {};
  out.screenTime = { shortsMinPerWeek: clampInt(sc.shortsMinPerWeek, 0, 10080, 0) };

  // 폰 두기
  const pp = src.phonePark && typeof src.phonePark === 'object' ? src.phonePark : {};
  const log = {};
  if (pp.log && typeof pp.log === 'object' && !Array.isArray(pp.log)) {
    const keys = Object.keys(pp.log).filter((k) => isValidDateKey(k) && pp.log[k]).sort();
    for (const k of keys.slice(-400)) log[k] = true;
  }
  out.phonePark = { spot: str(pp.spot, 40), log };

  // 집중 세션
  for (const raw of Array.isArray(src.sessions) ? src.sessions : []) {
    if (!raw || typeof raw !== 'object') continue;
    const action = str(raw.action, 120);
    if (!action) continue;
    out.sessions.push({
      id: idOf(raw.id, 'ses', seen),
      date: isValidDateKey(raw.date) ? raw.date : todayKst(),
      startedAt: isoOrNow(raw.startedAt),
      endedAt: isoOrNow(raw.endedAt || raw.startedAt),
      action,
      plannedMin: clampInt(raw.plannedMin, 1, 300, 60),
      actualMin: clampInt(raw.actualMin, 1, 300, 60),
      checkin: CHECKINS.includes(raw.checkin) ? raw.checkin : null,
      memo: str(raw.memo, 300),
      goalId: typeof raw.goalId === 'string' ? raw.goalId.slice(0, 48) : null,
    });
    if (out.sessions.length >= 5000) break;
  }

  return out;
}

/** 목표 완료 시 아카이브에 넣을 스냅샷 */
export function archiveSnapshot(state, todayKey) {
  const g = state.goal;
  if (!g) return null;
  const focusMin = state.sessions
    .filter((s) => s.goalId === g.id || (!s.goalId && s.date >= g.startedAt))
    .reduce((a, s) => a + (Number(s.actualMin) || 0), 0);
  const step = state.bottleneck.steps.find((s) => s.status === 'bottleneck');
  const lastDrill = state.bottleneck.drill[state.bottleneck.drill.length - 1];
  const fm = focusMath(state.bottleneck.calc.minutesPerRun, state.bottleneck.calc.extraRunsPerMonth);
  const days = Math.max(1, daysBetween(g.startedAt, todayKey) + 1);
  return {
    id: `arch-${Math.random().toString(36).slice(2, 10)}`,
    title: g.title,
    startedAt: g.startedAt,
    completedAt: todayKey,
    createdAt: new Date().toISOString(),
    days,
    reason: normalizeReason(g.reason),
    bottleneck: {
      stepTitle: step ? step.title : '',
      action: lastDrill ? lastDrill.answer : (step ? step.title : ''),
      planLabel: fm.planLabel,
      weeklyMin: fm.weeklyMin,
      monthlyMin: fm.monthlyMin,
    },
    focusMin,
  };
}
