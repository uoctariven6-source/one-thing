// test/e2e.mjs — Playwright E2E (데스크톱 1440×900 · 모바일 390×844)
// 목표 하나 → 두 번째는 보류 목록 → 솔직한 이유 → 병목·왜?·시간 계산기(주 2시간)
// → 스크린 타임 비교 → 폰 두기 → 1시간 집중 타이머·체크인 → 다크 → 새로고침 영속 → 완료/아카이브 → 콘솔 오류 0
import { chromium } from '/workspace/.tools/pw/node_modules/playwright-core/index.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const EXE = '/workspace/.tools/pw/browsers/chromium_headless_shell-1148/chrome-linux/headless_shell';
const SYSROOT = '/workspace/.tools/pw/sysroot/usr/lib/x86_64-linux-gnu:/workspace/.tools/pw/sysroot/lib/x86_64-linux-gnu';
const PORT = 4400 + Math.floor(Math.random() * 300);
const BASE = process.env.E2E_BASE || `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let passed = 0, failed = 0;
const failures = [];
function check(cond, label) {
  if (cond) { passed++; console.log(`  ok  ${label}`); }
  else { failed++; failures.push(label); console.log(`  FAIL ${label}`); }
}
async function step(label, fn) {
  try { await fn(); } catch (e) { failed++; failures.push(`${label}: ${e.message}`); console.log(`  FAIL ${label}\n       ${String(e.message).split('\n')[0]}`); }
}

let srv = null;
if (!process.env.E2E_BASE) {
  srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DB_DRIVER: 'memory' }, stdio: ['ignore', 'pipe', 'pipe'] });
  srv.stdout.on('data', (d) => process.stdout.write('[srv] ' + d));
  srv.stderr.on('data', (d) => process.stderr.write('[srv:err] ' + d));
  for (let i = 0; i < 80; i++) { try { const r = await fetch(`${BASE}/api/health`); if (r.ok) break; } catch (_) { /* wait */ } await sleep(200); }
}

const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: SYSROOT } });

async function newPage(viewport, initToken = null) {
  const ctx = await browser.newContext({ locale: 'ko-KR', viewport, deviceScaleFactor: 1, timezoneId: 'Asia/Seoul', acceptDownloads: true });
  if (initToken) await ctx.addInitScript((tk) => { try { localStorage.setItem('onething.token.v1', tk); } catch (_) {} }, initToken);
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return { ctx, page, errors };
}

async function waitReady(page) {
  await page.waitForSelector('#app[data-ready="1"]', { timeout: 15000 });
  await page.waitForSelector('.view-inner', { timeout: 8000 });
  await sleep(350);
}

async function nav(page, view) {
  await page.locator(`.step-btn[data-view="${view}"]`).click();
  await page.waitForSelector(`.view-${view}`, { timeout: 6000 });
  await sleep(200);
}

async function submitForm(page, inputSel, value) {
  const input = page.locator(inputSel);
  await input.fill(value);
  await input.press('Enter');
  await sleep(320);
}

async function apiState(page) {
  const token = await page.evaluate(() => localStorage.getItem('onething.token.v1'));
  const r = await fetch(`${BASE}/api/state`, { headers: { Authorization: `Bearer ${token}` } });
  return await r.json();
}

async function waitApi(page, pred, label, timeout = 7000) {
  const t0 = Date.now();
  let last = null;
  while (Date.now() - t0 < timeout) {
    try { last = await apiState(page); if (pred(last)) return last; } catch (_) { /* retry */ }
    await sleep(200);
  }
  throw new Error(`waitApi timeout: ${label} (last=${JSON.stringify(last && { goal: last.state.goal && last.state.goal.title, calc: last.state.bottleneck.calc, shorts: last.state.screenTime })} )`);
}

// ═════════════════════════ 데스크톱 1440×900 ═════════════════════════
console.log('\n[desktop 1440×900]');
const desk = await newPage({ width: 1440, height: 900 });
const page = desk.page;
await step('load', async () => {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await waitReady(page);
  const token = await page.evaluate(() => localStorage.getItem('onething.token.v1'));
  check(Boolean(token) && token.length === 64, '게스트 토큰 64자리가 localStorage에 저장됨');
  check(await page.$eval('html', (e) => e.getAttribute('data-theme')) === 'light', '기본 라이트 테마');
  check(await page.locator('.step-btn').count() === 6, '상단 4단계 스텝퍼 + 오늘 + 기록 (6버튼)');
  const indW = await page.$eval('#stepsIndicator', (el) => parseFloat(el.style.width));
  check(indW > 20, '스텝퍼 슬라이딩 인디케이터 위치 계산됨');
  check((await page.locator('.hero-title').innerText()).includes('딱 하나만'), '목표 없음 → 오늘 빈 상태 히어로');
  check(await page.locator('.teaser').count() === 4, '빈 상태 4단계 안내 카드');
});

await step('create first goal', async () => {
  await submitForm(page, '#ovGoalInput', '수능 수학 1등급');
  await page.waitForSelector('#ovGoalTitle');
  check((await page.locator('#ovGoalTitle').innerText()) === '수능 수학 1등급', '오늘 히어로에 활성 목표 표시');
  check((await page.locator('.hero-since').innerText()).includes('1일째'), '시작일 · 1일째 표시');
  check(await page.locator('.tradeoff-row .muted').count() === 1, '포기 목록 비어 있음 안내');
});

await step('second goal goes to parking lot', async () => {
  await nav(page, 'goal');
  check(await page.locator('.goal-title-edit').inputValue() === '수능 수학 1등급', '01 목표 하나: 활성 목표 카드');
  await submitForm(page, '#goalAddInput', '필라테스 매일 가기');
  await page.waitForFunction(() => [...document.querySelectorAll('.toast-msg')].some((e) => e.textContent.includes('보류 · 포기 목록')));
  check(await page.locator('.park-item').count() === 1, '두 번째 목표는 보류 · 포기 목록으로 이동');
  check((await page.locator('.park-title').first().innerText()) === '필라테스 매일 가기', '보류 목록에 두 번째 목표 제목');
  check(await page.locator('.goal-title-edit').inputValue() === '수능 수학 1등급', '활성 목표는 그대로 하나');
  await submitForm(page, '#goalAddInput', '방 정리');
  check(await page.locator('.park-item').count() === 2, '세 번째 목표도 보류 목록으로 (누적 2개)');
});

await step('undo step edits', async () => {
  await page.locator('#undoBtn').click();
  await page.waitForFunction(() => [...document.querySelectorAll('.toast-msg')].some((e) => e.textContent.includes('되돌렸습니다')));
  await sleep(250);
  check(await page.locator('.park-item').count() === 1, '되돌리기: 보류 목록 2개 → 1개');
  check(!(await page.locator('#undoBtn').isDisabled()), '되돌리기 버튼 활성');
});

await step('honest reason', async () => {
  await nav(page, 'reason');
  await page.locator('#reasonSurface').fill('좋은 대학에 가고 싶어서');
  await page.locator('#reasonHonest').click();
  await page.locator('#reasonHonest').fill('인정받고 싶다. 뒤처지기 싫다.');
  await page.locator('.page-title').click(); // blur → 저장
  await page.waitForFunction(() => document.getElementById('reason-status-honest')?.textContent.includes('저장됨'), null, { timeout: 5000 });
  check(await page.locator('.q-private .lock-badge').innerText().then((t) => t.includes('나만 보기')), '02: "솔직히, 그게 다야?" 카드에 나만 보기 잠금');
  await page.locator('#sacChips .chip[data-val="수면 줄이기"]').click();
  await page.waitForSelector('#sacChips .chip[data-val="수면 줄이기"].is-on');
  await page.locator('#sacChips .chip[data-val="유튜브·쇼츠"]').click();
  await page.waitForSelector('#sacChips .chip[data-val="유튜브·쇼츠"].is-on');
  await submitForm(page, '#sacCustom', 'SNS 30분 이하');
  check(await page.locator('#sacChips .chip[data-val="SNS 30분 이하"]').count() === 1, '포기 목록 커스텀 항목 추가');
  check((await page.locator('#reasonAnswered').innerText()) === '3', '답변 3 / 3 완료');
  check(await page.locator('.q-card .chk.is-on').count() === 3, '세 카드 체크 드로잉 완료');
  const st = await waitApi(page, (d) => d.state.goal.reason.sacrifices.length === 3 && d.state.goal.reason.honest.length > 0, 'reason saved');
  check(st.state.goal.reason.surface === '좋은 대학에 가고 싶어서' && st.state.goal.reason.sacrifices.includes('SNS 30분 이하'), '이유·포기 목록이 서버(DB)에 저장됨');
});

await step('bottleneck map + why drill + calculator', async () => {
  await nav(page, 'bottleneck');
  await submitForm(page, '#stepAddInput', '기획안 쓰기');
  await submitForm(page, '#stepAddInput', '촬영하기');
  await submitForm(page, '#stepAddInput', '편집하기');
  check(await page.locator('.step-node').count() === 3, '과정 3개 추가');
  check(await page.locator('.map-placeholder').count() === 1, '병목 미선택 안내 노드');
  // 2번을 먼저 병목으로 → 1번을 병목으로 (이전 병목은 주의로)
  await page.locator('.step-node').nth(1).locator('.seg-btn[data-status="bottleneck"]').click();
  await page.waitForSelector('.step-node.is-bottleneck');
  await page.locator('.step-node').nth(0).locator('.seg-btn[data-status="bottleneck"]').click();
  await sleep(300);
  check(await page.locator('.step-node.is-bottleneck').count() === 1, '병목은 항상 1개만 강조');
  check((await page.locator('.step-node.is-bottleneck .step-title').inputValue()) === '기획안 쓰기', '선택한 과정이 병목 노드');
  check(await page.locator('.step-node.status-caution').count() === 1, '이전 병목은 주의로 강등');
  check(await page.locator('.drill').count() === 1, '병목 노드에 왜? 파고들기 펼쳐짐');
  await submitForm(page, '#drillInput', '시간이 부족함');
  await submitForm(page, '#drillInput', '한 편에 4시간, 2편 더 쓰려면 월 8시간');
  await submitForm(page, '#drillInput', '주 2시간 확보');
  check(await page.locator('.why-item').count() === 3, '왜? 3단계 체인');
  check((await page.locator('.drill-depth').innerText()) === '3 / 5', '깊이 3 / 5');
  check((await page.locator('.solvable-text').innerText()) === '주 2시간 확보', '구체적인 행동 카드 = 마지막 답');
  // 시간 계산기: 240분 × 2회 → 월 8시간 · 주 2시간 · 주 2회 × 1시간
  await page.locator('#calcMin').fill('240');
  await page.locator('#calcRuns').fill('2');
  await sleep(150);
  check((await page.locator('#calcMonthly').innerText()) === '8시간', '계산기: 월 필요 시간 8시간');
  check((await page.locator('#calcWeekly').innerText()) === '2시간', '계산기: 주 필요 시간 2시간');
  check((await page.locator('#calcPlan').innerText()) === '주 2회 × 1시간', '계산기: 집중 계획 주 2회 × 1시간');
  await page.locator('.page-title').click();
  const st = await waitApi(page, (d) => d.state.bottleneck.calc.minutesPerRun === 240 && d.state.bottleneck.calc.extraRunsPerMonth === 2, 'calc saved');
  check(st.state.bottleneck.steps.filter((s) => s.status === 'bottleneck').length === 1 && st.state.bottleneck.drill.length === 3, '병목·왜?·계산기 서버 저장');
});

await step('focus view: shorts, phone parking, timer, check-in', async () => {
  await nav(page, 'focus');
  check((await page.locator('.action-opt.is-on .ao-text').innerText()) === '주 2시간 확보', '집중 행동 기본 선택 = 병목 최종 행동');
  check(await page.locator('.action-opt').count() >= 2, '행동 선택지: 최종 행동 + 병목/주의 단계');
  // 스크린 타임 7시간
  await page.locator('#shortsH').fill('7');
  await page.locator('#shortsM').fill('0');
  await page.locator('[data-act="shorts-save"]').click();
  await page.waitForFunction(() => document.getElementById('cmpShortsLabel')?.textContent.includes('7시간'));
  check((await page.locator('#cmpNeedLabel').innerText()) === '주 2시간', '스크린 타임: 필요한 시간 주 2시간');
  check((await page.locator('#cmpShortsLabel').innerText()) === '주 7시간', '스크린 타임: 쇼츠에 쓴 시간 주 7시간');
  check((await page.locator('#cmpMsg').innerText()).includes('29%'), '스크린 타임: "쇼츠의 29%만 이쪽으로" 문구');
  check((await page.locator('#cmpDaily').innerText()).includes('17분'), '스크린 타임: 하루 17분 안내');
  const needP = await page.$eval('#cmpNeedFill', (el) => parseFloat(el.style.getPropertyValue('--p')));
  const shortsP = await page.$eval('#cmpShortsFill', (el) => parseFloat(el.style.getPropertyValue('--p')));
  check(Math.abs(needP - 0.29) < 0.02 && Math.abs(shortsP - 1) < 0.001, 'SVG 비교 막대 비율 (0.29 vs 1)');
  await waitApi(page, (d) => d.state.screenTime.shortsMinPerWeek === 420, 'shorts saved');

  // 물리 차단: 폰 자리 + 오늘 체크
  check(await page.locator('#parkTodayBtn').isDisabled(), '폰 자리 정하기 전엔 체크 비활성');
  await page.locator('#spotChips .chip[data-val="다른 방"]').click();
  await page.waitForSelector('#spotChips .chip[data-val="다른 방"].is-on');
  await page.locator('#parkTodayBtn').click();
  await page.waitForSelector('#parkTodayBtn.is-done');
  check((await page.locator('#streakNum').innerText()) === '1', '폰 두기 연속 1일');
  check(await page.locator('.dots-lg .dot-day.is-done').count() === 1, '이번 주 7칸 중 오늘 1칸 채움');

  // 집중 타이머 60분
  check((await page.locator('.dur-row .chip.is-on').innerText()) === '60분', '기본 집중 시간 60분');
  await page.locator('#startFocusBtn').click();
  await page.waitForSelector('#focusOverlay');
  const t0 = await page.locator('#ringTime').innerText();
  check(/^(60:00|59:5\d)$/.test(t0), `타이머 시작 60:00 (실제 ${t0})`);
  check((await page.locator('#foAction').innerText()) === '주 2시간 확보', '타이머 화면에 집중 행동 표시');
  check((await page.locator('.fo-ritual').innerText()).includes('다른 방'), '타이머 하단에 오늘 밤 폰 자리 표시');
  check(await page.locator('#ringFill').count() === 1, 'SVG 집중 링 존재');
  await sleep(1400);
  const t1 = await page.locator('#ringTime').innerText();
  check(t1 !== t0, `타이머 카운트다운 진행 (${t0} → ${t1})`);
  await page.locator('[data-act="timer-toggle"]').click();
  await page.waitForFunction(() => document.getElementById('ringSub')?.textContent === '일시정지됨');
  const tp0 = await page.locator('#ringTime').innerText();
  await sleep(900);
  check((await page.locator('#ringTime').innerText()) === tp0, '일시정지 중 시간 정지');
  await page.locator('[data-act="timer-toggle"]').click();
  await page.waitForFunction(() => document.getElementById('ringSub')?.textContent === '집중하는 중');
  await page.locator('[data-act="timer-minimize"]').click();
  await sleep(250);
  check(await page.locator('#focusOverlay').count() === 0, '나가기: 전체 화면 닫힘');
  check(await page.locator('#timerPill').isVisible(), '상단 미니 타이머 표시');
  await page.locator('#timerPill').click();
  await page.waitForSelector('#focusOverlay');
  await page.locator('[data-act="timer-finish"]').click();
  await page.waitForSelector('.checkin-modal');
  check((await page.locator('#checkinTitle').innerText()) === '1시간 전보다 목표에 조금이라도 가까워졌나요?', '체크인 질문 표시');
  check(await page.locator('#checkinSave').isDisabled(), '체크인 선택 전 저장 비활성');
  await page.locator('.checkin-opt[data-val="some"]').click();
  await sleep(200);
  await page.locator('#checkinMemo').fill('기획안 1편 초안 완성');
  check(!(await page.locator('#checkinSave').isDisabled()), '체크인 선택 후 저장 활성');
  await page.locator('#checkinSave').click();
  await page.waitForFunction(() => !document.querySelector('.checkin-modal'), null, { timeout: 6000 });
  await sleep(300);
  check((await page.locator('.session-item').first().innerText()).includes('주 2시간 확보'), '세션 로그에 집중 행동 기록');
  check((await page.locator('.session-item .si-min').first().innerText()) === '1분', '집중 시간 기록 (1분)');
  check((await page.locator('.session-item .checkin-tag').first().innerText()) === '조금', '체크인 배지 "조금"');
  check((await page.locator('.session-item .si-memo').first().innerText()) === '기획안 1편 초안 완성', '한 줄 메모 저장');
  check((await page.locator('.history-card .rollup-val b').first().innerText()) === '1분', '이번 주 집중 집계 갱신');
  const st = await waitApi(page, (d) => d.state.sessions.length === 1 && d.state.sessions[0].checkin === 'some', 'session saved');
  check(st.state.sessions[0].actualMin === 1 && st.state.sessions[0].memo === '기획안 1편 초안 완성' && st.state.phonePark.spot === '다른 방', '세션·폰 자리 서버 저장');
});

await step('overview dashboard', async () => {
  await nav(page, 'overview');
  check((await page.locator('#ovGoalTitle').innerText()) === '수능 수학 1등급', '오늘: 활성 목표');
  check((await page.locator('#ovAction').innerText()) === '주 2시간 확보', '오늘: 병목 행동');
  check((await page.locator('.plan-chip').innerText()).includes('주 2회 × 1시간'), '오늘: 집중 계획 칩');
  check((await page.locator('.action-card .btn-accent').innerText()).includes('1시간 집중 시작'), '오늘: 1시간 집중 시작 버튼');
  const trade = await page.locator('.hero-card .tradeoff-chips').innerText();
  check(trade.includes('수면 줄이기') && trade.includes('유튜브·쇼츠') && trade.includes('SNS 30분 이하'), '오늘: 포기하기로 한 것 칩');
  const side = await page.locator('.col-side').innerText();
  check(side.includes('1분') && side.includes('/ 2시간') && side.includes('/ 8시간'), '오늘: 주 2시간·월 8시간 목표 대비 집계');
  check(side.includes('주 7시간') && side.includes('29%'), '오늘: 쇼츠 비교 카드');
  check((await page.locator('.ritual-mini-main').innerText()) === '다른 방', '오늘: 폰 두는 곳');
  check(await page.locator('.ritual-mini .dot-day.is-done').count() === 1, '오늘: 폰 두기 7일 점판');
});

await step('theme dark + reload persistence', async () => {
  await page.locator('#themeBtn').click();
  await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'dark');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  check(bg === 'rgb(14, 14, 16)', `다크 배경 #0E0E10 (${bg})`);
  await sleep(400);
  await waitApi(page, (d) => d.state.settings.theme === 'dark', 'theme saved');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitReady(page);
  check(await page.$eval('html', (e) => e.getAttribute('data-theme')) === 'dark', '새로고침 후에도 다크 테마 유지');
  check((await page.locator('#ovGoalTitle').innerText()) === '수능 수학 1등급', '새로고침 후에도 목표 유지 (DB 영속)');
  const side = await page.locator('.col-side').innerText();
  check(side.includes('1분') && side.includes('주 7시간') && side.includes('연속 1일'), '새로고침 후 집중·쇼츠·폰 두기 유지');
  await nav(page, 'bottleneck');
  check(await page.locator('.why-item').count() === 3, '새로고침 후 왜? 3단계 유지');
  check((await page.locator('#calcPlan').innerText()) === '주 2회 × 1시간', '새로고침 후 계산기 결과 유지');
  check(await page.locator('.step-node.is-bottleneck').count() === 1, '새로고침 후 병목 1개 유지');
  await nav(page, 'reason');
  check((await page.locator('#reasonHonest').inputValue()) === '인정받고 싶다. 뒤처지기 싫다.', '새로고침 후 솔직한 이유 유지');
});

