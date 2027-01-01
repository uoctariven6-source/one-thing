# ONE THING — 하나만

> 목표 하나 · 솔직한 이유 · 병목 찾기 · 환경과 집중
> 원하는 것을 얻는 4단계 실행 실천기 (YouTube 「돈이든 외모든 뭐든지 원하는 걸 얻는 가장 기막힌 방법」의 시스템을 매일 쓰는 도구로)

- **라이브**: https://one-thing-u07a.onrender.com (Render Free · Virginia US East · 서비스 `one-thing` / `srv-dcroalajnfac739h8dq0`)
- **저장소**: https://github.com/uoctariven6-source/one-thing (public, `main`)
- **DB**: Neon Postgres 무료 (프로젝트 `one-thing` · `crimson-morning-65863084` · AWS US East 1 N. Virginia) — `ot_accounts` · `ot_workspaces` · `ot_sessions` 테이블만 사용
- **스택**: Node.js 20 + Express + `pg` + 바닐라 ES 모듈. 빌드 도구 없음.

---

## 4단계 실천 시스템

| 단계 | 화면 | 핵심 |
| --- | --- | --- |
| — | **오늘** | 활성 목표 1개, 오늘의 병목 행동, 주 2시간 · 월 8시간 집중 막대, 쇼츠 비교, 어젯밤 폰 두기, 최근 세션 |
| 01 | **목표 하나** | 활성 목표는 **딱 1개**. 두 번째 목표는 조용히 **보류 · 포기 목록**으로. 완료하면 **첫 성공 아카이브**로 |
| 02 | **솔직한 이유** | `이걸 왜 원해?` → `솔직히, 그게 다야?`(나만 보기 잠금 카드) → `어디까지 포기할 수 있어?`(포기 칩) |
| 03 | **병목 찾기** | 세로 노드 지도 + `정상/주의/병목`(병목 1개만) + `왜?` 1→5단계 파고들기 + **시간 계산기** |
| 04 | **환경 · 집중** | 스크린 타임 비교(SVG 막대), 폰 두기 물리 차단 체크리스트·연속일, **오늘의 1시간 집중 세션**(60/30/25분·직접 설정, SVG 링, Web Audio 차임, 전체 화면, 체크인) |
| — | **기록** | 첫 성공 아카이브, 전체 집중 기록, JSON 내보내기/가져오기 |

### 시간 계산기 규칙
- `작업당 소요 시간(분)` × `추가 필요 횟수(월)` = **월 필요 시간**
- 한 달 = 4주 → **주 필요 시간** = 월 ÷ 4
- 60분 이하 세션으로 나눠 **집중 계획** 표시 (예: `240분 × 2회 = 480분/월 → 120분/주 → 주 2회 × 1시간`)

### 불변 규칙
- 활성 목표(`state.goal`)는 최대 1개 — 서버 API와 상태 정규화가 함께 강제
- `병목` 표시 과정은 최대 1개 — 새 병목을 고르면 이전 병목은 `주의`로 내려감
- 집중 세션을 마치면 **"1시간 전보다 목표에 조금이라도 가까워졌나요?"** (`예 / 조금 / 아니오`) + 한 줄 메모
- 폰 두기 연속일은 오늘이 비면 어제까지로 계산

---

## 화면 · 모션

- 각진 건축적 사각형(2–4px 라운드), 1px 헤어라인, 웜 모노크롬
  - 라이트 `#F6F6F3 / #FFFFFF / #111111 / #E0E0DC / #1B1E24`
  - 다크 `#0E0E10 / #161618 / #ECECE8 / #27272A`
  - 단 하나의 절제된 테라코타 포인트(활성 **병목** 경고와 **집중 타이머**에만)
- 유니코드 이모지 0개 — 1.5px 인라인 SVG 아이콘만
- 모션: 스텝퍼 슬라이딩 인디케이터, `cubic-bezier(0.22, 1, 0.36, 1)` 뷰 전환·스태거 리빌, 버튼 `scale(0.97)` 디텐트, 체크 경로 드로잉, SVG 막대·링 성장, 모달/토스트 슬라이드, `prefers-reduced-motion` 대응
- 반응형: 데스크톱 1440×900 · 모바일 390×844 (스텝퍼 가로 스크롤, 스택·가로 스크롤 퀵 카드)
- PWA: `manifest.webmanifest`, `sw.js`(네트워크 우선, API 캐시 안 함), 180/192/512/maskable 아이콘

---

