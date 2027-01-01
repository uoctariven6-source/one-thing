// views/archive.js — 기록 (첫 성공 아카이브 · 전체 집중 기록 · JSON 백업)
import { esc, pageHead, emptyCard } from '../ui.js?v=1.0.0';
import { icon } from '../icons.js?v=1.0.0';
import { formatDateKo, formatDateShort, formatDuration, CHECKIN_LABEL, todayKst, focusRollup } from '../core/logic.js?v=1.0.0';

export function render(S) {
  const state = S.state;
  const archive = [...state.archive].sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)));
  const sessions = [...state.sessions].sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
  const rollup = focusRollup(state.sessions, todayKst(), state.settings);

  const archiveHtml = archive.length
    ? archive.map((a) => `<article class="card arch-card reveal">
        <div class="arch-top">
          <span class="badge badge-ink">${icon('check', 13)} 완료</span>
          <span class="muted">${formatDateKo(a.startedAt)} — ${formatDateKo(a.completedAt)} · ${a.days}일</span>
        </div>
        <h3 class="arch-title">${esc(a.title)}</h3>
        <div class="arch-grid">
          <div><span class="kicker">솔직한 이유</span><p>${esc(a.reason.honest || a.reason.surface || '—')}</p></div>
          <div><span class="kicker">최종 행동</span><p>${esc(a.bottleneck.action || a.bottleneck.stepTitle || '—')}</p></div>
          <div><span class="kicker">집중 계획</span><p>${esc(a.bottleneck.planLabel || '—')}${a.focusMin ? ` · 누적 ${formatDuration(a.focusMin)}` : ''}</p></div>
        </div>
        ${a.reason.sacrifices.length ? `<div class="tradeoff-chips arch-sac">${a.reason.sacrifices.map((s) => `<span class="tag">${esc(s)}</span>`).join('')}</div>` : ''}
      </article>`).join('')
    : emptyCard('flag', '아직 첫 성공이 없습니다', '01 목표 하나에서 목표를 끝내면 이곳에 첫 성공이 쌓입니다. 성공 경험은 다음 성공의 근거가 됩니다.',
      `<button class="btn btn-primary" data-act="nav" data-view="goal">01 목표 하나로 가기 ${icon('arrowRight', 16)}</button>`);

  const sessionsHtml = sessions.length
    ? `<ul class="session-log session-log-full">${sessions.slice(0, 60).map((s) => `<li class="session-item">
        <div class="si-main"><span class="si-date">${formatDateShort(s.date)}</span><span class="si-action">${esc(s.action)}</span></div>
        <div class="si-meta">
          <span class="si-min">${s.plannedMin}분 중 ${s.actualMin}분</span>
          ${s.checkin ? `<span class="checkin-tag checkin-${s.checkin}">${CHECKIN_LABEL[s.checkin]}</span>` : ''}
          ${s.memo ? `<span class="si-memo">${esc(s.memo)}</span>` : ''}
        </div>
      </li>`).join('')}</ul>`
    : `<div class="empty-inline">아직 집중 세션이 없습니다.</div>`;

  return `<section class="view-inner view-archive">
    ${pageHead('ARCHIVE', '기록', '첫 성공은 다음 성공의 근거가 됩니다.')}
    <div class="archive-stats reveal" style="--i:1">
      <div class="stat"><span class="kicker">완료한 목표</span><b>${archive.length}</b></div>
      <div class="stat"><span class="kicker">집중 세션</span><b>${rollup.sessionCount}</b></div>
      <div class="stat"><span class="kicker">누적 집중</span><b>${formatDuration(rollup.totalMin)}</b></div>
      <div class="stat"><span class="kicker">보류 · 포기</span><b>${state.parking.length}</b></div>
    </div>

    <div class="section-head reveal" style="--i:1"><h2>첫 성공 아카이브</h2><span class="card-meta">${archive.length}개</span></div>
    <div class="archive-list">${archiveHtml}</div>

    <div class="section-head reveal" style="--i:2"><h2>전체 집중 기록</h2><span class="card-meta">${sessions.length}개</span></div>
    <article class="card reveal" style="--i:2">${sessionsHtml}</article>

    <div class="section-head reveal" style="--i:3"><h2>데이터</h2><span class="card-meta">JSON 백업</span></div>
    <article class="card data-card reveal" style="--i:3">
      <p class="muted">이 작업 공간의 모든 기록을 파일 하나로 내려받거나, 다른 기기에서 그대로 불러올 수 있습니다.</p>
      <div class="data-actions">
        <button class="btn" data-act="export-json">${icon('download', 16)} JSON 내보내기</button>
        <label class="btn file-btn">${icon('upload', 16)} JSON 가져오기<input id="importFile" type="file" accept="application/json,.json" data-change="import-file" hidden></label>
      </div>
    </article>
  </section>`;
}
