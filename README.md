<div align="center">

<img src="public/unidorm-logo-white-bg.png" width="80" alt="유니돔 로고" />

# 유니돔 (UNIDorm)

인천대학교 기숙사 사생을 위한 웹 서비스입니다.<br />
모바일 사생증, 생활원 공지·일정, 룸메이트 매칭, 공동구매, 채팅, 민원을 한곳에서 씁니다.

[unidorm.inuappcenter.kr](https://unidorm.inuappcenter.kr)

![React](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![TanStack Query](https://img.shields.io/badge/TanStack_Query-FF4154?style=flat-square&logo=reactquery&logoColor=white)
![styled-components](https://img.shields.io/badge/styled--components-DB7093?style=flat-square&logo=styledcomponents&logoColor=white)

</div>

<br />

<table>
  <tr>
    <td align="center" width="25%"><img src="docs/images/onboarding.png" alt="온보딩" /></td>
    <td align="center" width="25%"><img src="docs/images/announcements.png" alt="공지사항" /></td>
    <td align="center" width="25%"><img src="docs/images/calendar.png" alt="생활원 일정" /></td>
    <td align="center" width="25%"><img src="docs/images/tips.png" alt="기숙사 꿀팁" /></td>
  </tr>
  <tr>
    <td align="center"><sub>온보딩</sub></td>
    <td align="center"><sub>공지사항 (생활원·서포터즈·유니돔)</sub></td>
    <td align="center"><sub>생활원 일정</sub></td>
    <td align="center"><sub>기숙사 꿀팁</sub></td>
  </tr>
</table>

## 주요 기능

| 기능 | 내용 |
|---|---|
| **모바일 사생증** | 인천대 포털과 연동해 사생 정보를 불러와 사생증으로 보여 줍니다. 캡처한 화면을 사생증으로 내밀지 못하게 1/1000초 단위로 흐르는 시계를 띄우고, 앱에서는 화면 캡처를 막습니다. |
| **공지·일정** | 생활원, 서포터즈, 유니돔 공지를 탭별로 모아 보고, 새 글 알림을 받습니다. 생활원 일정은 캘린더로 봅니다. |
| **룸메이트** | 수면·흡연·청소 습관 같은 생활 패턴으로 룸메이트를 찾고, 조건에 맞는 글이 올라오면 알림을 받습니다. 매칭 후에는 같이 확인할 체크리스트를 씁니다. |
| **공동구매** | 함께 주문할 사람을 모으고, 관심 키워드가 들어간 글이 올라오면 알림을 받습니다. |
| **채팅** | 룸메이트·공동구매 1:1 채팅과 오픈채팅. 신고와 차단, 채팅방별 알림 설정이 있습니다. |
| **민원·설문** | 시설 민원을 접수하고 처리 상태를 확인합니다. 생활원이 만든 설문에 응답합니다. |
| **챗불이** | 기숙사 규정과 공지를 검색해 답하는 AI 챗봇으로 연결합니다. |
| **다국어** | 한국어, 영어, 중국어, 베트남어 |

### 관리자

생활원 담당자와 운영진은 같은 웹에서 관리자 메뉴를 씁니다. 공지·일정 작성, 민원 답변, 팝업 공지, 푸시 알림 발송, 설문 작성과 결과 확인, 오픈채팅 관리와 신고 처리, 사생 명단, 이용 통계, 기능 플래그를 관리합니다.

## 앱·확장과의 관계

이 웹 하나가 세 가지 환경에서 돌아갑니다.

```mermaid
flowchart LR
    W["UNIDorm-web"]
    W --> B["모바일 브라우저 · PC 브라우저"]
    W --> A["유니돔 앱<br/>(웹뷰 셸)"]
    W --> E["인천대 서비스 연동 도우미<br/>(Chrome 확장)"]
    A -. "unidorm-bridge<br/>푸시 · 토큰 · 뒤로가기" .- W
    A -. "포털 연동" .- P["inu-action-core"]
    E -. "포털 연동" .- P
```

- **앱 안에서**: [unidorm-app](https://github.com/inu-appcenter/unidorm-app)이 이 웹을 웹뷰로 띄웁니다. 두 쪽은 `packages/unidorm-bridge`의 zod 스키마로 메시지를 주고받습니다. 원본은 앱 저장소에 있고, 여기에는 복사본을 둡니다.
- **포털 연동**: 사생증과 학적 정보는 서버가 학생 비밀번호를 받지 않도록 학생 기기에서 가져옵니다. 앱에서는 숨은 웹뷰가, PC에서는 [Chrome 확장](https://github.com/inu-appcenter/inu-campus-extension)이 이 일을 하고, 웹은 [`@inu-appcenter/inu-action-core/web`](https://github.com/inu-appcenter/inu-action-core)으로 요청을 넘깁니다.

### 여러 웹뷰 사이의 데이터 동기화

앱에서는 화면마다 웹뷰가 따로 떠서, 화면마다 JS 런타임과 React Query 캐시도 따로 있습니다. 상세 화면에서 댓글을 달고 돌아왔는데 목록 화면의 댓글 수가 그대로인 문제가 생기기 쉽습니다. 이걸 화면마다 챙기지 않도록 동기화를 한곳(`src/utils/serverDataSync.ts`)에 모았습니다.

1. axios 응답 인터셉터가 쓰기 요청(`POST`·`PUT`·`PATCH`·`DELETE`) 성공을 감지해 현재 웹뷰의 쿼리를 무효화합니다.
2. 같은 사실을 앱 브릿지로 다른 웹뷰에 알리고, 그 화면으로 돌아왔을 때 필요한 쿼리만 다시 불러옵니다.
3. 열 때마다 조회수가 오르는 상세 API는 `meta.sync: "otherWebViews"`로 지정해, 같은 화면에서 좋아요를 눌렀다고 조회수가 또 오르지 않게 합니다.

조회는 `src/queries`의 훅으로만 하도록 ESLint로 막아 두었습니다.

## 기술 구성

| 영역 | 사용 |
|---|---|
| 화면 | React 19, React Router, styled-components, Framer Motion, MUI 아이콘 |
| 서버 데이터 | TanStack Query (`src/queries`), axios |
| 상태 | Zustand |
| 실시간 | STOMP over SockJS (채팅) |
| 알림 | Firebase Cloud Messaging |
| 에디터 | Tiptap |
| 다국어 | i18next |
| 분석 | Mixpanel |
| 테스트 | Vitest |

## 프로젝트 구조

```
src
├── apis           # API 함수, 앱·확장 브릿지 클라이언트
├── queries        # TanStack Query 훅 (서버 데이터는 여기서만 조회)
├── pages          # 화면: Home, RoomMate, GroupPurchase, Chat, Complain, Dormitory, Admin …
├── components     # 도메인별 컴포넌트 (home, roommate, chat, portal, calendar …)
├── routes         # 라우터, 앱 초기화
├── stores         # Zustand
├── styles         # 디자인 토큰, 공용 스타일
├── locales        # ko, en, zh, vi 번역
└── utils
packages/unidorm-bridge   # 앱과 주고받는 메시지 스키마 (unidorm-app에서 복사)
```

## 시작하기

Node.js 20 이상이 필요합니다.

```bash
git clone https://github.com/inu-appcenter/UNIDorm-web.git
cd UNIDorm-web
npm install
npm run dev
```

`.env`에 API 주소와 키를 넣습니다.

| 변수 | 용도 |
|---|---|
| `VITE_API_SUBDOMAIN` | 유니돔 API 서버 |
| `VITE_AI_API_URL` | 챗불이 AI 서버 |
| `VITE_INUCHAT_URL`, `VITE_INUCHAT_CONSOLE_URL` | 챗봇 화면 연결 주소 |
| `VITE_GOOGLE_API_KEY` | 지도 등 Google API |
| `VITE_MIXPANEL_TOKEN`, `VITE_MIXPANEL_RECORD_PERCENT` | 사용 분석 |

| 명령어 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run build` | 프로덕션 빌드 |
| `npm test` | Vitest |
| `npm run lint` | ESLint |
| `npm run verify:bg` | 라우트별 배경색 선언 검사 |
| `npm run build:tokens` | 디자인 토큰 생성 |

UI 작업 규칙은 [`AGENTS.md`](AGENTS.md)와 [`docs/ui-ux-guideline.md`](docs/ui-ux-guideline.md), 서버 데이터 조회 규칙은 [`CLAUDE.md`](CLAUDE.md)에 있습니다.

## 관련 저장소

| 저장소 | 역할 |
|---|---|
| [unidorm-app](https://github.com/inu-appcenter/unidorm-app) | iOS·Android 앱 (이 웹을 띄우는 셸) |
| [inu-action-core](https://github.com/inu-appcenter/inu-action-core) | 포털 연동 실행 코어 |
| [inu-campus-extension](https://github.com/inu-appcenter/inu-campus-extension) | PC용 포털 연동 확장 |
| [UNIDorm-AIChat-Web](https://github.com/inu-appcenter/UNIDorm-AIChat-Web) | 챗불이 채팅 화면 |

<br />

<div align="center">
  <sub>인천대학교 앱센터 · <a href="https://github.com/inu-appcenter">inu-appcenter</a></sub>
</div>
