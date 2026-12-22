/* =========================================================================
   관심종목 매매관리 — core.js
   · 상태·설정(localStorage) · 보유/실현손익 계산 · 샘플 시세 엔진
   · KIS Open API(중계기) 클라이언트 · GitHub(pickle-workspace) 동기화
   · 공개 저장소에는 코드만, 키·토큰·관심목록·매매기록은 기기와 비공개 저장소에만
   ========================================================================= */
'use strict';

var LS_STATE = 'stockWatch.state.v1';
var LS_SET = 'stockWatch.settings.v1';
var LS_SYNC = 'stockWatch.sync.v1';
var LS_TOK = 'stockWatch.kisToken.v1';
var LS_SHARED_TOKEN = 'picklePc.token.v1';   /* 피클 PC·자동매매와 공유하는 GitHub 토큰 키 */
var DEFAULT_RELAY = 'https://kis-relay.sogic8.workers.dev';

var $ = function (sel, root) { return (root || document).querySelector(sel); };
var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

function pad2(n) { return (n < 10 ? '0' : '') + n; }
function num(v, d) { var n = Number(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : (d == null ? 0 : d); }
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

/* ---------------- 숫자·날짜 표기 ---------------- */
function fmt(n) {
  if (n == null || n === '' || isNaN(Number(n))) return '0';
  var v = Math.round(Math.abs(Number(n)));
  var s = String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (Number(n) < 0 && v !== 0 ? '-' : '') + s;
}
function fmtPct(p, digits) { var v = Number(p); if (!isFinite(v)) v = 0; return v.toFixed(digits == null ? 2 : digits); }
function fmtSignedPct(p) { var v = Number(p) || 0; return (v > 0 ? '+' : '') + v.toFixed(2) + '%'; }
/* 금액 값 표기 — 화면 어디서나 '단위: 원' 범례로 표시하고 값 뒤 '원' 접미사는 붙이지 않는다 */
function fmtWon(n) { var v = Math.round(Number(n) || 0); return (v > 0 ? '+' : '') + fmt(v); }
function fmtPrice2(v) { var n = Number(v) || 0; if (Math.abs(n - Math.round(n)) < 0.005) return fmt(Math.round(n)); return n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function fmtTrValue(v) { var m = Math.round((Number(v) || 0) / 1e6); return fmt(m) + '백만'; }
function fmtMc(eok) { return fmt(Math.round(Number(eok) || 0)) + '억'; }
function dirClass(v) { v = Number(v) || 0; return v > 0 ? 'up' : (v < 0 ? 'down' : 'flat'); }
function arrow(v) { v = Number(v) || 0; return v > 0 ? '▲' : (v < 0 ? '▼' : ''); }
function tickSize(price) {
  price = Math.abs(Number(price) || 0);
  if (price < 2000) return 1;
  if (price < 5000) return 5;
  if (price < 20000) return 10;
  if (price < 50000) return 50;
  if (price < 200000) return 100;
  if (price < 500000) return 500;
  return 1000;
}
function roundTick(p) { var t = tickSize(p); return Math.max(t, Math.round(p / t) * t); }

function kstNow() { return new Date(Date.now() + 9 * 3600 * 1000); }
function kstTodayStr() { var k = kstNow(); return k.getUTCFullYear() + '-' + pad2(k.getUTCMonth() + 1) + '-' + pad2(k.getUTCDate()); }
function ymdUTC(d) { return d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()); }
function ymdDash(s) { s = String(s || ''); return s.length === 8 ? s.slice(4, 6) + '/' + s.slice(6, 8) : s; }
function hmsLabel(s) { s = String(s || ''); return s.length === 6 ? s.slice(0, 2) + ':' + s.slice(2, 4) + ':' + s.slice(4, 6) : s; }
function nowHM() { var k = kstNow(); return pad2(k.getUTCHours()) + ':' + pad2(k.getUTCMinutes()) + ':' + pad2(k.getUTCSeconds()); }
function shiftYmd(ymdStr, days) {
  var d = new Date(Date.UTC(Number(ymdStr.slice(0, 4)), Number(ymdStr.slice(4, 6)) - 1, Number(ymdStr.slice(6, 8))));
  d.setUTCDate(d.getUTCDate() + days);
  return ymdUTC(d);
}
/* 장 운영 상태 — 넥스트레이드(NXT) 프리마켓·애프터마켓 포함 (KST 기준)
   08:00~08:50 프리마켓 · 08:50~09:00 장전 예상 · 09:00~15:30 정규장 · 15:30~15:40 장 마감·정리 · 15:40~20:00 애프터마켓 */
function marketState() {
  var k = kstNow(), dow = k.getUTCDay(), hm = k.getUTCHours() * 60 + k.getUTCMinutes();
  if (dow === 0 || dow === 6) return { code: 'closed', label: '휴장' };
  if (hm >= 8 * 60 && hm < 8 * 60 + 50) return { code: 'pre', label: '프리마켓' };
  if (hm >= 8 * 60 + 50 && hm < 9 * 60) return { code: 'preopen', label: '장전 예상' };
  if (hm >= 9 * 60 && hm < 15 * 60 + 30) return { code: 'open', label: '정규장' };
  if (hm >= 15 * 60 + 30 && hm < 15 * 60 + 40) return { code: 'close', label: '장 마감·정리' };
  if (hm >= 15 * 60 + 40 && hm < 20 * 60) return { code: 'after', label: '애프터마켓' };
  return { code: 'closed', label: '장 마감' };
}

/* ---------------- 시장 구분 — 통합(KRX+NXT) · KRX 전용 · NXT 전용 ----------------
   실전(live)은 기본 통합(UN). 모의(mock/paper)는 NXT·통합 실시간이 지원되지 않아 KRX(J)로 고정한다.
   통합·NXT에서 시세가 없는 종목(0/빈 값/오류)은 KRX(J)로 자동 폴백하고 10분간 기억한다. */
var MKT_FB = {};
var MKT_FB_TTL = 600000;
function kisMarketSetting() {
  var m = String((SET && SET.kis && SET.kis.mkt) || 'UN');
  return ['UN', 'J', 'NX'].indexOf(m) >= 0 ? m : 'UN';
}
function kisMarketCode() { return (SET && SET.kis && SET.kis.mode === 'live') ? kisMarketSetting() : 'J'; }
function kisMarketLabel(code) { code = code || kisMarketCode(); return code === 'UN' ? '통합(KRX+NXT)' : (code === 'NX' ? 'NXT 전용' : 'KRX 전용'); }
function kisMarketShort(code) { code = code || kisMarketCode(); return code === 'UN' ? '통합' : (code === 'NX' ? 'NXT' : 'KRX'); }
function wsTradeTrId() { var m = kisMarketCode(); return m === 'UN' ? 'H0UNCNT0' : (m === 'NX' ? 'H0NXCNT0' : 'H0STCNT0'); }
function wsAskTrId() { var m = kisMarketCode(); return m === 'UN' ? 'H0UNASP0' : (m === 'NX' ? 'H0NXASP0' : 'H0STASP0'); }
function mktFallback(code) { var f = MKT_FB[code]; return !!(f && Date.now() - f < MKT_FB_TTL); }
function mktRememberFallback(code) { MKT_FB[code] = Date.now(); }
function mktClearFallback(code) { if (code) delete MKT_FB[code]; else MKT_FB = {}; }
/* 이번 조회에 쓸 시장 코드 — 폴백이 기억된 종목은 곧바로 J */
function kisMktQuery(code) { var m = kisMarketCode(); return (m !== 'J' && mktFallback(code)) ? 'J' : m; }

/* ---------------- 해시·난수(샘플 시세 결정적 생성) ---------------- */
function hashStr(s) {
  var h = 2166136261;
  s = String(s);
  for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
function mulberry32(a) {
  a = a >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function readJSON(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }
function writeJSON(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* quota */ } }
function b64enc(str) {
  var bytes = new TextEncoder().encode(str), bin = '';
  for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function b64dec(b64) {
  var bin = atob(String(b64 || '').replace(/\s/g, ''));
  var bytes = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/* ---------------- 내장 종목 사전 (KOSPI 150 · KOSDAQ 170 = 320종목) ----------------
   [종목코드, 종목명, 시장, 전일 시가총액(억)] — KIS 마스터 파일(2026-12-21) 기준 */
var DICT_RAW = '000100|유한양행|KOSPI|55064;000150|두산|KOSPI|95533;000270|기아|KOSPI|375967;000500|가온전선|KOSPI|70572;000660|SK하이닉스|KOSPI|8658288;000720|현대건설|KOSPI|90086;000810|삼성화재|KOSPI|254490;000880|한화|KOSPI|48422;000990|DB하이텍|KOSPI|33729;001040|CJ|KOSPI|34778;001440|대한전선|KOSPI|40374;001450|현대해상|KOSPI|37253;002380|KCC|KOSPI|36973;002790|아모레퍼시픽홀딩스|KOSPI|21446;003230|삼양식품|KOSPI|85725;003490|대한항공|KOSPI|108625;003550|LG|KOSPI|154367;003670|포스코퓨처엠|KOSPI|163038;003690|코리안리|KOSPI|21153;004020|현대제철|KOSPI|39633;004170|신세계|KOSPI|23896;004800|효성|KOSPI|24424;004990|롯데지주|KOSPI|24766;005380|현대차|KOSPI|554446;005490|POSCO홀딩스|KOSPI|217121;005830|DB손해보험|KOSPI|109320;005850|에스엘|KOSPI|23270;005930|삼성전자|KOSPI|10412222;005940|NH투자증권|KOSPI|87132;006260|LS|KOSPI|69264;006360|GS건설|KOSPI|25417;006400|삼성SDI|KOSPI|363094;006800|미래에셋증권|KOSPI|130053;007340|DN오토모티브|KOSPI|26593;007660|이수페타시스|KOSPI|57038;008930|한미사이언스|KOSPI|42464;009150|삼성전기|KOSPI|729757;009420|한올바이오파마|KOSPI|32336;009540|HD한국조선해양|KOSPI|178702;009830|한화솔루션|KOSPI|50488;010060|OCI홀딩스|KOSPI|34235;010120|LS ELECTRIC|KOSPI|232350;010130|고려아연|KOSPI|203928;010140|삼성중공업|KOSPI|140096;010950|S-Oil|KOSPI|104927;011070|LG이노텍|KOSPI|76318;011170|롯데케미칼|KOSPI|22499;011200|HMM|KOSPI|214586;011780|금호석유화학|KOSPI|25467;011790|SKC|KOSPI|33776;012330|현대모비스|KOSPI|370060;012450|한화에어로스페이스|KOSPI|323302;012750|에스원|KOSPI|33708;015760|한국전력|KOSPI|167873;016360|삼성증권|KOSPI|68939;017670|SK텔레콤|KOSPI|155722;017800|현대엘리베이터|KOSPI|25220;018260|삼성에스디에스|KOSPI|220139;018880|한온시스템|KOSPI|37355;020150|롯데에너지머티리얼즈|KOSPI|25056;021240|코웨이|KOSPI|68025;022100|포스코DX|KOSPI|37324;024110|기업은행|KOSPI|141702;026960|동서|KOSPI|25323;028050|삼성E&A|KOSPI|140728;028260|삼성물산|KOSPI|479205;028670|팬오션|KOSPI|27049;029780|삼성카드|KOSPI|49413;030200|KT|KOSPI|115551;031210|서울보증보험|KOSPI|25031;032640|LG유플러스|KOSPI|63706;032830|삼성생명|KOSPI|529000;033780|KT&G|KOSPI|167550;034020|두산에너빌리티|KOSPI|322842;034220|LG디스플레이|KOSPI|35300;034730|SK|KOSPI|384989;035250|강원랜드|KOSPI|28368;035420|NAVER|KOSPI|239459;035720|카카오|KOSPI|129577;036460|한국가스공사|KOSPI|32355;036570|NC|KOSPI|38348;039490|키움증권|KOSPI|62029;042660|한화오션|KOSPI|162399;042700|한미반도체|KOSPI|169465;047040|대우건설|KOSPI|46594;047050|포스코인터내셔널|KOSPI|87873;047810|한국항공우주|KOSPI|93966;051900|LG생활건강|KOSPI|35716;051910|LG화학|KOSPI|188481;052690|한전기술|KOSPI|30728;055550|신한지주|KOSPI|382365;062040|산일전기|KOSPI|43328;064350|현대로템|KOSPI|73780;064400|LG씨엔에스|KOSPI|94173;066570|LG전자|KOSPI|262432;066970|엘앤에프|KOSPI|29620;068270|셀트리온|KOSPI|490953;071050|한국금융지주|KOSPI|77180;078930|GS|KOSPI|65212;079550|LIG디펜스앤에어로스페이스|KOSPI|85800;082740|한화엔진|KOSPI|24950;085620|미래에셋생명|KOSPI|28455;086280|현대글로비스|KOSPI|166875;086790|하나금융지주|KOSPI|294916;088350|한화생명|KOSPI|33394;089860|롯데렌탈|KOSPI|21204;090430|아모레퍼시픽|KOSPI|80135;096770|SK이노베이션|KOSPI|155528;097950|CJ제일제당|KOSPI|27248;103590|일진전기|KOSPI|29851;105560|KB금융|KOSPI|487695;111770|영원무역|KOSPI|28052;128940|한미약품|KOSPI|58665;138930|BNK금융지주|KOSPI|40042;139130|iM금융지주|KOSPI|23421;161390|한국타이어앤테크놀로지|KOSPI|79280;161890|한국콜마|KOSPI|32102;175330|JB금융지주|KOSPI|42713;180640|한진칼|KOSPI|115498;192820|코스맥스|KOSPI|39496;207940|삼성바이오로직스|KOSPI|668684;241560|두산밥캣|KOSPI|44093;251270|넷마블|KOSPI|24890;259960|크래프톤|KOSPI|88827;267250|HD현대|KOSPI|114618;267260|HD현대일렉트릭|KOSPI|197898;267270|HD건설기계|KOSPI|40847;271560|오리온|KOSPI|45813;272210|한화시스템|KOSPI|126575;278470|에이피알|KOSPI|106324;281820|케이씨텍|KOSPI|22194;282330|BGF리테일|KOSPI|23390;298040|효성중공업|KOSPI|204114;302440|SK바이오사이언스|KOSPI|28989;307950|현대오토에버|KOSPI|114220;316140|우리금융지주|KOSPI|213283;323410|카카오뱅크|KOSPI|102103;326030|SK바이오팜|KOSPI|67114;329180|HD현대중공업|KOSPI|288643;352820|하이브|KOSPI|73195;353200|대덕전자|KOSPI|41954;373220|LG에너지솔루션|KOSPI|824850;377300|카카오페이|KOSPI|45270;383220|F&F|KOSPI|21439;402340|SK스퀘어|KOSPI|939298;443060|HD현대마린솔루션|KOSPI|87425;450080|에코프로머티|KOSPI|22164;454910|두산로보틱스|KOSPI|36364;457190|이수스페셜티케미컬|KOSPI|26169;489790|한화비전|KOSPI|23350;000250|삼천당제약|KOSDAQ|46914;003380|하림지주|KOSDAQ|13272;005290|동진쎄미켐|KOSDAQ|18017;006730|서부T&D|KOSDAQ|6099;007390|네이처셀|KOSDAQ|12685;009520|포스코엠텍|KOSDAQ|4880;010170|대한광통신|KOSDAQ|23011;014620|성광벤드|KOSDAQ|5777;023160|태광|KOSDAQ|6237;024850|HLB이노베이션|KOSDAQ|5529;028300|HLB|KOSDAQ|36785;030520|한컴|KOSDAQ|4753;030530|원익홀딩스|KOSDAQ|23210;031330|에스에이엠티|KOSDAQ|7009;031980|피에스케이홀딩스|KOSDAQ|31416;032190|다우데이타|KOSDAQ|9479;032500|케이엠더블유|KOSDAQ|10358;032820|우리기술|KOSDAQ|14381;033100|제룡전기|KOSDAQ|6232;033790|피노|KOSDAQ|5934;035900|JYP Ent.|KOSDAQ|16256;036540|SFA반도체|KOSDAQ|15738;036810|에프에스티|KOSDAQ|6289;036830|솔브레인홀딩스|KOSDAQ|7812;036930|주성엔지니어링|KOSDAQ|70511;038500|삼표시멘트|KOSDAQ|6237;039030|이오테크닉스|KOSDAQ|38190;039200|오스코텍|KOSDAQ|12510;041510|에스엠|KOSDAQ|19781;041830|인바디|KOSDAQ|6059;041960|코미팜|KOSDAQ|6827;042000|카페24|KOSDAQ|5415;043260|성호전자|KOSDAQ|14154;046890|서울반도체|KOSDAQ|4920;048410|현대바이오|KOSDAQ|6340;050890|쏠리드|KOSDAQ|6270;052020|에스티큐브|KOSDAQ|5629;052400|코나아이|KOSDAQ|7441;053610|프로텍|KOSDAQ|7146;053800|안랩|KOSDAQ|36161;056190|SFA|KOSDAQ|10251;058470|리노공업|KOSDAQ|41687;058610|에스피지|KOSDAQ|23596;059090|미코|KOSDAQ|8454;060250|NHN KCP|KOSDAQ|5867;060370|LS마린솔루션|KOSDAQ|12250;064290|인텍플러스|KOSDAQ|5786;064760|티씨케이|KOSDAQ|20067;065350|신성델타테크|KOSDAQ|9605;067310|하나마이크론|KOSDAQ|16125;068760|셀트리온제약|KOSDAQ|18160;074600|원익QnC|KOSDAQ|6808;078600|대주전자재료|KOSDAQ|16834;079940|가비아|KOSDAQ|6549;080220|제주반도체|KOSDAQ|18323;082920|비츠로셀|KOSDAQ|10788;083450|G|KOSDAQ|8344;083650|비에이치아이|KOSDAQ|12424;084370|유진테크|KOSDAQ|17828;085660|차바이오텍|KOSDAQ|7391;086450|DK센텔리안|KOSDAQ|12076;086520|에코프로|KOSDAQ|97758;086900|메디톡스|KOSDAQ|5926;087010|펩트론|KOSDAQ|20402;089030|테크윙|KOSDAQ|12283;089890|코세스|KOSDAQ|4875;089970|브이엠|KOSDAQ|9544;090360|로보스타|KOSDAQ|6513;090710|휴림로봇|KOSDAQ|8552;092870|엑시콘|KOSDAQ|8469;093320|케이아이엔엑스|KOSDAQ|8471;095340|ISC|KOSDAQ|25139;095610|테스|KOSDAQ|19543;096530|씨젠|KOSDAQ|12104;098460|고영|KOSDAQ|17801;099320|쎄트렉아이|KOSDAQ|10359;100790|미래에셋벤처투자|KOSDAQ|10942;101490|에스앤에스텍|KOSDAQ|7344;102710|이엔에프테크놀로지|KOSDAQ|5815;108490|로보티즈|KOSDAQ|39318;112040|위메이드|KOSDAQ|5465;115180|큐리언트|KOSDAQ|9730;119850|지엔씨에너지|KOSDAQ|5016;121600|나노신소재|KOSDAQ|9920;122640|예스티|KOSDAQ|6939;122870|와이지엔터테인먼트|KOSDAQ|8597;124500|아이티센글로벌|KOSDAQ|5046;125490|한라캐스트|KOSDAQ|5168;126340|비나텍|KOSDAQ|7575;127120|제이에스링크|KOSDAQ|8020;131290|티에스이|KOSDAQ|20164;131970|두산테스나|KOSDAQ|13355;137400|피엔티|KOSDAQ|6360;140410|메지온|KOSDAQ|20262;140860|파크시스템스|KOSDAQ|12222;141080|리가켐바이오|KOSDAQ|24923;145020|휴젤|KOSDAQ|24613;160190|하이젠알앤엠|KOSDAQ|9436;161580|필옵틱스|KOSDAQ|6037;166090|하나머티리얼즈|KOSDAQ|8662;171090|선익시스템|KOSDAQ|7291;174900|앱클론|KOSDAQ|5216;178320|서진시스템|KOSDAQ|18798;183300|코미코|KOSDAQ|8942;189300|인텔리안테크|KOSDAQ|6549;195940|HK이노엔|KOSDAQ|12026;196170|알테오젠|KOSDAQ|127078;204270|제이앤티씨|KOSDAQ|12639;211050|인카금융서비스|KOSDAQ|4985;214150|클래시스|KOSDAQ|16667;214370|케어젠|KOSDAQ|15469;214450|파마리서치|KOSDAQ|23896;218410|RFHIC|KOSDAQ|21581;222080|SFA넥셀|KOSDAQ|5779;222800|심텍|KOSDAQ|43562;225570|넥슨게임즈|KOSDAQ|4741;226950|올릭스|KOSDAQ|26148;232140|와이씨|KOSDAQ|13471;236200|슈프리마|KOSDAQ|4854;237690|에스티팜|KOSDAQ|17515;240810|원익IPS|KOSDAQ|37107;241710|코스메카코리아|KOSDAQ|12420;247540|에코프로비엠|KOSDAQ|106869;251970|펌텍코리아|KOSDAQ|9362;252990|샘씨엔에스|KOSDAQ|7930;253450|스튜디오드래곤|KOSDAQ|8506;253590|네오셈|KOSDAQ|5948;257720|실리콘투|KOSDAQ|19443;263750|펄어비스|KOSDAQ|18287;263860|지니언스|KOSDAQ|5892;277810|레인보우로보틱스|KOSDAQ|102237;281740|레이크머티리얼즈|KOSDAQ|9103;290550|디케이티|KOSDAQ|5750;290650|엘앤씨바이오|KOSDAQ|11793;293490|카카오게임즈|KOSDAQ|12051;295310|에이치브이엠|KOSDAQ|9305;298380|에이비엘바이오|KOSDAQ|29449;310210|보로노이|KOSDAQ|38818;319400|현대무벡스|KOSDAQ|20404;319660|피에스케이|KOSDAQ|26620;323280|태성|KOSDAQ|14933;327260|RF머트리얼즈|KOSDAQ|6457;328130|루닛|KOSDAQ|14779;340570|티앤엘|KOSDAQ|5013;347700|스피어|KOSDAQ|13918;347850|디앤디파마텍|KOSDAQ|18242;356680|엑스게이트|KOSDAQ|8477;356860|티엘비|KOSDAQ|10665;357780|솔브레인|KOSDAQ|18629;358570|지아이이노베이션|KOSDAQ|6825;376300|디어유|KOSDAQ|4771;388720|유일로보틱스|KOSDAQ|7280;397030|에이프릴바이오|KOSDAQ|5188;403870|HPSP|KOSDAQ|35471;417200|LS머트리얼즈|KOSDAQ|7516;420770|기가비스|KOSDAQ|11332;425420|티에프이|KOSDAQ|7692;437730|삼현|KOSDAQ|26383;440110|파두|KOSDAQ|16771;445680|큐리옥스바이오시스템즈|KOSDAQ|7406;448900|한국피아이엠|KOSDAQ|5400;456010|아이씨티케이|KOSDAQ|5373;456160|지투지바이오|KOSDAQ|10098;458870|씨어스|KOSDAQ|7764;466100|클로봇|KOSDAQ|7701;468530|프로티나|KOSDAQ|9239;476060|온코닉테라퓨틱스|KOSDAQ|5889;476830|알지노믹스|KOSDAQ|10104;490470|세미파이브|KOSDAQ|6325;491000|리브스메드|KOSDAQ|10480';
var DICT = [];
var DICT_BY_CODE = {};
DICT_RAW.split(';').forEach(function (row) {
  var p = row.split('|');
  if (p.length < 4) return;
  var it = { code: p[0], name: p[1], market: p[2], mc: Number(p[3]) || 0 };
  DICT.push(it); DICT_BY_CODE[it.code] = it;
});
var NAME_OVERRIDE = {};   /* KIS 응답의 종목명 등 런타임 보정 */
function stockName(code, fallback) {
  if (NAME_OVERRIDE[code]) return NAME_OVERRIDE[code];
  if (DICT_BY_CODE[code]) return DICT_BY_CODE[code].name;
  return fallback || ('종목 ' + code);
}
function stockMarket(code) { return DICT_BY_CODE[code] ? DICT_BY_CODE[code].market : 'KOSPI'; }

/* ---------------- 상태 ---------------- */
var STATE = null;
var SET = null;
var SYNC_META = { sha: '', updatedAt: 0, lastSyncAt: 0, lastPushAt: 0 };
var VIEW = {
  screen: 'list', detailCode: null, detailTab: 'orderbook', dailySub: 'daily', tradeSub: 'buy',
  chartRange: '3M', editMode: false, sheet: '', sheetArg: null, listEditId: null, searchQ: '',
  settingsDirty: false, buyDate: '', sellDate: '', detailLinked: '', detailListId: ''
};
var QUOTES = {};
var ORDERBOOKS = {};
var TICKS = {};
var DAILY = {};
var INVESTOR = {};
var CHART = {};
/* 수동 매매 보유·실현손익은 관심목록(listId)별로 완전히 분리한다.
   HOLD.byList[listId] = { byCode, realized, realizedByCode } — 목록 간 같은 종목코드라도 합산하지 않는다.
   HOLD.byCode / realized / realizedByCode 는 현재 화면 문맥(상세를 연 관심목록, 없으면 활성 목록)의 묶음이다. */
var HOLD_EMPTY = { byCode: {}, realized: [], realizedByCode: {} };
var HOLD = { byList: {}, byCode: {}, realized: [], realizedByCode: {}, listId: '' };
var NAME_OVERRIDE_RUNTIME = NAME_OVERRIDE;

function defaultState() {
  var codes = ['035420', '000660', '035720', '377300', '323410', '068270', '068760', '376300', '005930'];
  var items = codes.map(function (c) { return { code: c, name: DICT_BY_CODE[c] ? DICT_BY_CODE[c].name : c }; });
  return {
    schema: 'stock-watch/state', version: 1, app: 'stock-watch', updatedAt: 0,
    activeListId: 'l1', lists: [{ id: 'l1', name: '관심목록1', items: items }],
    trades: [], ui: { sort: 'default', refreshSec: -1, wsV4: true }, seq: 1
  };
}

/* ---------------- 자동매매 연동 목록 (3번=🤖 안전형 보유 · 4번=⚡ 위험형 보유) ----------------
   GitHub 비공개 저장소의 auto-trader/state.json 중 실전 계좌(live.positions.safe / aggressive)를
   읽어 종목·수량·매입단가를 실시간 반영한다. 사용자가 1·2번 목록에서 입력한 trades는 건드리지 않는다.
   live.positions 필드가 아직 없으면(자동매매가 한 번도 실전 잔고를 올리지 않은 상태) 오류 대신 대기 안내를 보여 준다. */
var AUTO = {
  loaded: false, loading: false, error: '', at: 0, sha: '',
  livePos: 'unknown',   /* 'unknown' | 'ready'(live.positions 있음) | 'missing'(아직 없음) */
  byStrategy: { safe: { list: [], byCode: {} }, risk: { list: [], byCode: {} } }
};
function autoLinkEnabled() { return !!syncToken(); }
function linkedListName(strategy) { return strategy === 'safe' ? '🤖 안전형 보유' : '⚡ 위험형 보유'; }
function linkedStrategyLabel(strategy) { return strategy === 'safe' ? '실전 안전형' : '실전 위험형'; }
function makeLinkedList(strategy) {
  return { id: 'auto-' + strategy, name: linkedListName(strategy), items: [], linkedStrategy: strategy };
}
/* 관심목록 순서 정리 — 일반 목록 뒤 3번(인덱스 2)=안전형, 4번(인덱스 3)=위험형 슬롯을 보장한다.
   GitHub 토큰이 있을 때만 연동 목록을 만든다(토큰 없이는 비공개 자동매매 기록을 읽을 수 없음). */
function ensureLinkedLists(lists) {
  var normals = [], safe = null, risk = null;
  (lists || []).forEach(function (l) {
    if (!l) return;
    if (l.linkedStrategy === 'safe') { if (!safe) safe = l; }
    else if (l.linkedStrategy === 'risk') { if (!risk) risk = l; }
    else normals.push(l);
  });
  if (!autoLinkEnabled()) {
    return normals.concat(safe ? [safe] : []).concat(risk ? [risk] : []);
  }
  if (normals.length < 2) {
    /* 3·4번 슬롯이 3번째·4번째가 되도록 앞쪽 일반 목록 2개를 채운다 */
    var padName = '관심목록' + (normals.length + 1);
    normals.push({ id: 'ln' + (normals.length + 1) + '_pad', name: padName, items: [] });
  }
  if (!safe) {
    safe = normals.length > 2 ? normals.splice(2, 1)[0] : makeLinkedList('safe');
    safe.linkedStrategy = 'safe';
    safe.name = linkedListName('safe');
    safe.items = [];
  }
  if (!risk) {
    risk = normals.length > 2 ? normals.splice(2, 1)[0] : makeLinkedList('risk');
    risk.linkedStrategy = 'risk';
    risk.name = linkedListName('risk');
    risk.items = [];
  }
  safe.linkedStrategy = 'safe'; risk.linkedStrategy = 'risk';
  if (!safe.name) safe.name = linkedListName('safe');
  if (!risk.name) risk.name = linkedListName('risk');
  var head = normals.slice(0, 2), tail = normals.slice(2);
  return head.concat([safe, risk], tail);
}
function sanitizeState(s) {
  if (!s || typeof s !== 'object') return null;
  var out = defaultState();
  out.updatedAt = Number(s.updatedAt) || 0;
  out.seq = Number(s.seq) || 1;
  var lists = [];
  if (Array.isArray(s.lists)) {
    s.lists.forEach(function (l, i) {
      if (!l || typeof l !== 'object') return;
      var items = [];
      var seen = {};
      (Array.isArray(l.items) ? l.items : []).forEach(function (it) {
        if (!it || !it.code) return;
        var code = String(it.code);
        if (!/^[0-9A-Za-z]{6}$/.test(code) || seen[code]) return;
        seen[code] = 1;
        items.push({ code: code, name: String(it.name || stockName(code)) });
      });
      var ls = (l.linkedStrategy === 'safe' || l.linkedStrategy === 'risk') ? l.linkedStrategy : '';
      var rec = { id: String(l.id || ('l' + (i + 1))), name: String(l.name || ('관심목록' + (i + 1))).slice(0, 24), items: items };
      if (ls) rec.linkedStrategy = ls;
      lists.push(rec);
    });
  }
  if (!lists.length) { var d = defaultState(); lists = d.lists; }
  lists = ensureLinkedLists(lists);
  out.lists = lists;
  /* 매매기록은 관심목록(listId)에 귀속한다.
     · 이전 버전의 listId 없는 기록은 1번째 수동 관심목록으로 자동 이관한다(두 번째 목록으로 넘어가지 않음).
     · 삭제된 목록이나 자동매매 연동 목록을 가리키는 기록은 어느 목록에도 귀속하지 않는다. */
  var firstManual = '';
  var manualIds = {};
  lists.forEach(function (l) { if (!l.linkedStrategy && !firstManual) firstManual = l.id; if (!l.linkedStrategy) manualIds[l.id] = 1; });
  if (!firstManual) firstManual = lists[0].id;
  var seenTradeIds = {};
  out.trades = Array.isArray(s.trades) ? s.trades.filter(function (t) { return t && t.code && (t.side === 'buy' || t.side === 'sell') && num(t.qty) > 0 && num(t.price) > 0; }).map(function (t) {
    var tid = String(t.id || ('t' + (++out.seq)));
    if (seenTradeIds[tid]) tid = 't' + (++out.seq);
    seenTradeIds[tid] = 1;
    var lid = (t.listId == null) ? '' : String(t.listId).trim();
    if (!lid) lid = firstManual;            /* 구버전 기록 → 1번째 수동 관심목록 */
    else if (!manualIds[lid]) lid = '';      /* 없는 목록·연동 목록 id → 버린다 */
    return {
      id: tid, listId: lid, code: String(t.code), name: String(t.name || stockName(t.code)),
      side: t.side, qty: num(t.qty), price: num(t.price), fee: num(t.fee), tax: num(t.tax),
      date: String(t.date || kstTodayStr()), memo: String(t.memo || ''), at: Number(t.at) || 0
    };
  }).filter(function (t) { return !!t.listId; }) : [];
  out.activeListId = lists.some(function (l) { return l.id === s.activeListId; }) ? s.activeListId : lists[0].id;
  var ui = (s.ui && typeof s.ui === 'object') ? s.ui : {};
  var secRaw = Number(ui.refreshSec);
  var sec = [-1, 5, 10, 30, 0].indexOf(secRaw) >= 0 ? secRaw : -1;
  /* v3: 실시간(WS)이 기본 — 이전 버전의 기본값(5초)은 한 번만 실시간(-1)으로 옮긴다 */
  if (ui.wsV4 !== true && sec === 5) sec = -1;
  out.ui = {
    sort: ['default', 'change', 'profit', 'name'].indexOf(ui.sort) >= 0 ? ui.sort : 'default',
    refreshSec: sec,
    wsV4: true
  };
  return out;
}
function defaultSet() {
  return {
    kis: { mode: 'paper', mkt: 'UN', relay: DEFAULT_RELAY, appKey: '', appSecret: '' },
    sync: { owner: 'sogic8-web', repo: 'pickle-workspace', path: 'stock-watch/state.json', token: '' }
  };
}
function sharedToken() {
  var t = '';
  try { t = localStorage.getItem(LS_SHARED_TOKEN) || ''; } catch (e) { t = ''; }
  if (!t) { var m = readJSON('kisTrader.sync.v1'); if (m && typeof m.token === 'string') t = m.token; }
  return String(t || '').trim();
}
function syncToken() { return String((SET && SET.sync && SET.sync.token) || '').trim() || sharedToken(); }

/* auto-trader(v3)가 이 기기에 저장해 둔 KIS·중계 설정을 그대로 가져올 수 있다 */
function importAutoTraderSettings(silent) {
  var acc = readJSON('kisTrader.v3.account');
  var rl = readJSON('kisTrader.v3.relay');
  if (!acc || typeof acc !== 'object' || !acc.appKey) return false;
  SET.kis.appKey = String(acc.appKey || '');
  SET.kis.appSecret = String(acc.appSecret || '');
  SET.kis.mode = acc.mode === 'live' ? 'live' : 'paper';
  if (rl && rl.url) SET.kis.relay = String(rl.url).trim();
  if (!SET.kis.relay) SET.kis.relay = DEFAULT_RELAY;
  return true;
}
function loadSettings() {
  SET = defaultSet();
  var raw = readJSON(LS_SET);
  if (raw && typeof raw === 'object') {
    var needSave = false;
    if (raw.kis) {
      if (raw.kis.mode === 'live' || raw.kis.mode === 'paper') SET.kis.mode = raw.kis.mode;
      if (typeof raw.kis.relay === 'string' && raw.kis.relay.trim()) SET.kis.relay = raw.kis.relay.trim();
      if (typeof raw.kis.appKey === 'string') SET.kis.appKey = raw.kis.appKey;
      if (typeof raw.kis.appSecret === 'string') SET.kis.appSecret = raw.kis.appSecret;
      if (raw.kis.mkt === 'UN' || raw.kis.mkt === 'J' || raw.kis.mkt === 'NX') SET.kis.mkt = raw.kis.mkt;
      else { SET.kis.mkt = 'UN'; needSave = true; }   /* 기존 저장 상태에도 통합(UN) 기본값을 1회 자동 반영 */
    } else {
      SET.kis.mkt = 'UN'; needSave = true;
    }
    if (raw.sync) {
      if (raw.sync.owner) SET.sync.owner = String(raw.sync.owner);
      if (raw.sync.repo) SET.sync.repo = String(raw.sync.repo);
      if (raw.sync.path) SET.sync.path = String(raw.sync.path);
      if (typeof raw.sync.token === 'string') SET.sync.token = raw.sync.token;
    }
    if (needSave) saveSettings();
  } else {
    /* 첫 실행: auto-trader의 KIS 설정이 있으면 자동으로 이어받는다(이 기기 안에서만) */
    if (importAutoTraderSettings(true)) saveSettings();
  }
  var meta = readJSON(LS_SYNC);
  if (meta && typeof meta === 'object') {
    SYNC_META = {
      sha: String(meta.sha || ''), updatedAt: Number(meta.updatedAt) || 0,
      lastSyncAt: Number(meta.lastSyncAt) || 0, lastPushAt: Number(meta.lastPushAt) || 0
    };
  }
}
function saveSettings() { writeJSON(LS_SET, SET); }
function saveSyncMeta() { writeJSON(LS_SYNC, SYNC_META); }
function loadState() {
  var raw = readJSON(LS_STATE);
  STATE = sanitizeState(raw) || defaultState();
}
function saveState() { writeJSON(LS_STATE, STATE); }

/* ---------------- 보유·실현손익 계산 (가중평균법 · 관심목록별 분리) ---------------- */
function firstManualListId() {
  if (!STATE || !STATE.lists || !STATE.lists.length) return 'l1';
  for (var i = 0; i < STATE.lists.length; i++) {
    if (!STATE.lists[i].linkedStrategy) return STATE.lists[i].id;
  }
  return STATE.lists[0].id;
}
function listById(id) {
  if (!STATE || !STATE.lists || !id) return null;
  for (var i = 0; i < STATE.lists.length; i++) if (STATE.lists[i].id === id) return STATE.lists[i];
  return null;
}
function listNameById(id) { var l = listById(id); return l ? l.name : ''; }
function holdContextListId() {
  if (VIEW && VIEW.screen === 'detail' && !VIEW.detailLinked && VIEW.detailListId) {
    var dl = listById(VIEW.detailListId);
    if (dl && !dl.linkedStrategy) return dl.id;
  }
  var al = (typeof activeList === 'function') ? activeList() : null;
  if (al && !al.linkedStrategy) return al.id;
  return firstManualListId();
}
function computeListHoldings(trades) {
  var map = {}, realized = [], rc = {};
  var list = trades.map(function (t, i) { return { t: t, i: i }; });
  list.sort(function (a, b) {
    var da = a.t.date || '', db = b.t.date || '';
    if (da !== db) return da < db ? -1 : 1;
    var aa = Number(a.t.at) || 0, ab = Number(b.t.at) || 0;
    if (aa !== ab) return aa - ab;
    return a.i - b.i;
  });
  list.forEach(function (x) {
    var t = x.t;
    var h = map[t.code];
    if (!h) h = map[t.code] = { code: t.code, listId: t.listId || '', name: t.name || stockName(t.code), qty: 0, avg: 0 };
    if (t.name) h.name = t.name;
    if (t.side === 'buy') {
      var nq = h.qty + t.qty;
      h.avg = nq > 0 ? (h.qty * h.avg + t.qty * t.price) / nq : 0;
      h.qty = nq;
    } else if (t.side === 'sell') {
      var fee = num(t.fee), tax = num(t.tax);
      var cost = h.avg * t.qty;
      var proceeds = t.price * t.qty - fee - tax;
      var pnl = proceeds - cost;
      var rec = {
        id: t.id, listId: t.listId || '', code: t.code, name: h.name, date: t.date || '', qty: t.qty, price: t.price, avg: h.avg,
        fee: fee, tax: tax, amount: Math.round(proceeds), cost: Math.round(cost),
        pnl: Math.round(pnl), pct: cost > 0 ? pnl / cost * 100 : 0, memo: t.memo || '', at: Number(t.at) || 0
      };
      realized.push(rec);
      var r = rc[t.code] || (rc[t.code] = { total: 0, count: 0 });
      r.total += rec.pnl; r.count++;
      h.qty = Math.max(0, h.qty - t.qty);
      if (h.qty <= 0) { h.qty = 0; h.avg = 0; }
    }
  });
  return { byCode: map, realized: realized, realizedByCode: rc };
}
function recomputeHoldings() {
  var groups = {};
  (STATE.trades || []).forEach(function (t) {
    var lid = t.listId || firstManualListId();
    (groups[lid] || (groups[lid] = [])).push(t);
  });
  var byList = {};
  Object.keys(groups).forEach(function (lid) { byList[lid] = computeListHoldings(groups[lid]); });
  HOLD.byList = byList;
  var ctx = holdContextListId();
  var cur = byList[ctx] || HOLD_EMPTY;
  HOLD.listId = ctx;
  HOLD.byCode = cur.byCode; HOLD.realized = cur.realized; HOLD.realizedByCode = cur.realizedByCode;
}
function getListHold(listId) { return HOLD.byList[listId] || HOLD_EMPTY; }
function getHold(code, listId) {
  var lid = listId || holdContextListId();
  var view = HOLD.byList[lid];
  return (view && view.byCode[code]) || null;
}
function getHoldSafe(code, listId) { return getHold(code, listId) || { code: code, listId: listId || '', qty: 0, avg: 0 }; }
function getListRealized(listId, code) {
  var arr = getListHold(listId).realized || [];
  if (!code) return arr.slice();
  return arr.filter(function (r) { return r.code === code; });
}
function getListSummary(listId) {
  var lid = listId || holdContextListId();
  var l = listById(lid), buy = 0, ev = 0, held = 0, seen = {};
  ((l && l.items) || []).forEach(function (it) {
    if (seen[it.code]) return;
    seen[it.code] = 1;
    var h = holdingView(it.code, lid);
    if (h) { buy += h.buyAmt; ev += h.evalAmt; held++; }
  });
  return { buy: buy, eval: ev, pnl: ev - buy, pct: buy > 0 ? (ev - buy) / buy * 100 : 0, held: held };
}
/* 지금 화면 문맥의 보유 출처 — 자동매매 연동 목록(3·4번)이나 거기서 연 상세면 'safe'/'risk', 아니면 ''(수동 trades) */
function activeLinkedStrategy() {
  if (!STATE) return '';
  if (VIEW.screen === 'detail' && VIEW.detailLinked) return VIEW.detailLinked;
  if (VIEW.screen === 'list') { var l = activeList(); return (l && l.linkedStrategy) || ''; }
  return '';
}
function linkedPosition(strategy, code) {
  var s = AUTO.byStrategy[strategy];
  return (s && s.byCode && s.byCode[code]) ? s.byCode[code] : null;
}
function holdingFromPos(p, code) {
  var q = QUOTES[code];
  var price = (q && q.price) ? q.price : (p.avg || 0);
  var buyAmt = p.qty * p.avg;
  var evalAmt = p.qty * price;
  var pnl = evalAmt - buyAmt;
  return { code: code, name: p.name, qty: p.qty, avg: p.avg, price: price, buyAmt: buyAmt, evalAmt: evalAmt, pnl: pnl, pct: buyAmt > 0 ? pnl / buyAmt * 100 : 0, auto: p.from || 'auto-trader' };
}
function holdingView(code, listId) {
  var ls = '', lid = listId || '';
  if (!lid) {
    ls = activeLinkedStrategy();
    if (!ls) lid = holdContextListId();
  } else {
    var ll = listById(lid);
    if (ll && ll.linkedStrategy) ls = ll.linkedStrategy;
  }
  if (ls) {
    var p = linkedPosition(ls, code);
    if (!p || !(p.qty > 0)) return null;
    return holdingFromPos(p, code);
  }
  var view = HOLD.byList[lid];
  var h = view && view.byCode[code];
  if (!h || h.qty <= 0) return null;
  var q = QUOTES[code];
  var price = (q && q.price) ? q.price : h.avg;
  var buyAmt = h.qty * h.avg;
  var evalAmt = h.qty * price;
  var pnl = evalAmt - buyAmt;
  return { code: code, name: h.name, qty: h.qty, avg: h.avg, price: price, buyAmt: buyAmt, evalAmt: evalAmt, pnl: pnl, pct: buyAmt > 0 ? pnl / buyAmt * 100 : 0 };
}
function activeList() {
  if (!STATE) return null;
  for (var i = 0; i < STATE.lists.length; i++) if (STATE.lists[i].id === STATE.activeListId) return STATE.lists[i];
  return STATE.lists[0];
}
function activeManualListId() {
  var al = activeList();
  return (al && !al.linkedStrategy) ? al.id : firstManualListId();
}
function findListByCode(code) {
  for (var i = 0; i < STATE.lists.length; i++) {
    if (STATE.lists[i].items.some(function (it) { return it.code === code; })) return STATE.lists[i];
  }
  return null;
}
function newId(prefix) { STATE.seq = (Number(STATE.seq) || 1) + 1; return prefix + STATE.seq + '_' + Math.floor(Date.now() % 100000); }

/* =========================================================================
   샘플 시세 엔진 — KIS 키가 없어도 모든 기능(목록·호가·일별·차트·체결) 체험
   첨부한 증권통 캡처의 8종목 현재가는 그 값 그대로 시작한다(5초마다 ±호가틱 변동)
   ========================================================================= */
var SAMPLE_BASE = {
  '035420': { prev: 150900, pct: 4.31, open: 151500, high: 158800, low: 151500, vol: 1301353, str: 131.43, tr: 203097000000 },
  '000660': { prev: 1225000, pct: 1.80, open: 1226000, high: 1252000, low: 1219000, vol: 3997137, str: 118.6 },
  '035720': { prev: 29250, pct: 4.27, open: 29700, high: 30750, low: 29500, vol: 1683807, str: 121.8 },
  '377300': { prev: 33450, pct: 1.05, open: 33500, high: 34150, low: 33200, vol: 1028812, str: 104.2 },
  '323410': { prev: 21400, pct: 0.47, open: 21450, high: 21800, low: 21250, vol: 465298, str: 102.7 },
  '068270': { prev: 211500, pct: -1.89, open: 210500, high: 212000, low: 205500, vol: 657624, str: 86.4 },
  '068760': { prev: 40900, pct: -0.49, open: 40950, high: 41200, low: 40300, vol: 89727, str: 94.1 },
  '376300': { prev: 20100, pct: 2.24, open: 20200, high: 20850, low: 19950, vol: 70697, str: 112.9 },
  '005930': { prev: 176500, pct: 0.91, open: 176800, high: 179200, low: 175800, vol: 11245320, str: 108.2 },
  '128940': { prev: 358000, pct: 1.12, open: 358500, high: 365500, low: 355000, vol: 184320, str: 109.5 },
  '005380': { prev: 262000, pct: 0.38, open: 262500, high: 265000, low: 260500, vol: 512400, str: 101.4 },
  '373220': { prev: 418000, pct: -0.48, open: 417000, high: 421000, low: 412500, vol: 213600, str: 91.2 },
  '207940': { prev: 1048000, pct: 0.67, open: 1049000, high: 1058000, low: 1042000, vol: 86420, str: 103.5 },
  '000270': { prev: 124500, pct: 0.80, open: 124700, high: 126200, low: 124100, vol: 1318200, str: 105.8 },
  '012330': { prev: 268000, pct: -0.19, open: 268500, high: 270000, low: 266500, vol: 137200, str: 96.7 },
  '006400': { prev: 342000, pct: 1.32, open: 342500, high: 349000, low: 340500, vol: 486300, str: 111.9 },
  '051910': { prev: 388000, pct: -0.64, open: 389000, high: 391500, low: 384500, vol: 395100, str: 94.3 },
  '005490': { prev: 355000, pct: 0.28, open: 355500, high: 359000, low: 353000, vol: 322800, str: 100.8 },
  '105560': { prev: 118000, pct: 0.51, open: 118100, high: 119300, low: 117400, vol: 1124500, str: 103.6 },
  '012450': { prev: 885000, pct: 2.15, open: 888000, high: 912000, low: 884000, vol: 304500, str: 124.7 },
  '042660': { prev: 72000, pct: 1.85, open: 72300, high: 73600, low: 71900, vol: 2436500, str: 116.2 },
  '034020': { prev: 58500, pct: 1.42, open: 58600, high: 59800, low: 58400, vol: 5481200, str: 113.4 },
  '011200': { prev: 21800, pct: 0.92, open: 21850, high: 22150, low: 21700, vol: 3124500, str: 107.1 }
};
var SAMPLE_CACHE = {};
var BARS_CACHE = {};

function sampleBase(code) {
  if (SAMPLE_CACHE[code]) return SAMPLE_CACHE[code];
  var b;
  if (SAMPLE_BASE[code]) {
    var x = SAMPLE_BASE[code];
    var price = roundTick(x.prev * (1 + x.pct / 100));
    b = {
      prev: x.prev, price: price, open: x.open, high: Math.max(x.high, price), low: Math.min(x.low, price),
      vol: x.vol, str: x.str, tr: x.tr || Math.round(price * x.vol * 0.93)
    };
  } else {
    var rnd = mulberry32(hashStr('base:' + code));
    var exp = 3.65 + rnd() * 1.65;
    var prev = Math.max(500, roundTick(Math.pow(10, exp)));
    var pct = (rnd() - 0.42) * 6.4;
    var price2 = Math.max(tickSize(prev), roundTick(prev * (1 + pct / 100)));
    var open = roundTick(prev * (1 + (rnd() - 0.5) * 0.02));
    var high = roundTick(Math.max(open, price2) * (1 + rnd() * 0.012));
    var low = roundTick(Math.min(open, price2) * (1 - rnd() * 0.014));
    var vol = Math.round(30000 + rnd() * rnd() * 5000000);
    b = {
      prev: prev, price: price2, open: open, high: Math.max(high, price2), low: Math.min(low, price2),
      vol: vol, str: 72 + rnd() * 70, tr: Math.round(price2 * vol * 0.93)
    };
  }
  var r2 = mulberry32(hashStr('w52:' + code));
  b.w52h = roundTick(Math.max(b.high, b.prev) * (1.12 + r2() * 0.35));
  b.w52l = roundTick(Math.min(b.low, b.prev) * (0.62 + r2() * 0.2));
  SAMPLE_CACHE[code] = b;
  return b;
}
function sampleMarketCap(code, price) {
  var d = DICT_BY_CODE[code];
  var b = sampleBase(code);
  if (d && d.mc) return Math.round(d.mc * price / b.prev);
  var r = mulberry32(hashStr('sh:' + code));
  var shares = Math.round(1e7 + r() * 5e8);
  return Math.round(price * shares / 1e8);
}
function sampleQuote(code) {
  var b = sampleBase(code);
  var step = Math.floor(Date.now() / 5000);
  var ts = tickSize(b.price);
  var j = (hashStr(code + ':' + step) % 5) - 2;
  var price = Math.max(ts, b.price + j * ts);
  var change = price - b.prev;
  var pct = b.prev ? change / b.prev * 100 : 0;
  var high = Math.max(b.high, price), low = Math.min(b.low, price);
  var vol = b.vol + Math.floor(hashStr(code + 'v:' + step) % Math.max(100, Math.round(b.vol * 0.002)));
  var d = DICT_BY_CODE[code] || {};
  return {
    code: code, name: stockName(code), market: d.market || 'KOSPI',
    price: price, prevClose: b.prev, change: change, changePct: pct, open: b.open, high: high, low: low,
    vol: vol, trValue: Math.round(b.tr * (1 + (vol - b.vol) / Math.max(1, b.vol))),
    marketCapEok: sampleMarketCap(code, price), w52High: b.w52h, w52Low: b.w52l,
    strength: b.str, per: null, pbr: null, src: 'sample', at: Date.now()
  };
}
function sampleOrderbook(code) {
  var q = sampleQuote(code);
  var ts = tickSize(q.price);
  var step = Math.floor(Date.now() / 5000);
  var rnd = mulberry32(hashStr('ob:' + code + ':' + step));
  var asks = [], bids = [], ta = 0, tb = 0;
  for (var i = 1; i <= 10; i++) {
    var aq = Math.round(30 + rnd() * rnd() * 1500 + (11 - i) * 25);
    var bq = Math.round(30 + rnd() * rnd() * 1500 + (11 - i) * 25);
    asks.push({ p: q.price + i * ts, q: aq });
    bids.push({ p: Math.max(ts, q.price - i * ts), q: bq });
    ta += aq; tb += bq;
  }
  return { asks: asks, bids: bids, totalAsk: ta, totalBid: tb, hour: nowHM().replace(/:/g, ''), src: 'sample', at: Date.now() };
}
function sampleBars(code) {
  var today = ymdUTC(kstNow());
  var key = code + '|' + today;
  if (BARS_CACHE[key]) return BARS_CACHE[key];
  var q = sampleQuote(code);
  var n = 220;
  var rnd = mulberry32(hashStr('bars:' + code));
  var k = kstNow();
  var cur = new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate()));
  var dates = [];
  while (dates.length < n) {
    var dow = cur.getUTCDay();
    if (dow !== 0 && dow !== 6) dates.unshift(ymdUTC(cur));
    cur.setUTCDate(cur.getUTCDate() - 1);
  }
  var closes = new Array(n);
  closes[n - 1] = q.price;
  closes[n - 2] = q.prevClose;
  for (var i = n - 3; i >= 0; i--) {
    var chg = (rnd() - 0.5) * 0.045;
    var t = tickSize(closes[i + 1]);
    closes[i] = Math.max(t, roundTick(closes[i + 1] / (1 + chg)));
  }
  var bars = [], baseVol = Math.max(20000, q.vol);
  for (var j = 0; j < n; j++) {
    var c = closes[j];
    var prevC = j > 0 ? closes[j - 1] : c;
    var o, h, l, v;
    if (j === n - 1) {
      o = q.open; h = q.high; l = q.low; v = q.vol;
      prevC = q.prevClose;
    } else {
      o = roundTick(prevC * (1 + (rnd() - 0.5) * 0.03));
      h = roundTick(Math.max(o, c) * (1 + rnd() * 0.018));
      l = roundTick(Math.min(o, c) * (1 - rnd() * 0.018));
      if (l > Math.min(o, c)) l = Math.min(o, c);
      if (h < Math.max(o, c)) h = Math.max(o, c);
      v = Math.round(baseVol * (0.35 + rnd() * rnd() * 2.1));
    }
    var diff = c - prevC;
    bars.push({ d: dates[j], o: o, h: h, l: l, c: c, v: v, diff: diff, pct: prevC ? diff / prevC * 100 : 0 });
  }
  BARS_CACHE[key] = bars;
  return bars;
}
function sampleTicks(code) {
  var q = sampleQuote(code);
  var step = Math.floor(Date.now() / 5000);
  var rnd = mulberry32(hashStr('tk:' + code + ':' + step));
  var k = kstNow();
  var hm = k.getUTCHours() * 60 + k.getUTCMinutes();
  var endSec = ((hm >= 9 * 60 && hm <= 15 * 60 + 30) ? hm : 15 * 60 + 30) * 60 + (hm >= 9 * 60 && hm <= 15 * 60 + 30 ? k.getUTCSeconds() : 0);
  if (endSec < 9 * 3600 + 1800) endSec = 9 * 3600 + 1800;
  var rows = [];
  var sec = endSec;
  for (var i = 0; i < 30; i++) {
    var hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
    var price = i === 0 ? q.price : roundTick(q.price * (1 + (rnd() - 0.5) * 0.006));
    price = clamp(price, q.low, q.high);
    rows.push({
      t: pad2(hh) + pad2(mm) + pad2(ss), price: price, diff: price - q.prevClose,
      pct: q.prevClose ? (price - q.prevClose) / q.prevClose * 100 : 0,
      vol: Math.round(1 + rnd() * rnd() * 320), strength: q.strength * (0.94 + rnd() * 0.12)
    });
    sec -= 10 + Math.floor(rnd() * 90);
  }
  return { rows: rows, at: Date.now(), src: 'sample' };
}
function sampleInvestor(code) {
  var bars = sampleBars(code);
  var rows = [];
  for (var i = bars.length - 1; i >= Math.max(0, bars.length - 30); i--) {
    var b = bars[i];
    var r = mulberry32(hashStr('iv:' + code + b.d));
    var frgn = Math.round((r() - 0.42) * Math.max(20000, b.v * 0.25));
    var orgn = Math.round((r() - 0.5) * Math.max(10000, b.v * 0.12));
    var prsn = -(frgn + orgn) + Math.round((r() - 0.5) * Math.max(5000, b.v * 0.08));
    rows.push({ d: b.d, c: b.c, prsn: prsn, frgn: frgn, orgn: orgn });
  }
  return { rows: rows, at: Date.now(), src: 'sample' };
}

/* =========================================================================
   KIS Open API — Cloudflare Worker 중계기 경유
   · 중계기 주소: https://kis-relay.sogic8.workers.dev  (/live 또는 /paper)
   · App Key·Secret·접근토큰은 이 기기 localStorage에만 둔다
   · 견적 조회(현재가·호가·일별·체결·투자자)만 사용한다 — 주문 기능 없음
   ========================================================================= */
var KIS = { token: '', tokenExp: 0, tokenKey: '', chain: Promise.resolve(), last: 0, gapMs: 150, cooldown: 0 };

function kisConfigured() { return !!(SET && SET.kis && SET.kis.appKey && SET.kis.appSecret && SET.kis.relay); }
function kisBase() { return String(SET.kis.relay || '').trim().replace(/\/+$/, '') + '/' + (SET.kis.mode === 'live' ? 'live' : 'paper'); }
function kisQs(q) {
  var parts = [];
  Object.keys(q || {}).forEach(function (k) { parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(q[k] == null ? '' : q[k]))); });
  return parts.length ? ('?' + parts.join('&')) : '';
}
function kisQueue(fn) {
  var p = KIS.chain.then(function () {
    var now = Date.now();
    var wait = Math.max(KIS.last + KIS.gapMs - now, (KIS.cooldown || 0) - now, 0);
    return new Promise(function (res) { setTimeout(res, wait); }).then(function () {
      KIS.last = Date.now();
      return fn();
    });
  });
  KIS.chain = p.then(function () { }, function () { });
  return p;
}
function kisRaw(path, opts) {
  opts = opts || {};
  var url = kisBase() + path + (opts.query ? kisQs(opts.query) : '');
  var headers = {
    'content-type': 'application/json; charset=utf-8',
    appkey: SET.kis.appKey || '', appsecret: SET.kis.appSecret || '', custtype: 'P'
  };
  if (opts.tr_id) headers.tr_id = opts.tr_id;
  if (opts.token) headers.authorization = 'Bearer ' + opts.token;
  var init = { method: opts.method || 'GET', headers: headers, cache: 'no-store' };
  if (opts.body) init.body = JSON.stringify(opts.body);
  return fetch(url, init).then(function (r) {
    return r.text().then(function (txt) {
      var j = null;
      try { j = JSON.parse(txt); } catch (e) { j = null; }
      if (!j) {
        var e1 = new Error('중계기 응답을 해석할 수 없습니다 (HTTP ' + r.status + ')');
        e1.code = 'relay-parse'; e1.status = r.status; throw e1;
      }
      if (!r.ok) {
        var e2 = new Error(j.error_description || j.error || j.msg1 || ('중계기 오류 HTTP ' + r.status));
        e2.code = j.msg_cd || j.error_code || j.error || 'http'; e2.status = r.status; throw e2;
      }
      if (j.error_code && String(j.error_code).indexOf('EGW') === 0) {
        var eK = new Error(j.error_description || j.error_code); eK.code = j.error_code; throw eK;
      }
      return j;
    });
  }, function () {
    var e3 = new Error('중계기에 연결하지 못했습니다 — 주소와 인터넷 연결을 확인하세요');
    e3.code = 'relay-offline'; throw e3;
  });
}
function kisToken(force) {
  var key = String(SET.kis.appKey || '').slice(0, 12) + '|' + SET.kis.mode + '|' + String(SET.kis.relay || '');
  if (!force) {
    if (KIS.token && KIS.tokenKey === key && KIS.tokenExp - 600000 > Date.now()) return Promise.resolve(KIS.token);
    var c = readJSON(LS_TOK);
    if (c && c.key === key && c.token && Number(c.exp) - 600000 > Date.now()) {
      KIS.token = c.token; KIS.tokenExp = Number(c.exp); KIS.tokenKey = key;
      return Promise.resolve(c.token);
    }
  }
  return kisQueue(function () {
    return kisRaw('/oauth2/tokenP', { method: 'POST', body: { grant_type: 'client_credentials', appkey: SET.kis.appKey, appsecret: SET.kis.appSecret } });
  }).catch(function (err) {
    var msg = String((err && err.message) || '');
    if (/EGW00133|잔여|한도|1분/i.test(msg)) {
      var e1 = new Error('접근토큰 발급 한도에 걸렸습니다 — 1분 뒤에 다시 시도하세요'); e1.code = 'token-limit'; throw e1;
    }
    if (/invalid|일치|확인|유효하지|않은\s*AppKey|appkey|appsecret/i.test(msg) && /appkey|appsecret|key|secret|인증|유효/i.test(msg)) {
      var e2 = new Error('App Key 또는 App Secret이 올바르지 않습니다 — 모의·실전 앱키가 섞이지 않았는지 확인하세요'); e2.code = 'token-auth'; throw e2;
    }
    throw err;
  }).then(function (j) {
    if (!j || !j.access_token) throw new Error((j && (j.error_description || j.msg1)) || '접근토큰을 받지 못했습니다');
    KIS.token = j.access_token;
    KIS.tokenExp = Date.now() + (Number(j.expires_in) || 86400) * 1000;
    KIS.tokenKey = key;
    writeJSON(LS_TOK, { key: key, token: KIS.token, exp: KIS.tokenExp });
    return KIS.token;
  });
}
function kisApi(path, opts) {
  opts = opts || {};
  return kisToken(false).then(function (tok) {
    return kisQueue(function () { return kisRaw(path, Object.assign({}, opts, { token: tok })); });
  }).catch(function (err) {
    if (err && (err.status === 401 || err.code === 'EGW00123')) {
      return kisToken(true).then(function (tok) {
        return kisQueue(function () { return kisRaw(path, Object.assign({}, opts, { token: tok })); });
      });
    }
    throw err;
  }).then(function (j) {
    if (j && j.rt_cd && String(j.rt_cd) !== '0') {
      var e = new Error(j.msg1 || ('KIS 오류 ' + (j.msg_cd || '')));
      e.code = j.msg_cd || 'kis';
      if (j.msg_cd === 'EGW00201') KIS.cooldown = Date.now() + 1500;
      throw e;
    }
    return j;
  });
}
function fetchRelayHealth(relay) {
  var base = String(relay || '').trim().replace(/\/+$/, '');
  if (!base) return Promise.resolve({ ok: false, error: '중계기 주소를 먼저 입력하세요' });
  return fetch(base + '/health', { cache: 'no-store' }).then(function (r) {
    return r.json().catch(function () { return null; }).then(function (j) {
      if (r.ok && j && j.ok) return { ok: true, service: j.service || 'kis-relay', hosts: j.hosts || [], version: String(j.version || ''), ws: !!j.ws };
      return { ok: false, error: '중계기 응답이 올바르지 않습니다 (HTTP ' + r.status + ')' };
    });
  }, function () {
    return { ok: false, error: '중계기에 연결하지 못했습니다 — 주소와 인터넷 연결을 확인하세요' };
  });
}

