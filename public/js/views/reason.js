// views/reason.js — 02 솔직한 이유 (3단계 성찰 · 나만 보기 잠금 카드)
import { esc, pageHead, emptyCard, meter, checkbox } from '../ui.js?v=1.0.0';
import { icon } from '../icons.js?v=1.0.0';
import { SACRIFICE_PRESETS } from '../core/logic.js?v=1.0.0';

export function render(S) {
  const state = S.state;
  const goal = state.goal;
  if (!goal) {
    return `<section class="view-inner view-reason">
      ${pageHead('STEP 02', '솔직한 이유', '세 번만 정직하면 됩니다. 이 기록은 나만 봅니다.')}
      ${emptyCard('why', '먼저 목표 하나가 필요합니다', '이유는 목표에 붙습니다. 01 목표 하나에서 지금의 하나를 먼저 정하세요.',
        `<button class="btn btn-primary" data-act="nav" data-view="goal">01 목표 하나로 가기 ${icon('arrowRight', 16)}</button>`)}
    </section>`;
  }

  const r = goal.reason;
  const answered = (r.surface ? 1 : 0) + (r.honest ? 1 : 0) + (r.sacrifices.length ? 1 : 0);
  const custom = r.sacrifices.filter((s) => !SACRIFICE_PRESETS.includes(s));

  return `<section class="view-inner view-reason">
    ${pageHead('STEP 02', '솔직한 이유', '세 번만 정직하면 됩니다. 이 기록은 나만 봅니다.')}
    <div class="reason-progress reveal" style="--i:1">
      <span class="kicker">기록 중 · ${esc(goal.title)}</span>
      <span class="reason-count"><b id="reasonAnswered">${answered}</b> / 3 답변</span>
      ${meter(Math.round((answered / 3) * 100), 'ink')}
    </div>

    <article class="q-card card reveal" style="--i:2">
      <div class="q-head">
        <span class="q-index">01</span>
        ${checkbox(Boolean(r.surface))}
      </div>
      <h2 class="q-title">이걸 왜 원해?</h2>
      <p class="q-sub">남에게 말해도 되는, 그럴듯한 이유.</p>
      <textarea class="q-input" id="reasonSurface" data-input="reason-surface" rows="3" maxlength="600" placeholder="예: 좋은 대학에 가고 싶어서 / 돈을 더 벌고 싶어서">${esc(r.surface)}</textarea>
      <div class="q-save" id="reason-status-surface"></div>
    </article>

    <article class="q-card q-private card reveal" style="--i:3">
      <div class="q-head">
        <span class="q-index">02</span>
        <span class="lock-badge">${icon('lock', 14)} 나만 보기</span>
        ${checkbox(Boolean(r.honest))}
      </div>
      <h2 class="q-title">솔직히, 그게 다야?</h2>
      <p class="q-sub">아무도 안 볼 때 나오는 진짜 이유 — 돈, 인정, 생존, 복수, 두려움.</p>
      <textarea class="q-input" id="reasonHonest" data-input="reason-honest" rows="3" maxlength="600" placeholder="솔직하게 한 줄. 아무도 안 봅니다.">${esc(r.honest)}</textarea>
      <div class="q-save" id="reason-status-honest"></div>
    </article>

    <article class="q-card card reveal" style="--i:4">
      <div class="q-head">
        <span class="q-index">03</span>
        ${checkbox(Boolean(r.sacrifices.length))}
      </div>
      <h2 class="q-title">어디까지 포기할 수 있어?</h2>
      <p class="q-sub">여기 적은 건 실제로 포기해야 합니다. 포기하지 않을 건 적지 않아도 됩니다.</p>
      <div class="chip-group" id="sacChips">
        ${SACRIFICE_PRESETS.map((p) => {
          const on = r.sacrifices.includes(p);
          return `<button class="chip ${on ? 'is-on' : ''}" data-act="sac-toggle" data-val="${esc(p)}" aria-pressed="${on}">${on ? icon('check', 14) : ''}<span>${esc(p)}</span></button>`;
        }).join('')}
        ${custom.map((c) => `<button class="chip chip-custom is-on" data-act="sac-toggle" data-val="${esc(c)}" aria-pressed="true">${icon('check', 14)}<span>${esc(c)}</span></button>`).join('')}
      </div>
      <form class="inline-form sac-add" data-form="sac-add">
        <input id="sacCustom" placeholder="직접 입력 (예: SNS 하루 30분 이하)" maxlength="30" autocomplete="off" aria-label="포기할 것 직접 입력">
        <button class="btn btn-sm" type="submit">${icon('plus', 14)} 추가</button>
      </form>
      <div class="form-note">${r.sacrifices.length ? `선택한 것 <b>${r.sacrifices.length}개</b> — ${r.sacrifices.map(esc).join(', ')}` : '아직 선택한 것이 없습니다. 하나라도 골라야 이유가 힘을 냅니다.'}</div>
    </article>
  </section>`;
}
