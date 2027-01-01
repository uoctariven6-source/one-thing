// public/js/app.js — ONE THING 클라이언트 엔트리 (셸 · 라우팅 · 이벤트 · 타이머 · 오버레이)
import { S, boot, emit, subscribe, mutate, undo, authSubmit, logout, enqueue } from './store.js?v=1.0.0';
import { api, setToken, getToken } from './api.js?v=1.0.0';
import { icon } from './icons.js?v=1.0.0';
import { esc } from './ui.js?v=1.0.0';
import * as overviewView from './views/overview.js?v=1.0.0';
import * as goalView from './views/goal.js?v=1.0.0';
import * as reasonView from './views/reason.js?v=1.0.0';
import * as bottleneckView from './views/bottleneck.js?v=1.0.0';
import * as focusView from './views/focus.js?v=1.0.0';
import * as archiveView from './views/archive.js?v=1.0.0';
import {
  todayKst, formatClock, focusMath, screenComparison, phoneParkStreak, actionOptions,
} from './core/logic.js?v=1.0.0';

const VIEWS = {
  overview: overviewView, goal: goalView, reason: reasonView,
  bottleneck: bottleneckView, focus: focusView, archive: archiveView,
};
const NAV = [
  { view: 'overview', label: '오늘' },
  { view: 'goal', num: '01', label: '목표 하나' },
  { view: 'reason', num: '02', label: '솔직한 이유' },
  { view: 'bottleneck', num: '03', label: '병목 찾기' },
  { view: 'focus', num: '04', label: '환경 · 집중' },
  { view: 'archive', label: '기록' },
];

const TIMER_KEY = 'onething.timer.v1';
const THEME_KEY = 'onething.theme.v1';
let lastView = null;
let tickHandle = null;

// ───────────────────────── 테마 ─────────────────────────
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
  try { localStorage.setItem(THEME_KEY, theme); } catch (_) { /* 무시 */ }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0E0E10' : '#F6F6F3');
}

