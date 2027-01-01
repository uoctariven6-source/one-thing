// views/overview.js — 오늘 (대시보드)
import { esc, meter, emptyCard } from '../ui.js?v=1.0.0';
import { icon } from '../icons.js?v=1.0.0';
import {
  todayKst, formatDateKo, formatDateShort, formatDuration, goalDayCount, focusMath, focusRollup,
  screenComparison, phoneParkStreak, bottleneckAction, actionOptions, CHECKIN_LABEL,
} from '../core/logic.js?v=1.0.0';

const STEPS = [
  { n: '01', view: 'goal', title: '목표 하나', desc: '딱 하나만 고르고, 나머지는 보류 목록으로.' },
  { n: '02', view: 'reason', title: '솔직한 이유', desc: '왜 원하는지, 어디까지 포기할지 적습니다.' },
  { n: '03', view: 'bottleneck', title: '병목 찾기', desc: '막힌 곳 하나를 찾아 왜? 로 파고듭니다.' },
  { n: '04', view: 'focus', title: '환경 · 집중', desc: '폰을 치우고 오늘 1시간을 채웁니다.' },
];

export function render(S) {
  const state = S.state;
  const today = todayKst();
  const goal = state.goal;

  if (!goal) {
    return `<section class="view-inner view-overview">
      <article class="hero-card hero-empty reveal" style="--i:0">
        <span class="kicker">ONE THING · 오늘</span>
        <h1 class="hero-title">딱 하나만 정하세요.</h1>
        <p class="lede">여러 개를 잘하려다 하나도 못 이루는 대신, 지금 가장 중요한 하나에만 모든 것을 씁니다.</p>
        <form class="inline-form hero-form" data-form="goal-add">
          <input id="ovGoalInput" data-input="ov-goal" name="title" placeholder="지금 가장 중요한 목표 하나" maxlength="80" autocomplete="off" aria-label="목표 하나">
          <button class="btn btn-primary" type="submit">${icon('plus')} 목표 하나 정하기</button>
        </form>
        <div class="hero-hint">두 번째 목표부터는 조용히 <b>보류 · 포기 목록</b>으로 보냅니다.</div>
      </article>
      <div class="step-teasers">
        ${STEPS.map((s, i) => `<button class="card teaser reveal" style="--i:${i + 1}" data-act="nav" data-view="${s.view}">
          <span class="teaser-n">${s.n}</span>
          <span class="teaser-title">${s.title}</span>
          <span class="teaser-desc">${s.desc}</span>
          <span class="teaser-arrow">${icon('arrowRight', 16)}</span>
        </button>`).join('')}
      </div>
    </section>`;
  }

  const dayN = goalDayCount(goal, today);
  const fm = focusMath(state.bottleneck.calc.minutesPerRun, state.bottleneck.calc.extraRunsPerMonth);
  const rollup = focusRollup(state.sessions, today, state.settings);
  const need = fm.weeklyMin;
  const cmp = screenComparison(need, state.screenTime.shortsMinPerWeek);
  const streak = phoneParkStreak(state.phonePark, today);
  const action = bottleneckAction(state);
  const reason = goal.reason || { surface: '', honest: '', sacrifices: [] };
  const answered = (reason.surface ? 1 : 0) + (reason.honest ? 1 : 0) + (reason.sacrifices.length ? 1 : 0);
  const bnStep = state.bottleneck.steps.find((s) => s.status === 'bottleneck');
  const recent = [...state.sessions].sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt))).slice(0, 3);

  return `<section class="view-inner view-overview">
    <div class="overview-grid">
      <div class="col-main">
        <article class="hero-card reveal" style="--i:0">
          <div class="hero-top">
            <span class="kicker">오늘의 하나 · DAY ${dayN}</span>
            <span class="hero-since">시작 ${formatDateKo(goal.startedAt)} · ${dayN}일째</span>
          </div>
          <h1 class="hero-goal" id="ovGoalTitle">${esc(goal.title)}</h1>
          <div class="tradeoff-row">
            <span class="tradeoff-label">포기하기로 한 것</span>
            <div class="tradeoff-chips">
              ${reason.sacrifices.length
                ? reason.sacrifices.map((s) => `<span class="tag">${esc(s)}</span>`).join('')
                : `<span class="muted">아직 없음 · <button class="link-btn" data-act="nav" data-view="reason">02 솔직한 이유에서 정하기</button></span>`}
            </div>
          </div>
        </article>

        <article class="action-card reveal" style="--i:1">
          <div class="action-head">
            <span class="kicker">오늘의 병목 행동</span>
            ${fm.planLabel !== '—' ? `<span class="plan-chip">${icon('timer', 14)} ${esc(fm.planLabel)}</span>` : ''}
          </div>
          ${action
            ? `<div class="action-text" id="ovAction">${esc(action.text)}</div>`
            : `<div class="action-empty">아직 병목 행동이 없습니다. <button class="link-btn" data-act="nav" data-view="bottleneck">03 병목 찾기에서 정하기</button></div>`}
          <div class="action-row">
            <button class="btn btn-accent btn-lg" data-act="start-focus" data-action="${esc(action ? action.text : '')}" ${action ? '' : 'disabled'}>${icon('play')} 1시간 집중 시작</button>
            <button class="btn" data-act="nav" data-view="bottleneck">병목 지도 보기 ${icon('arrowRight', 16)}</button>
          </div>
        </article>

        <div class="quick-steps reveal" style="--i:2">
          <button class="card quick-step" data-act="nav" data-view="reason">
            <span class="qs-kicker">02 · 솔직한 이유</span>
            <span class="qs-main">${answered} / 3 답변</span>
            <span class="qs-note">${answered === 3 ? '정직하게 적었습니다' : '아직 비어 있는 칸이 있습니다'}</span>
          </button>
          <button class="card quick-step" data-act="nav" data-view="bottleneck">
            <span class="qs-kicker">03 · 병목 찾기</span>
            <span class="qs-main">${state.bottleneck.steps.length}개 과정 · 병목 ${bnStep ? 1 : 0}</span>
            <span class="qs-note">${bnStep ? esc(bnStep.title) : '병목을 하나 고르세요'}</span>
          </button>
          <button class="card quick-step" data-act="nav" data-view="focus">
            <span class="qs-kicker">04 · 폰 두기</span>
            <span class="qs-main">연속 ${streak.streak}일</span>
            <span class="qs-note">${state.phonePark.spot ? `${esc(state.phonePark.spot)}에 두기` : '폰이 갈 곳을 정하세요'}</span>
          </button>
        </div>
        ${recent.length ? `<article class="card recent-mini reveal" style="--i:3">
          <div class="card-head"><span class="kicker">최근 집중 세션</span><button class="link-btn" data-act="nav" data-view="focus">전체 ${icon('arrowRight', 12)}</button></div>
          <ul class="session-log">${recent.map((s) => `<li class="session-item">
            <div class="si-main"><span class="si-date">${formatDateShort(s.date)}</span><span class="si-action">${esc(s.action)}</span></div>
            <div class="si-meta"><span class="si-min">${s.actualMin}분</span>${s.checkin ? `<span class="checkin-tag checkin-${s.checkin}">${CHECKIN_LABEL[s.checkin]}</span>` : ''}${s.memo ? `<span class="si-memo">${esc(s.memo)}</span>` : ''}</div>
          </li>`).join('')}</ul>
        </article>` : ''}
      </div>

      <aside class="col-side">
        <article class="card reveal" style="--i:1">
          <div class="card-head"><span class="kicker">집중 시간</span><span class="card-meta">이번 주 · 이번 달</span></div>
          <div class="rollup-block">
            <div class="rollup-top"><span class="rollup-label">이번 주</span><span class="rollup-val"><b>${formatDuration(rollup.weekMin)}</b> <small>/ ${formatDuration(rollup.weeklyGoalMin)}</small></span></div>
            ${meter(rollup.weekPct, 'ink')}
          </div>
          <div class="rollup-block">
            <div class="rollup-top"><span class="rollup-label">이번 달 누적</span><span class="rollup-val"><b>${formatDuration(rollup.monthMin)}</b> <small>/ ${formatDuration(rollup.monthlyGoalMin)}</small></span></div>
            ${meter(rollup.monthPct, 'ink')}
          </div>
        </article>

        <article class="card reveal" style="--i:2">
          <div class="card-head"><span class="kicker">쇼츠 vs 필요한 시간</span><span class="card-meta">주간</span></div>
          <div class="cmp-mini">
            <div class="cmp-line"><span>필요한 시간</span><b>${cmp.needMin ? `주 ${cmp.needLabel}` : '—'}</b></div>
            ${meter(cmp.needPct, 'accent-ink')}
            <div class="cmp-line"><span>쇼츠에 쓴 시간</span><b>${cmp.shortsMin ? `주 ${cmp.shortsLabel}` : '미입력'}</b></div>
            ${meter(cmp.shortsPct, 'muted')}
          </div>
          <div class="cmp-msg">${esc(cmp.message)}</div>
          <button class="link-btn" data-act="nav" data-view="focus">환경 · 집중에서 조정 ${icon('arrowRight', 14)}</button>
        </article>

        <article class="card ritual-mini reveal" style="--i:3">
          <div class="card-head"><span class="kicker">어젯밤 폰 두기</span><span class="card-meta">${streak.streak > 0 ? `연속 ${streak.streak}일` : '오늘부터'}</span></div>
          <div class="ritual-mini-main">${state.phonePark.spot ? `${esc(state.phonePark.spot)}` : '아직 정하지 않음'}</div>
          <div class="dots">${streak.last7.map((d) => `<span class="dot-day ${d.done ? 'is-done' : ''} ${d.isToday ? 'is-today' : ''}" title="${d.date}"><i></i><em>${d.weekday}</em></span>`).join('')}</div>
          <button class="btn btn-sm ${streak.todayDone ? 'btn-ink' : ''}" data-act="park-today">${icon(streak.todayDone ? 'check' : 'phone', 15)} ${streak.todayDone ? '오늘 밤 완료됨' : '오늘 밤 폰 두기 완료'}</button>
        </article>
      </aside>
    </div>
  </section>`;
}

export function after() { /* 미터는 app.js 의 공용 애니메이션 처리 */ }
