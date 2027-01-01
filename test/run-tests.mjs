// test/run-tests.mjs — ONE THING 단위 + API + 정적 파일 검사 (격리 메모리 저장소)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMemoryStore } from '../lib/db.js';
import { createApp } from '../lib/app.js';
import { normalizeState, defaultState } from '../lib/state.js';
import * as L from '../public/js/core/logic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

let passed = 0, failed = 0;
const failures = [];
function check(cond, label) {
  if (cond) { passed++; console.log(`  ok  ${label}`); }
  else { failed++; failures.push(label); console.log(`  FAIL ${label}`); }
}
function eq(actual, expected, label) {
  const same = JSON.stringify(actual) === JSON.stringify(expected);
  check(same, same ? label : `${label} (got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)})`);
}

// ═════════════════════ 1. 순수 로직 ═════════════════════
console.log('\n[1] 공용 로직');
{
  const fm = L.focusMath(240, 2);
  eq([fm.monthlyMin, fm.weeklyMin, fm.sessionsPerWeek, fm.perSessionMin], [480, 120, 2, 60], 'focusMath: 240분 × 2회/월 → 월 480분 · 주 120분');
  eq([fm.planLabel, fm.monthlyLabel, fm.weeklyLabel], ['주 2회 × 1시간', '8시간', '2시간'], 'focusMath: 집중 계획 "주 2회 × 1시간"');
  eq(fm.formula, '240분 × 2회 = 480분/월 ÷ 4주 = 120분/주', 'focusMath: 계산식 문구');
  const fm0 = L.focusMath(240, 0);
  eq([fm0.monthlyMin, fm0.weeklyMin, fm0.planLabel], [0, 0, '—'], 'focusMath: 0회 → 0분 · 계획 없음');
  const fm2 = L.focusMath(90, 3);
  eq([fm2.monthlyMin, fm2.weeklyMin, fm2.sessionsPerWeek, fm2.perSessionMin, fm2.planLabel], [270, 68, 2, 34, '주 2회 × 34분'], 'focusMath: 90분 × 3회 → 주 68분 → 주 2회 × 34분');
  const fm3 = L.focusMath(45, 1);
  eq([fm3.monthlyMin, fm3.weeklyMin, fm3.planLabel], [45, 11, '주 1회 × 11분'], 'focusMath: 45분 × 1회 → 주 11분');
  const fmClamp = L.focusMath(-50, 99999);
  eq([fmClamp.minutesPerRun, fmClamp.extraRunsPerMonth, fmClamp.monthlyMin], [0, 500, 0], 'focusMath: 범위 밖 값은 안전하게 제한');
  eq([L.formatDuration(0), L.formatDuration(45), L.formatDuration(60), L.formatDuration(90), L.formatDuration(125)], ['0분', '45분', '1시간', '1시간 30분', '2시간 5분'], 'formatDuration 표기');
  eq([L.formatDuration(120), L.formatDuration(480)], ['2시간', '8시간'], 'formatDuration: 주 2시간 · 월 8시간');
  eq(L.formatClock(3600), '60:00', 'formatClock: 60분 타이머');
  eq(L.formatClock(10800), '03:00:00', 'formatClock: 3시간');
  eq(L.formatClock(59.2), '00:59', 'formatClock: 분:초');
  eq(L.addDays('2027-01-01', -1), '2026-12-31', 'addDays: 연도 경계');
  eq(L.startOfWeek('2027-01-01'), '2026-12-28', 'startOfWeek: 금요일 → 월요일(월~일 주간)');
  eq(L.startOfWeek('2027-01-03'), '2026-12-28', 'startOfWeek: 일요일은 같은 주 월요일');
  eq(L.weekDates('2027-01-01').length, 7, 'weekDates: 7일');
  eq(L.daysBetween('2026-12-29', '2027-01-01'), 3, 'daysBetween');
  eq(L.goalDayCount({ startedAt: '2026-12-29' }, '2027-01-01'), 4, 'goalDayCount: 시작일 포함 4일째');
  eq(L.goalDayCount({ startedAt: '2026-12-29' }, '2026-12-29'), 1, 'goalDayCount: 시작 당일 1일째');
}

{
  const today = '2027-01-15';
  const sessions = [
    { date: '2027-01-12', actualMin: 60 }, { date: '2027-01-15', actualMin: 30 },
    { date: '2027-01-04', actualMin: 45 }, { date: '2027-01-05', actualMin: 50 },
    { date: '2027-02-01', actualMin: 20 },
  ];
  const r = L.focusRollup(sessions, today, { weeklyGoalMin: 120, monthlyGoalMin: 480 });
  eq([r.weekMin, r.monthMin, r.totalMin, r.weekCount, r.sessionCount], [90, 185, 205, 2, 5], 'focusRollup: 주 90분 · 월 185분 (지난주·다음달 제외)');
  eq([r.weekPct, r.monthPct], [75, 39], 'focusRollup: 주 75% · 월 39%');
  eq([r.weekLeftMin, r.monthLeftMin], [30, 295], 'focusRollup: 남은 시간');
  const r2 = L.focusRollup([{ date: today, actualMin: 999 }], today, { weeklyGoalMin: 120, monthlyGoalMin: 480 });
  eq([r2.weekPct, r2.monthPct], [100, 100], 'focusRollup: 목표 초과 시 100% 상한');
  eq(L.sessionsInWeek(sessions, today).map((s) => s.date), ['2027-01-12', '2027-01-15'], 'sessionsInWeek: 이번 주만 시간순');
}

