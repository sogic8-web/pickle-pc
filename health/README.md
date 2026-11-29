# 건강검진 허브 (Health Hub)

여러 병원에서 받은 건강검진 결과를 **사진 · PDF · 텍스트 · 직접 입력**으로 한곳에 모아,
항목별 추이와 소견을 관리하는 개인용 웹앱입니다. 빌드 도구 없이 단일 `index.html`(HTML/CSS/JS)로 동작합니다.

- 주소: <https://sogic8-web.github.io/pickle-pc/health/>

## 개인정보

- 이 공개 저장소의 코드에는 **어떤 검진 기록도 들어 있지 않습니다.** 앱은 빈 상태로 시작합니다.
- 기록은 ① 사용자의 브라우저 `localStorage`, ② 사진 원본은 `IndexedDB`,
  ③ 사용자가 GitHub 토큰을 연결한 경우 **비공개 저장소** `sogic8-web/pickle-workspace`의
  `health/records.json`(기록) · `health/files/`(원본)에만 저장됩니다.
- AI 키와 토큰은 브라우저에만 보관되며 서버로 전송되지 않습니다.
- 사진을 AI로 분석할 때만 선택한 엔진(Gemini · Groq · OpenAI)으로 이미지가 전송됩니다.

## 기능

모바일 퍼스트(390×844)로 설계했고, 하단 탭은 **홈 · 연도비교 · 검진기록 · 등록 · 설정·안내** 5개입니다.

| 화면 | 내용 |
| --- | --- |
| 홈 | 검진 건수 · 최근 검진 · 주의/이상 요약, 최근 검진 항목(누르면 연도비교로 이동), 퀵 액션(연도비교·리포트·연동 안내), 최근 기록 |
| 연도비교 | 항목 선택 시트 + 가로 스크롤 빠른 선택 칩, 최신 수치·참고치·정상 범위 게이지·증감 배지, 모든 점에 수치를 표시하는 SVG 추이(정상 범위 밴드), 연도별 카드(직전 대비 증감)와 `연도별 요약/전체 검진` 전환, 항목 리포트 인쇄 |
| 검진기록 | 전체 기록 카드/표, 상세(항목 카드·소견·원본), 수정·삭제, CSV·JSON 내보내기, 리포트 |
| 등록 | ① 사진·PDF AI 인식 ② 텍스트 붙여넣기 자동 분석 ③ 직접 입력·CSV/JSON 가져오기 |
| 설정·안내 | 저장·백업, 비공개 저장소 동기화, AI 키와 연결 테스트, 데이터 관리 + **연동 가이드**(공단·건강정보 고속도로·병원별 수집 절차) |

## AI 엔진

- **Gemini** — 기본 `gemini-4-hydrogen`, 404면 `/v1beta/models`에서 대체 모델 탐색. PDF 지원.
- **Groq(무료)** — 비전 `meta-llama/llama-4-scout-17b-16e-instruct`, 404면 `/openai/v1/models`에서 탐색.
- **OpenAI** — `gpt-4o-mini`.
- 키가 없어도 텍스트 분석·직접 입력으로 모든 기능을 사용할 수 있습니다.

## 데이터 형식

`records.json`

```json
{
  "schema": "pickle.health.records.v1",
  "version": 1,
  "updatedAt": "2026-11-29T00:00:00.000Z",
  "records": [
    {
      "id": "rec_...",
      "examDate": "2026-11-29",
      "hospital": "병원명",
      "channel": "home | kakao | paper | nhis | direct",
      "examType": "국가건강검진",
      "title": "신체계측 최종결과",
      "memo": "",
      "items": [
        { "name": "체질량지수", "value": "26.7", "unit": "kg/m²", "ref": "", "flag": "warn", "note": "1단계 비만" }
      ],
      "attachments": [],
      "sample": false,
      "createdAt": "…",
      "updatedAt": "…"
    }
  ]
}
```

`flag`는 `normal` · `warn` · `danger` · `unknown` 중 하나입니다.
