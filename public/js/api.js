// api.js — fetch 래퍼와 토큰 저장(localStorage)
const TOKEN_KEY = 'onething.token.v1';

export function getToken() {
  try { return localStorage.getItem(TOKEN_KEY) || null; } catch (_) { return null; }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch (_) { /* 저장소를 못 쓰면 메모리 세션으로만 동작 */ }
}

export async function api(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  const tk = token === undefined ? getToken() : token;
  if (tk) headers.Authorization = `Bearer ${tk}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch (_) {
    const e = new Error('서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    e.status = 0; e.code = 'network';
    throw e;
  }
  let data = null;
  try { data = await res.json(); } catch (_) { /* 빈 응답 */ }
  if (!res.ok) {
    const err = new Error((data && data.message) || `요청을 처리하지 못했습니다 (${res.status})`);
    err.status = res.status;
    err.code = data && data.code;
    err.data = data;
    throw err;
  }
  return data;
}