// ───────────────────────── 토스트 ─────────────────────────
function toast(msg, opts = {}) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  while (root.children.length >= 3) root.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span class="toast-msg">${esc(msg)}</span>${opts.undo ? '<button class="toast-btn" data-act="undo">되돌리기</button>' : ''}`;
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add('is-in'));
  setTimeout(() => { el.classList.remove('is-in'); setTimeout(() => el.remove(), 340); }, opts.duration || 3400);
}

// ───────────────────────── 셸 ─────────────────────────
function renderShell() {
  const app = document.getElementById('app');
  app.dataset.boot = 'ready';
  app.innerHTML = `
  <header class="topbar">
    <div class="topbar-in">
      <button class="brand" data-act="nav" data-view="overview" aria-label="ONE THING 오늘">
        <span class="brand-mark">${icon('target', 20)}</span>
        <span class="brand-name">ONE THING</span>
        <span class="brand-sub">하나만</span>
      </button>
      <nav class="steps" id="steps" aria-label="4단계 진행">
        <span class="steps-indicator" id="stepsIndicator" aria-hidden="true"></span>
        ${NAV.map((n) => `<button class="step-btn" data-act="nav" data-view="${n.view}" data-nav="${n.view}">${n.num ? `<i>${n.num}</i>` : ''}<span>${n.label}</span></button>`).join('')}
      </nav>
      <div class="top-actions">
        <button class="timer-pill" id="timerPill" data-act="timer-open" hidden>${icon('timer', 15)}<span id="pillTime">00:00</span></button>
        <button class="icon-btn" id="undoBtn" data-act="undo" title="되돌리기 (Ctrl+Z)" aria-label="되돌리기">${icon('undo', 18)}</button>
        <button class="icon-btn" id="themeBtn" data-act="theme" title="라이트/다크" aria-label="테마 전환">${icon('moon', 18)}</button>
        <button class="account-btn" id="accountBtn" data-act="account">${icon('user', 16)}<span id="accountLabel">로그인</span></button>
      </div>
    </div>
  </header>
  <main id="view" class="view" tabindex="-1"></main>
  <footer class="foot"><span>ONE THING · 하나만 · 하나씩</span></footer>`;
}

function positionIndicator(scrollActive) {
  const nav = document.getElementById('steps');
  const ind = document.getElementById('stepsIndicator');
  const active = nav && nav.querySelector('.step-btn.is-active');
  if (!nav || !ind || !active) return;
  ind.style.width = `${active.offsetWidth}px`;
  ind.style.transform = `translateX(${active.offsetLeft}px)`;
  ind.style.opacity = '1';
  if (scrollActive && nav.scrollWidth > nav.clientWidth + 2) {
    const target = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
    nav.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
  }
}

function updateHeader(scrollActive = false) {
  if (!S.state) return;
  const theme = S.state.settings.theme;
  applyTheme(theme);
  const themeBtn = document.getElementById('themeBtn');
  if (themeBtn) themeBtn.innerHTML = icon(theme === 'dark' ? 'sun' : 'moon', 18);
  const label = document.getElementById('accountLabel');
  if (label) label.textContent = S.account ? (S.account.displayName || S.account.username) : '로그인';
  const accBtn = document.getElementById('accountBtn');
  if (accBtn) accBtn.classList.toggle('is-account', Boolean(S.account));
  const undoBtn = document.getElementById('undoBtn');
  if (undoBtn) undoBtn.disabled = S.undoStack.length === 0;
  document.querySelectorAll('.step-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.nav === S.ui.view));
  positionIndicator(scrollActive);
  updateTimerDom();
}

function ensureSelection() {
  const opts = actionOptions(S.state);
  if (!S.ui.selectedAction && opts[0]) S.ui.selectedAction = opts[0].text;
}

function renderView() {
  const root = document.getElementById('view');
  if (!root) return;
  const name = VIEWS[S.ui.view] ? S.ui.view : 'overview';
  S.ui.view = name;
  const animate = name !== lastView;
  lastView = name;
  if (name === 'focus') ensureSelection();
  root.innerHTML = VIEWS[name].render(S);
  root.dataset.view = name;
  root.classList.toggle('no-anim', !animate);
  requestAnimationFrame(() => {
    root.querySelectorAll('.meter-fill[data-p]').forEach((el) => el.style.setProperty('--p', el.dataset.p));
  });
}

function renderAll() {
  updateHeader();
  renderView();
  renderOverlays();
}

// ───────────────────────── 오버레이(계정 · 체크인 · 집중 타이머) ─────────────────────────
function accountModalHtml() {
  if (S.account) {
    return `<div class="modal-backdrop" data-act="backdrop"></div>
    <div class="modal account-modal" role="dialog" aria-modal="true" aria-label="계정">
      <div class="modal-head"><span class="kicker">계정</span><button class="icon-btn icon-btn-sm" data-act="backdrop" aria-label="닫기">${icon('x', 16)}</button></div>
      <div class="account-card">
        <span class="account-avatar">${icon('user', 22)}</span>
        <span><span class="account-name">${esc(S.account.displayName || S.account.username)}</span><span class="muted account-handle">@${esc(S.account.username)}</span></span>
      </div>
      <p class="modal-sub">이 작업 공간은 계정에 연결되어 있어 휴대폰과 PC에서 그대로 이어집니다.</p>
      <div class="modal-actions">
        <button class="btn btn-ghost" data-act="logout">${icon('logout', 16)} 로그아웃</button>
        <button class="btn btn-primary" data-act="backdrop">닫기</button>
      </div>
    </div>`;
  }
  const tab = S.ui.authTab === 'signup' ? 'signup' : 'login';
  const d = S.ui.authDraft || { username: '' };
  return `<div class="modal-backdrop" data-act="backdrop"></div>
  <div class="modal account-modal" role="dialog" aria-modal="true" aria-label="로그인 및 회원가입">
    <div class="modal-head"><span class="kicker">계정 연결</span><button class="icon-btn icon-btn-sm" data-act="backdrop" aria-label="닫기">${icon('x', 16)}</button></div>
    <h2 class="modal-title">${tab === 'login' ? '다시 이어서 하기' : '계정 만들기'}</h2>
    <p class="modal-sub">${tab === 'login' ? '아이디와 비밀번호로 어느 기기에서든 같은 작업 공간을 엽니다.' : '지금 이 기기의 작업 공간이 그대로 계정에 연결됩니다. 휴대폰과 PC에서 이어서 하세요.'}</p>
    <div class="auth-tabs" role="tablist">
      <button class="auth-tab ${tab === 'login' ? 'is-on' : ''}" data-act="auth-tab" data-tab="login">로그인</button>
      <button class="auth-tab ${tab === 'signup' ? 'is-on' : ''}" data-act="auth-tab" data-tab="signup">회원가입</button>
    </div>
    <div class="auth-error" id="authError" role="alert">${S.ui.authError ? esc(S.ui.authError) : ''}</div>
    ${tab === 'login' ? `<form class="auth-form" data-form="auth-login">
      <label class="field"><span>아이디</span><input id="authUsername" name="username" value="${esc(d.username)}" autocomplete="username" placeholder="영문·숫자 3~20자" required></label>
      <label class="field"><span>비밀번호</span><input id="authPassword" name="password" type="password" autocomplete="current-password" placeholder="4자 이상" required></label>
      <button class="btn btn-primary btn-block" type="submit">로그인</button>
    </form>` : `<form class="auth-form" data-form="auth-signup">
      <label class="field"><span>아이디</span><input id="authUsername" name="username" value="${esc(d.username)}" autocomplete="username" placeholder="영문 소문자·숫자·_ . - 3~20자" required></label>
      <label class="field"><span>비밀번호</span><input id="authPassword" name="password" type="password" autocomplete="new-password" placeholder="4자 이상" required></label>
      <label class="field"><span>비밀번호 확인</span><input id="authPassword2" name="password2" type="password" autocomplete="new-password" placeholder="한 번 더" required></label>
      <button class="btn btn-primary btn-block" type="submit">회원가입하고 연결하기</button>
    </form>`}
    <p class="modal-foot-note">지금 게스트로 쓴 기록은 그대로 유지됩니다.</p>
  </div>`;
}

function checkinHtml() {
  const c = S.ui.checkin;
  return `<div class="modal-backdrop" data-act="noop"></div>
  <div class="modal checkin-modal" role="dialog" aria-modal="true" aria-labelledby="checkinTitle">
    <div class="kicker">집중 세션 마무리 · ${c.actualMin}분 기록</div>
    <h2 class="modal-title" id="checkinTitle">1시간 전보다 목표에 조금이라도 가까워졌나요?</h2>
    <p class="modal-sub">${esc(c.action)}</p>
    <div class="checkin-opts" role="group" aria-label="체크인">
      ${[['yes', '예'], ['some', '조금'], ['no', '아니오']].map(([v, l]) => `<button class="checkin-opt ${c.pick === v ? 'is-on' : ''}" data-act="checkin-pick" data-val="${v}" aria-pressed="${c.pick === v}">${l}</button>`).join('')}
    </div>
    <label class="field"><span>한 줄 메모</span><input id="checkinMemo" data-input="checkin-memo" value="${esc(c.memo)}" placeholder="예: 기획안 1편 초안 완성" maxlength="300" autocomplete="off"></label>
    <div class="modal-actions">
      <button class="btn btn-ghost" data-act="checkin-cancel">기록 없이 닫기</button>
      <button class="btn btn-primary" id="checkinSave" data-act="checkin-save" ${c.pick ? '' : 'disabled'}>기록 저장</button>
    </div>
  </div>`;
}

function timerOverlayHtml() {
  const t = S.timer;
  const R = 138;
  const C = 2 * Math.PI * R;
  const rem = remainingMs();
  const sec = Math.ceil(rem / 1000);
  const frac = Math.max(0, Math.min(1, rem / (t.plannedMin * 60000)));
  const spot = S.state.phonePark.spot || '—';
  return `<div class="focus-overlay" id="focusOverlay" role="dialog" aria-modal="true" aria-label="집중 타이머">
    <div class="fo-top"><span class="kicker">ONE THING · FOCUS</span><span class="fo-plan">${t.plannedMin}분 세션</span></div>
    <div class="fo-center">
      <div class="ring-wrap">
        <svg class="ring" viewBox="0 0 300 300" aria-hidden="true">
          <circle class="ring-track" cx="150" cy="150" r="${R}"/>
          <circle class="ring-fill" id="ringFill" cx="150" cy="150" r="${R}" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(C * (1 - frac)).toFixed(2)}"/>
        </svg>
        <div class="ring-center">
          <div class="ring-time" id="ringTime">${formatClock(sec)}</div>
          <div class="ring-sub" id="ringSub">${t.paused ? '일시정지됨' : '집중하는 중'}</div>
        </div>
      </div>
      <div class="fo-action" id="foAction">${esc(t.action)}</div>
    </div>
    <div class="fo-controls">
      <button class="btn btn-lg btn-ghost-dark" data-act="timer-toggle">${icon(t.paused ? 'play' : 'pause', 18)} ${t.paused ? '계속하기' : '일시정지'}</button>
      <button class="btn btn-lg btn-accent" data-act="timer-finish">${icon('check', 18)} 집중 마치기</button>
      <button class="btn btn-lg btn-ghost-dark" data-act="timer-minimize">나가기 — 타이머 계속</button>
    </div>
    <div class="fo-foot">
      <span class="fo-ritual">오늘 밤 폰은 <b>${esc(spot)}</b></span>
      <button class="btn btn-ghost-dark btn-sm" data-act="timer-cancel">타이머 취소</button>
    </div>
  </div>`;
}

function renderOverlays() {
  const root = document.getElementById('overlay-root');
  if (!root) return;
  let html = '';
  if (S.ui.modal === 'account') html += accountModalHtml();
  if (S.ui.checkin) html += checkinHtml();
  if (S.timer && S.ui.timerOverlay) html += timerOverlayHtml();
  root.innerHTML = html;
  document.body.classList.toggle('has-overlay', Boolean(html));
  if (S.timer && S.ui.timerOverlay) updateTimerDom();
}

// ───────────────────────── 타이머 ─────────────────────────
function saveTimer() {
  try {
    if (S.timer) localStorage.setItem(TIMER_KEY, JSON.stringify(S.timer));
    else localStorage.removeItem(TIMER_KEY);
  } catch (_) { /* 무시 */ }
}

function loadTimer() {
  try {
    const raw = localStorage.getItem(TIMER_KEY);
    if (!raw) return null;
    const t = JSON.parse(raw);
    if (!t || !t.action || !t.plannedMin) return null;
    if (!t.paused && !Number.isFinite(t.endsAt)) return null;
    return t;
  } catch (_) { return null; }
}

function remainingMs() {
  const t = S.timer;
  if (!t) return 0;
  return t.paused ? Math.max(0, t.remainingMs || 0) : Math.max(0, t.endsAt - Date.now());
}

function ensureTick() {
  if (tickHandle) return;
  tickHandle = setInterval(onTick, 250);
}

function stopTickIfIdle() {
  if (!S.timer && tickHandle) { clearInterval(tickHandle); tickHandle = null; }
}

function onTick() {
  if (!S.timer) { stopTickIfIdle(); return; }
  if (!S.timer.paused && Date.now() >= S.timer.endsAt) { finishTimer(true); return; }
  updateTimerDom();
}

function updateTimerDom() {
  const pill = document.getElementById('timerPill');
  const pillTime = document.getElementById('pillTime');
  if (!S.timer) {
    if (pill) pill.hidden = true;
    return;
  }
  const rem = remainingMs();
  const sec = Math.ceil(rem / 1000);
  if (pill) pill.hidden = false;
  if (pillTime) pillTime.textContent = formatClock(sec);
  const ringTime = document.getElementById('ringTime');
  const ringFill = document.getElementById('ringFill');
  const ringSub = document.getElementById('ringSub');
  if (ringTime) ringTime.textContent = formatClock(sec);
  if (ringFill) {
    const C = 2 * Math.PI * 138;
    const frac = Math.max(0, Math.min(1, rem / (S.timer.plannedMin * 60000)));
    ringFill.style.strokeDashoffset = (C * (1 - frac)).toFixed(2);
  }
  if (ringSub) ringSub.textContent = S.timer.paused ? '일시정지됨' : '집중하는 중';
  const toggleBtn = document.querySelector('[data-act="timer-toggle"]');
  if (toggleBtn && S.timer && S.ui.timerOverlay) {
    toggleBtn.innerHTML = `${icon(S.timer.paused ? 'play' : 'pause', 18)} ${S.timer.paused ? '계속하기' : '일시정지'}`;
  }
}

function startTimer(action, min) {
  const text = String(action || '').trim();
  if (!text) { toast('집중할 행동을 먼저 정하세요.'); return; }
  const plannedMin = Math.max(1, Math.min(180, Math.round(Number(min) || 60)));
  const now = Date.now();
  S.timer = { action: text.slice(0, 120), plannedMin, startedAt: now, endsAt: now + plannedMin * 60000, remainingMs: plannedMin * 60000, paused: false };
  S.ui.selectedAction = S.timer.action;
  S.ui.timerOverlay = true;
  saveTimer();
  ensureTick();
  renderOverlays();
  updateHeader();
}

function pauseTimer() {
  const t = S.timer;
  if (!t || t.paused) return;
  t.remainingMs = Math.max(0, t.endsAt - Date.now());
  t.paused = true;
  t.endsAt = null;
  saveTimer();
  renderOverlays();
  updateHeader();
}

function resumeTimer() {
  const t = S.timer;
  if (!t || !t.paused) return;
  t.paused = false;
  t.endsAt = Date.now() + Math.max(0, t.remainingMs || 0);
  saveTimer();
  renderOverlays();
  updateHeader();
}

function playChime() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = new AC();
    const t = ac.currentTime + 0.03;
    [[523.25, 0], [659.25, 0.18], [783.99, 0.36]].forEach(([f, d]) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.linearRampToValueAtTime(0.16, t + d + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 1.1);
      o.connect(g);
      g.connect(ac.destination);
      o.start(t + d);
      o.stop(t + d + 1.25);
    });
    setTimeout(() => { try { ac.close(); } catch (_) { /* 무시 */ } }, 2600);
  } catch (_) { /* 소리는 실패해도 타이머는 계속 */ }
}

function finishTimer(completed) {
  const t = S.timer;
  if (!t) return;
  const rem = remainingMs();
  const plannedMs = t.plannedMin * 60000;
  const elapsedMs = Math.max(0, plannedMs - rem);
  const actualMin = completed ? t.plannedMin : Math.max(1, Math.round(elapsedMs / 60000));
  const now = new Date();
  S.ui.checkin = {
    action: t.action, plannedMin: t.plannedMin, actualMin,
    startedAt: new Date(t.startedAt).toISOString(), endedAt: now.toISOString(),
    pick: null, memo: '',
  };
  S.timer = null;
  S.ui.timerOverlay = true;
  saveTimer();
  stopTickIfIdle();
  renderOverlays();
  updateHeader();
  if (completed) playChime();
}

function cancelTimer() {
  S.timer = null;
  S.ui.timerOverlay = true;
  saveTimer();
  stopTickIfIdle();
  renderOverlays();
  updateHeader();
  toast('타이머를 취소했습니다.');
}

function restoreTimer() {
  const t = loadTimer();
  if (!t) return;
  S.timer = t;
  if (!t.paused && Date.now() >= t.endsAt) { finishTimer(true); return; }
  if (t.paused && !(t.remainingMs > 0)) { finishTimer(true); return; }
  S.ui.timerOverlay = false;
  ensureTick();
  updateHeader();
  renderOverlays();
}

// ───────────────────────── 저장 보조(입력 디바운스) ─────────────────────────
const saveTimers = {};
const dirty = { calc: false, shorts: false };

function setText(id, txt) { const el = document.getElementById(id); if (el) el.textContent = txt; }

function updateCalcDom() {
  const c = S.state.bottleneck.calc;
  const fm = focusMath(c.minutesPerRun, c.extraRunsPerMonth);
  setText('calcMonthly', fm.monthlyMin ? fm.monthlyLabel : '—');
  setText('calcWeekly', fm.weeklyMin ? fm.weeklyLabel : '—');
  setText('calcPlan', fm.planLabel);
  setText('calcNote', fm.monthlyMin ? fm.formula : '예: 240분 × 2회 = 480분/월 → 120분/주 → 주 2회 × 1시간');
}

function updateCmpDom() {
  const fm = focusMath(S.state.bottleneck.calc.minutesPerRun, S.state.bottleneck.calc.extraRunsPerMonth);
  const cmp = screenComparison(fm.weeklyMin, S.state.screenTime.shortsMinPerWeek);
  setText('cmpNeedLabel', cmp.needMin ? `주 ${cmp.needLabel}` : '—');
  setText('cmpShortsLabel', cmp.shortsMin ? `주 ${cmp.shortsLabel}` : '미입력');
  setText('cmpMsg', cmp.message);
  setText('cmpDaily', cmp.needMin ? `하루 ${cmp.dailyNeedMin}분이면 됩니다.` : '');
  const nf = document.getElementById('cmpNeedFill');
  if (nf) { nf.dataset.p = cmp.needPct / 100; nf.style.setProperty('--p', cmp.needPct / 100); }
  const sf = document.getElementById('cmpShortsFill');
  if (sf) { sf.dataset.p = cmp.shortsPct / 100; sf.style.setProperty('--p', cmp.shortsPct / 100); }
}

function flushCalc(render) {
  clearTimeout(saveTimers.calc);
  if (!dirty.calc) return Promise.resolve();
  dirty.calc = false;
  const { minutesPerRun, extraRunsPerMonth } = S.state.bottleneck.calc;
  return enqueue(async () => {
    try {
      const d = await api('/api/calc', { method: 'PUT', body: { minutesPerRun, extraRunsPerMonth } });
      S.version = d.version;
    } catch (e) {
      if (e.status === 409 && e.data && e.data.state) { S.state = e.data.state; S.version = e.data.version; }
      toast(e.message || '계산을 저장하지 못했습니다.');
    }
    if (render) emit();
  });
}

function scheduleCalcSave() {
  dirty.calc = true;
  clearTimeout(saveTimers.calc);
  saveTimers.calc = setTimeout(() => { flushCalc(false); }, 650);
}

function flushShorts(render) {
  clearTimeout(saveTimers.shorts);
  if (!dirty.shorts) return Promise.resolve();
  dirty.shorts = false;
  const shortsMinPerWeek = S.state.screenTime.shortsMinPerWeek;
  return enqueue(async () => {
    try {
      const d = await api('/api/screen-time', { method: 'PUT', body: { shortsMinPerWeek } });
      S.version = d.version;
    } catch (e) {
      if (e.status === 409 && e.data && e.data.state) { S.state = e.data.state; S.version = e.data.version; }
      toast(e.message || '스크린 타임을 저장하지 못했습니다.');
    }
    if (render) emit();
  });
}

function scheduleShortsSave() {
  dirty.shorts = true;
  clearTimeout(saveTimers.shorts);
  saveTimers.shorts = setTimeout(() => { flushShorts(false); }, 650);
}

function setSaveStatus(field, text, ok) {
  const el = document.getElementById(`reason-status-${field}`);
  if (el) el.innerHTML = text ? `<span class="saved-note ${ok ? 'is-ok' : ''}">${ok ? icon('check', 12) : ''}${esc(text)}</span>` : '';
}

function updateReasonProgressDom() {
  const r = S.state.goal ? S.state.goal.reason : null;
  if (!r) return;
  const answered = (r.surface ? 1 : 0) + (r.honest ? 1 : 0) + (r.sacrifices.length ? 1 : 0);
  setText('reasonAnswered', String(answered));
  for (const [field, elId] of [['surface', 'reasonSurface'], ['honest', 'reasonHonest']]) {
    const ta = document.getElementById(elId);
    if (ta) { const card = ta.closest('.q-card'); const chk = card && card.querySelector('.chk'); if (chk) chk.classList.toggle('is-on', Boolean(r[field])); }
  }
}

function saveReasonField(field) {
  clearTimeout(saveTimers[`reason-${field}`]);
  if (!S.state.goal) return Promise.resolve();
  const value = S.state.goal.reason[field];
  return enqueue(async () => {
    try {
      const d = await api('/api/reason', { method: 'PUT', body: { [field]: value } });
      S.version = d.version;
      setSaveStatus(field, '저장됨', true);
      updateReasonProgressDom();
    } catch (e) {
      setSaveStatus(field, '저장하지 못했습니다', false);
      toast(e.message || '저장하지 못했습니다.');
    }
  });
}

function scheduleReasonSave(field) {
  setSaveStatus(field, '저장 중…', false);
  clearTimeout(saveTimers[`reason-${field}`]);
  saveTimers[`reason-${field}`] = setTimeout(() => { saveReasonField(field); }, 750);
}

async function doExport() {
  try {
    const res = await fetch('/api/export/json', { headers: { Authorization: `Bearer ${getToken()}` } });
    if (!res.ok) throw new Error('내보내기에 실패했습니다.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'one-thing-backup.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast('JSON 백업을 내려받았습니다.');
  } catch (e) {
    toast(e.message || '내보내지 못했습니다.');
  }
}

// ───────────────────────── 액션 ─────────────────────────
const actions = {
  noop: () => {},

  nav: (el) => {
    const v = el.dataset.view;
    if (!v || !VIEWS[v]) return;
    const changed = S.ui.view !== v;
    S.ui.view = v;
    if (S.ui.modal) S.ui.modal = null;
    emit();
    if (changed) window.scrollTo(0, 0);
  },

  theme: async () => {
    const next = S.state.settings.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try {
      await mutate('/api/settings', 'PUT', { theme: next }, { undo: false, quiet: true });
      const themeBtn = document.getElementById('themeBtn');
      if (themeBtn) themeBtn.innerHTML = icon(next === 'dark' ? 'sun' : 'moon', 18);
    } catch (e) { toast(e.message || '테마를 저장하지 못했습니다.'); }
  },

  undo: async () => {
    try {
      const ok = await undo();
      if (ok) toast('되돌렸습니다.');
    } catch (e) { toast(e.message || '되돌리지 못했습니다.'); }
  },

  account: () => {
    S.ui.modal = 'account';
    S.ui.authError = '';
    S.ui.authDraft = { username: '', password: '', password2: '' };
    renderOverlays();
  },

  backdrop: () => {
    S.ui.modal = null;
    S.ui.authError = '';
    renderOverlays();
  },

  'auth-tab': (el) => {
    S.ui.authTab = el.dataset.tab === 'signup' ? 'signup' : 'login';
    S.ui.authError = '';
    renderOverlays();
  },

  logout: async () => {
    await logout();
    toast('로그아웃했습니다. 새 게스트 작업 공간을 시작합니다.');
  },

  'goal-complete': async () => {
    try {
      const d = await mutate('/api/goal/complete', 'POST', {});
      S.ui.view = 'archive';
      lastView = null; // 아카이브로 전환 애니메이션
      emit();
      toast(`'${d.completed.title}' 완료 — 첫 성공 아카이브에 쌓았습니다.`, { undo: true });
    } catch (e) { toast(e.message); }
  },

  'goal-abandon': async () => {
    try {
      await mutate('/api/goal/abandon', 'POST', {});
      toast('보류 · 포기 목록으로 옮겼습니다. 다시 꺼낼 수 있습니다.', { undo: true });
    } catch (e) { toast(e.message); }
  },

  'parking-promote': async (el) => {
    try {
      await mutate(`/api/parking/${el.dataset.id}/promote`, 'POST', {});
      toast('보류 목록에서 다시 꺼냈습니다.');
    } catch (e) { toast(e.message); }
  },

  'parking-delete': async (el) => {
    try {
      await mutate(`/api/parking/${el.dataset.id}`, 'DELETE', {});
      toast('보류 목록에서 지웠습니다.', { undo: true });
    } catch (e) { toast(e.message); }
  },

  'sac-toggle': async (el) => {
    const val = el.dataset.val;
    const cur = S.state.goal ? S.state.goal.reason.sacrifices : [];
    const next = cur.includes(val) ? cur.filter((x) => x !== val) : [...cur, val];
    try { await mutate('/api/reason', 'PUT', { sacrifices: next }); } catch (e) { toast(e.message); }
  },

  'step-status': async (el) => {
    const { id, status } = el.dataset;
    try { await mutate(`/api/steps/${id}`, 'PATCH', { status }); } catch (e) { toast(e.message); }
  },

  'step-delete': async (el) => {
    try {
      await mutate(`/api/steps/${el.dataset.id}`, 'DELETE', {});
      toast('과정을 삭제했습니다.', { undo: true });
    } catch (e) { toast(e.message); }
  },

  'drill-delete': async (el) => {
    try { await mutate(`/api/drill/${el.dataset.id}`, 'DELETE', {}); } catch (e) { toast(e.message); }
  },

  'shorts-save': async () => {
    dirty.shorts = true;
    const h = Number(document.getElementById('shortsH')?.value || 0);
    const m = Number(document.getElementById('shortsM')?.value || 0);
    S.state.screenTime.shortsMinPerWeek = Math.max(0, Math.min(10080, Math.round(h * 60 + m)));
    updateCmpDom();
    await flushShorts(true);
    toast('스크린 타임을 기록했습니다.');
  },

  'spot-set': async (el) => {
    try { await mutate('/api/phone-park', 'PUT', { spot: el.dataset.val }); } catch (e) { toast(e.message); }
  },

  'park-today': async () => {
    const today = todayKst();
    const done = !phoneParkStreak(S.state.phonePark, today).todayDone;
    try {
      await mutate('/api/phone-park/check', 'PUT', { date: today, done });
      toast(done ? '오늘 밤 폰 두기 완료. 연속 일수가 올라갑니다.' : '오늘 체크를 취소했습니다.');
    } catch (e) { toast(e.message); }
  },

  'action-pick': (el) => {
    S.ui.selectedAction = el.dataset.val;
    emit();
  },

  'dur-pick': (el) => {
    S.ui.duration = Number(el.dataset.min) || 60;
    S.ui.customDurOpen = false;
    emit();
  },

  'dur-custom': () => {
    S.ui.customDurOpen = true;
    emit();
    const inp = document.getElementById('durCustomInput');
    if (inp) { inp.focus(); inp.select?.(); }
  },

  'timer-start': (el) => {
    const action = el.dataset.action || S.ui.selectedAction;
    startTimer(action, S.ui.duration || 60);
  },

  'start-focus': (el) => {
    startTimer(el.dataset.action, 60);
  },

  'timer-toggle': () => {
    if (!S.timer) return;
    if (S.timer.paused) resumeTimer(); else pauseTimer();
  },

  'timer-finish': () => finishTimer(false),

  'timer-minimize': () => {
    S.ui.timerOverlay = false;
    renderOverlays();
    updateHeader();
  },

  'timer-open': () => {
    if (!S.timer) return;
    S.ui.timerOverlay = true;
    renderOverlays();
    updateTimerDom();
  },

  'timer-cancel': () => cancelTimer(),

  'checkin-pick': (el) => {
    if (!S.ui.checkin) return;
    S.ui.checkin.pick = el.dataset.val;
    renderOverlays();
  },

  'checkin-cancel': () => {
    S.ui.checkin = null;
    renderOverlays();
    toast('기록 없이 닫았습니다.');
  },

  'checkin-save': async () => {
    const c = S.ui.checkin;
    if (!c) return;
    if (!c.pick) { toast('먼저 하나를 골라 주세요.'); return; }
    const btn = document.getElementById('checkinSave');
    if (btn) btn.disabled = true;
    try {
      await mutate('/api/sessions', 'POST', {
        action: c.action, plannedMin: c.plannedMin, actualMin: c.actualMin,
        checkin: c.pick, memo: c.memo, startedAt: c.startedAt, endedAt: c.endedAt,
      });
      S.ui.checkin = null;
      emit();
      toast('집중 세션을 기록했습니다.');
    } catch (e) {
      toast(e.message || '세션을 저장하지 못했습니다.');
      if (btn) btn.disabled = false;
    }
  },

  'session-delete': async (el) => {
    try {
      await mutate(`/api/sessions/${el.dataset.id}`, 'DELETE', {});
      toast('세션을 삭제했습니다.', { undo: true });
    } catch (e) { toast(e.message); }
  },

  'export-json': () => doExport(),
};

// ───────────────────────── 폼 ─────────────────────────
const forms = {
  'goal-add': async (form, fd) => {
    const title = String(fd.get('title') || '').trim();
    if (!title) { toast('목표를 한 줄로 적어 주세요.'); return; }
    try {
      const d = await mutate('/api/goal', 'POST', { title });
      if (d.parked) toast('이미 진행 중인 목표가 하나 있어서 보류 · 포기 목록에 넣었습니다.');
      else toast('목표를 하나 정했습니다. 나머지는 잠시 내려두세요.');
    } catch (e) { toast(e.message); }
  },

  'sac-add': async (form) => {
    const input = form.querySelector('input');
    const val = String(input ? input.value : '').trim().slice(0, 30);
    if (!val) { toast('포기할 것을 한 줄로 적어 주세요.'); return; }
    const cur = S.state.goal ? S.state.goal.reason.sacrifices : [];
    if (cur.includes(val)) { toast('이미 목록에 있습니다.'); input.value = ''; return; }
    if (cur.length >= 12) { toast('포기 목록은 12개까지 적을 수 있습니다.'); return; }
    try {
      await mutate('/api/reason', 'PUT', { sacrifices: [...cur, val] });
      const next = document.getElementById('sacCustom');
      if (next) next.focus();
    } catch (e) { toast(e.message); }
  },

  'step-add': async (form, fd) => {
    const title = String(fd.get('title') || '').trim();
    if (!title) { toast('과정을 한 줄로 적어 주세요.'); return; }
    try {
      await mutate('/api/steps', 'POST', { title });
      document.getElementById('stepAddInput')?.focus();
    } catch (e) { toast(e.message); }
  },

  'drill-add': async (form, fd) => {
    const answer = String(fd.get('answer') || '').trim();
    if (!answer) { toast('한 줄로 적어 주세요.'); return; }
    try {
      await mutate('/api/drill', 'POST', { answer });
      document.getElementById('drillInput')?.focus();
    } catch (e) { toast(e.message); }
  },

  'spot-add': async (form) => {
    const input = form.querySelector('input');
    const spot = String(input ? input.value : '').trim().slice(0, 40);
    if (!spot) { toast('폰을 둘 곳을 적어 주세요.'); return; }
    try {
      await mutate('/api/phone-park', 'PUT', { spot });
      toast(`폰 자리를 '${spot}'로 정했습니다.`);
    } catch (e) { toast(e.message); }
  },

  'action-custom': async (form) => {
    const input = form.querySelector('input');
    const val = String(input ? input.value : '').trim().slice(0, 120);
    if (!val) { toast('오늘 1시간에 할 행동을 적어 주세요.'); return; }
    S.ui.selectedAction = val;
    emit();
  },

  'auth-login': async (form, fd) => {
    const username = String(fd.get('username') || '');
    const password = String(fd.get('password') || '');
    S.ui.authDraft = { username };
    try {
      await authSubmit('login', { username, password });
      toast('로그인되었습니다. 어느 기기에서든 이어서 하세요.');
    } catch (e) {
      S.ui.authError = e.message || '로그인하지 못했습니다.';
      S.ui.modal = 'account';
      renderOverlays();
    }
  },

  'auth-signup': async (form, fd) => {
    const username = String(fd.get('username') || '');
    const password = String(fd.get('password') || '');
    const password2 = String(fd.get('password2') || '');
    S.ui.authDraft = { username };
    if (password !== password2) {
      S.ui.authError = '비밀번호가 서로 다릅니다.';
      renderOverlays();
      return;
    }
    try {
      const d = await authSubmit('signup', { username, password });
      toast(d.upgraded ? '가입 완료 — 지금 작업 공간이 그대로 계정에 연결되었습니다.' : '가입 완료.');
    } catch (e) {
      S.ui.authError = e.message || '가입하지 못했습니다.';
      S.ui.modal = 'account';
      renderOverlays();
    }
  },
};

// ───────────────────────── change / input ─────────────────────────
async function onChange(el) {
  const key = el.dataset.change || '';
  if (key === 'goal-title') {
    const title = String(el.value || '').trim();
    if (!title) { toast('목표를 한 줄로 적어 주세요.'); emit(); return; }
    if (title === S.state.goal?.title) return;
    try { await mutate('/api/goal', 'PATCH', { title }); } catch (e) { toast(e.message); }
    return;
  }
  if (key === 'step-title') {
    const title = String(el.value || '').trim();
    const step = S.state.bottleneck.steps.find((s) => s.id === el.dataset.id);
    if (!title) { toast('과정을 한 줄로 적어 주세요.'); emit(); return; }
    if (step && title === step.title) return;
    try { await mutate(`/api/steps/${el.dataset.id}`, 'PATCH', { title }); } catch (e) { toast(e.message); }
    return;
  }
  if (key === 'dur-custom') {
    const n = Math.max(1, Math.min(180, Math.round(Number(el.value) || 60)));
    S.ui.duration = n;
    S.ui.customDurOpen = true;
    emit();
    return;
  }
  if (key === 'import-file') {
    const file = el.files && el.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const state = parsed && parsed.state ? parsed.state : parsed;
      if (!state || typeof state !== 'object') throw new Error('백업 형식이 아닙니다.');
      await mutate('/api/import', 'POST', { state });
      toast('백업을 가져왔습니다.');
    } catch (e) { toast(e.message || '백업을 읽지 못했습니다.'); }
    el.value = '';
    return;
  }
  // data-input 계열의 blur 시점 저장
  const inputKey = el.dataset.input;
  if (inputKey === 'reason-surface') { saveReasonField('surface'); return; }
  if (inputKey === 'reason-honest') { saveReasonField('honest'); return; }
  if (inputKey === 'calc') { flushCalc(false); return; }
  if (inputKey === 'shorts') { flushShorts(false); return; }
}

function onInput(el) {
  const key = el.dataset.input;
  if (!key) return;
  if (key === 'reason-surface' || key === 'reason-honest') {
    const field = key === 'reason-surface' ? 'surface' : 'honest';
    if (S.state.goal) S.state.goal.reason[field] = el.value;
    scheduleReasonSave(field);
    return;
  }
  if (key === 'calc') {
    const minEl = document.getElementById('calcMin');
    const runsEl = document.getElementById('calcRuns');
    const minutesPerRun = Math.max(0, Math.min(1440, Math.round(Number(minEl?.value || 0) || 0)));
    const extraRunsPerMonth = Math.max(0, Math.min(500, Math.round(Number(runsEl?.value || 0) || 0)));
    S.state.bottleneck.calc.minutesPerRun = minutesPerRun;
    S.state.bottleneck.calc.extraRunsPerMonth = extraRunsPerMonth;
    updateCalcDom();
    scheduleCalcSave();
    return;
  }
  if (key === 'shorts') {
    const h = Math.max(0, Math.min(168, Math.round(Number(document.getElementById('shortsH')?.value || 0) || 0)));
    const m = Math.max(0, Math.min(59, Math.round(Number(document.getElementById('shortsM')?.value || 0) || 0)));
    S.state.screenTime.shortsMinPerWeek = Math.min(10080, h * 60 + m);
    updateCmpDom();
    scheduleShortsSave();
    return;
  }
  if (key === 'checkin-memo') {
    if (S.ui.checkin) S.ui.checkin.memo = el.value;
    return;
  }
}

document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  if (el.disabled) return;
  const fn = actions[el.dataset.act];
  if (!fn) return;
  ev.preventDefault();
  try { await fn(el, ev); } catch (e) { console.error(e); toast(e && e.message ? e.message : '처리하지 못했습니다.'); }
});

document.addEventListener('submit', async (ev) => {
  const form = ev.target.closest('form[data-form]');
  if (!form) return;
  ev.preventDefault();
  const fn = forms[form.dataset.form];
  if (!fn) return;
  const fd = new FormData(form);
  try { await fn(form, fd); } catch (e) { console.error(e); toast(e && e.message ? e.message : '처리하지 못했습니다.'); }
});

document.addEventListener('change', (ev) => {
  const el = ev.target.closest('[data-change], [data-input]');
  if (!el) return;
  Promise.resolve(onChange(el)).catch((e) => { console.error(e); toast(e && e.message ? e.message : '저장하지 못했습니다.'); });
});

document.addEventListener('input', (ev) => {
  const el = ev.target.closest('[data-input]');
  if (!el) return;
  onInput(el);
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    if (S.ui.modal) { S.ui.modal = null; S.ui.authError = ''; renderOverlays(); return; }
    if (S.ui.checkin) return; // 체크인은 실수로 닫히지 않게 둔다
    if (S.timer && S.ui.timerOverlay) { S.ui.timerOverlay = false; renderOverlays(); updateHeader(); }
    return;
  }
  if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && ev.key.toLowerCase() === 'z') {
    const t = ev.target;
    const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    if (typing) return;
    ev.preventDefault();
    actions.undo();
  }
});

window.addEventListener('resize', () => { positionIndicator(false); });

// ───────────────────────── 부팅 ─────────────────────────
async function main() {
  try {
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme) applyTheme(savedTheme);
  } catch (_) { /* 무시 */ }
  try {
    await boot();
  } catch (e) {
    const app = document.getElementById('app');
    app.innerHTML = `<div class="fatal"><div class="fatal-box"><span class="kicker">ONE THING</span><h1>연결하지 못했습니다</h1><p>${esc(e.message || '서버에 연결할 수 없습니다.')}</p><button class="btn btn-primary" onclick="location.reload()">다시 시도</button></div></div>`;
    return;
  }
  applyTheme(S.state.settings.theme);
  renderShell();
  subscribe(() => renderAll());
  updateHeader();
  renderView();
  renderOverlays();
  restoreTimer();
  updateHeader();
  document.getElementById('app').dataset.ready = '1';
  requestAnimationFrame(() => document.body.classList.add('is-booted'));
}

main();
