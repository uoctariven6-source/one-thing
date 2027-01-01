// views/bottleneck.js — 03 병목 찾기 (세로 노드 지도 · 왜? 파고들기 · 시간 계산기)
import { esc, pageHead, emptyCard, connector } from '../ui.js?v=1.0.0';
import { icon } from '../icons.js?v=1.0.0';
import { focusMath, bottleneckAction, STATUS_LABEL, DRILL_MAX } from '../core/logic.js?v=1.0.0';

function stepNode(step, drill, lastDrill) {
  const isBn = step.status === 'bottleneck';
  const seg = ['normal', 'caution', 'bottleneck'].map((st) => `<button class="seg-btn seg-${st} ${step.status === st ? 'is-on' : ''}" data-act="step-status" data-id="${step.id}" data-status="${st}" aria-pressed="${step.status === st}">${STATUS_LABEL[st]}</button>`).join('');

  const drillHtml = isBn ? `<div class="drill">
      <div class="drill-head">
        <span class="kicker">왜? 파고들기</span>
        <span class="drill-depth">${drill.length} / ${DRILL_MAX}</span>
      </div>
      ${drill.map((d, i) => `<div class="why-item">
          <div class="why-q">
            <span class="why-badge">WHY</span>
            <span class="why-question">${i === 0 ? '왜 이게 막혀 있지?' : '왜? 그건 왜?'}</span>
            <button class="icon-btn icon-btn-sm" data-act="drill-delete" data-id="${d.id}" aria-label="삭제">${icon('x', 14)}</button>
          </div>
          <div class="why-a">${esc(d.answer)}</div>
        </div>${i < drill.length - 1 ? connector('connector-sm') : ''}`).join('')}
      ${drill.length >= 2 ? `<div class="solvable">
          <span class="badge badge-accent">${icon('check', 13)} 구체적인 행동</span>
          <div class="solvable-text" id="solvableText">${esc(lastDrill.answer)}</div>
          <div class="solvable-note">이 한 줄이 오늘의 1시간이 됩니다.</div>
        </div>` : ''}
      ${drill.length < DRILL_MAX
        ? `<form class="inline-form drill-add" data-form="drill-add">
            <input id="drillInput" name="answer" placeholder="${drill.length === 0 ? '왜 이게 막혀 있지? 한 줄로' : '왜? 그럼 그건 왜? 한 줄로'}" maxlength="400" autocomplete="off" aria-label="왜? 답">
            <button class="btn btn-sm" type="submit">${icon('plus', 14)} 파고들기</button>
          </form>`
        : `<div class="drill-max">5단계까지 파고들었습니다. 이제 가장 작은 행동 하나만 고르세요.</div>`}
    </div>` : '';

  return `<div class="map-node step-node ${isBn ? 'is-bottleneck' : ''} status-${step.status}" data-step="${step.id}">
      <div class="node-main">
        <span class="step-dot" aria-hidden="true"></span>
        <input class="step-title" data-change="step-title" data-id="${step.id}" value="${esc(step.title)}" maxlength="80" aria-label="과정 이름">
        ${isBn ? '<span class="badge badge-accent node-badge">병목</span>' : ''}
        <div class="seg" role="group" aria-label="${esc(step.title)} 상태">${seg}</div>
        <button class="icon-btn icon-btn-sm" data-act="step-delete" data-id="${step.id}" aria-label="과정 삭제">${icon('trash', 15)}</button>
      </div>
      ${drillHtml}
    </div>`;
}