/* =========================================================================
   KIS WebSocket 실시간 체결·호가 (Cloudflare Worker v4 /ws 경유)
   · POST /oauth2/Approval → approval_key → wss://<중계기>/ws[?env=mock] → KIS ops.koreainvestment.com:21000/31000
   · 실전 통합(UN): H0UNCNT0 실시간 체결(46필드) · H0UNASP0 실시간 호가(65필드, KRX 59 + 중간가 6) — 기본값
   · KRX 전용: H0STCNT0 체결(46) · H0STASP0 호가(59) / NXT 전용: H0NXCNT0 · H0NXASP0
   · 모의(mock/paper)는 KRX( H0STCNT0 · H0STASP0 )로 고정
   · 현재 관심목록(최대 35종목)을 체결 구독, 종목 상세를 열면 해당 종목 호가를 추가 구독
   · PINGPONG JSON은 받은 원문을 그대로 되돌려 보낸다(세션 유지)
   · 연결 실패·끊김·무데이터(장 마감 등) 시 기존 REST 폴링으로 자동 폴백
   ========================================================================= */
var LS_APPR = 'stockWatch.approval.v1';
var WS_TRADE_LIMIT = 35;
var WS_STALE_CLOSED_MS = 10000;
var WS_STALE_OPEN_MS = 45000;
var WS = {
  sock: null, state: 'off', approval: '', approvalExp: 0, approvalKey: '',
  subTrade: {}, subAsk: {}, openedAt: 0, lastDataAt: 0, lastMsgAt: 0,
  stale: false, retry: 0, retryTimer: null, watchTimer: null, connecting: false,
  lastError: '', pongs: 0, ticks: 0, asks: 0, closedByUs: false, limitNoted: false
};
function wsSupported() { return typeof WebSocket !== 'undefined'; }
function wsModeSelected() { return !!(STATE && STATE.ui && Number(STATE.ui.refreshSec) === -1); }
function wsEndpoint() {
  var base = String((SET && SET.kis && SET.kis.relay) || '').trim().replace(/\/+$/, '');
  if (!base) return '';
  var u = base.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:') + '/ws';
  if (SET.kis.mode !== 'live') u += '?env=mock';
  return u;
}
function wsSubCount() { return Object.keys(WS.subTrade).length + Object.keys(WS.subAsk).length; }
function wsIsLive() { return WS.state === 'on' && !WS.stale && wsSubCount() > 0; }
function wsMarketClosed() { return marketState().code === 'closed'; }

