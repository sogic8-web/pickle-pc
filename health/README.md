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

| 화면 | 내용 |
| --- | --- |
| 대시보드 | 검진 건수 · 최근 검진 · 주의/이상 요약, 병원·경로 필터와 검색, 최근 기록 |
| 검진기록 | 전체 기록 표/카드, 상세(항목·소견·원본), 수정·삭제, CSV·JSON 내보내기 |
| 항목추이 | 같은 항목을 연도·병원별로 비교하는 SVG 선그래프와 수치 표, 항목 리포트 인쇄 |
| 결과 등록 | ① 사진·PDF AI 인식 ② 텍스트 붙여넣기 자동 분석 ③ 직접 입력·CSV/JSON 가져오기 |
| 연동가이드 | 국민건강보험공단 · 건강정보 고속도로 · 병원별(홈페이지/카톡/종이) 수집 절차 |
| 설정 | JSON 백업·복원, 비공개 저장소 동기화, AI 키와 연결 테스트 |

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