export function render(S) {
  const state = S.state;
  const goal = state.goal;
  if (!goal) {
    return `<section class="view-inner view-bottleneck">
      ${pageHead('STEP 03', '병목 찾기', '암산하지 말고, 종이에 적으세요. 막힌 곳은 하나입니다.')}
      ${emptyCard('layers', '먼저 목표 하나가 필요합니다', '병목 지도는 지금의 목표에 붙습니다. 01 목표 하나에서 목표를 먼저 정하세요.',
        `<button class="btn btn-primary" data-act="nav" data-view="goal">01 목표 하나로 가기 ${icon('arrowRight', 16)}</button>`)}
    </section>`;
  }

  const steps = state.bottleneck.steps;
  const drill = state.bottleneck.drill;
  const lastDrill = drill[drill.length - 1];
  const bnStep = steps.find((s) => s.status === 'bottleneck');
  const calc = state.bottleneck.calc;
  const fm = focusMath(calc.minutesPerRun, calc.extraRunsPerMonth);
  const action = bottleneckAction(state);

  const stepsHtml = steps.map((s, i) => `${connector()}${stepNode(s, drill, lastDrill)}`).join('');

  return `<section class="view-inner view-bottleneck">
    ${pageHead('STEP 03', '병목 찾기', '암산하지 말고, 종이에 적으세요. 막힌 곳은 하나입니다.')}
    <div class="bn-grid">
      <div class="col-main">
        <article class="card map-card reveal" style="--i:1">
          <div class="card-head">
            <span class="kicker">병목 지도</span>
            <span class="card-meta">과정 ${steps.length}개 · 병목 ${bnStep ? 1 : 0}</span>
          </div>
          <div class="map-flow">
            <div class="map-node map-goal">
              <span class="node-tag">목표</span>
              <span class="node-title">${esc(goal.title)}</span>
            </div>
            ${stepsHtml}
            ${!bnStep ? `${connector()}<div class="map-placeholder">${icon('why', 18)}<span>지금 가장 막혀 있는 단계를 하나 골라 <b>병목</b>으로 표시하세요.</span></div>` : ''}
            <form class="inline-form step-add" data-form="step-add">
              <input id="stepAddInput" name="title" placeholder="과정 추가 — 이 목표에 필요한 단계·요소" maxlength="80" autocomplete="off" aria-label="과정 추가">
              <button class="btn" type="submit">${icon('plus', 16)} 과정 추가</button>
            </form>
          </div>
        </article>
      </div>

      <aside class="col-side">
        <article class="card calc-card reveal" style="--i:2">
          <span class="kicker">시간 계산기</span>
          <h2 class="calc-title">막연함을 숫자로</h2>
          <p class="calc-sub">작업 하나에 몇 분, 한 달에 몇 번 더 필요한지만 적으세요.</p>
          <div class="calc-inputs">
            <label class="field"><span>작업당 소요 시간 <em>분</em></span>
              <input id="calcMin" type="number" inputmode="numeric" min="0" max="1440" step="5" data-input="calc" data-field="minutesPerRun" value="${calc.minutesPerRun || ''}" placeholder="240">
            </label>
            <label class="field"><span>추가 필요 횟수 <em>월</em></span>
              <input id="calcRuns" type="number" inputmode="numeric" min="0" max="500" step="1" data-input="calc" data-field="extraRunsPerMonth" value="${calc.extraRunsPerMonth || ''}" placeholder="2">
            </label>
          </div>
          <div class="calc-result">
            <div class="calc-stat"><span>월 필요 시간</span><b id="calcMonthly">${fm.monthlyMin ? fm.monthlyLabel : '—'}</b></div>
            <div class="calc-stat"><span>주 필요 시간</span><b id="calcWeekly">${fm.weeklyMin ? fm.weeklyLabel : '—'}</b></div>
          </div>
          <div class="calc-plan"><span>집중 계획</span><b id="calcPlan">${esc(fm.planLabel)}</b></div>
          <div class="calc-note" id="calcNote">${fm.monthlyMin ? esc(fm.formula) : '예: 240분 × 2회 = 480분/월 → 120분/주 → 주 2회 × 1시간'}</div>
        </article>

        <article class="card reveal" style="--i:3">
          <div class="card-head"><span class="kicker">다음 단계</span><span class="card-meta">04 환경 · 집중</span></div>
          ${action
            ? `<div class="next-action">${esc(action.text)}</div><p class="muted">이 행동을 오늘 1시간 세션으로 실행합니다.${fm.planLabel !== '—' ? ` ${esc(fm.planLabel)}` : ''}</p>`
            : `<p class="muted">병목을 고르고 왜? 를 두 번쯤 파고들면 오늘의 행동이 여기에 정해집니다.</p>`}
          <button class="btn btn-primary" data-act="nav" data-view="focus">환경 · 집중으로 가기 ${icon('arrowRight', 16)}</button>
        </article>
      </aside>
    </div>
  </section>`;
}
