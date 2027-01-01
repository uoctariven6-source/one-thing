// lib/app.js — ONE THING Express 앱 (라우팅·인증·상태 API·정적 파일)
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  normalizeState, defaultState, defaultBottleneck, archiveSnapshot, APP_NAME, APP_VERSION,
} from './state.js';
import { hashPassword, verifyPassword, sha256, newToken, newId, normalizeUsername, validateUsername, validatePassword } from './auth.js';
import {
  todayKst, isValidDateKey, focusMath, focusRollup, screenComparison, phoneParkStreak,
  STEP_STATUSES, CHECKINS, DRILL_MAX,
} from '../public/js/core/logic.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const DUMMY_SALT = '00000000000000000000000000000000';
const DUMMY_HASH = '0'.repeat(128);

function publicAccount(a) {
  return a ? { id: a.id, username: a.username, displayName: a.display_name || a.username } : null;
}

function cleanText(v, max = 400) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
}

export function createApp(store, opts = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '3mb' }));

  app.use('/api', (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

  const bearer = (req) => {
    const h = req.headers.authorization || '';
    const m = /^Bearer\s+([a-f0-9]{16,128})$/i.exec(h.trim());
    return m ? m[1].toLowerCase() : null;
  };

  async function resolveAuth(req) {
    const token = bearer(req);
    if (!token) return null;
    const tokenHash = sha256(token);
    const sess = await store.getSession(tokenHash);
    if (sess) {
      const account = await store.getAccount(sess.account_id);
      if (!account) return null;
      let ws = await store.getAccountWorkspace(account.id);
      if (!ws) {
        ws = await store.createWorkspace({ id: newId('ws'), accountId: account.id, name: 'ONE THING', data: defaultState() });
      }
      return { kind: 'account', tokenHash, account, workspace: ws };
    }
    const ws = await store.getWorkspaceByGuestTokenHash(tokenHash);
    if (ws) return { kind: 'guest', tokenHash, account: null, workspace: ws };
    return null;
  }

  app.use(async (req, res, next) => {
    try { req.auth = await resolveAuth(req); next(); } catch (e) { next(e); }
  });

  const requireAuth = (req, res, next) => {
    if (!req.auth) return res.status(401).json({ ok: false, code: 'unauthorized', message: '작업 공간 인증이 필요합니다.' });
    next();
  };

  const stateOf = (ws) => normalizeState(ws && ws.data);

  /**
   * 상태를 읽어 fn(state) 로 바꾼 뒤 정규화해 저장하고, 항상 전체 상태를 돌려준다.
   * fn 이 { __respond: true, status, body } 를 돌려주면 저장 없이 그 응답을 보낸다.
   */
  async function mutate(req, res, fn) {
    const ws = req.auth.workspace;
    const state = stateOf(ws);
    const out = (await fn(state)) || {};
    if (out.__respond) return res.status(out.status || 400).json(out.body);
    const normalized = normalizeState(state);
    const r = await store.saveWorkspace(ws.id, normalized, ws.version);
    if (!r) return res.status(404).json({ ok: false, code: 'workspace_missing' });
    if (r.conflict) {
      return res.status(409).json({ ok: false, code: 'conflict', message: '다른 기기에서 먼저 저장되었습니다.', version: r.version, state: normalizeState(r.data) });
    }
    return res.status(out.status || 200).json({ ok: true, version: r.version, state: normalized, ...(out.extra || {}) });
  }

  const fail = (status, code, message) => ({ __respond: true, status, body: { ok: false, code, message } });

  // ───────────────────────── 헬스 ─────────────────────────
  app.get('/api/health', async (req, res) => {
    let db = { connected: false, driver: store.driver, latencyMs: null };
    try {
      const ms = await store.ping();
      db = { connected: ms >= 0, driver: store.driver, latencyMs: ms };
    } catch (e) {
      db.error = 'ping_failed';
    }
    res.json({
      ok: true, name: APP_NAME, version: APP_VERSION,
      time: new Date().toISOString(), uptimeSec: Math.round(process.uptime()), db,
    });
  });

  // ───────────────────────── 계정/인증 ─────────────────────────
  app.post('/api/auth/guest', async (req, res, next) => {
    try {
      if (req.auth) {
        return res.json({
          ok: true, created: false, workspace: { id: req.auth.workspace.id, name: req.auth.workspace.name },
          account: publicAccount(req.auth.account), guest: req.auth.kind === 'guest',
          state: stateOf(req.auth.workspace), version: req.auth.workspace.version,
        });
      }
      const token = newToken(32);
      const ws = await store.createWorkspace({ id: newId('ws'), guestTokenHash: sha256(token), name: 'ONE THING', data: defaultState() });
      res.status(201).json({
        ok: true, created: true, token, workspace: { id: ws.id, name: ws.name }, account: null, guest: true,
        state: normalizeState(ws.data), version: ws.version,
      });
    } catch (e) { next(e); }
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({
      ok: true, guest: req.auth.kind === 'guest', account: publicAccount(req.auth.account),
      workspace: { id: req.auth.workspace.id, name: req.auth.workspace.name }, version: req.auth.workspace.version,
    });
  });

  app.post('/api/auth/signup', async (req, res, next) => {
    try {
      if (req.auth && req.auth.kind === 'account') {
        return res.status(400).json({ ok: false, code: 'already_logged_in', message: '이미 로그인되어 있습니다.' });
      }
      const u = validateUsername(req.body && req.body.username);
      if (!u.ok) return res.status(400).json({ ok: false, code: 'invalid_username', message: u.message });
      const p = validatePassword(req.body && req.body.password);
      if (!p.ok) return res.status(400).json({ ok: false, code: 'invalid_password', message: p.message });
      const existing = await store.findAccountByUsernameKey(u.key);
      if (existing) return res.status(409).json({ ok: false, code: 'username_taken', message: '이미 사용 중인 아이디입니다.' });

      const { hash, salt } = hashPassword(String(req.body.password));
      const account = await store.createAccount({
        id: newId('acc'), username: String(req.body.username).trim(), usernameKey: u.key,
        displayName: cleanText(req.body.displayName || req.body.username || '', 30) || u.key,
        passHash: hash, passSalt: salt,
      });
      if (!account) return res.status(409).json({ ok: false, code: 'username_taken', message: '이미 사용 중인 아이디입니다.' });

      let ws, upgraded = false;
      if (req.auth && req.auth.kind === 'guest' && req.auth.workspace && !req.auth.workspace.account_id) {
        ws = await store.upgradeWorkspaceToAccount(req.auth.workspace.id, account.id);
        upgraded = true;
      } else {
        ws = await store.createWorkspace({ id: newId('ws'), accountId: account.id, name: 'ONE THING', data: defaultState() });
      }
      const token = newToken(32);
      await store.createSession({ tokenHash: sha256(token), accountId: account.id });
      res.status(201).json({
        ok: true, token, upgraded, account: publicAccount(account),
        workspace: { id: ws.id, name: ws.name }, state: stateOf(ws), version: ws.version,
      });
    } catch (e) { next(e); }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const key = normalizeUsername(req.body && req.body.username);
      const pw = String((req.body && req.body.password) || '');
      const account = key ? await store.findAccountByUsernameKey(key) : null;
      // 계정이 없어도 같은 비용의 비교를 해 응답 시간으로 계정 존재를 알 수 없게 한다
      const ok = account ? verifyPassword(pw, account.pass_salt, account.pass_hash) : (verifyPassword(pw, DUMMY_SALT, DUMMY_HASH), false);
      if (!account || !ok) return res.status(401).json({ ok: false, code: 'invalid_credentials', message: '아이디 또는 비밀번호가 맞지 않습니다.' });
      const token = newToken(32);
      await store.createSession({ tokenHash: sha256(token), accountId: account.id });
      let ws = await store.getAccountWorkspace(account.id);
      if (!ws) ws = await store.createWorkspace({ id: newId('ws'), accountId: account.id, name: 'ONE THING', data: defaultState() });
      res.json({
        ok: true, token, account: publicAccount(account),
        workspace: { id: ws.id, name: ws.name }, state: stateOf(ws), version: ws.version,
      });
    } catch (e) { next(e); }
  });

  app.post('/api/auth/logout', requireAuth, async (req, res, next) => {
    try {
      if (req.auth.kind === 'account') await store.deleteSession(req.auth.tokenHash);
      res.json({ ok: true });
    } catch (e) { next(e); }
  });

  // ───────────────────────── 상태 문서 ─────────────────────────
  app.get('/api/state', requireAuth, async (req, res, next) => {
    try {
      await store.touchWorkspace(req.auth.workspace.id).catch(() => {});
      res.json({
        ok: true, guest: req.auth.kind === 'guest', account: publicAccount(req.auth.account),
        workspace: { id: req.auth.workspace.id, name: req.auth.workspace.name },
        state: stateOf(req.auth.workspace), version: req.auth.workspace.version,
      });
    } catch (e) { next(e); }
  });

  app.put('/api/state', requireAuth, async (req, res, next) => {
    try {
      const body = req.body || {};
      const baseVersion = body.baseVersion === undefined ? req.auth.workspace.version : Number(body.baseVersion);
      const normalized = normalizeState(body.state);
      const r = await store.saveWorkspace(req.auth.workspace.id, normalized, baseVersion);
      if (!r) return res.status(404).json({ ok: false, code: 'workspace_missing' });
      if (r.conflict) return res.status(409).json({ ok: false, code: 'conflict', message: '다른 기기에서 먼저 저장되었습니다.', version: r.version, state: normalizeState(r.data) });
      res.json({ ok: true, version: r.version, state: normalized });
    } catch (e) { next(e); }
  });

  // ───────────────────────── 01 목표 하나 ─────────────────────────
  app.post('/api/goal', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    const title = cleanText(req.body && req.body.title, 80);
    if (!title) return fail(400, 'invalid_title', '목표를 한 줄로 적어 주세요.');
    if (state.goal) {
      // 활성 목표는 딱 하나 — 두 번째 목표는 조용히 보류 · 포기 목록으로
      const item = { id: newId('park'), title, createdAt: new Date().toISOString() };
      state.parking.push(item);
      return { status: 200, extra: { parked: true, parkingItem: item } };
    }
    const startedAtRaw = req.body && req.body.startedAt;
    if (startedAtRaw !== undefined && !isValidDateKey(startedAtRaw)) return fail(400, 'invalid_started_at', '시작일 형식이 잘못되었습니다.');
    state.goal = {
      id: newId('goal'), title, startedAt: startedAtRaw || todayKst(), createdAt: new Date().toISOString(),
      reason: { surface: '', honest: '', sacrifices: [] },
    };
    state.bottleneck = defaultBottleneck();
    return { status: 201, extra: { parked: false, goal: state.goal } };
  }));

  app.patch('/api/goal', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    if (!state.goal) return fail(409, 'no_goal', '진행 중인 목표가 없습니다.');
    if (req.body && 'title' in req.body) {
      const title = cleanText(req.body.title, 80);
      if (!title) return fail(400, 'invalid_title', '목표를 한 줄로 적어 주세요.');
      state.goal.title = title;
    }
    if (req.body && 'startedAt' in req.body) {
      if (!isValidDateKey(req.body.startedAt)) return fail(400, 'invalid_started_at', '시작일 형식이 잘못되었습니다.');
      state.goal.startedAt = req.body.startedAt;
    }
    return { extra: { goal: state.goal } };
  }));

  app.post('/api/goal/complete', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    if (!state.goal) return fail(409, 'no_goal', '진행 중인 목표가 없습니다.');
    const snap = archiveSnapshot(state, todayKst());
    state.archive.push(snap);
    state.goal = null;
    state.bottleneck = defaultBottleneck();
    return { extra: { completed: snap } };
  }));

  app.post('/api/goal/abandon', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    if (!state.goal) return fail(409, 'no_goal', '진행 중인 목표가 없습니다.');
    const item = { id: newId('park'), title: state.goal.title, createdAt: new Date().toISOString() };
    state.parking.push(item);
    state.goal = null;
    state.bottleneck = defaultBottleneck();
    return { extra: { parked: true, parkingItem: item } };
  }));

  app.post('/api/parking/:id/promote', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    const idx = state.parking.findIndex((p) => p.id === req.params.id);
    if (idx < 0) return fail(404, 'not_found', '보류 목록에 없는 항목입니다.');
    if (state.goal) return fail(409, 'goal_active', '이미 진행 중인 목표가 하나 있습니다. 하나만 하세요.');
    const [item] = state.parking.splice(idx, 1);
    state.goal = { id: newId('goal'), title: item.title, startedAt: todayKst(), createdAt: new Date().toISOString(), reason: { surface: '', honest: '', sacrifices: [] } };
    state.bottleneck = defaultBottleneck();
    return { status: 201, extra: { goal: state.goal } };
  }));

  app.delete('/api/parking/:id', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    const before = state.parking.length;
    state.parking = state.parking.filter((p) => p.id !== req.params.id);
    if (state.parking.length === before) return fail(404, 'not_found', '보류 목록에 없는 항목입니다.');
    return {};
  }));

  // ───────────────────────── 02 솔직한 이유 ─────────────────────────
  app.put('/api/reason', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    if (!state.goal) return fail(409, 'no_goal', '먼저 01 목표 하나에서 목표를 정하세요.');
    const b = req.body || {};
    if ('surface' in b) {
      if (typeof b.surface !== 'string') return fail(400, 'invalid_reason', '문장으로 적어 주세요.');
      state.goal.reason.surface = cleanText(b.surface, 600);
    }
    if ('honest' in b) {
      if (typeof b.honest !== 'string') return fail(400, 'invalid_reason', '문장으로 적어 주세요.');
      state.goal.reason.honest = cleanText(b.honest, 600);
    }
    if ('sacrifices' in b) {
      if (!Array.isArray(b.sacrifices)) return fail(400, 'invalid_sacrifices', '포기 목록은 배열이어야 합니다.');
      state.goal.reason.sacrifices = b.sacrifices;
    }
    return { extra: { reason: state.goal.reason } };
  }));

  // ───────────────────────── 03 병목 찾기 ─────────────────────────
  app.post('/api/steps', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    if (!state.goal) return fail(409, 'no_goal', '먼저 01 목표 하나에서 목표를 정하세요.');
    const title = cleanText(req.body && req.body.title, 80);
    if (!title) return fail(400, 'invalid_title', '과정을 한 줄로 적어 주세요.');
    if (state.bottleneck.steps.length >= 40) return fail(400, 'step_limit', '과정은 40개까지 적을 수 있습니다.');
    const step = { id: newId('step'), title, status: 'normal', createdAt: new Date().toISOString() };
    state.bottleneck.steps.push(step);
    return { status: 201, extra: { step } };
  }));

  app.patch('/api/steps/:id', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    const step = state.bottleneck.steps.find((s) => s.id === req.params.id);
    if (!step) return fail(404, 'not_found', '과정을 찾을 수 없습니다.');
    const b = req.body || {};
    if ('title' in b) {
      const title = cleanText(b.title, 80);
      if (!title) return fail(400, 'invalid_title', '과정을 한 줄로 적어 주세요.');
      step.title = title;
    }
    if ('status' in b) {
      if (!STEP_STATUSES.includes(b.status)) return fail(400, 'invalid_status', '상태 값이 잘못되었습니다.');
      if (b.status === 'bottleneck') {
        // 병목은 딱 하나만 — 나머지는 주의로 내린다
        for (const s of state.bottleneck.steps) if (s.id !== step.id && s.status === 'bottleneck') s.status = 'caution';
      }
      step.status = b.status;
    }
    return { extra: { step } };
  }));

  app.delete('/api/steps/:id', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    const before = state.bottleneck.steps.length;
    state.bottleneck.steps = state.bottleneck.steps.filter((s) => s.id !== req.params.id);
    if (state.bottleneck.steps.length === before) return fail(404, 'not_found', '과정을 찾을 수 없습니다.');
    return {};
  }));

  app.post('/api/drill', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    if (!state.goal) return fail(409, 'no_goal', '먼저 01 목표 하나에서 목표를 정하세요.');
    if (state.bottleneck.drill.length >= DRILL_MAX) return fail(400, 'drill_limit', `왜? 는 ${DRILL_MAX}단계까지 파고들 수 있습니다.`);
    const answer = cleanText(req.body && req.body.answer, 400);
    if (!answer) return fail(400, 'invalid_answer', '한 줄로 적어 주세요.');
    const item = { id: newId('why'), answer, createdAt: new Date().toISOString() };
    state.bottleneck.drill.push(item);
    return { status: 201, extra: { drill: item } };
  }));

  app.patch('/api/drill/:id', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    const item = state.bottleneck.drill.find((d) => d.id === req.params.id);
    if (!item) return fail(404, 'not_found', '항목을 찾을 수 없습니다.');
    const answer = cleanText(req.body && req.body.answer, 400);
    if (!answer) return fail(400, 'invalid_answer', '한 줄로 적어 주세요.');
    item.answer = answer;
    return { extra: { drill: item } };
  }));

  app.delete('/api/drill/:id', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    const before = state.bottleneck.drill.length;
    state.bottleneck.drill = state.bottleneck.drill.filter((d) => d.id !== req.params.id);
    if (state.bottleneck.drill.length === before) return fail(404, 'not_found', '항목을 찾을 수 없습니다.');
    return {};
  }));

  app.put('/api/calc', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    const b = req.body || {};
    if ('minutesPerRun' in b && !Number.isFinite(Number(b.minutesPerRun))) return fail(400, 'invalid_calc', '분 단위 숫자를 넣어 주세요.');
    if ('extraRunsPerMonth' in b && !Number.isFinite(Number(b.extraRunsPerMonth))) return fail(400, 'invalid_calc', '횟수 숫자를 넣어 주세요.');
    if ('minutesPerRun' in b && (Number(b.minutesPerRun) < 0 || Number(b.minutesPerRun) > 1440)) return fail(400, 'invalid_calc', '작업당 소요 시간은 0~1440분이어야 합니다.');
    if ('extraRunsPerMonth' in b && (Number(b.extraRunsPerMonth) < 0 || Number(b.extraRunsPerMonth) > 500)) return fail(400, 'invalid_calc', '추가 필요 횟수는 0~500회여야 합니다.');
    if ('minutesPerRun' in b) state.bottleneck.calc.minutesPerRun = Math.round(Number(b.minutesPerRun));
    if ('extraRunsPerMonth' in b) state.bottleneck.calc.extraRunsPerMonth = Math.round(Number(b.extraRunsPerMonth));
    const result = focusMath(state.bottleneck.calc.minutesPerRun, state.bottleneck.calc.extraRunsPerMonth);
    return { extra: { calc: state.bottleneck.calc, result } };
  }));

  // ───────────────────────── 04 환경 · 집중 ─────────────────────────
  app.put('/api/screen-time', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    const v = Number(req.body && req.body.shortsMinPerWeek);
    if (!Number.isFinite(v)) return fail(400, 'invalid_screen_time', '시간을 숫자로 넣어 주세요.');
    if (v < 0 || v > 10080) return fail(400, 'invalid_screen_time', '한 주는 10,080분까지입니다.');
    state.screenTime.shortsMinPerWeek = Math.round(v);
    const need = focusMath(state.bottleneck.calc.minutesPerRun, state.bottleneck.calc.extraRunsPerMonth).weeklyMin;
    return { extra: { comparison: screenComparison(need, state.screenTime.shortsMinPerWeek) } };
  }));

  app.put('/api/phone-park', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    const spot = cleanText(req.body && req.body.spot, 40);
    state.phonePark.spot = spot;
    return { extra: { streak: phoneParkStreak(state.phonePark, todayKst()) } };
  }));

  app.put('/api/phone-park/check', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    const today = todayKst();
    const date = req.body && req.body.date ? String(req.body.date) : today;
    if (!isValidDateKey(date)) return fail(400, 'invalid_date', '날짜 형식이 잘못되었습니다.');
    if (date > today) return fail(400, 'invalid_date', '오늘 이후는 미리 체크할 수 없습니다.');
    const done = req.body && req.body.done !== undefined ? Boolean(req.body.done) : true;
    if (done) state.phonePark.log[date] = true; else delete state.phonePark.log[date];
    return { extra: { streak: phoneParkStreak(state.phonePark, today) } };
  }));

  app.post('/api/sessions', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    const b = req.body || {};
    const action = cleanText(b.action, 120);
    if (!action) return fail(400, 'invalid_action', '집중할 행동을 한 줄로 적어 주세요.');
    const plannedMin = b.plannedMin === undefined ? state.settings.focusDefault : Number(b.plannedMin);
    const actualMin = b.actualMin === undefined ? plannedMin : Number(b.actualMin);
    if (!Number.isFinite(plannedMin) || plannedMin < 1 || plannedMin > 300) return fail(400, 'invalid_minutes', '계획 시간은 1~300분이어야 합니다.');
    if (!Number.isFinite(actualMin) || actualMin < 1 || actualMin > 300) return fail(400, 'invalid_minutes', '실제 시간은 1~300분이어야 합니다.');
    if (b.checkin !== undefined && b.checkin !== null && !CHECKINS.includes(b.checkin)) return fail(400, 'invalid_checkin', '체크인 값이 잘못되었습니다.');
    const date = b.date ? String(b.date) : todayKst();
    if (!isValidDateKey(date)) return fail(400, 'invalid_date', '날짜 형식이 잘못되었습니다.');
    if (date > todayKst()) return fail(400, 'invalid_date', '미래 날짜로는 기록할 수 없습니다.');
    const session = {
      id: newId('ses'),
      date,
      startedAt: typeof b.startedAt === 'string' && !Number.isNaN(Date.parse(b.startedAt)) ? new Date(b.startedAt).toISOString() : new Date().toISOString(),
      endedAt: typeof b.endedAt === 'string' && !Number.isNaN(Date.parse(b.endedAt)) ? new Date(b.endedAt).toISOString() : new Date().toISOString(),
      action,
      plannedMin: Math.round(plannedMin),
      actualMin: Math.round(actualMin),
      checkin: CHECKINS.includes(b.checkin) ? b.checkin : null,
      memo: cleanText(b.memo, 300),
      goalId: state.goal ? state.goal.id : null,
    };
    state.sessions.push(session);
    const rollup = focusRollup(state.sessions, todayKst(), state.settings);
    return { status: 201, extra: { session, rollup } };
  }));

  app.delete('/api/sessions/:id', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    const before = state.sessions.length;
    state.sessions = state.sessions.filter((s) => s.id !== req.params.id);
    if (state.sessions.length === before) return fail(404, 'not_found', '세션을 찾을 수 없습니다.');
    return { extra: { rollup: focusRollup(state.sessions, todayKst(), state.settings) } };
  }));

  app.put('/api/settings', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    const b = req.body || {};
    if ('theme' in b && !['light', 'dark'].includes(b.theme)) return fail(400, 'invalid_theme', '테마 값이 잘못되었습니다.');
    if ('focusDefault' in b && (!Number.isFinite(Number(b.focusDefault)) || Number(b.focusDefault) < 5 || Number(b.focusDefault) > 180)) return fail(400, 'invalid_focus_default', '기본 집중 시간은 5~180분이어야 합니다.');
    if ('weeklyGoalMin' in b && (!Number.isFinite(Number(b.weeklyGoalMin)) || Number(b.weeklyGoalMin) < 10 || Number(b.weeklyGoalMin) > 5000)) return fail(400, 'invalid_goal', '주간 목표는 10~5,000분이어야 합니다.');
    if ('monthlyGoalMin' in b && (!Number.isFinite(Number(b.monthlyGoalMin)) || Number(b.monthlyGoalMin) < 30 || Number(b.monthlyGoalMin) > 20000)) return fail(400, 'invalid_goal', '월간 목표는 30~20,000분이어야 합니다.');
    if ('theme' in b) state.settings.theme = b.theme;
    if ('focusDefault' in b) state.settings.focusDefault = Math.round(Number(b.focusDefault));
    if ('weeklyGoalMin' in b) state.settings.weeklyGoalMin = Math.round(Number(b.weeklyGoalMin));
    if ('monthlyGoalMin' in b) state.settings.monthlyGoalMin = Math.round(Number(b.monthlyGoalMin));
    return { extra: { settings: state.settings } };
  }));

  // ───────────────────────── 내보내기 / 가져오기 ─────────────────────────
  app.get('/api/export/json', requireAuth, (req, res) => {
    const state = stateOf(req.auth.workspace);
    const payload = { app: APP_NAME, version: APP_VERSION, exportedAt: new Date().toISOString(), state };
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="one-thing-backup.json"');
    res.send(JSON.stringify(payload, null, 2));
  });

  app.post('/api/import', requireAuth, (req, res, next) => mutate(req, res, async (state) => {
    const body = req.body || {};
    const incoming = Object.prototype.hasOwnProperty.call(body, 'state') ? body.state : body;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return fail(400, 'invalid_backup', '백업 파일 형식이 아닙니다.');
    const normalized = normalizeState(incoming);
    Object.keys(state).forEach((k) => { delete state[k]; });
    Object.assign(state, normalized);
    return {};
  }));

  app.use('/api', (req, res) => res.status(404).json({ ok: false, code: 'not_found' }));

  // ───────────────────────── 정적 파일 ─────────────────────────
  app.get(['/', '/index.html'], (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  app.use(express.static(PUBLIC_DIR, {
    index: false,
    etag: true,
    setHeaders(res, filePath) {
      const p = filePath.replace(/\\/g, '/');
      if (/\.(html|js|css)$/i.test(p) || /\.webmanifest$/i.test(p)) res.setHeader('Cache-Control', 'no-cache');
      else res.setHeader('Cache-Control', 'public, max-age=86400');
    },
  }));

  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err && err.type === 'entity.too.large') return res.status(413).json({ ok: false, code: 'too_large', message: '요청이 너무 큽니다.' });
    if (err && err.type === 'entity.parse.failed') return res.status(400).json({ ok: false, code: 'bad_json', message: '잘못된 요청 형식입니다.' });
    console.error('[one-thing] error:', err && err.message ? err.message : err);
    if (res.headersSent) return;
    res.status(500).json({ ok: false, code: 'server_error', message: '서버 오류가 발생했습니다.' });
  });

  return app;
}
