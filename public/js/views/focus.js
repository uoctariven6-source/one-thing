// views/focus.js — 04 환경 · 집중 (스크린 타임 비교 · 물리 차단 체크리스트 · 1시간 집중 세션)
import { esc, pageHead, emptyCard, meter } from '../ui.js?v=1.0.0';
import { icon } from '../icons.js?v=1.0.0';
import {
  todayKst, formatDuration, formatDateShort, focusMath, focusRollup, screenComparison,
  phoneParkStreak, actionOptions, DURATION_PRESETS, PARK_SPOTS, CHECKIN_LABEL,
} from '../core/logic.js?v=1.0.0';

function dotDay(d) {
  return `<span class="dot-day ${d.done ? 'is-done' : ''} ${d.isToday ? 'is-today' : ''}" title="${d.date}"><i></i><em>${d.weekday}</em></span>`;
}

export function render(S) {
  const state = S.state;
  const today = todayKst();
  if (!state.goal) {
    return `<section class="view-inner view-focus">
      ${pageHead('STEP 04', '환경 · 집중', '의지력은 한 번만. 나머지는 환경이 대신 막습니다.')}
      ${emptyCard('timer', '먼저 목표 하나가 필요합니다', '환경과 집중 세션은 지금의 목표에 붙습니다. 01 목표 하나에서 목표를 먼저 정하세요.',
        `<button class="btn btn-primary" data-act="nav" data-view="goal">01 목표 하나로 가기 ${icon('arrowRight', 16)}</button>`)}
    </section>`;
  }

  const fm = focusMath(state.bottleneck.calc.minutesPerRun, state.bottleneck.calc.extraRunsPerMonth);
  const rollup = focusRollup(state.sessions, today, state.settings);
  const cmp = screenComparison(fm.weeklyMin, state.screenTime.shortsMinPerWeek);
  const streak = phoneParkStreak(state.phonePark, today);
  const opts = actionOptions(state);
  const sel = S.ui.selectedAction || (opts[0] ? opts[0].text : '');
  const duration = S.ui.duration || state.settings.focusDefault || 60;
  const shortsH = Math.floor(state.screenTime.shortsMinPerWeek / 60);
  const shortsM = state.screenTime.shortsMinPerWeek % 60;
  const customSpot = state.phonePark.spot && !PARK_SPOTS.includes(state.phonePark.spot) ? state.phonePark.spot : null;
  const recent = [...state.sessions].sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt))).slice(0, 8);
  const selIsOption = opts.some((o) => o.text === sel);

  return `<section class="view-inner view-focus">
    ${pageHead('STEP 04', '환경 · 집중', '의지력은 한 번만. 나머지는 환경이 대신 막습니다.')}
    <div class="focus-grid">
      <div class="col-main">
        <article class="card session-card reveal" style="--i:1">
          <div class="card-head"><span class="kicker">오늘의 1시간 집중 세션</span><span class="card-meta">이번 주 목표 ${formatDuration(rollup.weeklyGoalMin)}</span></div>
          <h2 class="card-title">지금, 딱 하나만</h2>
          <p class="card-sub">03 병목에서 나온 행동 하나를 고르고, 타이머가 끝날 때까지 그것만 합니다.</p>
          ${opts.length ? `<div class="action-opts" id="actionOpts">
            ${opts.map((o) => `<button class="action-opt ${sel === o.text ? 'is-on' : ''}" data-act="action-pick" data-val="${esc(o.text)}" aria-pressed="${sel === o.text}">
              <span class="ao-radio" aria-hidden="true"></span>
              <span class="ao-text">${esc(o.text)}</span>
              <span class="ao-src">${o.source === 'drill' ? '최종 행동' : o.source === 'bottleneck' ? '병목' : '주의 단계'}</span>
            </button>`).join('')}
          </div>` : `<div class="form-note">03 병목 찾기에서 병목을 고르고 왜? 를 파고들면 여기에 행동이 나타납니다. 아래에 직접 입력해도 됩니다.</div>`}
          <form class="inline-form action-custom" data-form="action-custom">
            <input id="actionCustom" placeholder="${opts.length ? '또는 직접 입력 — 오늘 1시간에 할 한 가지' : '오늘 1시간에 할 한 가지 직접 입력'}" maxlength="120" autocomplete="off" value="${sel && !selIsOption ? esc(sel) : ''}" aria-label="집중 행동 직접 입력">
            <button class="btn btn-sm" type="submit">이걸로 정하기</button>
          </form>
          <div class="dur-row">
            <span class="kicker">집중 시간</span>
            <div class="chip-group">
              ${DURATION_PRESETS.map((m) => `<button class="chip ${duration === m && !S.ui.customDurOpen ? 'is-on' : ''}" data-act="dur-pick" data-min="${m}" aria-pressed="${duration === m && !S.ui.customDurOpen}">${m}분</button>`).join('')}
              <button class="chip ${S.ui.customDurOpen ? 'is-on' : ''}" data-act="dur-custom" aria-pressed="${S.ui.customDurOpen}">직접 설정</button>
            </div>
            ${S.ui.customDurOpen ? `<label class="dur-custom"><input id="durCustomInput" type="number" min="1" max="180" step="5" value="${duration}" data-change="dur-custom" aria-label="직접 설정 분"><span>분</span></label>` : ''}
          </div>
          <button class="btn btn-accent btn-lg btn-start" id="startFocusBtn" data-act="timer-start" ${sel ? '' : 'disabled'}>${icon('play', 18)} ${duration}분 집중 시작</button>
        </article>

        <article class="card screen-card reveal" style="--i:2">
          <div class="card-head"><span class="kicker">스크린 타임 비교</span><span class="card-meta">주간</span></div>
          <h2 class="card-title">쇼츠에 쓴 시간 vs 필요한 시간</h2>
          <p class="card-sub">1주일 동안 유튜브 쇼츠·릴스·SNS에 쓴 시간을 적어 보세요. 숫자 옆에 필요한 시간이 놓입니다.</p>
          <div class="shorts-inputs">
            <label class="field field-inline"><span>쇼츠·릴스·SNS <em>주간</em></span>
              <span class="unit-inputs">
                <input id="shortsH" type="number" inputmode="numeric" min="0" max="168" data-input="shorts" data-part="h" value="${shortsH}" aria-label="쇼츠 시간"> <em>시간</em>
                <input id="shortsM" type="number" inputmode="numeric" min="0" max="59" data-input="shorts" data-part="m" value="${shortsM}" aria-label="쇼츠 분"> <em>분</em>
              </span>
            </label>
            <button class="btn btn-sm" data-act="shorts-save">${icon('check', 14)} 기록</button>
          </div>
          <div class="cmp-bars">
            <div class="cmp-row">
              <div class="cmp-head"><span>필요한 시간</span><b id="cmpNeedLabel">${cmp.needMin ? `주 ${cmp.needLabel}` : '—'}</b></div>
              <svg class="meter meter-ink" viewBox="0 0 300 10" preserveAspectRatio="none" aria-hidden="true"><rect class="meter-track" x="0" y="0" width="300" height="10"/><rect class="meter-fill" id="cmpNeedFill" data-p="${cmp.needPct / 100}" x="0" y="0" width="300" height="10" style="--p:0"/></svg>
            </div>
            <div class="cmp-row">
              <div class="cmp-head"><span>쇼츠에 쓴 시간</span><b id="cmpShortsLabel">${cmp.shortsMin ? `주 ${cmp.shortsLabel}` : '미입력'}</b></div>
              <svg class="meter meter-muted" viewBox="0 0 300 10" preserveAspectRatio="none" aria-hidden="true"><rect class="meter-track" x="0" y="0" width="300" height="10"/><rect class="meter-fill" id="cmpShortsFill" data-p="${cmp.shortsPct / 100}" x="0" y="0" width="300" height="10" style="--p:0"/></svg>
            </div>
          </div>
          <div class="cmp-foot">
            <div class="cmp-msg" id="cmpMsg">${esc(cmp.message)}</div>
            <div class="cmp-daily" id="cmpDaily">${cmp.needMin ? `하루 ${cmp.dailyNeedMin}분이면 됩니다.` : ''}</div>
          </div>
        </article>

        <article class="card history-card reveal" style="--i:3">
          <div class="card-head"><span class="kicker">집중 기록</span><span class="card-meta">세션 ${rollup.sessionCount}개</span></div>
          <div class="rollup-grid">
            <div class="rollup-block">
              <div class="rollup-top"><span class="rollup-label">이번 주 집중 <small>목표 ${formatDuration(rollup.weeklyGoalMin)}</small></span><span class="rollup-val"><b>${formatDuration(rollup.weekMin)}</b> <small>${rollup.weekPct}%</small></span></div>
              ${meter(rollup.weekPct, 'ink')}
            </div>
            <div class="rollup-block">
              <div class="rollup-top"><span class="rollup-label">이번 달 누적 <small>목표 ${formatDuration(rollup.monthlyGoalMin)}</small></span><span class="rollup-val"><b>${formatDuration(rollup.monthMin)}</b> <small>${rollup.monthPct}%</small></span></div>
              ${meter(rollup.monthPct, 'ink')}
            </div>
          </div>
          ${recent.length ? `<ul class="session-log">${recent.map((s) => `<li class="session-item">
              <div class="si-main"><span class="si-date">${formatDateShort(s.date)}</span><span class="si-action">${esc(s.action)}</span></div>
              <div class="si-meta">
                <span class="si-min">${s.actualMin}분</span>
                ${s.checkin ? `<span class="checkin-tag checkin-${s.checkin}">${CHECKIN_LABEL[s.checkin]}</span>` : ''}
                ${s.memo ? `<span class="si-memo">${esc(s.memo)}</span>` : ''}
                <button class="icon-btn icon-btn-sm" data-act="session-delete" data-id="${s.id}" aria-label="세션 삭제">${icon('x', 14)}</button>
              </div>
            </li>`).join('')}</ul>` : `<div class="empty-inline">아직 집중 세션이 없습니다. 위에서 오늘의 1시간을 시작해 보세요.</div>`}
        </article>
      </div>

      <aside class="col-side">
        <article class="card ritual-card reveal" style="--i:2">
          <div class="card-head"><span class="kicker">의지력 한 번만 · 물리 차단</span><span class="card-meta">매일 밤</span></div>
          <h2 class="card-title">폰이 갈 곳을 정하세요</h2>
          <p class="card-sub">잠들기 전, 폰을 손이 닿지 않는 한 곳에 둡니다. 의지력은 그 한 번만 씁니다.</p>
          <div class="chip-group" id="spotChips">
            ${PARK_SPOTS.map((spot) => {
              const on = state.phonePark.spot === spot;
              return `<button class="chip ${on ? 'is-on' : ''}" data-act="spot-set" data-val="${esc(spot)}" aria-pressed="${on}">${on ? icon('check', 14) : ''}<span>${esc(spot)}</span></button>`;
            }).join('')}
            ${customSpot ? `<button class="chip chip-custom is-on" data-act="spot-set" data-val="${esc(customSpot)}" aria-pressed="true">${icon('check', 14)}<span>${esc(customSpot)}</span></button>` : ''}
          </div>
          <form class="inline-form" data-form="spot-add">
            <input id="spotCustom" placeholder="직접 입력 (예: 현관 신발장 위)" maxlength="40" autocomplete="off" aria-label="폰 둘 곳 직접 입력">
            <button class="btn btn-sm" type="submit">${icon('plus', 14)} 정하기</button>
          </form>
          <div class="ritual-main">
            <div class="streak-block"><span class="streak-num" id="streakNum">${streak.streak}</span><span class="streak-label">연속 일수</span></div>
            <div class="dots dots-lg">${streak.last7.map(dotDay).join('')}</div>
          </div>
          <button class="ritual-btn ${streak.todayDone ? 'is-done' : ''}" id="parkTodayBtn" data-act="park-today" ${state.phonePark.spot ? '' : 'disabled'} aria-pressed="${streak.todayDone}">
            ${icon(streak.todayDone ? 'check' : 'phone', 18)} <span>${streak.todayDone ? '오늘 밤, 폰을 두었습니다' : '오늘 밤, 폰 두기 완료'}</span>
          </button>
          <div class="form-note">${state.phonePark.spot ? `폰 자리: <b>${esc(state.phonePark.spot)}</b>` : '폰이 갈 곳을 먼저 정하면 체크할 수 있습니다.'}</div>
        </article>
      </aside>
    </div>
  </section>`;
}
