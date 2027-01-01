// 프로덕션 Neon(Postgres 18)에 대해 pg 저장소 SQL(lib/db.js)을 실제로 검증한다.
// 샌드박스는 5432가 막혀 있어 @neondatabase/serverless HTTP 드라이버(443)로 같은 SQL을 실행한다.
// 검증 후 ot_* 테이블을 모두 비워 프로덕션 DB를 깨끗하게 되돌린다.
import http from 'node:http';
import { neon } from '@neondatabase/serverless';
import { createPgStore } from '../lib/db.js';
import { createApp } from '../lib/app.js';
import { todayKst, addDays } from '../public/js/core/logic.js';

const url = process.env.ONE_NEON_DATABASE_URL;
if (!url) { console.error('no ONE_NEON_DATABASE_URL'); process.exit(1); }
const u = new URL(url); u.searchParams.delete('channel_binding'); u.searchParams.delete('sslmode');
const sql = neon(u.toString());

const store = createPgStore(url, {
  query: async (text, params = []) => {
    const rows = await sql.query(text, params);
    return { rows: Array.isArray(rows) ? rows : [], rowCount: Array.isArray(rows) ? rows.length : 0 };
  },
  closeFn: async () => {},
});
await store.init();
console.log('init ok, driver =', store.driver, 'ping ms =', await store.ping());

const app = createApp(store);
const server = http.createServer(app);
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;
let TOKEN = null;
const req = async (method, p, { body, token = TOKEN } = {}) => {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(BASE + p, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch (_) { data = text; }
  return { status: res.status, data };
};
let pass = 0, fail = 0;
const check = (cond, label) => { if (cond) { pass++; console.log('  ok  ' + label); } else { fail++; console.error('  FAIL ' + label); } };

const h = await req('GET', '/api/health', { token: null });
check(h.data.ok === true && h.data.version === '1.0.0' && h.data.db.connected === true && h.data.db.driver === 'postgres', `health db connected (latency ${h.data.db.latencyMs}ms)`);

const g = await req('POST', '/api/auth/guest', { token: null, body: {} });
check(g.status === 201 && /^[a-f0-9]{64}$/.test(g.data.token) && g.data.state.goal === null, 'guest workspace created in pg');
TOKEN = g.data.token;

const today = todayKst();
let r = await req('POST', '/api/goal', { body: { title: 'PG 검증 목표', startedAt: addDays(today, -2) } });
check(r.status === 201 && r.data.state.goal.title === 'PG 검증 목표', 'goal saved to jsonb');
r = await req('POST', '/api/goal', { body: { title: '두 번째 목표' } });
check(r.data.parked === true && r.data.state.parking.length === 1 && r.data.state.goal.title === 'PG 검증 목표', 'single active goal enforced (2nd → parking)');
r = await req('PUT', '/api/reason', { body: { surface: '표면', honest: '솔직한 이유', sacrifices: ['수면 줄이기', '유튜브·쇼츠'] } });
check(r.data.state.goal.reason.honest === '솔직한 이유' && r.data.state.goal.reason.sacrifices.length === 2, 'reason persisted');
r = await req('POST', '/api/steps', { body: { title: '기획안' } });
const id1 = r.data.step.id;
r = await req('POST', '/api/steps', { body: { title: '촬영' } });
const id2 = r.data.step.id;
r = await req('PATCH', `/api/steps/${id1}`, { body: { status: 'bottleneck' } });
r = await req('PATCH', `/api/steps/${id2}`, { body: { status: 'bottleneck' } });
check(r.data.state.bottleneck.steps.filter((s) => s.status === 'bottleneck').length === 1 && r.data.state.bottleneck.steps[0].status === 'caution', 'single bottleneck enforced');
r = await req('POST', '/api/drill', { body: { answer: '시간이 부족함' } });
r = await req('POST', '/api/drill', { body: { answer: '주 2시간 확보' } });
check(r.data.state.bottleneck.drill.length === 2, 'why drill saved');
r = await req('PUT', '/api/calc', { body: { minutesPerRun: 240, extraRunsPerMonth: 2 } });
check(r.data.result.monthlyMin === 480 && r.data.result.weeklyMin === 120 && r.data.result.planLabel === '주 2회 × 1시간', 'calc result 240×2 → 주 2시간');
r = await req('PUT', '/api/screen-time', { body: { shortsMinPerWeek: 420 } });
check(r.data.comparison.needPct === 29 && r.data.comparison.message.includes('29%'), 'screen-time comparison');
r = await req('PUT', '/api/phone-park', { body: { spot: '다른 방' } });
r = await req('PUT', '/api/phone-park/check', { body: { date: today, done: true } });
check(r.data.streak.streak === 1 && r.data.streak.todayDone === true, 'phone park check + streak');
r = await req('POST', '/api/sessions', { body: { action: '주 2시간 확보', plannedMin: 60, actualMin: 60, checkin: 'some', memo: 'pg 메모', date: today } });
check(r.status === 201 && r.data.rollup.weekMin === 60 && r.data.rollup.weekPct === 50 && r.data.session.goalId === r.data.state.goal.id, 'session + rollup (주 60분 50%)');
const st = await req('GET', '/api/state');
const stale = await req('PUT', '/api/state', { body: { state: st.data.state, baseVersion: st.data.version - 1 } });
check(stale.status === 409 && stale.data.code === 'conflict', 'stale baseVersion → 409 conflict');
const ex = await req('GET', '/api/export/json');
check(ex.status === 200 && ex.data && ex.data.app === 'one-thing' && ex.data.state.goal.title === 'PG 검증 목표', 'export json');
const su = await req('POST', '/api/auth/signup', { body: { username: 'pg_selftest', password: 'selftest-1234' } });
check(su.status === 201 && su.data.upgraded === true && su.data.state.goal.title === 'PG 검증 목표', 'signup upgrades guest workspace in pg');
const li = await req('POST', '/api/auth/login', { token: null, body: { username: 'pg_selftest', password: 'selftest-1234' } });
check(li.status === 200 && li.data.state.sessions.length === 1 && li.data.state.bottleneck.drill.length === 2, 'login round-trip reads jsonb from pg');
const lo = await req('POST', '/api/auth/logout', { token: li.data.token, body: {} });
check(lo.status === 200 && (await req('GET', '/api/state', { token: li.data.token })).status === 401, 'logout invalidates session row');

// 프로덕션 DB 정리
await sql.query('TRUNCATE TABLE ot_sessions, ot_workspaces, ot_accounts RESTART IDENTITY', []);
const c = await sql.query(`SELECT (SELECT count(*)::int FROM ot_accounts) AS a, (SELECT count(*)::int FROM ot_workspaces) AS w, (SELECT count(*)::int FROM ot_sessions) AS s`, []);
check(c[0].a === 0 && c[0].w === 0 && c[0].s === 0, 'production ot_* tables cleaned (0/0/0)');
console.log(`\nPG NEON SELFTEST: ${pass} passed, ${fail} failed`);
server.close();
if (fail) process.exit(1);
