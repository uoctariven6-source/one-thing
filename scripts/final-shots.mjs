// scripts/final-shots.mjs — 최종 스크린샷 5종 (+추가 컷)을 /workspace/downloads/ 에 저장
// 로컬 서버(메모리 저장소)에 데모 상태를 심고 실제 화면을 촬영한다. 프로덕션 DB는 건드리지 않는다.
import { chromium } from '/workspace/.tools/pw/node_modules/playwright-core/index.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDemoState } from './demo-data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const EXE = '/workspace/.tools/pw/browsers/chromium_headless_shell-1148/chrome-linux/headless_shell';
const SYSROOT = '/workspace/.tools/pw/sysroot/usr/lib/x86_64-linux-gnu:/workspace/.tools/pw/sysroot/lib/x86_64-linux-gnu';
const PORT = 4361;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = '/workspace/downloads';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DB_DRIVER: 'memory' }, stdio: ['ignore', 'pipe', 'pipe'] });
srv.stderr.on('data', (d) => process.stderr.write('[srv:err] ' + d));
for (let i = 0; i < 80; i++) { try { const r = await fetch(`${BASE}/api/health`); if (r.ok) break; } catch (_) { /* wait */ } await sleep(200); }

const browser = await chromium.launch({ executablePath: EXE, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-device-scale-factor=1', '--font-render-hinting=none'], env: { ...process.env, LD_LIBRARY_PATH: SYSROOT } });

async function seed(demo) {
  const g = await (await fetch(`${BASE}/api/auth/guest`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json();
  const r = await fetch(`${BASE}/api/state`, {
    method: 'PUT', headers: { Authorization: `Bearer ${g.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ state: demo, baseVersion: g.version }),
  });
  const d = await r.json();
  if (!d.ok) throw new Error('seed failed ' + JSON.stringify(d).slice(0, 300));
  return g.token;
}

async function openPage(token, viewport, dpr = 1) {
  const ctx = await browser.newContext({ locale: 'ko-KR', viewport, deviceScaleFactor: dpr, timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript((tk) => { try { localStorage.setItem('onething.token.v1', tk); } catch (_) {} }, token);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') console.log('[console.error]', m.text()); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#app[data-ready="1"]', { timeout: 15000 });
  await page.waitForSelector('.view-inner', { timeout: 8000 });
  await sleep(1500);
  return { ctx, page };
}

async function nav(page, view) {
  await page.locator(`.step-btn[data-view="${view}"]`).click();
  await page.waitForSelector(`.view-${view}`, { timeout: 6000 });
  await page.waitForFunction(() => !document.querySelector('.view .reveal') || getComputedStyle(document.querySelector('.view .reveal')).opacity === '1', null, { timeout: 4000 }).catch(() => {});
  await sleep(1500);
}

const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const demo = buildDemoState(today);
console.log('demo today =', today, 'goal started', demo.goal.startedAt);

try {
  // 1) 오늘(overview) 라이트 1440×900
  {
    const token = await seed(demo);
    const { ctx, page } = await openPage(token, { width: 1440, height: 900 });
    await page.screenshot({ path: `${OUT}/one-thing-overview.png` });
    console.log('saved one-thing-overview.png');
    await ctx.close();
  }

  // 2) 병목 찾기 1440×900
  {
    const token = await seed(demo);
    const { ctx, page } = await openPage(token, { width: 1440, height: 900 });
    await nav(page, 'bottleneck');
    await page.screenshot({ path: `${OUT}/one-thing-bottleneck.png` });
    console.log('saved one-thing-bottleneck.png');
    await ctx.close();
  }

  // 3) 환경 · 집중 (세션 카드 + 스크린 타임 + 물리 차단) 1440×900
  {
    const token = await seed(demo);
    const { ctx, page } = await openPage(token, { width: 1440, height: 900 });
    await nav(page, 'focus');
    await page.screenshot({ path: `${OUT}/one-thing-focus-view.png` });
    console.log('saved one-thing-focus-view.png');
    await ctx.close();
  }

  // 4) 집중 타이머 전체 화면 60분 1440×900
  {
    const token = await seed(demo);
    const { ctx, page } = await openPage(token, { width: 1440, height: 900 });
    await nav(page, 'focus');
    await page.locator('#startFocusBtn').click();
    await page.waitForSelector('#focusOverlay');
    await sleep(2200);
    await page.screenshot({ path: `${OUT}/one-thing-focus.png` });
    console.log('saved one-thing-focus.png');
    await ctx.close();
  }

  // 5) 다크 모드 1440×900
  {
    const dark = JSON.parse(JSON.stringify(demo));
    dark.settings.theme = 'dark';
    const token = await seed(dark);
    const { ctx, page } = await openPage(token, { width: 1440, height: 900 });
    await page.screenshot({ path: `${OUT}/one-thing-dark.png` });
    console.log('saved one-thing-dark.png');
    await nav(page, 'bottleneck');
    await page.screenshot({ path: `${OUT}/one-thing-dark-bottleneck.png` });
    console.log('saved one-thing-dark-bottleneck.png');
    await ctx.close();
  }

  // 6) 목표 하나 · 솔직한 이유 (추가 검수 컷)
  {
    const token = await seed(demo);
    const { ctx, page } = await openPage(token, { width: 1440, height: 900 });
    await nav(page, 'goal');
    await page.screenshot({ path: `${OUT}/one-thing-goal.png` });
    console.log('saved one-thing-goal.png');
    await nav(page, 'reason');
    await page.screenshot({ path: `${OUT}/one-thing-reason.png` });
    console.log('saved one-thing-reason.png');
    await ctx.close();
  }

  // 7) 모바일 390×844
  {
    const token = await seed(demo);
    const { ctx, page } = await openPage(token, { width: 390, height: 844 }, 2);
    await page.screenshot({ path: `${OUT}/one-thing-mobile.png` });
    console.log('saved one-thing-mobile.png');
    await nav(page, 'bottleneck');
    await page.screenshot({ path: `${OUT}/one-thing-mobile-bottleneck.png` });
    console.log('saved one-thing-mobile-bottleneck.png');
    await nav(page, 'focus');
    await page.screenshot({ path: `${OUT}/one-thing-mobile-focus.png` });
    console.log('saved one-thing-mobile-focus.png');
    await ctx.close();
  }
} finally {
  await browser.close();
  srv.kill('SIGTERM');
}
