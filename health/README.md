# 건강검진 허브 v3 (Health Hub)

여러 병원에서 받은 건강검진 결과를 **사진 · PDF · 텍스트**로 한곳에 모아,
**연도별로 자동 분리**하고 **모든 항목을 다년간 비교**하는 개인용 웹앱입니다.
빌드 도구 없이 단일 `index.html`(HTML/CSS/JS)로 동작합니다.

- 주소: <https://sogic8-web.github.io/pickle-pc/health/>

## 개인정보

- 이 공개 저장소의 코드에는 **어떤 검진 기록도 들어 있지 않습니다.** 앱은 빈 상태로 시작합니다.
- 기록은 ① 이 브라우저의 `localStorage`, ② 원본 파일은 `IndexedDB`,
  ③ 사용자가 GitHub 토큰을 연결한 경우에만 **비공개 저장소** `sogic8-web/pickle-workspace`의
  `health/records.json`에 저장됩니다.
- AI 키와 토큰은 브라우저에만 보관되며 서버로 전송되지 않습니다.
- 사진·PDF를 AI로 분석할 때만 선택한 엔진(Groq · Gemini · OpenAI)으로 해당 파일이 전송됩니다.
- ‘샘플 데이터 체험’은 가상의 수치로 만든 예시이며, 비공개 저장소로 백업되지 않습니다.

## 화면

모바일 퍼스트(390×844)이며 데스크톱(1280×800)에서는 좌측 내비게이션으로 확장됩니다.
하단 탭 5개: **홈 · 연도비교 · 검진기록 · 결과등록 · 설정**

| 화면 | 내용 |
| --- | --- |
| 홈 | 검진 건수·연도 범위·관리 항목·주의/이상 요약, 최근 검진 항목, 관리 필요 목록, 연도별 요약 |
| 연도비교 | **패널 비교**(지질·고지혈증, 혈당, 간기능, 신장, 혈압·신체계측, 갑상선, 빈혈·혈액, 전체, 기타) 항목×연도 매트릭스 + 스파크라인, **개별 항목** 상세(정상범위 게이지, 모든 점에 수치를 표시한 SVG 추이, 연도별 표) |
| 검진기록 | 연도별 카드, 검색·연도 필터, 상세(항목·소견·원본), 수정·삭제, JSON/CSV 내보내기·가져오기 |
| 결과등록 | 사진·PDF 드래그&드롭/다중 선택, AI 엔진 선택, 진행 표시, 텍스트 입력, 직접 입력 |
| 설정 | 비공개 저장소 연결·자동 백업, AI 키·연결 테스트, 데이터 관리(샘플·백업·**전체 초기화**), 수집 경로 안내 |

## 다년도 인식 방식

1. **PDF**는 PDF.js 텍스트 아이템의 `transform` 좌표를 이용해 y행 → x열로 정렬하며 표의 행·열을 복원합니다.
   텍스트가 없으면 페이지를 1600px JPEG(품질 0.92)로 렌더링합니다.
2. **AI 응답 스키마**는 단일 객체가 아니라 연도별 배열입니다.
   ```json
   { "records": [ { "examDate": "2026-03-14", "year": "2026", "hospital": "…",
                    "examType": "…", "title": "…", "memo": "…",
                    "items": [ { "name": "총콜레스테롤", "value": "212", "unit": "mg/dL",
                                 "ref": "0-200", "flag": "warn", "note": "" } ] } ] }
   ```
3. 한 표에 2026·2025·2024 열이 나란히 있으면 연도마다 레코드를 만들고,
   여러 파일/페이지의 결과는 같은 `examDate`(날짜가 없으면 같은 연도)끼리 자동 병합합니다.
4. 검토 화면에서 연도 탭을 오가며 수정하고 **“전체 N개 연도 저장”**으로 한 번에 저장합니다.

## AI 엔진과 폴백

- **Groq(무료)** — 비전 `meta-llama/llama-4-maverick-17b-128e-instruct` → `…/llama-4-scout-17b-16e-instruct`
  (`response_format: json_object`), 실패 시 Tesseract.js(`kor+eng`) OCR →
  `llama-3.3-70b-versatile` · `openai/gpt-oss-120b` · `llama-3.1-8b-instant` · `qwen/qwen3-32b` 순으로 폴백.
  45초 타임아웃, 429는 안내된 시간만큼 대기 후 재시도, 파일 사이 1.5초 간격, 일부 실패 시 성공 결과만 유지.
- **Gemini** — PDF 원본을 직접 전송, 404면 사용 가능한 모델을 자동 탐색.
- **OpenAI** — `gpt-4o-mini` + `response_format: json_object`.

## 항목 정규화

`총콜레스테롤`/`Total Cholesterol`/`T-CHOL`, `HDL`/`고밀도지단백`, `LDL`, `중성지방`/`Triglyceride`/`TG`,
`공복혈당`/`FBS`, `당화혈색소`/`HbA1c`, `AST`/`GOT`, `ALT`/`GPT`, `감마GTP`/`γ-GTP`,
`크레아티닌`, `eGFR`, `수축기·이완기 혈압`, `신장·체중·BMI·허리둘레·체지방률`,
`TSH`·`Free T4`·`갑상선 결절`, `혈색소`/`헤모글로빈` 등을 하나의 키로 묶습니다.
사전에 없는 항목은 `x:` 키로 저장되어 즉시 비교표·검색·차트·‘기타 검사’ 패널에 나타납니다.

## 데이터 형식

`records.json` — `schema: pickle.health.records.v2`

```json
{
  "schema": "pickle.health.records.v2",
  "version": 2,
  "updatedAt": "2026-11-30T00:00:00.000Z",
  "records": [
    {
      "id": "rec_…",
      "examDate": "2026-03-14",
      "year": "2026",
      "hospital": "병원명",
      "examType": "국가건강검진",
      "title": "2026년 국가건강검진",
      "memo": "",
      "channel": "ai | text | manual | import | sample",
      "items": [
        { "name": "총콜레스테롤", "key": "tc", "value": "212", "unit": "mg/dL",
          "ref": "0-200", "flag": "warn", "note": "경계역" }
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
`examDate`가 없으면 `year`만으로 연도 비교에 참여합니다.