## 계정 · 데이터

- **즉시 시작**: 첫 방문에 게스트 작업 공간 자동 생성 (`localStorage` 토큰 64자리, 서버엔 sha256 해시만)
- **선택 계정**: 아이디 + 비밀번호 회원가입 시 **게스트 작업 공간을 그대로 업그레이드**(`upgraded: true`) → 휴대폰·PC 동기화
  - 비밀번호: `crypto.scryptSync` 64B + 16B 랜덤 솔트, `crypto.timingSafeEqual`
  - 세션: 랜덤 32B 토큰, DB엔 sha256, 90일 만료, 로그아웃 시 삭제
- **Undo**: 헤더 되돌리기 버튼 / `Ctrl+Z` (편집 스냅샷 최대 25개, 서버 상태 기준 복원)
- **백업**: `GET /api/export/json` · `POST /api/import`
- **상태 문서**: 작업 공간당 JSONB 문서 하나(`settings`, `goal`, `parking`, `archive`, `bottleneck{steps,drill,calc}`, `screenTime`, `phonePark`, `sessions`). 모든 쓰기는 낙관적 버전(`baseVersion`)으로 충돌을 409로 알림.

### API 요약

```
GET  /api/health
POST /api/auth/guest | signup | login | logout     GET /api/auth/me
GET  /api/state          PUT  /api/state           (baseVersion 충돌 409)
POST /api/goal           PATCH /api/goal           POST /api/goal/complete | abandon
POST /api/parking/:id/promote                      DELETE /api/parking/:id
PUT  /api/reason
POST /api/steps          PATCH /api/steps/:id      DELETE /api/steps/:id
POST /api/drill          PATCH /api/drill/:id      DELETE /api/drill/:id
PUT  /api/calc           PUT  /api/screen-time
PUT  /api/phone-park     PUT  /api/phone-park/check
POST /api/sessions       DELETE /api/sessions/:id
PUT  /api/settings
GET  /api/export/json    POST /api/import
```

---

## 로컬 실행 · 테스트

```bash
npm install
npm start            # http://localhost:3000 (DATABASE_URL 없으면 메모리 저장소)
npm test             # 단위 + API + 캐시/버전/이모지/비밀값 검사 (격리 메모리 저장소)
npm run e2e          # Playwright: 데스크톱 1440×900 + 모바일 390×844
node scripts/final-shots.mjs   # 데모 데이터로 스크린샷 생성 (downloads/)
```

- `npm test`: **217 passed, 0 failed**
- `npm run e2e`: **112 passed, 0 failed** — 목표 생성 → 두 번째 목표 보류 목록 → Undo → 솔직한 이유·포기 칩 → 과정 3개·병목 1개 → `왜?` 3단계 → 계산기 `주 2회 × 1시간` → 쇼츠 7시간 비교(29%) → 폰 두기 → 60분 타이머·일시정지·최소화·체크인 → 오늘 대시보드 → 다크 → **새로고침 영속** → 목표 완료·아카이브 → 모바일 전 화면 가로 넘침 0 → 콘솔 오류 0
- 라이브 검증 `node scripts/live-verify.mjs` (Render + Neon): 헬스·캐시 헤더·API·실브라우저 새로고침 영속·정리까지 확인

---

## 배포

- Render Free Web Service `one-thing` (Virginia, Node 20): Build `npm install --omit=dev`, Start `node server.js`, 환경변수 `DATABASE_URL` · `NODE_VERSION=20.18.1` (비밀값은 저장소에 없음)
- Neon 무료 Postgres `one-thing` (AWS US East 1) — 같은 리전 계열 Virginia. `IF NOT EXISTS` 마이그레이션만 사용
- 정적 `.html/.js/.css` 및 `.webmanifest` → `Cache-Control: no-cache`, HTML·모듈 import에 `?v=1.0.0`. 아이콘만 `public, max-age=86400`
- Render Free 특성상 15분 무트래픽 뒤 첫 접속은 20~50초 걸릴 수 있음

### 스크린샷 (`/workspace/downloads/`)

- `one-thing-overview.png` — 오늘 대시보드 (1440×900)
- `one-thing-bottleneck.png` — 병목 지도 + `왜?` + 시간 계산기 (1440×900)
- `one-thing-focus.png` — 60분 집중 타이머 전체 화면 (1440×900)
- `one-thing-dark.png` — 다크 모드 (1440×900)
- `one-thing-mobile.png` — 모바일 (390×844 @2x)