function kisApproval(force) {
  var key = String(SET.kis.appKey || '').slice(0, 12) + '|' + SET.kis.mode + '|' + String(SET.kis.relay || '');
  if (!force) {
    if (WS.approval && WS.approvalKey === key && WS.approvalExp - 600000 > Date.now()) return Promise.resolve(WS.approval);
    var c = readJSON(LS_APPR);
    if (c && c.key === key && c.approval && Number(c.exp) - 600000 > Date.now()) {
      WS.approval = c.approval; WS.approvalExp = Number(c.exp); WS.approvalKey = key;
      return Promise.resolve(c.approval);
    }
  }
  var url = kisBase() + '/oauth2/Approval';
  var headers = { 'content-type': 'application/json; charset=utf-8', appkey: SET.kis.appKey || '' };
  var body = { grant_type: 'client_credentials', appkey: SET.kis.appKey || '', secretkey: SET.kis.appSecret || '' };
  return fetch(url, { method: 'POST', headers: headers, cache: 'no-store', body: JSON.stringify(body) }).then(function (r) {
    return r.text().then(function (txt) {
      var j = null;
      try { j = JSON.parse(txt); } catch (e) { j = null; }
      if (!j) { var e1 = new Error('중계기 응답을 해석할 수 없습니다 (HTTP ' + r.status + ')'); e1.code = 'relay-parse'; throw e1; }
      if (!r.ok || !j.approval_key) {
        var msg = j.error_description || j.error || j.msg1 || ('접속키 발급 실패 (HTTP ' + r.status + ')');
        var e2 = new Error(msg); e2.code = j.error_code || j.msg_cd || 'approval'; throw e2;
      }
      WS.approval = String(j.approval_key);
      WS.approvalExp = Date.now() + 23 * 3600 * 1000;
      WS.approvalKey = key;
      writeJSON(LS_APPR, { key: key, approval: WS.approval, exp: WS.approvalExp });
      return WS.approval;
    });
  }, function () {
    var e3 = new Error('중계기에 연결하지 못했습니다'); e3.code = 'relay-offline'; throw e3;
  });
}

