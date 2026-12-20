# Pickle PC 🥒

PC에서 **긴 프롬프트를 편하게 쓰고, 파일을 주고받는** 피클 전용 웹 화면입니다.

- 주소: <https://sogic8-web.github.io/pickle-pc/>
- 데이터 저장소(비공개): <https://github.com/sogic8-web/pickle-workspace>

## 무엇을 하는 화면인가

| 탭 | 하는 일 | 저장 위치 |
| --- | --- | --- |
| **보내기** | 제목·프롬프트 입력 + 파일 첨부(드래그 앤 드롭) → 마크다운 요청서 생성 | `inbox/`, 첨부는 `inbox/files/` |
| **받은 결과물** | 피클이 올려 둔 결과물 목록 · 미리보기 · 다운로드 · 삭제 | `outbox/` |
| **보낸 요청** | 지난 요청 기록 보기 · 삭제, 첨부 파일 관리 | `inbox/`, `inbox/files/` |
| **설정** | GitHub 토큰 연결 · 저장소 지정 | 브라우저 `localStorage` |

## 보안 구조

GitHub Free 계정에서는 Pages가 **공개 저장소에서만** 동작합니다. 그래서 저장소를 둘로 나눴습니다.

```
sogic8-web/pickle-pc        (공개)  ← 이 화면의 코드. 개인정보·프롬프트·파일·토큰 없음
sogic8-web/pickle-workspace (비공개) ← 프롬프트, 첨부파일, 결과물
```

- 이 사이트에는 **서버가 없습니다.** 모든 요청은 브라우저에서 사용자가 넣은 토큰으로 GitHub API에 직접 갑니다.
- 토큰은 그 브라우저의 `localStorage`에만 저장되고, 공개 저장소나 제3자에게 전송되지 않습니다.
- 공용 PC에서는 사용 후 **설정 → 토큰 삭제**를 눌러 주세요.

## 처음 한 번만 하는 준비

1. GitHub에서 토큰 발급
   - **Fine-grained (권장)**: <https://github.com/settings/personal-access-tokens/new>
     - Repository access → *Only select repositories* → `pickle-workspace`
     - Permissions → *Contents: Read and write*
   - **Classic**: <https://github.com/settings/tokens/new?scopes=repo&description=Pickle-PC> (`repo` 스코프)
2. 사이트의 **설정** 탭에서 토큰 붙여넣기 → **저장** → `연결됨 ✅` 확인
3. `보내기` 탭에서 프롬프트 작성 → **보내기** → **한 줄 복사** → 피클 앱에 붙여넣기

## 파일 규칙

- 요청서: `inbox/{YYYYMMDD_HHMMSS}_{제목요약}.md` (본문 + 첨부 링크 목록)
- 첨부: `inbox/files/{YYYYMMDD_HHMMSS}_{원본파일명}`
- 결과물: `outbox/` (피클이 올려 둔 파일을 이 화면에서 바로 내려받기)
- 시각은 모두 **한국시간(KST)** 기준입니다.
- GitHub Contents API 특성상 **개별 파일 20MB 이하**를 권장합니다.

## 개발 메모

- 빌드 과정 없는 정적 파일 3개: `index.html`, `assets/style.css`, `assets/app.js`
- GitHub REST API v3 (`/repos/{owner}/{repo}/contents/...`)만 사용, 외부 라이브러리·CDN 없음
- `Ctrl` + `Enter` 전송, 모바일 반응형 지원

## AI 자동매매 (`auto-trader/`)

- 주소: <https://sogic8-web.github.io/pickle-pc/auto-trader/>
- 한국투자증권(KIS) Open API로 가상매매(내장 시뮬)와 실전매매(실계좌)를 한 화면에서 돌립니다. 안전형·위험형 두 성향이 각자의 기준으로 매매합니다.
- **실전 연결 방식 두 가지**
  - `☁️ 클라우드 중계 (PC 없이)` — 폰·태블릿·PC 브라우저에서 무료 Cloudflare Worker(화이트리스트 CORS 프록시)를 거쳐 KIS에 직접 주문합니다. 중계기 주소만 `pickle-workspace/auto-trader/state.json` 으로 동기화됩니다.
  - `💻 로컬 PC 브리지` — PC에서 `python trader.py --serve`(127.0.0.1:8765)를 켜 두는 기존 방식.
- **키는 절대 저장소에 올리지 않습니다.** KIS App Key·App Secret·계좌번호는 그 기기 브라우저의 `localStorage`에만 남고, 중계기는 요청을 전달만 하며 저장하지 않습니다.
- 실전매매 탭은 4자리 비밀번호로 잠기고, 시작하면 화면 꺼짐 방지(Wake Lock)를 요청합니다. 브라우저를 닫으면 자동매매도 멈춥니다.

## 피클 런처 (허브)

