// ui.js — 공용 DOM/문자열 유틸 (이스케이프·미터 SVG·페이지 헤드)
import { icon } from './icons.js?v=1.0.0';

export function esc(v) {
  return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

/** 가로 SVG 미터: data-p 퍼센트로 채워진다 (after() 에서 0 → p 로 자란다) */
export function meter(pct, kind = 'ink', attrs = '') {
  const p = Math.max(0, Math.min(100, Number(pct) || 0)) / 100;
  return `<svg class="meter meter-${kind}" viewBox="0 0 300 8" preserveAspectRatio="none" aria-hidden="true" ${attrs}><rect class="meter-track" x="0" y="0" width="300" height="8"/><rect class="meter-fill" data-p="${p}" x="0" y="0" width="300" height="8" style="--p:0"/></svg>`;
}

export function pageHead(step, title, sub) {
  return `<header class="page-head reveal">
    <span class="kicker">${esc(step)}</span>
    <h1 class="page-title">${esc(title)}</h1>
    <p class="page-sub">${esc(sub)}</p>
  </header>`;
}

export function emptyCard(iconName, title, text, actionHtml = '') {
  return `<article class="card empty-card reveal">
    <div class="empty-mark">${icon(iconName, 26)}</div>
    <h3>${esc(title)}</h3>
    <p>${esc(text)}</p>
    ${actionHtml}
  </article>`;
}

export function connector(cls = '') {
  return `<div class="connector ${cls}" aria-hidden="true"><svg width="12" height="26" viewBox="0 0 12 26"><line x1="6" y1="0" x2="6" y2="26" stroke="currentColor" stroke-width="1"/><rect x="4.5" y="11.5" width="3" height="3" fill="currentColor"/></svg></div>`;
}

export function checkbox(checked) {
  return `<span class="chk ${checked ? 'is-on' : ''}" aria-hidden="true"><svg viewBox="0 0 20 20" width="20" height="20"><rect x="1" y="1" width="18" height="18" class="chk-box"/><path class="chk-path" d="M5.2 10.4l3.2 3.2 6.4-6.8"/></svg></span>`;
}