function wsDesired() {
  var trade = [], ask = [], seen = {};
  var list = activeList();
  var items = (list && list.items) ? list.items : [];
  for (var i = 0; i < items.length && trade.length < WS_TRADE_LIMIT; i++) {
    var c = items[i] && items[i].code;
    if (!c || seen[c]) continue;
    seen[c] = 1; trade.push(c);
  }
  if (VIEW.screen === 'detail' && VIEW.detailCode) {
    if (seen[VIEW.detailCode] || trade.length < WS_TRADE_LIMIT) {
      /* 상세 종목은 호가(H0STASP0)로 구독하고, 체결 구독에도 포함(최대 35종목) */
      if (!seen[VIEW.detailCode]) { seen[VIEW.detailCode] = 1; trade.push(VIEW.detailCode); }
    }
    ask.push(VIEW.detailCode);
  }
  return { trade: trade, ask: ask };
}
function wsSubMessage(trId, trKey, trType) {
  return JSON.stringify({
    header: { approval_key: WS.approval, custtype: 'P', tr_type: String(trType), 'content-type': 'utf-8' },
    body: { input: { tr_id: trId, tr_key: trKey } }
  });
}
function wsSendSub(trId, trKey, trType) {
  if (!WS.sock || WS.sock.readyState !== 1) return false;
  try { WS.sock.send(wsSubMessage(trId, trKey, trType)); WS.lastMsgAt = Date.now(); return true; } catch (e) { return false; }
}
function wsSyncSubscriptions() {
  if (WS.state !== 'on' || !WS.sock || WS.sock.readyState !== 1) return;
  var want = wsDesired();
  var wt = {}, wa = {};
  var trTrade = wsTradeTrId(), trAsk = wsAskTrId();   /* 실전 통합(UN)=H0UNCNT0/H0UNASP0 · 모의=H0STCNT0/H0STASP0 */
  want.trade.forEach(function (c) { wt[c] = 1; });
  want.ask.forEach(function (c) { wa[c] = 1; });
  Object.keys(WS.subTrade).forEach(function (c) {
    if (!wt[c]) { wsSendSub(trTrade, c, '2'); delete WS.subTrade[c]; }
  });
  Object.keys(WS.subAsk).forEach(function (c) {
    if (!wa[c]) { wsSendSub(trAsk, c, '2'); delete WS.subAsk[c]; }
  });
  want.trade.forEach(function (c) {
    if (!WS.subTrade[c]) { if (wsSendSub(trTrade, c, '1')) WS.subTrade[c] = 1; }
  });
  want.ask.forEach(function (c) {
    if (!WS.subAsk[c]) { if (wsSendSub(trAsk, c, '1')) WS.subAsk[c] = 1; }
  });
  WS.limitNoted = want.trade.length >= WS_TRADE_LIMIT && itemsCountActive() > WS_TRADE_LIMIT;
  if (typeof updateWsUI === 'function') updateWsUI();
}
function itemsCountActive() {
  var l = activeList(); return l && l.items ? l.items.length : 0;
}
function wsEnsureWatch() {
  if (WS.watchTimer) return;
  WS.watchTimer = setInterval(wsTickWatch, 1500);
}
function wsStopWatch() {
  if (WS.watchTimer) { clearInterval(WS.watchTimer); WS.watchTimer = null; }
}
function wsTickWatch() {
  if (!wsModeSelected() || !kisConfigured()) return;
  if (WS.state !== 'on') return;
  var idle = Date.now() - Math.max(WS.openedAt || 0, WS.lastDataAt || 0);
  var limit = wsMarketClosed() ? WS_STALE_CLOSED_MS : WS_STALE_OPEN_MS;
  var stale = idle > limit || wsSubCount() === 0;
  if (stale !== WS.stale) {
    WS.stale = stale;
    if (typeof updateWsUI === 'function') updateWsUI();
    if (typeof schedulePoll === 'function') schedulePoll();
  }
}
function wsScheduleRetry() {
  if (WS.retryTimer) clearTimeout(WS.retryTimer);
  var delay = Math.min(30000, 2000 * Math.pow(2, Math.min(4, WS.retry)));
  WS.retry++;
  WS.retryTimer = setTimeout(function () { WS.retryTimer = null; wsStart(false); }, delay);
}
function wsOnFailure(msg) {
  WS.state = 'fallback';
  WS.lastError = String(msg || 'WS 연결 실패');
  wsScheduleRetry();
  if (typeof updateWsUI === 'function') updateWsUI();
  if (typeof schedulePoll === 'function') schedulePoll();
}
function wsStart(force) {
  if (!wsModeSelected() || !kisConfigured() || !wsSupported()) { if (typeof schedulePoll === 'function') schedulePoll(); return; }
  if (force) wsStop(true);
  if (WS.state === 'on' || WS.connecting) return;
  if (WS.retryTimer) { clearTimeout(WS.retryTimer); WS.retryTimer = null; }
  WS.connecting = true; WS.closedByUs = false; WS.state = 'connecting'; WS.lastError = '';
  wsEnsureWatch();
  kisApproval(false).then(function (appr) {
    if (!wsModeSelected() || !kisConfigured() || WS.closedByUs) { WS.connecting = false; wsStopWatch(); return; }
    var url = wsEndpoint();
    var sock;
    try { sock = new WebSocket(url); } catch (e) { WS.connecting = false; wsOnFailure('웹소켓 주소 오류: ' + ((e && e.message) || e)); return; }
    WS.sock = sock;
    sock.onopen = function () {
      if (WS.sock !== sock) return;
      WS.connecting = false; WS.state = 'on'; WS.retry = 0; WS.openedAt = Date.now();
      WS.lastMsgAt = Date.now(); WS.lastDataAt = Date.now(); WS.stale = false;
      WS.subTrade = {}; WS.subAsk = {};
      wsSyncSubscriptions();
      if (typeof schedulePoll === 'function') schedulePoll();
      if (typeof updateWsUI === 'function') updateWsUI();
    };
    sock.onmessage = function (ev) { if (WS.sock === sock) wsHandleMessage(ev.data); };
    sock.onerror = function () { /* onclose가 뒤따라 실패를 처리한다 */ };
    sock.onclose = function () {
      if (WS.sock !== sock) return;
      WS.sock = null; WS.connecting = false;
      var wasOn = WS.state === 'on';
      if (WS.closedByUs || !wsModeSelected() || !kisConfigured()) {
        WS.state = 'off';
        if (typeof schedulePoll === 'function') schedulePoll();
        if (typeof updateWsUI === 'function') updateWsUI();
        return;
      }
      WS.state = 'fallback';
      WS.stale = false;
      WS.lastError = wasOn ? 'WS 연결이 끊겼습니다' : (WS.lastError || 'WS 연결 실패');
      wsScheduleRetry();
      if (typeof schedulePoll === 'function') schedulePoll();
      if (typeof updateWsUI === 'function') updateWsUI();
    };
  }, function (err) {
    WS.connecting = false;
    wsOnFailure((err && err.message) || '접속키 발급 실패');
  });
}
function wsStop(silent) {
  WS.closedByUs = true;
  if (WS.retryTimer) { clearTimeout(WS.retryTimer); WS.retryTimer = null; }
  wsStopWatch();
  var s = WS.sock;
  WS.sock = null;
  WS.state = 'off'; WS.connecting = false; WS.stale = false;
  WS.subTrade = {}; WS.subAsk = {}; WS.retry = 0; WS.lastError = '';
  if (s) {
    s.onopen = s.onmessage = s.onerror = s.onclose = null;
    try { s.close(); } catch (e) { /* ignore */ }
  }
  if (!silent && typeof schedulePoll === 'function') schedulePoll();
}
function wsHandleMessage(raw) {
  if (typeof raw !== 'string' || !raw) return;
  WS.lastMsgAt = Date.now();
  var c0 = raw.charCodeAt(0);
  if (c0 === 48 || c0 === 49) { wsParseRealtime(raw); return; }
  var j = null;
  try { j = JSON.parse(raw); } catch (e) { return; }
  if (!j || !j.header) return;
  if (j.header.tr_id === 'PINGPONG') {
    try { if (WS.sock) { WS.sock.send(raw); WS.pongs++; } } catch (e) { /* ignore */ }
    return;
  }
  var body = j.body || {};
  if (body.rt_cd != null && String(body.rt_cd) !== '0') {
    WS.lastError = String(body.msg_cd || '') + ' ' + String(body.msg1 || '');
    var k = j.header.tr_key, tr = String(j.header.tr_id || '');
    /* 구독 TR: KRX H0STCNT0 · NXT H0NXCNT0 · 통합 H0UNCNT0 (호가 …ASP0) — 접미사로 구분 */
    if (/CNT0$/.test(tr)) delete WS.subTrade[k];
    else if (/ASP0$/.test(tr)) delete WS.subAsk[k];
    if (/approval|APPROVAL|OPSP0001/i.test(raw)) {
      WS.approval = ''; WS.approvalExp = 0;
      try { if (WS.sock) WS.sock.close(); } catch (e) { /* ignore */ }
    }
    if (typeof updateWsUI === 'function') updateWsUI();
  }
}
function wsParseRealtime(raw) {
  var p = raw.split('|');
  if (p.length < 4) return;
  if (p[0] !== '0') return; /* 암호화(1) 데이터는 평문 구독만 사용하므로 처리하지 않는다 */
  var trId = p[1];
  var cnt = Number(p[2]) || 1;
  var v = p.slice(3).join('|').split('^');
  /* 실시간 체결: KRX H0STCNT0 · NXT H0NXCNT0 · 통합 H0UNCNT0 — 46필드(22번째만 CCLD_DVSN ↔ CNTG_CLS_CODE,
     위치는 같다). 공식 예제 columns는 47개(MARKET_CLS_CODE 포함)까지 있으므로 레코드 폭은 건수로 나눠 자동 판별한다. */
  if (/^(H0ST|H0NX|H0UN)CNT0$/.test(trId)) {
    var w = 46;
    if (v.length % cnt === 0 && v.length / cnt >= 46) w = v.length / cnt;
    if (v.length < w * cnt) return;
    for (var i = 0; i < cnt; i++) {
      var off = i * w;
      if (off + w > v.length) break;
      wsApplyTrade(v, off);
    }
  } else if (/^(H0ST|H0NX|H0UN)ASP0$/.test(trId)) {
    /* 실시간 호가: KRX H0STASP0 59필드 · NXT/통합 65필드(뒤에 KMID_PRC·KMID_TOTAL_RSQN·KMID_CLS_CODE·
       NMID_PRC·NMID_TOTAL_RSQN·NMID_CLS_CODE 6필드 추가, 0~58 인덱스는 KRX와 동일). 공식 예제는 66개(ANTC_EXCH_CLS_CODE)까지
       있으므로 레코드 폭을 자동 판별해 59/65/66 모두 같은 인덱스로 읽는다. */
    var w2 = (trId === 'H0STASP0') ? 59 : 65;
    if (v.length < 45) return;
    if (v.length % cnt === 0 && v.length / cnt >= 45) w2 = v.length / cnt;
    if (v.length < w2 * cnt) return;
    for (var k = 0; k < cnt; k++) {
      var off2 = k * w2;
      if (off2 + w2 > v.length) break;
      wsApplyAsk(v, off2);
    }
  }
}
function wsTouchLive() {
  WS.lastDataAt = Date.now();
  if (WS.stale) { WS.stale = false; if (typeof schedulePoll === 'function') schedulePoll(); if (typeof updateWsUI === 'function') updateWsUI(); }
  if (POLL.timer) { clearTimeout(POLL.timer); POLL.timer = null; POLL.timerSec = 0; }
  POLL.lastAt = Date.now(); POLL.source = 'kis'; POLL.error = '';
}
function wsApplyTrade(v, o) {
  var code = String(v[o] || '');
  if (!/^[0-9A-Za-z]{6}$/.test(code)) return;
  var price = num(v[o + 2]);
  if (!(price > 0)) return;
  var time = String(v[o + 1] || '');
  var sign = String(v[o + 3] || '');
  var absDiff = Math.abs(num(v[o + 4]));
  var absPct = Math.abs(num(v[o + 5]));
  var diff = (sign === '1' || sign === '2') ? absDiff : ((sign === '4' || sign === '5') ? -absDiff : 0);
  var open = num(v[o + 7]), high = num(v[o + 8]), low = num(v[o + 9]);
  var ask1 = num(v[o + 10]), bid1 = num(v[o + 11]);
  var tvol = num(v[o + 12]), vol = num(v[o + 13]), trval = num(v[o + 14]);
  var strength = num(v[o + 18]);
  var kind = String(v[o + 21] || '');
  var old = QUOTES[code];
  var prev = (old && old.prevClose > 0) ? old.prevClose : (price - diff);
  if (!(prev > 0)) prev = price;
  var prevPrice = old ? num(old.price) : null;
  var pct = prev ? diff / prev * 100 : ((sign === '4' || sign === '5') ? -absPct : absPct);
  var q = old || { code: code, name: stockName(code), market: stockMarket(code) };
  q.code = code; q.name = stockName(code, q.name); q.market = q.market || stockMarket(code);
  q.price = price; q.prevClose = prev; q.change = diff; q.changePct = pct;
  if (open > 0) q.open = open;
  if (high > 0) q.high = high;
  if (low > 0) q.low = low;
  if (vol > 0) q.vol = vol;
  if (trval > 0) q.trValue = trval;
  if (strength > 0) q.strength = strength;
  if (ask1 > 0) q.ask1 = ask1;
  if (bid1 > 0) q.bid1 = bid1;
  q.src = 'kis'; q.ws = true; q.at = Date.now();
  QUOTES[code] = q;
  var tk = TICKS[code];
  if (!tk || !tk.rows) tk = TICKS[code] = { rows: [], src: 'kis', at: Date.now() };
  var top = tk.rows[0];
  if (!top || top.t !== time || num(top.price) !== price || num(top.vol) !== tvol) {
    tk.rows.unshift({ t: time, price: price, diff: diff, pct: pct, vol: tvol, strength: strength || (old && old.strength) || 0 });
    if (tk.rows.length > 60) tk.rows.length = 60;
  }
  tk.at = Date.now(); tk.src = 'kis';
  var dir = '';
  if (prevPrice != null && price > prevPrice) dir = 'up';
  else if (prevPrice != null && price < prevPrice) dir = 'down';
  else if (kind === '1') dir = 'up';
  else if (kind === '5') dir = 'down';
  WS.ticks++;
  wsTouchLive();
  if (typeof wsOnTradeTick === 'function') wsOnTradeTick(code, dir);
}
function wsApplyAsk(v, o) {
  var code = String(v[o] || '');
  if (!/^[0-9A-Za-z]{6}$/.test(code)) return;
  var time = String(v[o + 1] || '');
  var asks = [], bids = [], ta = 0, tb = 0;
  for (var i = 0; i < 10; i++) {
    var ap = num(v[o + 3 + i]), aq = num(v[o + 23 + i]);
    var bp = num(v[o + 13 + i]), bq = num(v[o + 33 + i]);
    asks.push({ p: ap, q: aq }); bids.push({ p: bp, q: bq });
    ta += aq; tb += bq;
  }
  var totalAsk = num(v[o + 43]) || ta, totalBid = num(v[o + 44]) || tb;
  var old = ORDERBOOKS[code];
  var dir = '';
  if (old && old.asks && old.asks[0] && old.asks[0].p > 0) {
    if (asks[0].p > old.asks[0].p) dir = 'up';
    else if (asks[0].p < old.asks[0].p) dir = 'down';
    else if (old.bids && old.bids[0]) {
      if (bids[0].p > old.bids[0].p) dir = 'up';
      else if (bids[0].p < old.bids[0].p) dir = 'down';
    }
  }
  ORDERBOOKS[code] = {
    asks: asks, bids: bids, totalAsk: totalAsk, totalBid: totalBid,
    askIcdc: num(v[o + 54]), bidIcdc: num(v[o + 55]),
    hour: time, expected: num(v[o + 47]), expectedVol: num(v[o + 49]),
    vi: String(v[o + 58] || ''), src: 'kis', ws: true, at: Date.now()
  };
  WS.asks++;
  wsTouchLive();
  if (typeof wsOnAskTick === 'function') wsOnAskTick(code, dir);
}
/* 설정·원격 동기화 뒤 실시간(WS) 모드와 연결 상태를 맞춘다 */
function wsSyncMode() {
  if (!STATE) return;
  if (wsModeSelected() && kisConfigured()) {
    if (WS.state === 'off' && !WS.connecting) { WS.retry = 0; wsStart(false); }
  } else if (WS.state !== 'off' || WS.connecting) {
    wsStop(true);
  }
  if (typeof schedulePoll === 'function') schedulePoll();
  if (typeof updateWsUI === 'function') updateWsUI();
}

