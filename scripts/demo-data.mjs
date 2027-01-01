// scripts/demo-data.mjs — 스크린샷·시각 검수용 데모 상태 (실제 서비스에는 넣지 않음)
import { todayKst, addDays, startOfWeek } from '../public/js/core/logic.js';

export function buildDemoState(today = todayKst()) {
  const weekStart = startOfWeek(today);
  // 이번 주 안의 날짜 고르기 (월요일과 오늘 사이)
  const w1 = weekStart; // 월요일
  const w2 = addDays(weekStart, 1);
  const iso = (date, hh, mm = 0) => new Date(`${date}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+09:00`).toISOString();
  const goalId = 'goal_demo01';
  return {
    schema: 1,
    settings: { theme: 'light', weeklyGoalMin: 120, monthlyGoalMin: 480, focusDefault: 60 },
    goal: {
      id: goalId,
      title: '수능 수학 1등급',
      startedAt: addDays(today, -12),
      createdAt: iso(addDays(today, -12), 9),
      reason: {
        surface: '좋은 대학에 가고 싶어서',
        honest: '인정받고 싶다. 뒤처지고 싶지 않다.',
        sacrifices: ['수면 줄이기', '유튜브·쇼츠', '주말 늦잠', '새 게임'],
      },
    },
    parking: [
      { id: 'park_demo1', title: '필라테스 매일 가기', createdAt: iso(addDays(today, -9), 21) },
      { id: 'park_demo2', title: '영어 원서 읽기', createdAt: iso(addDays(today, -5), 22) },
      { id: 'park_demo3', title: '방 정리 인테리어', createdAt: iso(addDays(today, -2), 20) },
    ],
    archive: [],
    bottleneck: {
      steps: [
        { id: 'step_1', title: '개념 정리', status: 'normal', createdAt: iso(addDays(today, -11), 10) },
        { id: 'step_2', title: '기출 3점·4점 복습이 막힘', status: 'bottleneck', createdAt: iso(addDays(today, -11), 10, 5) },
        { id: 'step_3', title: '오답 노트 정리', status: 'caution', createdAt: iso(addDays(today, -11), 10, 10) },
      ],
      drill: [
        { id: 'why_1', answer: '시간이 부족함', createdAt: iso(addDays(today, -10), 22) },
        { id: 'why_2', answer: '한 회분에 4시간, 2회분 더 풀려면 월 8시간', createdAt: iso(addDays(today, -10), 22, 3) },
        { id: 'why_3', answer: '주 2시간 확보 — 토요일 오전 9시', createdAt: iso(addDays(today, -10), 22, 6) },
      ],
      calc: { minutesPerRun: 240, extraRunsPerMonth: 2 },
    },
    screenTime: { shortsMinPerWeek: 420 },
    phonePark: {
      spot: '다른 방',
      log: {
        [addDays(today, -4)]: true, [addDays(today, -3)]: true, [addDays(today, -2)]: true,
        [addDays(today, -1)]: true, [today]: true,
      },
    },
    sessions: [
      {
        id: 'ses_demo1', date: today, startedAt: iso(today, 10), endedAt: iso(today, 11),
        action: '주 2시간 확보 — 토요일 오전 9시', plannedMin: 60, actualMin: 60, checkin: 'yes',
        memo: '기출 3점·4점 1회차 마무리', goalId,
      },
      {
        id: 'ses_demo2', date: today, startedAt: iso(today, 14), endedAt: iso(today, 14, 30),
        action: '오답 노트 정리', plannedMin: 30, actualMin: 30, checkin: 'some',
        memo: '틀린 3문제 다시 풀기', goalId,
      },
      {
        id: 'ses_demo3', date: w2, startedAt: iso(w2, 20), endedAt: iso(w2, 20, 30),
        action: '개념 정리 — 수열의 극한', plannedMin: 30, actualMin: 30, checkin: 'some',
        memo: '', goalId,
      },
    ],
  };
}
