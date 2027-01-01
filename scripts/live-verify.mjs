// scripts/live-verify.mjs — 라이브(Render + Neon) 검증: health·캐시·API·실브라우저 영속·정리
// 사용: ONE_NEON_DATABASE_URL=... node scripts/live-verify.mjs
import { chromium } from '/workspace/.tools/pw/node_modules/playwright-core/index.mjs';
import { neon } from '@neondatabase/serverless';

const BASE = process.env.LIVE_BASE || 'https://one-thing-u07a.onrender.com';
const EXE = '/workspace/.tools/pw/browsers/chromium_headless_shell-1148/chrome-linux/headless_shell';
const SYSROOT = '/workspace/.tools/pw/sysroot/usr/lib/x86_64-linux-gnu:/workspace/.tools/pw/sysroot/lib/x86_64-linux-gnu';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const failures = [];
const check = (cond, label) => { if (cond) { pass++; console.log('  ok  ' + label); } else { fail++; failures.push(label); console.error('  FAIL ' + label); } };

// 0) Render Free 콜드 스타트 대기
let health = null;
for (let i = 0; i < 40; i++) {
  try {
    const r = await fetch(`${BASE}/api/health`);
    if (r.ok) { health = await r.json(); if (health.version === '1.0.0' && health.db && health.db.connected && health.db.driver === 'postgres') break; }
  } catch (_) { /* cold start */ }
  await sleep(3000);
}
check(health && health.ok === true && health.name === 'one-thing' && health.version === '1.0.0', `health: one-thing v1.0.0 (${health && health.time})`);
check(health && health.db && health.db.connected === true && health.db.driver === 'postgres', `health: db connected postgres (latency ${health && health.db && health.db.latencyMs}ms)`);

// 1) 캐시 헤더 · 버전 쿼리
const idx = await fetch(`${BASE}/`);
const html = await idx.text();
check(idx.headers.get('cache-control') === 'no-cache', 'GET / Cache-Control: no-cache');
for (const a of ['/css/style.css?v=1.0.0', '/js/app.js?v=1.0.0', '/manifest.webmanifest?v=1.0.0']) check(html.includes(a), `HTML: ${a}`);
for (const p of ['/css/style.css?v=1.0.0', '/js/app.js?v=1.0.0', '/js/views/overview.js?v=1.0.0', '/manifest.webmanifest?v=1.0.0', '/sw.js?v=1.0.0']) {
  const r = await fetch(`${BASE}${p}`);
  check(r.status === 200 && r.headers.get('cache-control') === 'no-cache', `${p}: 200 + no-cache`);
}
const icon = await fetch(`${BASE}/icons/icon-192.png?v=1.0.0`);
check(icon.status === 200 && icon.headers.get('cache-control') === 'public, max-age=86400', 'icon-192: 1일 캐시');