function kisMarketOf(o, code) {
  if (DICT_BY_CODE[code]) return DICT_BY_CODE[code].market;
  var nm = String((o && o.rprs_mrkt_kor_name) || '');
  if (/KOSDAQ/i.test(nm)) return 'KOSDAQ';
  return 'KOSPI';
}
function kisQuoteMarket(code) { return kisMktQuery(code); }
function mapQuoteKis(o, code, mkt) {
  var price = num(o.stck_prpr);
  var prev = num(o.stck_sdpr) || price;
  var sign = String(o.prdy_vrss_sign || '');
  var absvr = Math.abs(num(o.prdy_vrss));
  var change = (sign === '1' || sign === '2') ? absvr : ((sign === '4' || sign === '5') ? -absvr : (price - prev));
  var pct = prev ? change / prev * 100 : 0;
  if (o.hts_kor_isnm) NAME_OVERRIDE[code] = String(o.hts_kor_isnm);
  return {
    code: code, name: (o.hts_kor_isnm && String(o.hts_kor_isnm)) || stockName(code), market: kisMarketOf(o, code),
    price: price, prevClose: prev, change: change, changePct: pct, open: num(o.stck_oprc), high: num(o.stck_hgpr), low: num(o.stck_lwpr),
    vol: num(o.acml_vol), trValue: num(o.acml_tr_pbmn), marketCapEok: num(o.hts_avls),
    w52High: num(o.w52_hgpr), w52Low: num(o.w52_lwpr), strength: num(o.tday_rltv) || null,
    per: num(o.per) || null, pbr: num(o.pbr) || null, src: 'kis', at: Date.now(), mkt: mkt || 'J'
  };
}
function fetchQuoteKisAt(code, mkt) {
  return kisApi('/uapi/domestic-stock/v1/quotations/inquire-price', {
    tr_id: 'FHKST01010100', query: { fid_cond_mrkt_div_code: mkt, fid_input_iscd: code }
  }).then(function (j) { return mapQuoteKis((j && j.output) || {}, code, mkt); });
}
/* 현재가 — 실전 통합(UN) 우선. NXT 미거래·응답 없음(가격 0·오류)이면 KRX(J)로 자동 폴백 */
function fetchQuoteKis(code) {
  var mkt = kisQuoteMarket(code);
  return fetchQuoteKisAt(code, mkt).then(function (q) {
    if (!(q.price > 0) && mkt !== 'J') {
      mktRememberFallback(code);
      return fetchQuoteKisAt(code, 'J');
    }
    return q;
  }, function (err) {
    if (mkt !== 'J') {
      mktRememberFallback(code);
      return fetchQuoteKisAt(code, 'J');
    }
    throw err;
  });
}
function mapOrderbookKis(j) {
  var o1 = Array.isArray(j.output1) ? (j.output1[0] || {}) : (j.output1 || {});
  var o2 = Array.isArray(j.output2) ? (j.output2[0] || {}) : (j.output2 || {});
  var asks = [], bids = [], ta = 0, tb = 0;
  for (var i = 1; i <= 10; i++) {
    var ap = num(o1['askp' + i]);
    if (ap > 0) { var aq = num(o1['askp_rsqn' + i]); asks.push({ p: ap, q: aq }); ta += aq; }
  }
  for (var k = 1; k <= 10; k++) {
    var bp = num(o1['bidp' + k]);
    if (bp > 0) { var bq = num(o1['bidp_rsqn' + k]); bids.push({ p: bp, q: bq }); tb += bq; }
  }
  return {
    asks: asks, bids: bids,
    totalAsk: num(o1.total_askp_rsqn) || ta, totalBid: num(o1.total_bidp_rsqn) || tb,
    askIcdc: num(o1.total_askp_rsqn_icdc), bidIcdc: num(o1.total_bidp_rsqn_icdc),
    hour: String(o1.aspr_acpt_hour || ''),
    expected: num(o2.antc_cnpr), expectedVol: num(o2.antc_vol), vi: String(o2.vi_cls_code || ''),
    o2: { prpr: num(o2.stck_prpr), oprc: num(o2.stck_oprc), hgpr: num(o2.stck_hgpr), lwpr: num(o2.stck_lwpr), sdpr: num(o2.stck_sdpr) },
    src: 'kis', at: Date.now()
  };
}
function fetchOrderbookKisAt(code, mkt) {
  return kisApi('/uapi/domestic-stock/v1/quotations/inquire-asking-price-exp-ccn', {
    tr_id: 'FHKST01010200', query: { fid_cond_mrkt_div_code: mkt, fid_input_iscd: code }
  }).then(function (j) { return mapOrderbookKis(j); });
}
/* 호가 — 실전 통합(UN) 우선. 호가가 비거나 오류면 KRX(J)로 자동 폴백 */
function fetchOrderbookKis(code) {
  var mkt = kisMktQuery(code);
  return fetchOrderbookKisAt(code, mkt).then(function (d) {
    if (!d.asks.length && !d.bids.length && mkt !== 'J') {
      mktRememberFallback(code);
      return fetchOrderbookKisAt(code, 'J');
    }
    return d;
  }, function (err) {
    if (mkt !== 'J') {
      mktRememberFallback(code);
      return fetchOrderbookKisAt(code, 'J');
    }
    throw err;
  });
}
function kisSigned(sign, vr) {
  vr = Math.abs(num(vr));
  if (sign === '1' || sign === '2') return vr;
  if (sign === '4' || sign === '5') return -vr;
  return 0;
}
function mapDailyRow(r) {
  var sign = String(r.prdy_vrss_sign || '');
  var vr = Math.abs(num(r.prdy_vrss));
  var diff = (sign === '1' || sign === '2') ? vr : ((sign === '4' || sign === '5') ? -vr : vr);
  var pct = num(r.prdy_ctrt);
  if (sign === '4' || sign === '5') pct = -Math.abs(pct); else if (sign === '1' || sign === '2') pct = Math.abs(pct);
  return {
    d: String(r.stck_bsop_date || ''), o: num(r.stck_oprc), h: num(r.stck_hgpr), l: num(r.stck_lwpr),
    c: num(r.stck_clpr), v: num(r.acml_vol), diff: diff, pct: pct
  };
}
function fetchDailyKisAt(code, mkt) {
  var today = ymdUTC(kstNow());
  var ranges = [[shiftYmd(today, -260), today], [shiftYmd(today, -520), shiftYmd(today, -261)]];
  var seen = {}, all = [];
  return ranges.reduce(function (chain, rg) {
    return chain.then(function () {
      return kisApi('/uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice', {
        tr_id: 'FHKST03010100',
        query: {
          fid_cond_mrkt_div_code: mkt, fid_input_iscd: code,
          fid_input_date_1: rg[0], fid_input_date_2: rg[1],
          fid_period_div_code: 'D', fid_org_adj_prc: '0'
        }
      }).then(function (j) {
        var rows = (j && j.output2) || [];
        rows.forEach(function (r) {
          var d = String(r.stck_bsop_date || '');
          if (!d || seen[d]) return;
          var bar = mapDailyRow(r);
          if (!(bar.c > 0)) return;
          seen[d] = 1; all.push(bar);
        });
      });
    });
  }, Promise.resolve()).then(function () {
    all.sort(function (a, b) { return a.d < b.d ? -1 : 1; });
    return { bars: all };
  });
}
/* 일별 시세 — 통합(UN) 시도 후 비거나 오류면 KRX(J)로 폴백 */
function fetchDailyKis(code) {
  var mkt = kisMktQuery(code);
  return fetchDailyKisAt(code, mkt).then(function (d) {
    if (!d.bars.length && mkt !== 'J') {
      mktRememberFallback(code);
      return fetchDailyKisAt(code, 'J');
    }
    return d;
  }, function (err) {
    if (mkt !== 'J') {
      mktRememberFallback(code);
      return fetchDailyKisAt(code, 'J');
    }
    throw err;
  });
}
function fetchCcnlKisAt(code, mkt) {
  return kisApi('/uapi/domestic-stock/v1/quotations/inquire-ccnl', {
    tr_id: 'FHKST01010300', query: { fid_cond_mrkt_div_code: mkt, fid_input_iscd: code }
  }).then(function (j) {
    var rows = ((j && j.output) || []).map(function (r) {
      var sign = String(r.prdy_vrss_sign || '');
      var diff = kisSigned(sign, r.prdy_vrss);
      var pct = num(r.prdy_ctrt);
      if (sign === '4' || sign === '5') pct = -Math.abs(pct);
      return {
        t: String(r.stck_cntg_hour || ''), price: num(r.stck_prpr), diff: diff, pct: pct,
        vol: num(r.cntg_vol), strength: num(r.tday_rltv)
      };
    });
    return { rows: rows };
  });
}
/* 체결 — 통합(UN) 시도 후 비거나 오류면 KRX(J)로 폴백 */
function fetchCcnlKis(code) {
  var mkt = kisMktQuery(code);
  return fetchCcnlKisAt(code, mkt).then(function (d) {
    if (!d.rows.length && mkt !== 'J') {
      mktRememberFallback(code);
      return fetchCcnlKisAt(code, 'J');
    }
    return d;
  }, function (err) {
    if (mkt !== 'J') {
      mktRememberFallback(code);
      return fetchCcnlKisAt(code, 'J');
    }
    throw err;
  });
}
function fetchInvestorKis(code) {
  return kisApi('/uapi/domestic-stock/v1/quotations/inquire-investor', {
    tr_id: 'FHKST01010900', query: { fid_cond_mrkt_div_code: 'J', fid_input_iscd: code }
  }).then(function (j) {
    var rows = ((j && j.output) || []).map(function (r) {
      return {
        d: String(r.stck_bsop_date || ''), c: num(r.stck_clpr),
        prsn: num(r.prsn_ntby_qty), frgn: num(r.frgn_ntby_qty), orgn: num(r.orgn_ntby_qty)
      };
    });
    return { rows: rows };
  });
}

