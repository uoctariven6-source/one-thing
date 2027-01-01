// views/goal.js — 01 목표 하나 (단일 활성 목표 · 보류 목록 · 첫 성공 아카이브 안내)
import { esc, pageHead, emptyCard } from '../ui.js?v=1.0.0';
import { icon } from '../icons.js?v=1.0.0';
import { todayKst, formatDateKo, formatDateShort, goalDayCount } from '../core/logic.js?v=1.0.0';

export function render(S) {
  const state = S.state;
  const today = todayKst();
  const goal = state.goal;
  const reason = goal ? goal.reason : { sacrifices: [] };
  const done = state.archive.length;

  const activeHtml = goal
    ? `<article class="card goal-card reveal" style="--i:1">
        <div class="goal-card-top">
          <span class="badge badge-ink">${icon('dot', 12)} 진행 중</span>
          <span class="muted">시작 ${formatDateKo(goal.startedAt)} · ${goalDayCount(goal, today)}일째</span>
        </div>
        <input class="goal-title-edit" id="goalTitleInput" data-change="goal-title" value="${esc(goal.title)}" maxlength="80" aria-label="진행 중인 목표 제목">
        <div class="tradeoff-block">
          <span class="kicker">포기하기로 한 것</span>
          <div class="tradeoff-chips">
            ${reason.sacrifices.length
              ? reason.sacrifices.map((s) => `<span class="tag">${esc(s)}</span>`).join('')
              : `<span class="muted">아직 없음 · <button class="link-btn" data-act="nav" data-view="reason">02 솔직한 이유에서 정하기</button></span>`}
          </div>
        </div>
        <div class="goal-actions">
          <button class="btn btn-primary" data-act="goal-complete">${icon('check', 16)} 이 목표 달성</button>
          <button class="btn btn-ghost" data-act="goal-abandon">잠시 내려놓기</button>
        </div>
      </article>`
    : emptyCard('target', '지금 진행 중인 목표가 없습니다', '딱 하나만 정하세요. 아래에 적으면 그 목표가 지금의 하나가 됩니다.', '');

  const parkingHtml = state.parking.length
    ? `<ul class="park-list">${state.parking.map((p) => `<li class="park-item">
        <div class="park-main"><span class="park-title">${esc(p.title)}</span><span class="park-date">${formatDateShort(p.createdAt.slice(0, 10))} 추가</span></div>
        <div class="park-actions">
          <button class="btn btn-sm" data-act="parking-promote" data-id="${p.id}" ${goal ? 'disabled title="먼저 지금 목표를 끝내거나 내려놓으세요"' : ''}>${icon('arrowUp', 14)} 다시 꺼내기</button>
          <button class="icon-btn icon-btn-sm" data-act="parking-delete" data-id="${p.id}" aria-label="보류 항목 삭제">${icon('trash', 16)}</button>
        </div>
      </li>`).join('')}</ul>`
    : `<div class="empty-inline">보류 · 포기 목록이 비어 있습니다. 지금 하지 않기로 한 것들이 여기에 조용히 쌓입니다.</div>`;

  return `<section class="view-inner view-goal">
    ${pageHead('STEP 01', '목표 하나', '딱 하나만. 두 번째 목표는 조용히 보류 · 포기 목록으로 갑니다.')}
    <div class="goal-grid">
      <div class="col-main">
        ${activeHtml}
        <article class="card reveal" style="--i:2">
          <div class="card-head"><span class="kicker">새 목표 추가</span><span class="card-meta">${goal ? '지금은 보류 목록으로' : '지금의 하나로'}</span></div>
          <form class="inline-form" data-form="goal-add">
            <input id="goalAddInput" name="title" placeholder="하고 싶은 것 하나" maxlength="80" autocomplete="off" aria-label="새 목표">
            <button class="btn ${goal ? '' : 'btn-primary'}" type="submit">${icon('plus', 16)} 추가</button>
          </form>
          <div class="form-note">${goal ? '이미 진행 중인 목표가 하나 있습니다. 여기 적은 목표는 보류 · 포기 목록에 넣습니다.' : '지금 비어 있습니다. 적은 목표가 바로 진행 중인 목표가 됩니다.'}</div>
        </article>
      </div>
      <aside class="col-side">
        <article class="card reveal" style="--i:2">
          <div class="card-head"><span class="kicker">보류 · 포기 목록</span><span class="card-meta">${state.parking.length}개</span></div>
          ${parkingHtml}
        </article>
        <article class="card archive-teaser reveal" style="--i:3">
          <div class="card-head"><span class="kicker">첫 성공 아카이브</span><span class="card-meta">${done}개</span></div>
          <p class="muted">${done ? `완료한 목표 ${done}개가 쌓였습니다. 성공 경험은 다음 성공의 근거가 됩니다.` : '아직 완료한 목표가 없습니다. 목표를 하나 끝내면 여기에 쌓입니다.'}</p>
          <button class="btn btn-sm" data-act="nav" data-view="archive">기록 보기 ${icon('arrowRight', 14)}</button>
        </article>
      </aside>
    </div>
  </section>`;
}