await step('complete goal → archive → next goal', async () => {
  await nav(page, 'goal');
  await page.locator('[data-act="goal-complete"]').click();
  await page.waitForSelector('.view-archive', { timeout: 6000 });
  await sleep(300);
  check(await page.locator('.arch-card').count() === 1, '목표 완료 → 첫 성공 아카이브에 1개');
  check((await page.locator('.arch-title').innerText()) === '수능 수학 1등급', '아카이브 카드 제목');
  const archText = await page.locator('.arch-card').innerText();
  check(archText.includes('인정받고 싶다') && archText.includes('주 2시간 확보') && archText.includes('주 2회 × 1시간'), '아카이브: 솔직한 이유·최종 행동·집중 계획 스냅샷');
  check((await page.locator('.archive-stats .stat b').first().innerText()) === '1', '아카이브 통계 완료 1');
  await nav(page, 'overview');
  check((await page.locator('.hero-title').innerText()).includes('딱 하나만'), '완료 후 다음 목표를 세울 수 있는 빈 상태');
  await submitForm(page, '#ovGoalInput', '두 번째 목표');
  await page.waitForSelector('#ovGoalTitle');
  check((await page.locator('#ovGoalTitle').innerText()) === '두 번째 목표', '다음 단일 목표 시작');
});