/* =========================================================================
   시세 갱신 · 상세 데이터 로더
   ========================================================================= */
var POLL = { timer: null, timerSec: 0, busy: false, again: false, lastAt: 0, source: 'sample', error: '', runId: 0 };
var LOADING = {};
var DETAIL_SAMPLE = { orderbook: sampleOrderbook, ticks: sampleTicks, daily: function (c) { return { bars: sampleBars(c) }; }, investor: sampleInvestor, chart: function (c) { return { bars: sampleBars(c) }; } };

function watchedCodes() {
  var set = {};
  var l = activeList();
  (l ? l.items : []).forEach(function (it) { set[it.code] = 1; });
  if (VIEW.screen === 'detail' && VIEW.detailCode) set[VIEW.detailCode] = 1;
  return Object.keys(set);
}
function refreshAll(reason) {
  if (POLL.busy) { POLL.again = true; return Promise.resolve(); }
  POLL.busy = true;
  var run = ++POLL.runId;
  var codes = watchedCodes();
  var p;
  if (kisConfigured()) {
    var okCount = 0, errCount = 0, lastErr = '';
    p = codes.reduce(function (chain, code) {
      return chain.then(function () {
        return fetchQuoteKis(code).then(function (q) {
          if (run !== POLL.runId) return;
          QUOTES[code] = q; okCount++;
        }, function (err) {
          errCount++; lastErr = (err && err.message) || String(err);
        });
      });
    }, Promise.resolve()).then(function () {
      if (run !== POLL.runId) return;
      codes.forEach(function (code) {
        if (!QUOTES[code]) QUOTES[code] = sampleQuote(code);
      });
      if (okCount > 0) { POLL.source = 'kis'; POLL.error = errCount ? lastErr : ''; }
      else if (!codes.length) { /* 빈 목록 — 시세 요청 없음(이전 상태 유지) */ }
      else { POLL.source = 'error'; POLL.error = lastErr || 'KIS 응답 없음'; }
    });
  } else {
    codes.forEach(function (code) { QUOTES[code] = sampleQuote(code); });
    POLL.source = 'sample'; POLL.error = '';
    p = Promise.resolve();
  }
  return p.then(function () {
    POLL.busy = false; POLL.lastAt = Date.now();
    if (typeof onQuotesUpdated === 'function') onQuotesUpdated(reason);
    if (POLL.again) { POLL.again = false; setTimeout(function () { refreshAll('queued'); }, 0); }
    if (VIEW.screen === 'detail' && VIEW.detailCode && kisConfigured() && POLL.source === 'kis') {
      if (VIEW.detailTab === 'orderbook') return loadDetailData(VIEW.detailCode, 'orderbook', true);
      if (VIEW.detailTab === 'ticks') return loadDetailData(VIEW.detailCode, 'ticks', true);
    }
  }, function (err) {
    POLL.busy = false; POLL.lastAt = Date.now(); POLL.source = 'error'; POLL.error = String((err && err.message) || err);
    if (typeof onQuotesUpdated === 'function') onQuotesUpdated(reason);
    if (POLL.again) { POLL.again = false; setTimeout(function () { refreshAll('queued'); }, 0); }
  });
}
function detailCache(kind) {
  if (kind === 'orderbook') return ORDERBOOKS;
  if (kind === 'ticks') return TICKS;
  if (kind === 'daily') return DAILY;
  if (kind === 'investor') return INVESTOR;
  return CHART;
}
function loadDetailData(code, kind, force) {
  var cache = detailCache(kind);
  var ttl = (kind === 'daily' || kind === 'chart') ? 60000 : (kind === 'investor' ? 300000 : 0);
  var entry = cache[code];
  var wantSrc = kisConfigured() ? 'kis' : 'sample';
  /* 샘플↔KIS 모드가 바뀌면 이전 소스의 캐시는 버리고 새로 받는다 */
  var fresh = entry && entry.at && entry.src === wantSrc && (ttl === 0 ? !force : (Date.now() - entry.at < ttl));
  if (fresh) return Promise.resolve(entry);
  if (!kisConfigured()) {
    var d = DETAIL_SAMPLE[kind](code);
    d.at = Date.now(); d.src = 'sample';
    cache[code] = d;
    if (typeof afterDetailData === 'function') afterDetailData(code, kind);
    return Promise.resolve(d);
  }
  if (LOADING[code + ':' + kind] && !force) return LOADING[code + ':' + kind];
  var fetcher = kind === 'orderbook' ? fetchOrderbookKis : kind === 'ticks' ? fetchCcnlKis : (kind === 'daily' || kind === 'chart') ? fetchDailyKis : fetchInvestorKis;
  var pr = fetcher(code).then(function (d) {
    delete LOADING[code + ':' + kind];
    d.at = Date.now(); d.src = 'kis'; d.error = '';
    cache[code] = d;
    if (typeof afterDetailData === 'function') afterDetailData(code, kind);
    return d;
  }, function (err) {
    delete LOADING[code + ':' + kind];
    if (!cache[code]) {
      var sd = DETAIL_SAMPLE[kind](code);
      sd.at = Date.now(); sd.src = 'sample';
      cache[code] = sd;
    }
    cache[code].error = (err && err.message) || String(err);
    if (typeof afterDetailData === 'function') afterDetailData(code, kind);
    return cache[code];
  });
  LOADING[code + ':' + kind] = pr;
  return pr;
}