// 2) API 흐름
let token = null;
const req = async (method, p, { body, tk = token } = {}) => {
  const headers = {};
  if (tk) headers.Authorization = `Bearer ${tk}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const r = await fetch(BASE + p, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  let data; const text = await r.text(); try { data = JSON.parse(text); } catch (_) { data = text; }
  return { status: r.status, data };
};
const g = await req('POST', '/api/auth/guest', { body: {}, tk: null });
check(g.status === 201 && g.data.token.length === 64, 'API: guest 공간 생성');
token = g.data.token;
let r = await req('POST', '/api/goal', { body: { title: '라이브 검증 목표' } });
check(r.status === 201 && r.data.state.goal.title === '라이브 검증 목표', 'API: 목표 생성');
r = await req('POST', '/api/goal', { body: { title: '보류될 목표' } });
check(r.data.parked === true && r.data.state.parking.length === 1, 'API: 두 번째 목표 → 보류 목록');
r = await req('PUT', '/api/reason', { body: { surface: '라이브 표면', honest: '라이브 솔직', sacrifices: ['수면 줄이기'] } });
check(r.data.state.goal.reason.honest === '라이브 솔직', 'API: 솔직한 이유 저장');
r = await req('POST', '/api/steps', { body: { title: '라이브 병목' } });
const sid = r.data.step.id;
r = await req('PATCH', `/api/steps/${sid}`, { body: { status: 'bottleneck' } });
r = await req('POST', '/api/drill', { body: { answer: '라이브 최종 행동' } });
check(r.data.state.bottleneck.drill.length === 1 && r.data.state.bottleneck.steps[0].status === 'bottleneck', 'API: 병목 + 왜?');
r = await req('PUT', '/api/calc', { body: { minutesPerRun: 240, extraRunsPerMonth: 2 } });
check(r.data.result.weeklyMin === 120 && r.data.result.planLabel === '주 2회 × 1시간', 'API: 계산기 주 2시간');
r = await req('PUT', '/api/screen-time', { body: { shortsMinPerWeek: 420 } });
check(r.data.comparison.needPct === 29, 'API: 스크린 타임 29%');
r = await req('PUT', '/api/phone-park', { body: { spot: '거실 충전기' } });
r = await req('PUT', '/api/phone-park/check', { body: { done: true } });
check(r.data.streak.streak === 1, 'API: 폰 두기 연속 1일');
r = await req('POST', '/api/sessions', { body: { action: '라이브 최종 행동', plannedMin: 60, actualMin: 60, checkin: 'yes', memo: 'live' } });
check(r.status === 201 && r.data.rollup.weekMin === 60, 'API: 집중 세션 기록');
const su = await req('POST', '/api/auth/signup', { body: { username: `lv_${Date.now().toString(36).slice(-6)}`, password: 'live-verify-1234' } });
check(su.status === 201 && su.data.upgraded === true && su.data.state.goal.title === '라이브 검증 목표', 'API: 게스트 업그레이드 가입');
const li = await req('POST', '/api/auth/login', { tk: null, body: { username: su.data.account.username, password: 'live-verify-1234' } });
check(li.status === 200 && li.data.state.sessions.length === 1 && li.data.state.goal.reason.honest === '라이브 솔직', 'API: 다른 기기 로그인 → 같은 데이터');

// 3) 실브라우저: 방문 → 생성 → 새로고침 영속(Neon) → 다크 유지 → 타이머/체크인 → 콘솔 오류 0
const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: SYSROOT } });
const ctx = await browser.newContext({ locale: 'ko-KR', viewport: { width: 1440, height: 900 }, timezoneId: 'Asia/Seoul' });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
try {
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForSelector('#app[data-ready="1"]', { timeout: 60000 });
  await page.waitForSelector('.view-inner', { timeout: 20000 });
  await sleep(600);
  check((await page.locator('.hero-title').innerText()).includes('딱 하나만'), '브라우저: 새 게스트로 빈 오늘 화면');
  await page.locator('#ovGoalInput').fill('라이브 브라우저 목표');
  await page.locator('#ovGoalInput').press('Enter');
  await page.waitForSelector('#ovGoalTitle');
  await page.locator('.step-btn[data-view="bottleneck"]').click();
  await page.waitForSelector('.view-bottleneck');
  await page.locator('#stepAddInput').fill('라이브 과정');
  await page.locator('#stepAddInput').press('Enter');
  await page.waitForSelector('.step-node');
  await page.locator('.step-node .seg-btn[data-status="bottleneck"]').click();
  await page.waitForSelector('.step-node.is-bottleneck');
  await page.locator('#drillInput').fill('라이브 행동');
  await page.locator('#drillInput').press('Enter');
  await page.waitForSelector('.why-item');
  await page.locator('#calcMin').fill('240');
  await page.locator('#calcRuns').fill('2');
  await page.locator('.page-title').click();
  await sleep(900);
  await page.locator('#themeBtn').click();
  await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'dark');
  await sleep(900);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#app[data-ready="1"]', { timeout: 30000 });
  await sleep(700);
  check((await page.locator('#ovGoalTitle').innerText()) === '라이브 브라우저 목표', '브라우저: 새로고침 후 목표 유지 (Neon)');
  check(await page.$eval('html', (e) => e.getAttribute('data-theme')) === 'dark', '브라우저: 새로고침 후 다크 유지');
  await page.locator('.step-btn[data-view="bottleneck"]').click();
  await page.waitForSelector('.step-node.is-bottleneck');
  check((await page.locator('#calcPlan').innerText()) === '주 2회 × 1시간', '브라우저: 새로고침 후 계산기 결과 유지');
  check(await page.locator('.why-item').count() === 1, '브라우저: 새로고침 후 왜? 유지');
  await page.locator('.step-btn[data-view="focus"]').click();
  await page.waitForSelector('.view-focus');
  await page.locator('#startFocusBtn').click();
  await page.waitForSelector('#focusOverlay');
  await sleep(900);
  await page.locator('[data-act="timer-finish"]').click();
  await page.waitForSelector('.checkin-modal');
  await page.locator('.checkin-opt[data-val="some"]').click();
  await sleep(250);
  await page.locator('#checkinMemo').fill('라이브 세션 메모');
  await page.locator('#checkinSave').click();
  await page.waitForFunction(() => !document.querySelector('.checkin-modal'), null, { timeout: 15000 });
  await sleep(500);
  check((await page.locator('.session-item .si-min').first().innerText()) === '1분', '브라우저: 집중 세션·체크인 저장');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#app[data-ready="1"]', { timeout: 30000 });
  await sleep(700);
  await page.locator('.step-btn[data-view="focus"]').click();
  await page.waitForSelector('.session-item');
  check((await page.locator('.session-item .si-memo').first().innerText()) === '라이브 세션 메모', '브라우저: 새로고침 후 세션 메모 유지 (Neon 영속)');
  check(errors.length === 0, `브라우저: 콘솔 오류 0개${errors.length ? ' → ' + errors.slice(0, 3).join(' | ') : ''}`);
  await page.screenshot({ path: '/workspace/downloads/one-thing-live.png' });
} finally {
  await browser.close();
}

// 4) 라이브 검증으로 만든 행 정리 (프로덕션 DB 깨끗하게)
if (process.env.ONE_NEON_DATABASE_URL) {
  const u = new URL(process.env.ONE_NEON_DATABASE_URL);
  u.searchParams.delete('channel_binding'); u.searchParams.delete('sslmode');
  const sql = neon(u.toString());
  await sql.query('TRUNCATE TABLE ot_sessions, ot_workspaces, ot_accounts RESTART IDENTITY', []);
  const c = await sql.query(`SELECT (SELECT count(*)::int FROM ot_accounts) AS a, (SELECT count(*)::int FROM ot_workspaces) AS w, (SELECT count(*)::int FROM ot_sessions) AS s`, []);
  check(c[0].a === 0 && c[0].w === 0 && c[0].s === 0, '정리: 프로덕션 ot_* 테이블 0/0/0');
}

console.log(`\nLIVE VERIFY: ${pass} passed, ${fail} failed`);
if (fail) { console.log('FAILURES:\n' + failures.map((f) => ' - ' + f).join('\n')); process.exit(1); }