await step('console clean (desktop)', async () => {
  check(desk.errors.length === 0, `데스크톱 콘솔 오류 0개${desk.errors.length ? ' → ' + desk.errors.slice(0, 3).join(' | ') : ''}`);
});
await desk.ctx.close();

// ═════════════════════════ 모바일 390×844 ═════════════════════════
console.log('\n[mobile 390×844]');
const mob = await newPage({ width: 390, height: 844 });
const mp = mob.page;
const noOverflow = async (label) => {
  const o = await mp.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  check(o.sw <= o.iw + 1, `${label}: 가로 넘침 없음 (${o.sw} ≤ ${o.iw})`);
};

await step('mobile load + home', async () => {
  await mp.goto(BASE, { waitUntil: 'domcontentloaded' });
  await waitReady(mp);
  await noOverflow('오늘(빈 상태)');
  check(await mp.locator('.topbar').isVisible(), '모바일 상단 바');
  check(await mp.locator('.step-btn').count() === 6, '모바일 스텝퍼 6버튼(가로 스크롤)');
  await submitForm(mp, '#ovGoalInput', '모바일 목표 하나');
  await mp.waitForSelector('#ovGoalTitle');
  await noOverflow('오늘(목표 있음)');
});

await step('mobile goal + reason', async () => {
  await nav(mp, 'goal');
  await noOverflow('목표 하나');
  check(await mp.locator('.goal-title-edit').inputValue() === '모바일 목표 하나', '모바일 목표 카드');
  await submitForm(mp, '#goalAddInput', '모바일 두 번째 목표');
  await mp.waitForSelector('.park-item');
  await noOverflow('보류 목록');
  await nav(mp, 'reason');
  await noOverflow('솔직한 이유');
  await mp.locator('#reasonHonest').fill('휴대폰에서도 솔직하게');
  await mp.locator('.page-title').click();
  await mp.waitForFunction(() => document.getElementById('reason-status-honest')?.textContent.includes('저장됨'), null, { timeout: 5000 });
  await mp.locator('#sacChips .chip').first().click();
  await mp.waitForSelector('#sacChips .chip.is-on');
});