/* =========================================================================
   GitHub 비공개 저장소 동기화 — sogic8-web/pickle-workspace · stock-watch/state.json
   · 토큰은 기기 localStorage에만 둔다 (picklePc.token.v1 공유 토큰을 그대로 사용)
   · 동기화 내용: 관심목록(페이지)·매매기록·정렬/갱신 설정. KIS 키·토큰은 절대 담지 않는다
   ========================================================================= */
var SYNC = { busy: false, timer: null, again: false, status: 'local', error: '', lastSyncAt: 0, sha: '' };
function syncEnabled() { return !!syncToken(); }
function syncStatePayload() {
  return {
    schema: 'stock-watch/state', version: 1, app: 'stock-watch',
    updatedAt: STATE.updatedAt || Date.now(), savedAt: new Date().toISOString(),
    activeListId: STATE.activeListId, lists: STATE.lists, trades: STATE.trades,
    ui: STATE.ui, seq: STATE.seq
  };
}
function syncErrText(status, json) {
  if (!status) return '인터넷 연결을 확인해 주세요';
  if (status === 401) return '토큰이 올바르지 않거나 만료되었습니다';
  if (status === 403) return /rate limit/i.test((json && json.message) || '') ? 'GitHub 조회 한도에 걸렸습니다 · 잠시 뒤 다시 시도해 주세요' : '토큰 권한이 부족합니다 (pickle-workspace Contents 읽기/쓰기 필요)';
  if (status === 404) return '저장소나 파일을 찾을 수 없습니다 (pickle-workspace · Contents 권한 확인)';
  if (status === 409 || status === 422) return '다른 기기가 먼저 저장했습니다 · 다시 동기화해 주세요';
  return 'GitHub 응답 오류 (HTTP ' + status + ')';
}
function ghContents(method, body) {
  var url = 'https://api.github.com/repos/' + SET.sync.owner + '/' + SET.sync.repo + '/contents/' + SET.sync.path;
  if (method === 'GET') url += '?ref=main&t=' + Date.now();
  var headers = { Accept: 'application/vnd.github+json' };
  var tok = syncToken();
  if (tok) headers.Authorization = 'Bearer ' + tok;
  var opt = { method: method, headers: headers, cache: 'no-store' };
  if (body !== undefined) { headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  return fetch(url, opt).then(function (res) {
    return res.json().catch(function () { return null; }).then(function (json) {
      return { status: res.status, ok: res.ok, json: json };
    });
  }, function () { return { status: 0, ok: false, json: null }; });
}
function ghRepoTouch() {
  var url = 'https://api.github.com/repos/' + SET.sync.owner + '/' + SET.sync.repo;
  var headers = { Accept: 'application/vnd.github+json' };
  var tok = syncToken();
  if (tok) headers.Authorization = 'Bearer ' + tok;
  return fetch(url, { headers: headers, cache: 'no-store' }).then(function (res) {
    return res.json().catch(function () { return null; }).then(function (json) { return { status: res.status, ok: res.ok, json: json }; });
  }, function () { return { status: 0, ok: false, json: null }; });
}
/* ---------------- 자동매매(auto-trader/state.json) 보유 종목 불러오기 ----------------
   paper.safe.positions → 3번 목록(🤖 안전형 보유) · paper.aggressive.positions → 4번 목록(⚡ 위험형 보유)
   수동 trades(HOLD)와는 완전히 분리되어 있으며, 여기서는 읽기만 한다. */
function buildAutoPositions(arr) {
  var list = [], byCode = {};
  (arr || []).forEach(function (p) {
    if (!p || !p.code) return;
    var code = String(p.code);
    var qty = num(p.qty);
    var avg = num(p.avg) || num(p.avg_price) || 0;
    if (!(qty > 0)) return;
    var name = String(p.name || stockName(code));
    var rec = { code: code, name: name, qty: qty, avg: avg, price: num(p.price) || 0, from: 'auto-trader' };
    list.push(rec); byCode[code] = rec;
  });
  return { list: list, byCode: byCode };
}
function setAutoHoldings(safePos, riskPos, syncItems) {
  var empty = !safePos && !riskPos;
  AUTO.byStrategy.safe = empty ? { list: [], byCode: {} } : buildAutoPositions(safePos);
  AUTO.byStrategy.risk = empty ? { list: [], byCode: {} } : buildAutoPositions(riskPos);
  if (syncItems && STATE) {
    var changed = false;
    STATE.lists.forEach(function (l) {
      if (!l.linkedStrategy) return;
      var arr = AUTO.byStrategy[l.linkedStrategy] ? AUTO.byStrategy[l.linkedStrategy].list : [];
      var next = arr.map(function (p) { return { code: p.code, name: stockName(p.code, p.name) }; });
      var same = next.length === l.items.length && next.every(function (it, i) { return l.items[i].code === it.code && l.items[i].name === it.name; });
      if (!same) { l.items = next; changed = true; }
    });
    if (changed) {
      STATE.updatedAt = Date.now();
      saveState();
      if (syncEnabled()) {
        SYNC.status = 'pending';
        if (SYNC.timer) clearTimeout(SYNC.timer);
        SYNC.timer = setTimeout(function () { SYNC.timer = null; pushRemote(false); }, 1600);
        updateSyncUI();
      }
    }
  }
}
function autoSignature() {
  function part(strategy) {
    var s = AUTO.byStrategy[strategy];
    return (s && s.list ? s.list : []).map(function (p) { return p.code + ':' + p.qty + ':' + p.avg; }).join(',');
  }
  var ls = (STATE && STATE.lists) ? STATE.lists.map(function (l) {
    return l.id + ':' + (l.linkedStrategy || '') + ':' + l.items.map(function (i) { return i.code; }).join(',');
  }).join(';') : '';
  return [AUTO.loaded ? 1 : 0, AUTO.error || '', AUTO.livePos || '', part('safe'), part('risk'), ls].join('|');
}
function fetchAutoTrader(manual) {
  if (!autoLinkEnabled()) {
    if (manual && typeof showToast === 'function') showToast('GitHub 토큰을 연결하면 자동매매 보유 종목이 연계됩니다');
    return Promise.resolve(false);
  }
  if (AUTO.loading) return Promise.resolve(false);
  AUTO.loading = true;
  var url = 'https://api.github.com/repos/' + SET.sync.owner + '/' + SET.sync.repo + '/contents/auto-trader/state.json?ref=main&t=' + Date.now();
  var headers = { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + syncToken() };
  return fetch(url, { headers: headers, cache: 'no-store' }).then(function (res) {
    return res.json().catch(function () { return null; }).then(function (json) {
      AUTO.loading = false;
      if (res.status === 404) {
        AUTO.livePos = 'missing';
        setAutoHoldings(null, null, true);
        AUTO.loaded = true; AUTO.at = Date.now(); AUTO.error = ''; AUTO.sha = '';
        if (typeof onAutoHoldingsUpdated === 'function') onAutoHoldingsUpdated(manual);
        if (manual && typeof showToast === 'function') showToast('실전 보유 데이터 대기 중 — 자동매매(auto-trader)를 한 번 열어 잔고를 불러오면 자동 반영됩니다');
        return true;
      }
      if (!res.ok || !json || !json.content) {
        AUTO.error = syncErrText(res.status, json);
        if (typeof onAutoHoldingsUpdated === 'function') onAutoHoldingsUpdated(manual);
        if (manual && typeof showToast === 'function') showToast('자동매매 기록을 불러오지 못했습니다 — ' + AUTO.error);
        return false;
      }
      var data = null;
      try { data = JSON.parse(b64dec(json.content)); } catch (e) { data = null; }
      /* 3·4번 연동 대상 = 실전(live) 계좌 보유 종목 (live.positions.safe / aggressive) */
      var live = (data && data.live && typeof data.live === 'object') ? data.live : {};
      var lp = (live.positions && typeof live.positions === 'object') ? live.positions : null;
      var liveReady = !!(lp && (Array.isArray(lp.safe) || Array.isArray(lp.aggressive)));
      var safePos = (liveReady && Array.isArray(lp.safe)) ? lp.safe : [];
      var riskPos = (liveReady && Array.isArray(lp.aggressive)) ? lp.aggressive : [];
      AUTO.sha = String(json.sha || '');
      AUTO.livePos = liveReady ? 'ready' : 'missing';
      setAutoHoldings(safePos, riskPos, true);
      AUTO.loaded = true; AUTO.at = Date.now(); AUTO.error = '';
      if (typeof onAutoHoldingsUpdated === 'function') onAutoHoldingsUpdated(manual);
      if (manual && typeof showToast === 'function') {
        if (liveReady) showToast('자동매매 실전 보유 종목을 불러왔습니다 (안전형 ' + AUTO.byStrategy.safe.list.length + ' · 위험형 ' + AUTO.byStrategy.risk.list.length + ')');
        else showToast('실전 보유 데이터 대기 중 — 자동매매(auto-trader)를 한 번 열어 잔고를 불러오면 자동 반영됩니다');
      }
      return true;
    });
  }, function () {
    AUTO.loading = false;
    AUTO.error = '인터넷 연결을 확인해 주세요';
    if (typeof onAutoHoldingsUpdated === 'function') onAutoHoldingsUpdated(manual);
    if (manual && typeof showToast === 'function') showToast('자동매매 기록을 불러오지 못했습니다 — ' + AUTO.error);
    return false;
  });
}

function applyRemoteState(remote) {
  STATE = remote;
  saveState();
  recomputeHoldings();
  SYNC.sha = SYNC_META.sha || SYNC.sha;
  if (typeof onRemoteApplied === 'function') onRemoteApplied();
}
function pullRemote(opts) {
  opts = opts || {};
  if (!syncEnabled()) return Promise.resolve({ ok: false, error: '토큰 없음' });
  if (SYNC.busy) return Promise.resolve({ ok: false, error: 'busy' });
  SYNC.busy = true;
  return ghContents('GET').then(function (res) {
    if (res.status === 200 && res.json && res.json.content) {
      var data = null;
      try { data = JSON.parse(b64dec(res.json.content)); } catch (e) { data = null; }
      if (res.json.sha) { SYNC.sha = res.json.sha; SYNC_META.sha = res.json.sha; }
      var remote = sanitizeState(data);
      if (!remote) {
        SYNC.busy = false; SYNC.status = 'error'; SYNC.error = '원격 파일 형식이 올바르지 않습니다'; updateSyncUI();
        return { ok: false, error: SYNC.error };
      }
      if (opts.force || remote.updatedAt > STATE.updatedAt) {
        SYNC_META.updatedAt = remote.updatedAt; SYNC_META.lastSyncAt = Date.now(); saveSyncMeta();
        SYNC.busy = false; SYNC.status = 'synced'; SYNC.error = ''; SYNC.lastSyncAt = Date.now();
        applyRemoteState(remote);
        updateSyncUI();
        if (opts.manual && typeof showToast === 'function') showToast('원격에서 관심목록·매매기록을 불러왔습니다');
        return { ok: true, applied: true };
      }
      SYNC_META.lastSyncAt = Date.now(); saveSyncMeta();
      SYNC.busy = false; SYNC.status = 'synced'; SYNC.error = ''; SYNC.lastSyncAt = Date.now();
      if (STATE.updatedAt > remote.updatedAt) { updateSyncUI(); return pushRemote(!!opts.manual); }
      updateSyncUI();
      if (opts.manual && typeof showToast === 'function') showToast('이미 최신 상태입니다');
      return { ok: true, applied: false };
    }
    if (res.status === 404) {
      SYNC.busy = false; SYNC.sha = ''; SYNC_META.sha = '';
      if (opts.manual && typeof showToast === 'function') showToast('원격에 저장 파일이 없어 지금 상태를 올립니다');
      return pushRemote(!!opts.manual);
    }
    SYNC.busy = false; SYNC.status = 'error'; SYNC.error = syncErrText(res.status, res.json); updateSyncUI();
    if (opts.manual && typeof showToast === 'function') showToast('불러오기 실패 — ' + SYNC.error);
    return { ok: false, error: SYNC.error };
  });
}
function pushRemote(manual) {
  if (!syncEnabled()) return Promise.resolve({ ok: false, error: '토큰 없음' });
  if (SYNC.busy) { SYNC.again = true; return Promise.resolve({ ok: false, error: 'busy' }); }
  SYNC.busy = true; SYNC.status = 'syncing'; updateSyncUI();
  var str = JSON.stringify(syncStatePayload());
  function put(sha) {
    var body = { message: 'stock-watch: 관심목록·매매기록 동기화', content: b64enc(str), branch: 'main' };
    if (sha) body.sha = sha;
    return ghContents('PUT', body);
  }
  function done(res) {
    if (res.ok) {
      if (res.json && res.json.content && res.json.content.sha) { SYNC.sha = res.json.content.sha; SYNC_META.sha = SYNC.sha; }
      SYNC_META.updatedAt = STATE.updatedAt; SYNC_META.lastSyncAt = Date.now(); SYNC_META.lastPushAt = Date.now(); saveSyncMeta();
      SYNC.busy = false; SYNC.status = 'synced'; SYNC.error = ''; SYNC.lastSyncAt = Date.now(); updateSyncUI();
      if (manual && typeof showToast === 'function') showToast('비공개 저장소에 동기화했습니다');
      if (SYNC.again) { SYNC.again = false; return pushRemote(false); }
      return { ok: true };
    }
    SYNC.busy = false; SYNC.status = 'error'; SYNC.error = syncErrText(res.status, res.json); updateSyncUI();
    if (manual && typeof showToast === 'function') showToast('동기화 실패 — ' + SYNC.error);
    return { ok: false, error: SYNC.error };
  }
  return put(SYNC_META.sha || '').then(function (res) {
    if (res.ok) return done(res);
    if (res.status === 409 || res.status === 422) {
      return ghContents('GET').then(function (g) {
        if (g.status === 200 && g.json && g.json.sha) {
          SYNC_META.sha = g.json.sha; SYNC.sha = g.json.sha;
          var remote = null;
          try { remote = sanitizeState(JSON.parse(b64dec(g.json.content))); } catch (e) { remote = null; }
          if (remote && remote.updatedAt > STATE.updatedAt) {
            SYNC_META.updatedAt = remote.updatedAt; saveSyncMeta();
            SYNC.busy = false; SYNC.status = 'synced'; SYNC.error = ''; SYNC.lastSyncAt = Date.now();
            applyRemoteState(remote); updateSyncUI();
            if (manual && typeof showToast === 'function') showToast('다른 기기의 최신 기록을 불러왔습니다');
            return { ok: true, applied: true };
          }
          return put(g.json.sha).then(done);
        }
        SYNC.busy = false; SYNC.status = 'error'; SYNC.error = syncErrText(res.status, res.json); updateSyncUI();
        return { ok: false, error: SYNC.error };
      });
    }
    return done(res);
  }, function (err) {
    SYNC.busy = false; SYNC.status = 'error'; SYNC.error = '동기화 중 오류 — ' + String((err && err.message) || err); updateSyncUI();
    return { ok: false, error: SYNC.error };
  });
}
function markDirty() {
  STATE.updatedAt = Date.now();
  saveState();
  if (syncEnabled()) {
    SYNC.status = 'pending';
    if (SYNC.timer) clearTimeout(SYNC.timer);
    SYNC.timer = setTimeout(function () { SYNC.timer = null; pushRemote(false); }, 1600);
    updateSyncUI();
  }
}
function bootSync() {
  if (!syncEnabled()) { SYNC.status = 'local'; updateSyncUI(); return; }
  SYNC.status = 'ready';
  pullRemote({ silent: true });
}