- 주소: <https://sogic8-web.github.io/pickle-pc/hub/>
- 흩어져 있는 피클 사이트를 앱 아이콘 타일로 모아 보는 런처입니다. 단일 파일(`hub/index.html`)에 CSS·JS를 모두 담았고 서버·토큰이 필요 없습니다.
- **순서 편집**: 카드를 끌어 놓거나(마우스·터치) `◀ ▶` 버튼으로 옮깁니다. `✎`로 이름·설명·아이콘·색·분류를 바꾸거나 목록에서 숨길 수 있습니다. 바뀐 내용은 그 브라우저의 `localStorage`(`pickleHub.apps.v1`)에 저장됩니다.
- **+ 추가**: GitHub 공개 API로 `sogic8-web`의 Pages 저장소와 `pickle-pc` 하위 폴더를 훑고, 각 사이트의 `<title>`·`description`을 읽어 이름·아이콘·색을 추천합니다. 이미 있는 주소는 중복되지 않고, 조회 한도(403)에 걸리면 직접 입력 폼으로 넘어갑니다.
- 새 사이트는 같은 `pickle-pc` 저장소의 하위 폴더(`/pickle-pc/새앱/`)나 별도 Pages 저장소로 배포하면 **+ 추가**에서 자동으로 찾아집니다. `hub/`, `assets/` 폴더는 제외됩니다.

## 여행 보드 (`travel-board/`)

- 주소: <https://sogic8-web.github.io/pickle-pc/travel-board/>
- 여러 여행을 만들어 전환하며 **일정 타임라인(식당·카페 메뉴 포함) · 필수 비용 · 준비물 체크리스트 · 자료함 · AI 추천**을 관리합니다.
- 필수 비용 8종(항공권·로밍/eSIM·준비물품·여행자보험·숙박비·교통패스/렌터카·공항 이동/주차·비상 예비비)과 기본 준비물 30개가 새 여행에 자동으로 세팅됩니다.
- 자료함: 이미지(OCR)·엑셀/CSV·TXT/MD·DOCX·HWPX·PDF를 브라우저 안에서 읽어 텍스트를 뽑고, AI로 여행 기본 정보(`trip_meta`: 여행명·여행지·국가·기간·인원·통화)와 일정 항목(일차·시간·장소·이동수단·비용·메뉴)·준비물·비용 가이드를 추출합니다. 미리보기에서 `🆕 새 여행으로 만들기`를 누르면 새 여행이 생성·활성화되며 일정과 자료가 새 여행으로 옮겨지고 기존 여행은 그대로 남습니다. 구형 `.hwp`는 보관만 합니다(v1.2.1).
- 새 여행 만들기 하단 `📎 타 AI 일정표로 바로 만들기 (선택)`(v1.2.2): ChatGPT·Claude 등에서 받은 일정표 파일(PDF·DOCX·HWPX·XLSX/CSV·TXT/MD·이미지 OCR)을 올리거나 일정 글을 붙여넣고 `✨ 올린 일정으로 바로 새 여행 만들기`를 누르면, 여행명·여행지·날짜·인원을 비워 두어도 AI가 `trip_meta`·일정·식당 메뉴·준비물·비용을 뽑아 `AI 일정 추출 결과` 미리보기로 연결합니다. 직접 적은 기본 정보는 우선 반영하고, 확인 후 `🆕 새 여행으로 만들기`로 새 여행을 만들면 올린 파일·붙여넣은 글도 자료함에 보관됩니다. AI 키가 없으면 올린 자료를 담은 초안 새 여행을 만들고 자료함의 `✨ AI로 일정 추출`로 나중에 채울 수 있습니다. 기본 정보를 모두 비우고 `여행 만들기`만 눌러도 `새 여행`으로 만들 수 있습니다.
- AI 호출 타임아웃(v1.2.1): 연결 테스트 같은 짧은 호출은 첫 시도 10초·폴백 8초, 여행 자동 추천·문서 일정 추출·OCR 같은 긴 생성 호출(`maxTokens>=1000` 또는 `long:true`, `timeoutMs`로 직접 지정 가능)은 첫 시도 45초·폴백 35초입니다.
- AI: Groq(`openai/gpt-oss-120b`, 무료) 또는 Gemini. 키는 이 브라우저 `localStorage`와 비공개 저장소 `shared/api-keys.json`(병합 저장)에만 둡니다. GitHub 동기화 토큰(`ghp_`) 칸은 따로 있습니다.
- 일정 입력은 `📅 날짜 직접 지정`과 `✈️ 월·일수 선택(항공권 추천)` 두 모드입니다. 월·일수 모드에서는 AI가 항공권·숙소 가격이 유리한 추천 출발~귀국 날짜(1·2순위)와 1인 왕복 예상 항공권 시세(추정)·선정 이유를 함께 제안하고, 미리보기 상단에서 Google Flights·네이버 항공권·스카이스캐너 실시간 최저가 링크로 바로 확인합니다(v1.2.0).
- 데이터 동기화: `pickle-workspace/travel-board/state.json`. 파일 원본과 추출 텍스트는 그 기기의 IndexedDB에만 보관합니다.
- 피클 PC와 같은 오리진이라 `localStorage`의 `picklePc.token.v1` 토큰을 자동으로 인식합니다.