await step('mobile bottleneck', async () => {
  await nav(mp, 'bottleneck');
  await noOverflow('병목 찾기');
  await submitForm(mp, '#stepAddInput', '첫 번째 과정');
  await mp.locator('.step-node').first().locator('.seg-btn[data-status="bottleneck"]').click();
  await mp.waitForSelector('.step-node.is-bottleneck');
  await noOverflow('병목 노드 + 왜?');
  await submitForm(mp, '#drillInput', '왜 막혔는지 한 줄');
  await mp.locator('#calcMin').fill('60');
  await mp.locator('#calcRuns').fill('4');
  await mp.locator('.page-title').click();
  await mp.waitForFunction(() => document.getElementById('calcWeekly')?.textContent === '1시간');
  await noOverflow('계산기 결과');
});

await step('mobile focus + timer + check-in', async () => {
  await nav(mp, 'focus');
  await noOverflow('환경 · 집중');
  await mp.locator('#shortsH').fill('3');
  await mp.locator('[data-act="shorts-save"]').click();
  await mp.waitForFunction(() => document.getElementById('cmpShortsLabel')?.textContent.includes('3시간'));
  await noOverflow('스크린 타임 비교');
  await mp.locator('#spotChips .chip[data-val="서랍"]').click();
  await mp.waitForSelector('#spotChips .chip[data-val="서랍"].is-on');
  await mp.locator('#parkTodayBtn').click();
  await mp.waitForSelector('#parkTodayBtn.is-done');
  await mp.locator('#startFocusBtn').click();
  await mp.waitForSelector('#focusOverlay');
  await noOverflow('집중 타이머 오버레이');
  const ringW = await mp.$eval('.ring-wrap', (el) => el.getBoundingClientRect().width);
  check(ringW > 150 && ringW < 300, `모바일 링 크기 적정 (${Math.round(ringW)}px)`);
  await sleep(600);
  await mp.locator('[data-act="timer-finish"]').click();
  await mp.waitForSelector('.checkin-modal');
  await noOverflow('체크인 모달');
  await mp.locator('.checkin-opt[data-val="yes"]').click();
  await sleep(200);
  await mp.locator('#checkinMemo').fill('모바일에서 1분 집중');
  await mp.locator('#checkinSave').click();
  await mp.waitForFunction(() => !document.querySelector('.checkin-modal'), null, { timeout: 6000 });
  await sleep(300);
  check((await mp.locator('.session-item').count()) >= 1, '모바일 세션 기록 저장');
  await noOverflow('집중 기록 있음');
});