{
  const c = L.screenComparison(120, 420);
  eq([c.needLabel, c.shortsLabel, c.needPct, c.shortsPct, c.ratioPct, c.diffMin, c.dailyNeedMin], ['2시간', '7시간', 29, 100, 29, 300, 17], 'screenComparison: 주 2시간 vs 쇼츠 7시간');
  check(c.message.includes('29%'), 'screenComparison: "쇼츠의 29%만 이쪽으로 옮기면 됩니다"');
  check(L.screenComparison(120, 0).message.includes('기록이 없습니다'), 'screenComparison: 쇼츠 0분 메시지');
  check(L.screenComparison(0, 420).message.includes('시간 계산'), 'screenComparison: 필요 시간 0 → 계산기 안내');
  check(L.screenComparison(120, 60).message.includes('적게'), 'screenComparison: 이미 충분할 때 메시지');
  eq(L.screenComparison(120, 420).needPct, 29, 'screenComparison: 퍼센트 반올림');
}

{
  const today = '2027-01-01';
  const s1 = L.phoneParkStreak({ log: { '2026-12-30': true, '2026-12-31': true, '2027-01-01': true } }, today);
  eq([s1.streak, s1.todayDone, s1.weekDone, s1.last7.length], [3, true, 3, 7], 'phoneParkStreak: 오늘까지 3일 연속');
  const s2 = L.phoneParkStreak({ log: { '2026-12-30': true, '2026-12-31': true } }, today);
  eq([s2.streak, s2.todayDone], [2, false], 'phoneParkStreak: 오늘 전이면 어제까지 연속 2일');
  const s3 = L.phoneParkStreak({ log: {} }, today);
  eq([s3.streak, s3.todayDone], [0, false], 'phoneParkStreak: 기록 없음');
  eq(L.phoneParkStreak({ log: { '2026-12-31': true } }, today).last7.map((d) => d.date), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'], 'phoneParkStreak: 주간 7칸 날짜');
}

{
  const base = defaultState();
  base.goal = { id: 'g1', title: '목표', startedAt: '2026-12-29', reason: { surface: '', honest: '', sacrifices: [] } };
  base.bottleneck.steps = [
    { id: 's1', title: '기획안', status: 'bottleneck' }, { id: 's2', title: '촬영', status: 'normal' }, { id: 's3', title: '편집', status: 'caution' },
  ];
  eq(L.bottleneckAction(base).text, '기획안', 'bottleneckAction: 왜? 가 없으면 병목 단계 제목');
  base.bottleneck.drill = [{ id: 'w1', answer: '시간이 부족' }, { id: 'w2', answer: '주 2시간 확보' }];
  eq(L.bottleneckAction(base), { text: '주 2시간 확보', source: 'drill' }, 'bottleneckAction: 왜? 체인의 마지막 답이 최종 행동');
  eq(L.actionOptions(base).map((o) => o.text), ['주 2시간 확보', '기획안', '편집'], 'actionOptions: 최종 행동 → 병목 → 주의 순');
  eq(L.bottleneckAction(defaultState()), null, 'bottleneckAction: 없으면 null');
}

// ═════════════════════ 2. 상태 정규화 불변식 ═════════════════════
console.log('\n[2] 상태 정규화');
{
  const n = normalizeState({
    goal: { title: '  목표 A  ', startedAt: 'bad-date', reason: { surface: 'a', honest: 'b', sacrifices: ['수면 줄이기', '수면 줄이기', '  ', '커스텀'] } },
    bottleneck: {
      steps: [
        { id: 'a', title: 'A', status: 'bottleneck' }, { id: 'b', title: 'B', status: 'bottleneck' }, { id: 'c', title: 'C', status: 'caution' },
        { id: 'd', title: '' }, { id: 'a', title: '중복 id', status: 'normal' },
      ],
      drill: Array.from({ length: 8 }, (_, i) => ({ id: `w${i}`, answer: `답 ${i}` })),
      calc: { minutesPerRun: 99999, extraRunsPerMonth: -3 },
    },
    phonePark: { spot: '  다른 방 ', log: { '2026-12-31': true, 'bogus': true, '2027-01-02': false } },
    screenTime: { shortsMinPerWeek: -10 },
    settings: { theme: 'neon', weeklyGoalMin: 1, monthlyGoalMin: 999999, focusDefault: 999 },
    sessions: [{ action: '할 일', actualMin: 9999, plannedMin: -3, checkin: 'weird', date: 'nope' }, { action: '' }, 'bad'],
    parking: [{ title: '둘째 목표' }, { title: '   ' }],
  });
  eq(n.goal.title, '목표 A', 'normalize: 목표 제목 trim');
  eq(n.goal.startedAt, L.todayKst(), 'normalize: 잘못된 시작일 → 오늘');
  eq(n.goal.reason.sacrifices, ['수면 줄이기', '커스텀'], 'normalize: 포기 목록 중복·공백 제거');
  eq(n.bottleneck.steps.map((s) => s.status), ['bottleneck', 'caution', 'caution', 'normal'], 'normalize: 병목은 최대 1개 (나머지 주의로 강등)');
  eq(n.bottleneck.steps.length, 4, 'normalize: 빈 제목 제외 · 중복 id 재발급');
  eq(new Set(n.bottleneck.steps.map((s) => s.id)).size, 4, 'normalize: 과정 id 유일');
  eq(n.bottleneck.drill.length, L.DRILL_MAX, 'normalize: 왜? 최대 5단계');
  eq([n.bottleneck.calc.minutesPerRun, n.bottleneck.calc.extraRunsPerMonth], [1440, 0], 'normalize: 계산기 값 범위 제한');
  eq(n.phonePark.spot, '다른 방', 'normalize: 폰 자리 trim');
  eq(Object.keys(n.phonePark.log), ['2026-12-31'], 'normalize: 유효한 완료 날짜만');
  eq(n.screenTime.shortsMinPerWeek, 0, 'normalize: 스크린 타임 하한');
  eq(n.settings, { theme: 'light', weeklyGoalMin: 10, monthlyGoalMin: 20000, focusDefault: 180 }, 'normalize: 설정 기본값·범위');
  eq(n.sessions.length, 1, 'normalize: 잘못된 세션 제외');
  eq([n.sessions[0].actualMin, n.sessions[0].plannedMin, n.sessions[0].checkin], [300, 1, null], 'normalize: 세션 분·체크인 보정');
  eq(n.sessions[0].date, L.todayKst(), 'normalize: 세션 날짜 기본값');
  eq(n.parking.map((p) => p.title), ['둘째 목표'], 'normalize: 보류 목록 공백 제외');
  const empty = normalizeState(null);
  eq(empty.goal, null, 'normalize: 빈 입력 → goal null');
  eq(empty.settings.weeklyGoalMin, 120, 'normalize: 기본 주간 목표 2시간');
  eq(empty.settings.monthlyGoalMin, 480, 'normalize: 기본 월간 목표 8시간');
}

// ═════════════════════ 3. API ═════════════════════
const store = createMemoryStore();
const app = createApp(store);
const server = http.createServer(app);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

let TOKEN = null;
async function req(method, p, { token = TOKEN, body, raw = false } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(BASE + p, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers, text };
}
const today = L.todayKst();
const yesterday = L.addDays(today, -1);
const dayBefore = L.addDays(today, -2);
const old40 = L.addDays(today, -40);
const tomorrow = L.addDays(today, 1);

console.log('\n[3] 헬스 · 게스트 시작');
{
  const h = await req('GET', '/api/health', { token: null });
  check(h.status === 200 && h.data.ok === true, 'health: 200 ok');
  eq([h.data.name, h.data.version], ['one-thing', '1.0.0'], 'health: name/version');
  check(h.data.db && h.data.db.connected === true, 'health: db.connected true');
  eq(h.headers.get('cache-control'), 'no-store', 'health: Cache-Control no-store');

  const noAuth = await req('GET', '/api/state', { token: null });
  eq(noAuth.status, 401, '인증 없이 /api/state → 401');

  const g = await req('POST', '/api/auth/guest', { token: null, body: {} });
  check(g.status === 201 && /^[a-f0-9]{64}$/.test(g.data.token), 'guest: 64자리 토큰 발급');
  eq([g.data.guest, g.data.account, g.data.state.goal, g.data.state.settings.weeklyGoalMin], [true, null, null, 120], 'guest: 초기 상태');
  TOKEN = g.data.token;
  const me = await req('GET', '/api/auth/me');
  check(me.status === 200 && me.data.guest === true, 'auth/me: 게스트 확인');
  const again = await req('POST', '/api/auth/guest', { body: {} });
  check(again.status === 200 && again.data.created === false && again.data.workspace.id === g.data.workspace.id, 'guest: 기존 토큰 재사용');
}

console.log('\n[4] 01 목표 하나 · 단일 활성 목표 · 보류 목록');
{
  const bad = await req('POST', '/api/goal', { body: { title: '   ' } });
  eq(bad.status, 400, 'goal: 빈 제목 거부');
  const g1 = await req('POST', '/api/goal', { body: { title: '수학 1등급 만들기', startedAt: dayBefore } });
  check(g1.status === 201 && g1.data.parked === false && g1.data.state.goal.title === '수학 1등급 만들기', 'goal: 첫 목표가 활성 목표로');
  eq(g1.data.state.goal.startedAt, dayBefore, 'goal: 시작일 저장');
  check(g1.data.version >= 2, 'goal: 버전 증가');

  const g2 = await req('POST', '/api/goal', { body: { title: '필라테스 매일 가기' } });
  check(g2.status === 200 && g2.data.parked === true, 'goal: 두 번째 목표는 parked=true');
  eq(g2.data.state.goal.title, '수학 1등급 만들기', 'goal: 활성 목표는 그대로 1개');
  eq(g2.data.state.parking.map((p) => p.title), ['필라테스 매일 가기'], 'goal: 두 번째 목표는 보류 · 포기 목록으로');
  check(g2.data.parkingItem.id.startsWith('park_'), 'goal: 보류 항목 id');

  const g3 = await req('POST', '/api/goal', { body: { title: '방 정리' } });
  eq(g3.data.state.parking.length, 2, 'goal: 보류 목록 2개');
  eq(g3.data.state.goal.title, '수학 1등급 만들기', 'goal: 여전히 활성 목표 1개');

  const p = await req('PATCH', '/api/goal', { body: { title: '수능 수학 1등급' } });
  eq(p.status, 200, 'goal: 제목 수정 200');
  eq(p.data.state.goal.title, '수능 수학 1등급', 'goal: 제목 수정 반영');
  const badPatch = await req('PATCH', '/api/goal', { body: { title: '' } });
  eq(badPatch.status, 400, 'goal: 빈 제목 수정 거부');

  const parkId = g3.data.state.parking[0].id;
  const promo = await req('POST', `/api/parking/${parkId}/promote`, { body: {} });
  eq(promo.status, 409, 'parking: 활성 목표가 있으면 꺼내기 409 goal_active');
  const del = await req('DELETE', `/api/parking/${parkId}`, { body: {} });
  check(del.status === 200 && del.data.state.parking.length === 1, 'parking: 보류 항목 삭제');
  const del404 = await req('DELETE', `/api/parking/${parkId}`, { body: {} });
  eq(del404.status, 404, 'parking: 없는 항목 삭제 404');
}

console.log('\n[5] 02 솔직한 이유');
{
  const r = await req('PUT', '/api/reason', { body: { surface: '좋은 대학에 가고 싶어서', honest: '인정받고 싶다', sacrifices: ['수면 줄이기', '유튜브·쇼츠', '수면 줄이기', '  SNS 30분 이하  '] } });
  check(r.status === 200, 'reason: 저장 200');
  eq(r.data.state.goal.reason.surface, '좋은 대학에 가고 싶어서', 'reason: 표면 이유 저장');
  eq(r.data.state.goal.reason.honest, '인정받고 싶다', 'reason: 솔직한 이유 저장');
  eq(r.data.state.goal.reason.sacrifices, ['수면 줄이기', '유튜브·쇼츠', 'SNS 30분 이하'], 'reason: 포기 목록 중복 제거·trim');
  const g = await req('GET', '/api/state');
  eq(g.data.state.goal.reason.honest, '인정받고 싶다', 'reason: 재조회해도 유지(영속)');
  const badT = await req('PUT', '/api/reason', { body: { honest: 123 } });
  eq(badT.status, 400, 'reason: 문자열이 아니면 400');
  const badS = await req('PUT', '/api/reason', { body: { sacrifices: '수면' } });
  eq(badS.status, 400, 'reason: 포기 목록 배열 아니면 400');
}

console.log('\n[6] 03 병목 찾기 · 과정 · 단일 병목 · 왜? · 계산기');
{
  const s1 = await req('POST', '/api/steps', { body: { title: '기획안 쓰기' } });
  const s2 = await req('POST', '/api/steps', { body: { title: '촬영하기' } });
  const s3 = await req('POST', '/api/steps', { body: { title: '편집하기' } });
  check(s1.status === 201 && s2.status === 201 && s3.status === 201, 'steps: 과정 3개 추가');
  eq(s3.data.state.bottleneck.steps.map((s) => s.status), ['normal', 'normal', 'normal'], 'steps: 기본 상태 normal');
  const id1 = s1.data.step.id, id2 = s2.data.step.id, id3 = s3.data.step.id;
  eq((await req('POST', '/api/steps', { body: { title: '' } })).status, 400, 'steps: 빈 과정 거부');

  let p = await req('PATCH', `/api/steps/${id1}`, { body: { status: 'bottleneck' } });
  eq(p.data.state.bottleneck.steps.find((s) => s.id === id1).status, 'bottleneck', 'steps: 기획안을 병목으로');
  p = await req('PATCH', `/api/steps/${id2}`, { body: { status: 'bottleneck' } });
  eq(p.data.state.bottleneck.steps.map((s) => s.status), ['caution', 'bottleneck', 'normal'], 'steps: 두 번째 병목 선택 시 이전 병목 → 주의');
  eq(p.data.state.bottleneck.steps.filter((s) => s.status === 'bottleneck').length, 1, 'steps: 병목은 항상 1개');
  p = await req('PATCH', `/api/steps/${id3}`, { body: { status: 'caution' } });
  eq(p.data.state.bottleneck.steps.find((s) => s.id === id3).status, 'caution', 'steps: 주의 상태');
  eq((await req('PATCH', `/api/steps/${id3}`, { body: { status: 'bogus' } })).status, 400, 'steps: 잘못된 상태 400');
  eq((await req('PATCH', '/api/steps/nope', { body: { status: 'normal' } })).status, 404, 'steps: 없는 과정 404');
  p = await req('PATCH', `/api/steps/${id2}`, { body: { title: '촬영 준비' } });
  eq(p.data.state.bottleneck.steps.find((s) => s.id === id2).title, '촬영 준비', 'steps: 제목 수정');
  p = await req('PATCH', `/api/steps/${id2}`, { body: { status: 'bottleneck' } });
  p = await req('DELETE', `/api/steps/${id3}`, { body: {} });
  eq(p.data.state.bottleneck.steps.length, 2, 'steps: 과정 삭제');
  eq((await req('DELETE', `/api/steps/${id3}`, { body: {} })).status, 404, 'steps: 이미 지운 과정 404');

  const answers = ['시간이 부족하다', '한 편에 4시간이 걸린다', '2편을 더 쓰려면 월 8시간이 필요하다', '주 2시간을 확보해야 한다', '주말 오전 2시간을 비운다'];
  let last = null;
  for (const a of answers) {
    last = await req('POST', '/api/drill', { body: { answer: a } });
    check(last.status === 201, `drill: "${a}" 추가`);
  }
  eq(last.data.state.bottleneck.drill.length, 5, 'drill: 5단계 저장');
  const sixth = await req('POST', '/api/drill', { body: { answer: '여섯 번째' } });
  eq(sixth.status, 400, 'drill: 6단계째는 400 drill_limit');
  eq(sixth.data.code, 'drill_limit', 'drill: 코드 drill_limit');
  eq((await req('POST', '/api/drill', { body: { answer: '  ' } })).status, 400, 'drill: 빈 답 거부');
  const did = last.data.drill.id;
  const pd = await req('PATCH', `/api/drill/${did}`, { body: { answer: '주말 오전 2시간 확보' } });
  eq(pd.data.state.bottleneck.drill[4].answer, '주말 오전 2시간 확보', 'drill: 답 수정');
  const dd = await req('DELETE', `/api/drill/${did}`, { body: {} });
  eq(dd.data.state.bottleneck.drill.length, 4, 'drill: 답 삭제');
  eq((await req('DELETE', '/api/drill/nope', { body: {} })).status, 404, 'drill: 없는 답 404');

  const calc = await req('PUT', '/api/calc', { body: { minutesPerRun: 240, extraRunsPerMonth: 2 } });
  check(calc.status === 200, 'calc: 저장 200');
  eq([calc.data.result.monthlyMin, calc.data.result.weeklyMin, calc.data.result.planLabel], [480, 120, '주 2회 × 1시간'], 'calc: 240분 × 2회 → 월 8시간 · 주 2시간 · 주 2회 × 1시간');
  eq(calc.data.state.bottleneck.calc, { minutesPerRun: 240, extraRunsPerMonth: 2 }, 'calc: 상태에 저장');
  const calc2 = await req('PUT', '/api/calc', { body: { minutesPerRun: 120 } });
  eq([calc2.data.result.monthlyMin, calc2.data.result.planLabel], [240, '주 1회 × 1시간'], 'calc: 한 필드만 바꿔도 기존 값 유지');
  eq((await req('PUT', '/api/calc', { body: { minutesPerRun: -10 } })).status, 400, 'calc: 음수 400');
  eq((await req('PUT', '/api/calc', { body: { extraRunsPerMonth: 'abc' } })).status, 400, 'calc: 문자 400');
  const calcBack = await req('PUT', '/api/calc', { body: { minutesPerRun: 240, extraRunsPerMonth: 2 } });
  eq(calcBack.data.result.weeklyMin, 120, 'calc: 다시 240×2 → 주 120분');
}

console.log('\n[7] 04 환경 · 스크린 타임 · 폰 두기');
{
  const st = await req('PUT', '/api/screen-time', { body: { shortsMinPerWeek: 420 } });
  check(st.status === 200, 'screen-time: 저장 200');
  eq([st.data.comparison.needLabel, st.data.comparison.shortsLabel, st.data.comparison.needPct], ['2시간', '7시간', 29], 'screen-time: 주 2시간 vs 쇼츠 7시간 (29%)');
  check(st.data.comparison.message.includes('29%'), 'screen-time: 비교 문구');
  eq((await req('PUT', '/api/screen-time', { body: { shortsMinPerWeek: -1 } })).status, 400, 'screen-time: 음수 400');
  eq((await req('PUT', '/api/screen-time', { body: { shortsMinPerWeek: 99999 } })).status, 400, 'screen-time: 한 주 초과 400');

  const sp = await req('PUT', '/api/phone-park', { body: { spot: '다른 방' } });
  eq(sp.data.state.phonePark.spot, '다른 방', 'phone-park: 폰 자리 저장');
  let c = await req('PUT', '/api/phone-park/check', { body: { date: dayBefore, done: true } });
  eq(c.data.streak.streak, 0, 'phone-park: 이틀 전만 체크하면 연속 0');
  c = await req('PUT', '/api/phone-park/check', { body: { date: yesterday, done: true } });
  eq([c.data.streak.streak, c.data.streak.todayDone], [2, false], 'phone-park: 어제·그제 체크 → 연속 2일');
  c = await req('PUT', '/api/phone-park/check', { body: { done: true } });
  eq([c.data.streak.streak, c.data.streak.todayDone], [3, true], 'phone-park: 오늘 체크 → 연속 3일');
  c = await req('PUT', '/api/phone-park/check', { body: { date: today, done: false } });
  eq([c.data.streak.streak, c.data.streak.todayDone], [2, false], 'phone-park: 오늘 체크 취소 → 어제까지 2일');
  eq((await req('PUT', '/api/phone-park/check', { body: { date: tomorrow, done: true } })).status, 400, 'phone-park: 미래 날짜 400');
  eq((await req('PUT', '/api/phone-park/check', { body: { date: 'bad', done: true } })).status, 400, 'phone-park: 잘못된 날짜 400');
  await req('PUT', '/api/phone-park/check', { body: { done: true } });
}

console.log('\n[8] 집중 세션 · 주/월 집계');
{
  const badA = await req('POST', '/api/sessions', { body: { action: ' ', plannedMin: 60, actualMin: 60 } });
  eq(badA.status, 400, 'sessions: 빈 행동 400');
  const badC = await req('POST', '/api/sessions', { body: { action: '할 일', checkin: 'maybe' } });
  eq(badC.status, 400, 'sessions: 잘못된 체크인 400');
  const badD = await req('POST', '/api/sessions', { body: { action: '할 일', date: tomorrow } });
  eq(badD.status, 400, 'sessions: 미래 날짜 400');
  const badM = await req('POST', '/api/sessions', { body: { action: '할 일', actualMin: 0 } });
  eq(badM.status, 400, 'sessions: 0분 400');

  const s1 = await req('POST', '/api/sessions', { body: { action: '기획안 1편 쓰기', plannedMin: 60, actualMin: 60, checkin: 'some', memo: '초안 완성', date: today } });
  check(s1.status === 201, 'sessions: 오늘 60분 기록 201');
  eq([s1.data.session.checkin, s1.data.session.memo, s1.data.session.actualMin], ['some', '초안 완성', 60], 'sessions: 체크인 · 메모 · 실제 시간 저장');
  check(s1.data.session.goalId && s1.data.session.goalId === s1.data.state.goal.id, 'sessions: 현재 목표 id 연결');
  eq([s1.data.rollup.weekMin, s1.data.rollup.monthMin, s1.data.rollup.weekPct, s1.data.rollup.monthPct], [60, 60, 50, 13], 'sessions: 주 60분(50%) · 월 60분(13%)');

  const s2 = await req('POST', '/api/sessions', { body: { action: '기획안 2편 쓰기', plannedMin: 30, actualMin: 30, checkin: 'yes', date: yesterday } });
  eq([s2.data.rollup.weekMin, s2.data.rollup.weekPct], [90, 75], 'sessions: 어제 30분 합산 → 주 90분 75%');

  const s3 = await req('POST', '/api/sessions', { body: { action: '오래된 연습', plannedMin: 45, actualMin: 45, checkin: 'no', date: old40 } });
  check(s3.data.rollup.weekMin === 90 && s3.data.rollup.sessionCount === 3, 'sessions: 40일 전 세션은 주간에 미포함');
  eq(s3.data.rollup.totalMin, 135, 'sessions: 전체 누적 135분');

  const del = await req('DELETE', `/api/sessions/${s2.data.session.id}`, { body: {} });
  eq([del.data.rollup.weekMin, del.data.rollup.weekPct], [60, 50], 'sessions: 삭제 후 주 60분 50%');
  eq((await req('DELETE', '/api/sessions/nope', { body: {} })).status, 404, 'sessions: 없는 세션 404');
}

console.log('\n[9] 설정 · 상태 문서 · 충돌 · 내보내기/가져오기');
{
  const t = await req('PUT', '/api/settings', { body: { theme: 'dark' } });
  eq(t.data.state.settings.theme, 'dark', 'settings: 다크 테마 저장');
  eq((await req('PUT', '/api/settings', { body: { theme: 'neon' } })).status, 400, 'settings: 잘못된 테마 400');
  const w = await req('PUT', '/api/settings', { body: { weeklyGoalMin: 240, focusDefault: 30 } });
  eq([w.data.state.settings.weeklyGoalMin, w.data.state.settings.focusDefault], [240, 30], 'settings: 주간 목표 4시간 · 기본 세션 30분');
  eq((await req('PUT', '/api/settings', { body: { weeklyGoalMin: 5 } })).status, 400, 'settings: 주간 목표 하한 400');
  await req('PUT', '/api/settings', { body: { weeklyGoalMin: 120, focusDefault: 60 } });

  const cur = await req('GET', '/api/state');
  const v = cur.data.version;
  const stale = await req('PUT', '/api/state', { body: { state: cur.data.state, baseVersion: v - 1 } });
  eq(stale.status, 409, 'state: 오래된 baseVersion → 409 conflict');
  eq(stale.data.code, 'conflict', 'state: 코드 conflict');
  check(stale.data.version === v && stale.data.state, 'state: 409 응답에 최신 버전·상태 포함');
  const okPut = await req('PUT', '/api/state', { body: { state: cur.data.state, baseVersion: v } });
  eq([okPut.status, okPut.data.version], [200, v + 1], 'state: 최신 baseVersion → 저장 200');

  const ex = await req('GET', '/api/export/json');
  check(ex.status === 200 && ex.headers.get('content-type').includes('application/json'), 'export: JSON 응답');
  check(ex.headers.get('content-disposition').includes('one-thing-backup.json'), 'export: 파일명 one-thing-backup.json');
  const parsed = JSON.parse(ex.text);
  eq([parsed.app, parsed.version, parsed.state.goal.title], ['one-thing', '1.0.0', '수능 수학 1등급'], 'export: 앱·버전·상태 포함');

  const imported = await req('POST', '/api/import', { body: { state: { goal: { title: '가져온 목표', startedAt: today }, bottleneck: { steps: [{ title: 'A', status: 'bottleneck' }, { title: 'B', status: 'bottleneck' }] } } } });
  check(imported.status === 200 && imported.data.state.goal.title === '가져온 목표', 'import: 가져온 목표로 교체');
  eq(imported.data.state.bottleneck.steps.map((s) => s.status), ['bottleneck', 'caution'], 'import: 가져온 상태도 병목 1개로 정규화');
  eq(imported.data.state.sessions.length, 0, 'import: 문서 전체 교체');
  eq((await req('POST', '/api/import', { body: { state: [1, 2, 3] } })).status, 400, 'import: 배열 거부');

  // 원래 상태로 복원(이후 테스트 위해)
  const restore = await req('POST', '/api/import', { body: { state: parsed.state } });
  check(restore.status === 200 && restore.data.state.goal.title === '수능 수학 1등급' && restore.data.state.sessions.length === 2, 'import: 백업 복원');
}

console.log('\n[10] 목표 완료 · 아카이브 · 보류 목록 꺼내기');
{
  const before = await req('GET', '/api/state');
  const sid = before.data.state.goal.id;
  const goalFocus = before.data.state.sessions.filter((s) => s.goalId === sid).reduce((a, s) => a + s.actualMin, 0);
  const comp = await req('POST', '/api/goal/complete', { body: {} });
  check(comp.status === 200, 'complete: 200');
  check(comp.data.state.goal === null, 'complete: 활성 목표 비워짐 → 다음 목표 가능');
  const arch = comp.data.state.archive[0];
  eq(arch.title, '수능 수학 1등급', 'archive: 완료 목표가 첫 성공 아카이브로');
  eq(arch.reason.honest, '인정받고 싶다', 'archive: 솔직한 이유 스냅샷');
  eq([arch.bottleneck.planLabel, arch.bottleneck.weeklyMin], ['주 2회 × 1시간', 120], 'archive: 집중 계획 스냅샷');
  eq(arch.focusMin, goalFocus, 'archive: 목표 기간 집중 시간 합계');
  eq(arch.days, 3, 'archive: 시작일(2일 전)부터 오늘까지 3일');
  eq(comp.data.state.bottleneck.steps.length, 0, 'complete: 병목 지도 새로 시작');
  eq((await req('POST', '/api/goal/complete', { body: {} })).status, 409, 'complete: 목표 없을 때 409');
  eq((await req('PUT', '/api/reason', { body: { surface: 'x' } })).status, 409, 'reason: 목표 없을 때 409');
  eq((await req('POST', '/api/steps', { body: { title: 'x' } })).status, 409, 'steps: 목표 없을 때 409');

  const parkId = comp.data.state.parking[0].id;
  const promo = await req('POST', `/api/parking/${parkId}/promote`, { body: {} });
  check(promo.status === 201 && promo.data.state.goal.title === '방 정리', 'promote: 보류 목록에서 다음 목표로 꺼내기');
  eq(promo.data.state.parking.length, 0, 'promote: 보류 목록에서 제거');
  const ab = await req('POST', '/api/goal/abandon', { body: {} });
  check(ab.status === 200 && ab.data.state.goal === null && ab.data.state.parking[0].title === '방 정리', 'abandon: 잠시 내려놓기 → 보류 목록');
  const g = await req('POST', '/api/goal', { body: { title: '다시 시작하는 목표' } });
  check(g.status === 201 && g.data.state.goal.title === '다시 시작하는 목표', 'goal: 새 목표 시작 가능');
}

console.log('\n[11] 계정 · scrypt · 게스트 업그레이드');
{
  const g = await req('POST', '/api/auth/guest', { token: null, body: {} });
  const gt = g.data.token;
  await req('POST', '/api/goal', { token: gt, body: { title: '게스트가 정한 목표' } });
  await req('PUT', '/api/reason', { token: gt, body: { honest: '비밀스러운 진짜 이유' } });
  const beforeWs = g.data.workspace.id;

  eq((await req('POST', '/api/auth/signup', { token: gt, body: { username: 'Ab', password: 'secret1234' } })).status, 400, 'signup: 짧은 아이디 400');
  eq((await req('POST', '/api/auth/signup', { token: gt, body: { username: 'seunghun', password: '123' } })).status, 400, 'signup: 짧은 비밀번호 400');

  const su = await req('POST', '/api/auth/signup', { token: gt, body: { username: 'SeungHun', password: 'secret-1234' } });
  check(su.status === 201 && su.data.upgraded === true, 'signup: 게스트 작업 공간이 계정으로 업그레이드');
  eq(su.data.account.username, 'SeungHun', 'signup: 계정 정보');
  eq(su.data.workspace.id, beforeWs, 'signup: 같은 작업 공간 id 유지');
  eq(su.data.state.goal.title, '게스트가 정한 목표', 'signup: 게스트 목표 그대로 유지');
  eq(su.data.state.goal.reason.honest, '비밀스러운 진짜 이유', 'signup: 게스트 이유 그대로 유지');
  check(/^[a-f0-9]{64}$/.test(su.data.token) && su.data.token !== gt, 'signup: 새 세션 토큰 발급');
  const acc = await store.findAccountByUsernameKey('seunghun');
  check(acc && acc.pass_hash !== 'secret-1234' && acc.pass_hash.length === 128, 'scrypt: 비밀번호 원문이 아닌 64B 해시(128 hex)');
  check(acc && /^[a-f0-9]{32}$/.test(acc.pass_salt), 'scrypt: 16B 솔트(32 hex)');
  eq(acc.pass_hash, (await import('node:crypto')).scryptSync('secret-1234', acc.pass_salt, 64).toString('hex'), 'scrypt: 같은 솔트로 재계산한 해시와 일치');

  const g2 = await req('POST', '/api/auth/guest', { token: null, body: {} });
  const dup = await req('POST', '/api/auth/signup', { token: g2.data.token, body: { username: 'seunghun', password: 'another-1234' } });
  eq(dup.status, 409, 'signup: 중복 아이디 409 (대소문자 무시)');
  const alr = await req('POST', '/api/auth/signup', { token: su.data.token, body: { username: 'other', password: 'secret-1234' } });
  eq(alr.status, 400, 'signup: 이미 로그인 상태 400');

  const wrong = await req('POST', '/api/auth/login', { token: null, body: { username: 'seunghun', password: 'wrong-password' } });
  eq(wrong.status, 401, 'login: 틀린 비밀번호 401');
  const nouser = await req('POST', '/api/auth/login', { token: null, body: { username: 'nobody', password: 'secret-1234' } });
  eq(nouser.status, 401, 'login: 없는 아이디 401');
  const li = await req('POST', '/api/auth/login', { token: null, body: { username: 'SEUNGHUN', password: 'secret-1234' } });
  check(li.status === 200 && /^[a-f0-9]{64}$/.test(li.data.token), 'login: 아이디 대소문자 무시 로그인 200');
  const st = await req('GET', '/api/state', { token: li.data.token });
  eq([st.data.guest, st.data.account.username, st.data.state.goal.title], [false, 'SeungHun', '게스트가 정한 목표'], 'login: 다른 기기에서도 같은 작업 공간');
  const lo = await req('POST', '/api/auth/logout', { token: li.data.token, body: {} });
  eq(lo.status, 200, 'logout: 200');
  eq((await req('GET', '/api/state', { token: li.data.token })).status, 401, 'logout: 세션 토큰 무효화');
  eq((await req('GET', '/api/state', { token: su.data.token })).status, 200, 'logout: 다른 세션은 유효');
}

console.log('\n[12] 캐시 헤더 · 버전 · 이모지 · 비밀값');
{
  const idx = await req('GET', '/', { token: null });
  check(idx.status === 200 && idx.text.includes('ONE THING'), 'GET /: 200 + ONE THING');
  eq(idx.headers.get('cache-control'), 'no-cache', 'GET /: Cache-Control no-cache');
  for (const asset of ['/css/style.css?v=1.0.0', '/js/app.js?v=1.0.0', '/manifest.webmanifest?v=1.0.0', '/icons/favicon.svg?v=1.0.0']) {
    check(idx.text.includes(asset), `HTML: ${asset} 버전 쿼리 포함`);
  }
  const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
  for (const mod of ['./views/overview.js?v=1.0.0', './views/bottleneck.js?v=1.0.0', './core/logic.js?v=1.0.0', './store.js?v=1.0.0']) {
    check(appJs.includes(mod), `app.js: ${mod} 버전 쿼리 import`);
  }
  const css = await req('GET', '/css/style.css?v=1.0.0', { token: null });
  eq(css.headers.get('cache-control'), 'no-cache', 'CSS: no-cache');
  const js = await req('GET', '/js/app.js?v=1.0.0', { token: null });
  eq(js.headers.get('cache-control'), 'no-cache', 'JS: no-cache');
  const man = await req('GET', '/manifest.webmanifest?v=1.0.0', { token: null });
  eq(man.headers.get('cache-control'), 'no-cache', 'manifest: no-cache');
  const sw = await req('GET', '/sw.js?v=1.0.0', { token: null });
  eq(sw.headers.get('cache-control'), 'no-cache', 'sw.js: no-cache');
  const icon = await req('GET', '/icons/icon-192.png?v=1.0.0', { token: null });
  eq(icon.headers.get('cache-control'), 'public, max-age=86400', '아이콘: 1일 캐시');
  const manifest = JSON.parse(man.text);
  eq([manifest.short_name, manifest.icons.length, manifest.display], ['ONE THING', 3, 'standalone'], 'manifest: 이름·아이콘·standalone');

  // UI 크롬에 유니코드 이모지 0개
  const emojiRe = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{1F1E6}-\u{1F1FF}\u{2B00}-\u{2BFF}]/u;
  const uiFiles = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(html|js|css|webmanifest|svg)$/.test(e.name)) uiFiles.push(p);
    }
  })(path.join(ROOT, 'public'));
  let emojiHits = [];
  for (const f of uiFiles) {
    const txt = fs.readFileSync(f, 'utf8');
    const m = txt.match(emojiRe);
    if (m) emojiHits.push(`${path.relative(ROOT, f)}: ${m[0]}`);
  }
  check(emojiHits.length === 0, `UI 유니코드 이모지 0개 (검사 ${uiFiles.length}개 파일)${emojiHits.length ? ' → ' + emojiHits.join(', ') : ''}`);
  check(/stroke-width="1\.5"/.test(fs.readFileSync(path.join(ROOT, 'public/js/icons.js'), 'utf8')), '아이콘: 1.5px 인라인 SVG');

  // 비밀값 미커밋 검사
  const secretPatterns = [
    new RegExp('postgres' + '(ql)?://'),
    new RegExp('napi_' + '[A-Za-z0-9]{10,}'),
    new RegExp('RENDER_' + 'API_KEY\\s*='),
    new RegExp('DATABASE_' + 'URL\\s*=\\s*postgres'),
  ];
  const skipDirs = new Set(['node_modules', '.git', 'tmp', 'test']);
  const secretHits = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) { if (!skipDirs.has(e.name)) walk(path.join(dir, e.name)); continue; }
      if (!/\.(js|mjs|json|md|yaml|yml|html|css|webmanifest|sh)$/.test(e.name) && e.name !== '.gitignore') continue;
      if (e.name === 'package-lock.json') continue;
      const txt = fs.readFileSync(path.join(dir, e.name), 'utf8');
      if (secretPatterns.some((re) => re.test(txt))) secretHits.push(path.relative(ROOT, path.join(dir, e.name)));
    }
  })(ROOT);
  check(secretHits.length === 0, `저장소에 비밀값(연결 문자열·API 키) 없음${secretHits.length ? ' → ' + secretHits.join(', ') : ''}`);
  check(!fs.existsSync(path.join(ROOT, '.env')), '.env 파일 없음');
  const gi = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  check(gi.includes('.env') && gi.includes('node_modules'), '.gitignore: .env·node_modules 제외');
}

server.close();
console.log(`\n═══ RESULT: ${passed} passed, ${failed} failed ═══`);
if (failed) { console.log('FAILURES:\n' + failures.map((f) => ' - ' + f).join('\n')); process.exit(1); }
