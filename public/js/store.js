// store.js — ONE THING 클라이언트 상태 저장소 (서버 상태·인증·Undo·요청 큐)
import { api, getToken, setToken } from './api.js?v=1.0.0';

export const S = {
  ready: false,
  state: null,
  version: 1,
  account: null,
  guest: true,
  workspace: null,
  ui: {
    view: 'overview',
    modal: null, // 'account' | null
    authTab: 'login',
    authError: '',
    checkin: null, // { action, plannedMin, actualMin, startedAt, endedAt, pick, memo }
    timerOverlay: true,
    selectedAction: null,
    duration: 60,
    customDurOpen: false,
  },
  timer: null, // { action, plannedMin, startedAt, endsAt, remainingMs, paused }
  undoStack: [],
  queue: Promise.resolve(),
  listeners: [],
};

export function subscribe(fn) { S.listeners.push(fn); }
export function emit() { for (const fn of S.listeners) { try { fn(); } catch (e) { console.error(e); } } }

export function applyPayload(data) {
  if (data && data.state) S.state = data.state;
  if (data && data.version !== undefined) S.version = data.version;
  if (data && 'account' in data) S.account = data.account;
  if (data && 'guest' in data) S.guest = data.guest;
  if (data && data.workspace) S.workspace = data.workspace;
}

export async function boot() {
  const token = getToken();
  if (token) {
    try {
      const d = await api('/api/state');
      applyPayload(d);
      S.ready = true;
      return;
    } catch (e) {
      if (e.status === 401) setToken(null);
      else throw e;
    }
  }
  const d = await api('/api/auth/guest', { method: 'POST', body: {}, token: null });
  setToken(d.token);
  applyPayload(d);
  S.ready = true;
}

/** 모든 변경 요청은 큐로 직렬화한다(입력 저장과 버튼 클릭이 겹쳐도 버전 충돌이 나지 않게) */
export function enqueue(fn) {
  const p = S.queue.then(fn, fn);
  S.queue = p.catch(() => {});
  return p;
}

export function mutate(path, method = 'POST', body = {}, opts = {}) {
  return enqueue(async () => {
    const before = opts.undo !== false && S.state ? structuredClone(S.state) : null;
    try {
      const d = await api(path, { method, body });
      if (before) {
        S.undoStack.push({ state: before, view: opts.view || S.ui.view });
        if (S.undoStack.length > 25) S.undoStack.shift();
      }
      applyPayload(d);
      if (!opts.quiet) emit();
      return d;
    } catch (e) {
      if (e.status === 409 && e.data && e.data.state) {
        applyPayload(e.data);
        if (!opts.quiet) emit();
      }
      throw e;
    }
  });
}

export async function undo() {
  if (!S.undoStack.length) return false;
  const snap = S.undoStack.pop();
  return enqueue(async () => {
    try {
      const d = await api('/api/state', { method: 'PUT', body: { state: snap.state, baseVersion: S.version } });
      applyPayload(d);
      if (snap.view) S.ui.view = snap.view;
      emit();
      return true;
    } catch (e) {
      if (e.status === 409 && e.data && e.data.state) { applyPayload(e.data); emit(); }
      throw e;
    }
  });
}

export async function authSubmit(kind, payload) {
  const d = await api(kind === 'signup' ? '/api/auth/signup' : '/api/auth/login', { method: 'POST', body: payload });
  setToken(d.token);
  S.account = d.account;
  S.guest = false;
  S.state = d.state;
  S.version = d.version;
  S.workspace = d.workspace;
  S.undoStack = [];
  S.ui.modal = null;
  S.ui.authError = '';
  emit();
  return d;
}

export async function logout() {
  try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch (_) { /* 이미 만료됐을 수 있다 */ }
  S.account = null;
  S.guest = true;
  S.state = null;
  S.undoStack = [];
  S.ui.modal = null;
  const d = await api('/api/auth/guest', { method: 'POST', body: {}, token: null });
  setToken(d.token);
  applyPayload(d);
  emit();
}