await step('mobile dark + overview + archive', async () => {
  await mp.locator('#themeBtn').click();
  await mp.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'dark');
  await nav(mp, 'overview');
  await noOverflow('오늘(다크)');
  check((await mp.locator('#ovGoalTitle').innerText()) === '모바일 목표 하나', '모바일 오늘 히어로');
  check((await mp.locator('.ritual-mini-main').innerText()) === '서랍', '모바일 폰 자리 서랍');
  await nav(mp, 'archive');
  await noOverflow('기록');
  check(await mp.locator('.archive-stats').isVisible(), '모바일 기록 통계');
  await mp.reload({ waitUntil: 'domcontentloaded' });
  await waitReady(mp);
  check(await mp.$eval('html', (e) => e.getAttribute('data-theme')) === 'dark', '모바일 새로고침 후 다크 유지');
  check((await mp.locator('#ovGoalTitle').innerText()) === '모바일 목표 하나', '모바일 새로고침 후 목표 유지');
  check(mob.errors.length === 0, `모바일 콘솔 오류 0개${mob.errors.length ? ' → ' + mob.errors.slice(0, 3).join(' | ') : ''}`);
});
await mob.ctx.close();

if (srv) srv.kill('SIGTERM');
await browser.close();
console.log(`\n═══ E2E RESULT: ${passed} passed, ${failed} failed ═══`);
if (failed) { console.log('FAILURES:\n' + failures.map((f) => ' - ' + f).join('\n')); process.exit(1); }
process.exit(0);
