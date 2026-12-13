// 주간업무보고 매출 양식 — 1p 전체 현황 / 2p 담당자 현황
// 사용: node build_deck.js weekly_2026-11-30.json "이현민 주임" out.pptx
// (pptxgenjs 필요: 없으면 npm install pptxgenjs)
const pptxgen = require('pptxgenjs');
const fs = require('fs');
// (선택) pptx 스킬의 apply_theme.js가 있으면 테마 색을 문서에 기록. 없어도 결과물은 같음(색은 모두 직접 지정)
let applyTheme = null;
try { const g = require('child_process').execSync("ls /root/.claude/skills/*/*/pptx/scripts/apply_theme.js /root/.claude/skills/*/pptx/scripts/apply_theme.js 2>/dev/null | head -1").toString().trim(); if (g) applyTheme = require(g).applyTheme; } catch (e) {}
const [,, dataPath, managerName, outPath] = process.argv;
const D = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const M = D.managers[managerName];
if (!M) { console.error('담당자 없음: ' + managerName + ' / 가능: ' + Object.keys(D.managers).join(', ')); process.exit(1); }

const THEME = { name: 'Bokhodu Weekly', headFontFace: 'Malgun Gothic', bodyFontFace: 'Malgun Gothic',
  colors: { dk1: '1E2433', lt1: 'FFFFFF', dk2: '1F3864', lt2: 'EEF2F8', accent1: '1F3864', accent2: '8A5A2B',
    accent3: 'D9443F', accent4: '2E7D4F', accent5: '7F8FA6', accent6: 'C9A227', hlink: '1F3864', folHlink: '7F8FA6' } };
const HEX = { navy: '1F3864', brown: '8A5A2B', red: 'D9443F', green: '2E7D4F', gray: '7F8FA6', ice: 'EEF2F8', line: 'D5DCE8', text: '1E2433' };

const pres = new pptxgen();
pres.layout = 'LAYOUT_WIDE';
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = `주간업무보고 매출 현황 ${D.week.label} - ${managerName}`;
const C = pres.SchemeColor;

const won = v => (v == null ? '-' : Math.round(v).toLocaleString('ko-KR'));
// 큰 금액 표시 (예: 10억 2,705만)
const eok = v => { const a = Math.abs(v); const s = v < 0 ? '-' : '';
  if (a >= 1e8) { const e = Math.floor(a / 1e8), m = Math.round((a % 1e8) / 1e4); return `${s}${e}억 ${m.toLocaleString('ko-KR')}만`; }
  return `${s}${Math.round(a / 1e4).toLocaleString('ko-KR')}만`; };
const pct = v => (v == null ? '-' : `${v >= 0 ? '▲' : '▼'} ${Math.abs(v).toFixed(1)}%`);
const pcol = v => (v == null ? HEX.gray : v >= 0 ? HEX.red : '2F6FD0'); // 국내 보고 관행: 상승 빨강, 하락 파랑
const md = s => { const d = new Date(s); return `${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,'0')}.${String(d.getDate()).padStart(2,'0')}`; };
const W = D.week;
const periodTxt = `금주(${W.label}) : ${md(W.start)} ~ ${md(W.end)}  ·  전년 동기간 : ${md(W.prevStart)} ~ ${md(W.prevEnd)}  ·  단위 : 원`;
// 1~2p(전체·담당자 매출 현황)는 월 누적 기준. 1주차는 누적 = 금주라 금주 데이터 그대로
const CUM = D.cum && D.cum.managers[managerName] ? D.cum : null;
const cumPeriodTxt = CUM ? `누적(${CUM.label.replace(' 누적', '')}) : ${md(CUM.start)} ~ ${md(CUM.end)}  ·  전년 동기간 : ${md(CUM.prevStart)} ~ ${md(CUM.prevEnd)}  ·  단위 : 원` : periodTxt;
const P12 = CUM ? { T: CUM.total, R: CUM.regions, M: CUM.managers[managerName], cur: '누적', label: CUM.label, period: cumPeriodTxt }
               : { T: D.total, R: D.regions, M: M, cur: '금주', label: W.label, period: periodTxt };

// ── 레이아웃: 제목 + 기간 안내 + 바닥글 ──
pres.defineSlideMaster({
  title: 'REPORT', background: { color: 'FFFFFF' },
  margin: [0.4, 0.5, 0.45, 0.5],
  objects: [
    { placeholder: { options: { name: 'title', type: 'title', x: 0.5, y: 0.3, w: 12.33, h: 0.6, fontSize: 24, bold: true, color: '1F3864', margin: 0, valign: 'middle', align: 'left' }, text: '' } },
    { placeholder: { options: { name: 'period', type: 'body', x: 0.5, y: 0.92, w: 12.33, h: 0.3, fontSize: 10.5, color: '7F8FA6', margin: 0, align: 'left' }, text: '' } },
    { text: { text: '복드림 · 주간업무보고', options: { x: 0.5, y: 7.08, w: 6, h: 0.25, fontSize: 9, color: '7F8FA6', margin: 0 } } },
  ],
  slideNumber: { x: 12.3, y: 7.08, w: 0.6, h: 0.25, fontSize: 9, color: HEX.gray, align: 'right' },
});

function kpi(slide, x, y, w, h, label, value, sub, subColor, name, vSize) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: HEX.ice }, line: { color: HEX.line, width: 0.75 }, objectName: name + ' 카드' });
  slide.addText(label, { x: x + 0.2, y: y + 0.14, w: w - 0.4, h: 0.3, fontSize: 12, color: HEX.gray, bold: true, margin: 0, isTextBox: true, objectName: name + ' 제목' });
  slide.addText(value, { x: x + 0.2, y: y + 0.45, w: w - 0.4, h: 0.55, fontSize: vSize || 24, color: HEX.navy, bold: true, margin: 0, isTextBox: true, valign: 'middle', objectName: name + ' 값' });
  if (sub) slide.addText(sub, { x: x + 0.2, y: y + 1.02, w: w - 0.4, h: h - 1.1, fontSize: 11, color: subColor || HEX.gray, margin: 0, valign: 'top', isTextBox: true, objectName: name + ' 설명' });
}
function section(slide, x, y, w, text, name) {
  slide.addText(text, { x, y, w, h: 0.34, fontSize: 15, bold: true, color: HEX.navy, margin: 0, isTextBox: true, objectName: name });
}
const th = t => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: HEX.navy }, align: 'center', valign: 'middle' } });
const td = (t, o = {}) => ({ text: String(t), options: Object.assign({ align: 'right', valign: 'middle' }, o) });

// ═════════ 1p. 전체 매출 현황 ═════════
pres.addSection({ title: '전체 매출 현황' });
const s1 = pres.addSlide({ masterName: 'REPORT', sectionTitle: '전체 매출 현황' });
s1.addText(`주간업무보고 01 │ 전체 매출 현황`, { placeholder: 'title' });
s1.addText(P12.period, { placeholder: 'period' });
const T = P12.T;
const cw = 2.92, gap = 0.22, ky = 1.4, kh = 1.55;
kpi(s1, 0.5, ky, cw, kh, `${P12.label} 총매출`, eok(T.cur), `${won(T.cur)}원 · ${T.n26}개 매장`, null, '총매출', 22);
kpi(s1, 0.5 + (cw + gap), ky, cw, kh, '매장당 평균 매출', eok(T.avg), `전년 동기 ${eok(T.avgPrev)}원 (${T.n25}개 매장)`, null, '매장당평균', 22);
kpi(s1, 0.5 + (cw + gap) * 2, ky, cw, kh, '전년 동기간 대비', pct(T.rate), `${T.diff >= 0 ? '+' : ''}${won(T.diff)}원 · 전년 ${eok(T.prev)}원`, pcol(T.rate), '전년대비', 22);
kpi(s1, 0.5 + (cw + gap) * 3, ky, cw, kh, `${W.month}월 목표 진척률`, `${(T.progress||0).toFixed(1)}%`, `목표 ${eok(T.target)}원\n(전년 ${W.month}월 매출 × 105%)`, null, '진척률', 22);

section(s1, 0.5, 3.18, 6, 'Ⅰ. 지역별 매출', '지역별 제목');
const R = P12.R;
const half = Math.ceil(R.length / 2);
const regHead = [th('지역'), th('매장 수'), th(`${P12.cur} 매출`), th('매장당 평균'), th('전년 대비')];
const regRow = r => [td(r.region, { align: 'center', bold: true }), td(`${r.n26}개`, { align: 'center' }), td(won(r.cur)), td(won(r.avg)), td(pct(r.rate), { color: pcol(r.rate), bold: true })];
const tOpt = { w: 6.0, fontSize: 11, color: HEX.text, border: { type: 'solid', pt: 0.5, color: HEX.line }, colW: [0.9, 0.85, 1.6, 1.45, 1.2], rowH: 0.36, valign: 'middle', margin: [0, 0.08, 0, 0.08] };
s1.addTable([regHead, ...R.slice(0, half).map(regRow)], Object.assign({ x: 0.5, y: 3.58, objectName: '지역별 표 1' }, tOpt));
s1.addTable([regHead, ...R.slice(half).map(regRow)], Object.assign({ x: 6.83, y: 3.58, objectName: '지역별 표 2' }, tOpt));
s1.addNotes(`매출 = 정산 매출 기준, 포스 마감이 안 된 매장·날짜는 실시간 주문 합계로 채움. 지역 순서는 ${P12.cur} 매출 높은 순.`);

// ═════════ 2p. 담당자 매출 현황 ═════════
pres.addSection({ title: '담당자 매출 현황' });
const s2 = pres.addSlide({ masterName: 'REPORT', sectionTitle: '담당자 매출 현황' });
s2.addText([{ text: '주간업무보고 02 │ 담당자 매출 현황  ' }, { text: managerName, options: { color: HEX.brown } }], { placeholder: 'title' });
s2.addText(P12.period, { placeholder: 'period' });
const kw = 2.3, kg = 0.18;
const M2 = P12.M; // 담당자 데이터 (누적 기준)
const storeDelta = M2.n26 - M2.n25;
kpi(s2, 0.5, ky, kw, kh, '담당 매장 수', `${M2.n26}개`, `전년 동기 ${M2.n25}개`, null, '매장수', 19);
kpi(s2, 0.5 + (kw + kg), ky, kw, kh, `${W.month}월 목표 매출`, eok(M2.target), `전년 ${W.month}월 × 105%`, null, '목표', 19);
kpi(s2, 0.5 + (kw + kg) * 2, ky, kw, kh, `${P12.label} 매출`, eok(M2.cur), `${won(M2.cur)}원`, null, '금주매출', 19);
kpi(s2, 0.5 + (kw + kg) * 3, ky, kw, kh, '목표 진척률', `${(M2.progress||0).toFixed(1)}%`, '', null, '진척률', 19);
// 진척률 막대
const px = 0.5 + (kw + kg) * 3 + 0.2, pw = kw - 0.4, py = ky + 1.1;
s2.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: px, y: py, w: pw, h: 0.16, rectRadius: 0.08, fill: { color: 'D9DFEA' }, line: { color: 'D9DFEA', width: 0 }, objectName: '진척률 바탕' });
s2.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: px, y: py, w: Math.max(0.16, pw * Math.min(1, (M2.progress || 0) / 100)), h: 0.16, rectRadius: 0.08, fill: { color: HEX.brown }, line: { color: HEX.brown, width: 0 }, objectName: '진척률 막대' });
kpi(s2, 0.5 + (kw + kg) * 4, ky, kw, kh, '전년 동기간 대비', pct(M2.rate), `${M2.diff >= 0 ? '+' : ''}${won(M2.diff)}원\n전년 ${eok(M2.prev)}원`, pcol(M2.rate), '전년대비', 19);

// 전년 대비 매장 증감
section(s2, 0.5, 3.18, 6, 'Ⅰ. 전년 대비 매장 증감', '매장증감 제목');
const deltaTxt = [
  { text: `${storeDelta >= 0 ? '+' : ''}${storeDelta}개`, options: { bold: true, fontSize: 20, color: storeDelta >= 0 ? HEX.red : '2F6FD0', breakLine: true } },
  { text: `신규 : ${M2.newStores.length ? M2.newStores.join(', ') : '없음'}`, options: { fontSize: 12, color: HEX.text, breakLine: true } },
  { text: `미운영 : ${M2.goneStores.length ? M2.goneStores.join(', ') : '없음'}`, options: { fontSize: 12, color: HEX.text } },
];
const tblH2 = 0.5 + 0.38 * (M2.regions.length + 1);
s2.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.5, y: 3.58, w: 3.3, h: Math.max(1.6, tblH2), rectRadius: 0.08, fill: { color: HEX.ice }, line: { color: HEX.line, width: 0.75 }, objectName: '매장증감 카드' });
s2.addText(deltaTxt, { x: 0.7, y: 3.75, w: 2.9, h: Math.max(1.3, tblH2 - 0.35), margin: 0, valign: 'top', paraSpaceAfter: 6, isTextBox: true, objectName: '매장증감 내용' });

// 지역별 매장 평균 매출
section(s2, 4.1, 3.18, 8, 'Ⅱ. 지역별 매장 평균 매출', '지역별 제목');
const hdr2 = [th('지역'), th('매장 수\n25→26년'), th('전년 동기간'), th(`${W.month}월 목표 (5%↑)`), th(`${P12.cur} 매출`), th('진척률'), th('매장당 평균'), th('전년 대비')];
const row2 = (r, bold) => [td(r.region, { align: 'center', bold: true }), td(`${r.n25} → ${r.n26}개`, { align: 'center' }), td(won(r.prev)), td(won(r.target)), td(won(r.cur), { bold }), td(`${(r.progress||0).toFixed(0)}%`, { align: 'center' }), td(won(r.avg)), td(pct(r.rate), { color: pcol(r.rate), bold: true })];
const totalRow = row2(Object.assign({ region: '전체' }, M2), true).map(c => { c.options.fill = { color: HEX.ice }; return c; });
s2.addTable([hdr2, totalRow, ...M2.regions.map(r => row2(r, false))], {
  x: 4.1, y: 3.58, w: 8.73, fontSize: 11, color: HEX.text, border: { type: 'solid', pt: 0.5, color: HEX.line },
  colW: [0.7, 1.25, 1.2, 1.3, 1.2, 0.78, 1.15, 1.15], rowH: 0.38, valign: 'middle', margin: [0, 0.06, 0, 0.06], objectName: '지역별 표' });
s2.addNotes(`담당 매장 ${M2.n26}개 · 진척률 = ${P12.cur} 매출 ÷ ${W.month}월 목표(전년 ${W.month}월 매출×105%). 매장 증감 = ${P12.cur} 기간에 매출이 있는 매장 수 비교. 주차가 쌓이면 진척률이 100%를 넘을 수 있음.`);

// ═════════ 3p. 매출 구성 (로드·답례품·사이드·배달) ═════════
pres.addSection({ title: '매출 구성' });
{
  const s3 = pres.addSlide({ masterName: 'REPORT', sectionTitle: '매출 구성' });
  s3.addText([{ text: '주간업무보고 03 │ 매출 구성  ' }, { text: managerName, options: { color: HEX.brown } }], { placeholder: 'title' });
  s3.addText(periodTxt, { placeholder: 'period' });
  const P = M.mixPrev, Cc = M.mixCur;
  const noPrevDelivery = (P.delivery || 0) === 0;
  const roadP = M.prev - P.gift - P.side - P.delivery, roadC = M.cur - Cc.gift - Cc.side - Cc.delivery;
  const items = [
    { k: '전체 매출', p: M.prev, c: M.cur, total: true },
    { k: '로드 매출', p: roadP, c: roadC, note: noPrevDelivery ? '*' : '' },
    { k: '답례품 매출', p: P.gift, c: Cc.gift },
    { k: '사이드 메뉴', p: P.side, c: Cc.side },
    { k: '배달 매출', p: P.delivery, c: Cc.delivery, noPrev: noPrevDelivery },
  ];
  const share = (v, t) => (t ? `${(v / t * 100).toFixed(1)}%` : '-');
  const hdr = [th('구분'), th('전년 동기간'), th('금주'), th('증감액'), th('증감률'), th('전년 비중'), th('금주 비중')];
  const body = items.map(it => {
    const diff = it.c - it.p, rate = it.p ? diff / it.p * 100 : null;
    const o = it.total ? { bold: true, fill: { color: HEX.ice } } : {};
    const na = it.noPrev;
    return [td(it.k + (it.note || ''), Object.assign({ align: 'center', bold: true }, o.fill ? { fill: o.fill } : {})),
      td(na ? '구분 불가' : won(it.p), Object.assign({}, o, na ? { color: HEX.gray, align: 'center' } : {})),
      td(won(it.c), Object.assign({ bold: true }, o)),
      td(na ? '-' : `${diff >= 0 ? '▲ ' : '▼ '}${won(Math.abs(diff))}`, Object.assign({}, o, { color: na ? HEX.gray : pcol(rate) })),
      td(na ? '-' : pct(rate), Object.assign({}, o, { color: na ? HEX.gray : pcol(rate), bold: true })),
      td(it.total ? '100%' : (na ? '-' : share(it.p, M.prev)), Object.assign({ align: 'center' }, o)),
      td(it.total ? '100%' : share(it.c, M.cur), Object.assign({ align: 'center' }, o))];
  });
  s3.addText('Ⅰ. 전년 동기 대비 매출 구성', { x: 0.5, y: 1.35, w: 7.6, h: 0.34, fontSize: 15, bold: true, color: HEX.navy, margin: 0, isTextBox: true, objectName: '구성 제목' });
  s3.addTable([hdr, ...body], { x: 0.5, y: 1.78, w: 7.9, fontSize: 12, color: HEX.text, border: { type: 'solid', pt: 0.5, color: HEX.line },
    colW: [1.4, 1.3, 1.3, 1.25, 0.95, 0.85, 0.85], rowH: 0.48, valign: 'middle', margin: [0, 0.07, 0, 0.07], objectName: '매출 구성 표' });

  // 구성비 원형 차트 2개 (전년 / 금주)
  s3.addText('Ⅱ. 매출 구성비', { x: 8.75, y: 1.35, w: 4.1, h: 0.34, fontSize: 15, bold: true, color: HEX.navy, margin: 0, isTextBox: true, objectName: '구성비 제목' });
  const pieCols = [HEX.navy, HEX.brown, 'C9A227', '7F8FA6'];
  const pieOpt = (title) => ({ w: 2.05, h: 2.75, showTitle: true, title, titleFontSize: 12, titleColor: HEX.text, titleFontFace: '+mn-lt',
    chartColors: pieCols, showLegend: false, showPercent: true, showValue: false, showLabel: false, dataLabelPosition: 'bestFit',
    dataLabelColor: 'FFFFFF', dataLabelFontSize: 9, dataLabelFontFace: '+mn-lt', dataLabelFormatCode: '0%', firstSliceAng: 0 });
  const names = ['로드', '답례품', '사이드', '배달'];
  s3.addChart(pres.charts.PIE, [{ name: '전년 동기간', labels: names, values: [roadP, P.gift, P.side, P.delivery] }],
    Object.assign({ x: 8.7, y: 1.75, objectName: '구성비 원형 전년' }, pieOpt('전년 동기간')));
  s3.addChart(pres.charts.PIE, [{ name: '금주', labels: names, values: [roadC, Cc.gift, Cc.side, Cc.delivery] }],
    Object.assign({ x: 10.78, y: 1.75, objectName: '구성비 원형 금주' }, pieOpt('금주')));
  // 공통 범례
  names.forEach((nm, i) => {
    const lx = 8.95 + i * 0.98;
    s3.addShape(pres.shapes.OVAL, { x: lx, y: 4.66, w: 0.14, h: 0.14, fill: { color: pieCols[i] }, line: { color: pieCols[i], width: 0 }, objectName: `범례 ${nm} 점` });
    s3.addText(nm, { x: lx + 0.2, y: 4.6, w: 0.75, h: 0.26, fontSize: 10.5, color: HEX.text, margin: 0, valign: 'middle', isTextBox: true, objectName: `범례 ${nm}` });
  });

  // 계산 기준 안내
  const notes = [
    { text: '로드 매출 = 전체 매출 − 답례품 − 사이드 메뉴 − 배달 매출', options: { bold: true, breakLine: true } },
    { text: '답례품 : 상품명에 "답례품"이 들어간 품목 · 사이드 : 행복식혜, 호두정과, 호두육포, 팥 간식용 등 · 배달 : 배달앱 주문(배달매니저)', options: { breakLine: true } },
  ];
  if (noPrevDelivery) notes.push({ text: '* 전년(25년)은 배달 주문이 따로 구분되지 않던 시기라 배달 매출을 뺄 수 없어, 전년 로드 매출에 배달이 포함되어 있습니다.', options: { color: HEX.red } });
  s3.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.5, y: 5.2, w: 12.33, h: 1.45, rectRadius: 0.08, fill: { color: HEX.ice }, line: { color: HEX.line, width: 0.75 }, objectName: '기준 안내 카드' });
  s3.addText(notes, { x: 0.7, y: 5.3, w: 11.93, h: 1.25, fontSize: 11.5, color: HEX.text, margin: 0, valign: 'middle', paraSpaceAfter: 4, isTextBox: true, objectName: '기준 안내' });
  s3.addNotes('금액은 포스 품목 판매금액 기준(상품별 데이터). 전체 매출은 정산 매출 기준이라 품목 합계와 조금 다를 수 있음.');
}

// ═════════ 4p~. 지역별 매장 상세 (담당자) ═════════
pres.addSection({ title: '지역별 매장 상세' });
// MM: 담당자 데이터(금주 또는 누적), opt.tag: 제목 뒤 표시, opt.cur: '금주'/'누적', opt.period: 기간 안내
function detailPages(MM, opt) {
  const CUR = opt.cur;
  const MAXROWS = 18; // 한 장에 들어가는 데이터 행 수 (넘치면 다음 장으로 이어짐)
  const hdr3 = [th('지역'), th('매장'), th('영업일'), th('전년 동기간'), th(`${CUR} 매출`), th('배달 매출'), th(`${CUR}\n(배달 제외)`), th('증감액\n(배달 제외)'), th('전년 대비\n(배달 제외)'), th(`${W.month}월 목표\n(5%↑)`), th('진척률')];
  const UP_FILL = 'FCE4E2', DOWN_FILL = 'DCE8F8'; // 전년 대비 +15% 이상 / -5% 이하 줄 색
  const rows = [];
  MM.regions.forEach(rg => {
    const list = MM.stores.filter(x => x.region === rg.region);
    list.forEach((x, i) => rows.push({ kind: 'store', rg: rg.region, first: i === 0, x }));
    rows.push({ kind: 'sub', rg: rg.region, x: rg, n: list.length });
  });
  // 쪽 나누기: 한 장 최대 MAXROWS줄(바닥글과 안 겹치게). 지역이 남은 칸에 안 들어가면 새 장에서 시작,
  // 한 지역이 한 장보다 길면 지역 중간에서 나눔(지역 칸은 장마다 다시 병합)
  const pages = []; let cur = [];
  const regionLen = rg => rows.filter(x => x.rg === rg).length;
  rows.forEach(r => {
    if (cur.length && r.kind === 'store' && r.first && cur.length + regionLen(r.rg) > MAXROWS && regionLen(r.rg) <= MAXROWS) { pages.push(cur); cur = []; }
    if (cur.length >= MAXROWS) { pages.push(cur); cur = []; }
    cur.push(r); });
  if (cur.length) pages.push(cur);
  pages.forEach((pg, pi) => {
    const s = pres.addSlide({ masterName: 'REPORT', sectionTitle: '지역별 매장 상세' });
    s.addText([{ text: `주간업무보고 04 │ 지역별 매장 상세${opt.tag ? ' (' + opt.tag + ')' : ''}  ` }, { text: managerName + (pages.length > 1 ? ` (${pi + 1}/${pages.length})` : ''), options: { color: HEX.brown } }], { placeholder: 'title' });
    s.addText(opt.period, { placeholder: 'period' });
    // 같은 지역 줄은 지역 칸을 세로로 병합 (매장 줄 + 소계 줄)
    const spanAt = {};
    pg.forEach((r, i) => { if (i === 0 || pg[i - 1].rg !== r.rg) { let n = 0; for (let j = i; j < pg.length && pg[j].rg === r.rg; j++) n++; spanAt[i] = n; } });
    const body = pg.map((r, i) => {
      const regionCell = spanAt[i] ? [td(r.rg, { align: 'center', valign: 'middle', bold: true, rowspan: spanAt[i], fill: { color: 'FFFFFF' } })] : [];
      if (r.kind === 'sub') {
        const o = { fill: { color: HEX.ice }, bold: true };
        const del = MM.stores.filter(x => x.region === r.rg).reduce((a, x) => a + (x.delivery || 0), 0);
        return [...regionCell, td(`소계 (${r.n}개 · 평균 ${won(r.x.avg)})`, Object.assign({ align: 'left' }, o)), td('', o),
          td(won(r.x.prev), o), td(won(r.x.cur), o), td(won(del), o), td(won(r.x.cur - del), o),
          (() => { const nd = r.x.cur - del - r.x.prev, nr = r.x.prev ? nd / r.x.prev * 100 : null;
            return [td(`${nd >= 0 ? '+' : ''}${won(nd)}`, Object.assign({}, o, { color: pcol(nr) })), td(pct(nr), Object.assign({}, o, { color: pcol(nr) }))]; })(),
          td(won(r.x.target), o), td(`${(r.x.progress || 0).toFixed(0)}%`, Object.assign({ align: 'center' }, o))].flat();
      }
      // 증감액·전년 대비는 '금주/누적(배달 제외)' 기준
      const x = r.x, net = x.cur - (x.delivery || 0), diff = net - x.prev, prog = x.target ? x.cur / x.target * 100 : null;
      const nrate = x.prev ? diff / x.prev * 100 : null;
      const hl = nrate != null ? (nrate >= 15 ? UP_FILL : (nrate <= -5 ? DOWN_FILL : null)) : null;
      const f = hl ? { fill: { color: hl } } : {};
      const c = (t, o) => td(t, Object.assign({}, o || {}, f));
      return [...regionCell, c(x.name, { align: 'left' }), c(`${x.days}일`, { align: 'center' }),
        c(x.prev ? won(x.prev) : '-'), c(won(x.cur), { bold: true }), c(won(x.delivery || 0)), c(won(x.cur - (x.delivery || 0))),
        c(x.prev ? `${diff >= 0 ? '+' : ''}${won(diff)}` : '-', { color: pcol(nrate) }),
        c(x.prev ? pct(nrate) : '신규', { color: x.prev ? pcol(nrate) : HEX.brown, bold: true, align: x.prev ? 'right' : 'center' }),
        c(x.target ? won(x.target) : '-'), c(prog == null ? '-' : `${prog.toFixed(0)}%`, { align: 'center' })];
    });
    s.addTable([hdr3, ...body], { x: 0.5, y: 1.35, w: 12.33, fontSize: 10, color: HEX.text, border: { type: 'solid', pt: 0.5, color: HEX.line },
      colW: [0.6, 2.55, 0.6, 1.15, 1.15, 1.0, 1.15, 1.1, 0.95, 1.43, 0.65], rowH: 0.27, valign: 'middle', margin: [0, 0.06, 0, 0.06], objectName: '매장 상세 표' });
    [[UP_FILL, '배달 제외 +15% 이상'], [DOWN_FILL, '배달 제외 -5% 이하']].forEach(([col, txt], i) => {
      const lx = 9.55 + i * 1.7;
      s.addShape(pres.shapes.RECTANGLE, { x: lx, y: 0.97, w: 0.22, h: 0.2, fill: { color: col }, line: { color: HEX.line, width: 0.5 }, objectName: '범례 색 ' + (i + 1) });
      s.addText(txt, { x: lx + 0.28, y: 0.94, w: 1.4, h: 0.26, fontSize: 9.5, color: HEX.text, margin: 0, valign: 'middle', isTextBox: true, objectName: '범례 ' + (i + 1) });
    });
    s.addNotes(`지역은 ${CUR} 매출 높은 순, 지역 안의 매장도 ${CUR} 매출 높은 순. 신규 = 전년 동기간 매출이 없던 매장. 진척률 = ${CUR} 매출 ÷ 당월 목표(전년 같은 달 × 105%)` + (CUR === '누적' ? ' — 주차가 쌓이면 100%를 넘을 수 있음.' : '.'));
  });
}
detailPages(M, { cur: '금주', tag: '', period: periodTxt });
// 2주차부터: 월 누적(1+2주차, 1+2+3주차 …) 상세를 이어서 붙임
if (D.cum && D.cum.managers[managerName]) {
  const CU = D.cum;
  detailPages(CU.managers[managerName], { cur: '누적', tag: CU.label,
    period: `누적(${CU.label.replace(' 누적', '')}) : ${md(CU.start)} ~ ${md(CU.end)}  ·  전년 동기간 : ${md(CU.prevStart)} ~ ${md(CU.prevEnd)}  ·  단위 : 원` });
}

// ═════════ 5p~. 로드 매출 하락 원인 분석 (4p에서 파랑 표시된 매장) ═════════
pres.addSection({ title: '로드 매출 하락 원인' });
{
  const md2 = y => `${+y.slice(4, 6)}/${+y.slice(6, 8)}`;
  const median = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
  const sgn = v => `${v >= 0 ? '+' : '-'}${won(Math.abs(v))}`;
  const list = M.stores.map(x => {
    const net = x.cur - (x.delivery || 0); const rate = x.prev ? (net - x.prev) / x.prev * 100 : null;
    return Object.assign({}, x, { net, nrate: rate });
  }).filter(x => x.prev && x.nrate != null && x.nrate <= -5).sort((a, b) => a.nrate - b.nrate);

  const analyze = x => {
    const mp = x.mp, mc = x.mc, drop = x.net - x.prev, ad = Math.abs(drop);
    const giftDiff = mc.gift - mp.gift;
    const roadPrev = x.prev - mp.gift - mp.side, roadCur = x.net - mc.gift - mc.side, roadDiff = roadCur - roadPrev;
    const days = Object.entries(mp.byDay || {}); const vals = days.map(d => d[1]); const med = median(vals);
    const peak = days.sort((a, b) => b[1] - a[1])[0] || ['', 0];
    const spike = vals.length >= 3 && peak[1] > med * 2 && (peak[1] - med) >= ad * 0.3;
    const tags = [], lines = [];
    if (giftDiff <= -ad * 0.5) tags.push(spike ? '일회성 답례품\n(대량 주문)' : '답례품 감소');
    else if (spike) tags.push('전년 단체주문');
    if ((x.days || 0) < (x.prevDays || 0)) tags.push('영업일수 감소');
    if (roadDiff <= -ad * 0.4 || !tags.length) tags.push('로드 매출 감소');
    if ((x.delivery || 0) > 0 && x.delivery >= x.cur * 0.12) tags.push('배달 비중 증가');
    if ((x.days || 0) !== (x.prevDays || 0)) lines.push(`영업일 ${x.days}일 (전년 ${x.prevDays}일)`);
    lines.push(`답례품 ${mp.giftQty.toLocaleString()}개 → ${mc.giftQty.toLocaleString()}개 (${sgn(giftDiff)})`);
    lines.push(`호두과자 ${mp.walnutQty.toLocaleString()}개 → ${mc.walnutQty.toLocaleString()}개 (${mc.walnutQty - mp.walnutQty >= 0 ? '+' : ''}${(mc.walnutQty - mp.walnutQty).toLocaleString()}개)`);
    lines.push({ text: `로드 ${won(roadPrev)} → ${won(roadCur)} (${sgn(roadDiff)})`, opt: roadDiff < 0 ? { bold: true, color: 'D9443F' } : {} });
    if (spike) lines.push(`전년 ${md2(peak[0])} 하루 ${eok(peak[1])} (평소 ${eok(med)}) 대량 주문`);
    if ((x.delivery || 0) > 0) lines.push(`배달 ${won(x.delivery)} 별도 (포함 시 ${pct((x.cur - x.prev) / x.prev * 100)})`);
    return { tags, lines };
  };

  // 쪽 나누기: 상세 원인 줄 수로 행 높이를 잡고, 바닥글(7.0in)과 안 겹치게 한 장에 담을 만큼만 (최대 5개)
  const PER = 5, BUDGET = 7.0 - 1.35 - 0.42 - 0.08;
  const rowHOf = x => Math.max(1.0, 0.16 * analyze(x).lines.length + 0.12);
  const pages = []; { let cur = [], used = 0;
    list.forEach(x => { const h = rowHOf(x); if (cur.length && (cur.length >= PER || used + h > BUDGET)) { pages.push(cur); cur = []; used = 0; } cur.push(x); used += h; });
    if (cur.length) pages.push(cur); }
  if (!pages.length) pages.push([]);
  const hdr = [th('매장'), th('전년 동기간\n매출'), th('금주 매출\n(배달 제외)'), th('증감률'), th('원인 분류'), th('상세 원인 (데이터)'), th('담당자 분석')];
  pages.forEach((pg, pi) => {
    const s5 = pres.addSlide({ masterName: 'REPORT', sectionTitle: '로드 매출 하락 원인' });
    s5.addText([{ text: '주간업무보고 05 │ 로드 매출 하락 원인 분석  ' }, { text: managerName + (pages.length > 1 ? ` (${pi + 1}/${pages.length})` : ''), options: { color: HEX.brown } }], { placeholder: 'title' });
    s5.addText(periodTxt + `  ·  대상 : 배달 제외 전년 대비 -5% 이하 ${list.length}개 매장`, { placeholder: 'period' });
    const body = pg.map(x => {
      const a = analyze(x);
      return [td(x.name, { align: 'center', bold: true }), td(won(x.prev)), td(won(x.net), { bold: true }),
        td(pct(x.nrate), { color: pcol(x.nrate), bold: true, align: 'center' }),
        td(a.tags.join('\n'), { align: 'center', color: HEX.brown, bold: true }),
        { text: a.lines.map((ln, i, arr) => { const t = typeof ln === 'string' ? ln : ln.text; const o = typeof ln === 'string' ? {} : ln.opt;
            return { text: t, options: Object.assign({ breakLine: i < arr.length - 1 }, o) }; }),
          options: { align: 'left', valign: 'middle', fontSize: 9 } },
        td('', { align: 'left', valign: 'top', fontSize: 10 })]; // 담당자가 직접 작성
    });
    if (!body.length) body.push([td('해당 매장 없음', { align: 'center', colspan: 7 })]);
    s5.addTable([hdr, ...body], { x: 0.5, y: 1.35, w: 12.33, fontSize: 10.5, color: HEX.text, border: { type: 'solid', pt: 0.5, color: HEX.line },
      colW: [1.15, 1.05, 1.05, 0.8, 1.35, 3.55, 3.38], rowH: [0.42, ...(pg.length ? pg.map(rowHOf) : [1.0])], valign: 'middle', margin: [0.03, 0.08, 0.03, 0.08], objectName: '하락 원인 표' });
    s5.addNotes('원인 분류는 데이터로 자동 판정한 1차 분류입니다. 답례품 감소: 답례품 감소액이 전체 감소액의 절반 이상 / 전년 일회성 단체주문: 전년 특정일 매출이 평소의 2배 이상 / 로드 매출 감소: 답례품·사이드를 뺀 매출이 크게 감소. 전년 로드 매출에는 배달이 포함되어 있음(25년 배달 구분 불가).');
  });
}

// ═════════ 다음 장. 매장 특이사항 (작성 양식) ═════════
pres.addSection({ title: '매장 특이사항' });
{
  const s6 = pres.addSlide({ masterName: 'REPORT', sectionTitle: '매장 특이사항' });
  s6.addText([{ text: '주간업무보고 06 │ 매장 특이사항  ' }, { text: managerName, options: { color: HEX.brown } }], { placeholder: 'title' });
  s6.addText(`${W.label} (${md(W.start)} ~ ${md(W.end)})  ·  빈칸에 직접 작성`, { placeholder: 'period' });
  const short = managerName.split(' ')[0];
  const blank = (o) => td('', Object.assign({ align: 'left', valign: 'middle' }, o || {}));
  const zebra = i => (i % 2 ? { fill: { color: 'F7F9FC' } } : {});
  // Ⅰ. 운영 특이사항
  s6.addText('Ⅰ. 운영 특이사항', { x: 0.5, y: 1.3, w: 6, h: 0.32, fontSize: 15, bold: true, color: HEX.navy, margin: 0, isTextBox: true, objectName: '운영 특이사항 제목' });
  const opHdr = [th('매장'), th('유형'), th('특이사항'), th('대응 내용'), th('담당자'), th('상태')];
  const OP_ROWS = 7;
  const opRows = Array.from({ length: OP_ROWS }, (_, i) => [blank(Object.assign({ align: 'center' }, zebra(i))), blank(Object.assign({ align: 'center' }, zebra(i))), blank(zebra(i)), blank(zebra(i)),
    td(short, Object.assign({ align: 'center', color: HEX.gray }, zebra(i))), blank(Object.assign({ align: 'center' }, zebra(i)))]);
  s6.addTable([opHdr, ...opRows], { x: 0.5, y: 1.68, w: 12.33, fontSize: 11, color: HEX.text, border: { type: 'solid', pt: 0.5, color: HEX.line },
    colW: [1.55, 1.0, 3.9, 3.9, 1.0, 0.98], rowH: [0.36, ...opRows.map(() => 0.34)], valign: 'middle', margin: [0, 0.08, 0, 0.08], objectName: '운영 특이사항 표' });
  s6.addText('유형 예시 : 기계 · 운영 · 위생 · 인력 · 물류 · 시설   /   상태 : 완료 · 진행 · 대기', { x: 0.5, y: 4.5, w: 12.33, h: 0.24, fontSize: 9.5, color: HEX.gray, margin: 0, isTextBox: true, objectName: '운영 특이사항 안내' });
  // Ⅱ. 기타 특이사항
  s6.addText('Ⅱ. 기타 특이사항', { x: 0.5, y: 4.84, w: 6, h: 0.32, fontSize: 15, bold: true, color: HEX.navy, margin: 0, isTextBox: true, objectName: '기타 특이사항 제목' });
  const etcHdr = [th('구분'), th('내용'), th('조치 / 요청사항')];
  const etcKinds = ['본사 요청', '점주 요청', '고객 CS', '경쟁사 동향'];
  const etcRows = etcKinds.map((k, i) => [td(k, Object.assign({ align: 'center', bold: true }, zebra(i))), blank(zebra(i)), blank(zebra(i))]);
  s6.addTable([etcHdr, ...etcRows], { x: 0.5, y: 5.2, w: 12.33, fontSize: 11, color: HEX.text, border: { type: 'solid', pt: 0.5, color: HEX.line },
    colW: [1.55, 5.9, 4.88], rowH: [0.32, ...etcRows.map(() => 0.34)], valign: 'middle', margin: [0, 0.08, 0, 0.08], objectName: '기타 특이사항 표' });
  s6.addNotes('운영 특이사항은 칸이 모자라면 표에서 행 추가(탭 키)로 늘리면 됩니다. 담당자 칸은 미리 채워져 있음.');
}

// ═════════ 다음 장. 담당자 방문 일정 (작성 양식) ═════════
pres.addSection({ title: '담당자 방문 일정' });
{
  const s7 = pres.addSlide({ masterName: 'REPORT', sectionTitle: '담당자 방문 일정' });
  s7.addText([{ text: '주간업무보고 07 │ 담당자 방문 일정  ' }, { text: managerName, options: { color: HEX.brown } }], { placeholder: 'title' });
  // 금주 = 보고 주차 다음 주 (월~금)
  const ns = new Date(W.start); ns.setDate(ns.getDate() + 7);
  const days = Array.from({ length: 5 }, (_, i) => { const d = new Date(ns); d.setDate(ns.getDate() + i); return d; });
  const dl = d => `${d.getMonth() + 1}/${d.getDate()}`;
  s7.addText(`Ⅰ. 금주 방문 매장 및 방문 사유  (${dl(days[0])} ~ ${dl(days[4])})  ·  하루 최대 3곳  ·  빈칸에 직접 작성`, { placeholder: 'period' });
  const hdr = [th('방문일'), th('순서'), th('매장'), th('방문 구분'), th('방문 사유'), th('주요 확인사항'), th('사전 준비사항'), th('가이드 방향')];
  const slots = ['1', '2', '3'];
  const rows = [];
  days.forEach((d, di) => {
    const f = di % 2 ? { fill: { color: 'F4F6FA' } } : {};
    slots.forEach((sl, si) => {
      const top = si === 0 ? { border: [{ type: 'solid', pt: 1.5, color: HEX.navy }, { type: 'solid', pt: 0.5, color: HEX.line }, { type: 'solid', pt: 0.5, color: HEX.line }, { type: 'solid', pt: 0.5, color: HEX.line }] } : {};
      const c = (t, o) => td(t, Object.assign({ align: 'left' }, f, top, o || {}));
      const row = [];
      if (si === 0) row.push(td(`${dl(d)}\n(${'일월화수목금토'[d.getDay()]})`, Object.assign({ align: 'center', bold: true, rowspan: 3, color: HEX.navy, fill: { color: HEX.ice } }, top)));
      row.push(c(sl, { align: 'center', color: HEX.gray, fontSize: 9.5 }), c(''), c('', { align: 'center' }), c(''), c(''), c(''), c(''));
      rows.push(row);
    });
  });
  s7.addTable([hdr, ...rows], { x: 0.5, y: 1.3, w: 12.33, fontSize: 10, color: HEX.text, border: { type: 'solid', pt: 0.5, color: HEX.line },
    colW: [0.75, 0.7, 1.55, 0.95, 2.2, 2.2, 1.68, 2.3], rowH: [0.34, ...rows.map(() => 0.305)], valign: 'middle', margin: [0, 0.07, 0, 0.07], objectName: '방문 일정 표' });
  s7.addText('방문 구분 예시 : 정기방문 · 매출부진 · 생산점검 · 점주요청 · 신규/오픈 · 마케팅 안내 · 기계/운영 점검', { x: 0.5, y: 6.25, w: 12.33, h: 0.22, fontSize: 9.5, color: HEX.gray, margin: 0, isTextBox: true, objectName: '방문 구분 안내' });
  s7.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.5, y: 6.52, w: 12.33, h: 0.46, rectRadius: 0.08, fill: { color: HEX.ice }, line: { color: HEX.line, width: 0.75 }, objectName: '핵심 Action 카드' });
  s7.addText([{ text: '금주 핵심 Action : ', options: { bold: true, color: HEX.navy } }, { text: '' }], { x: 0.7, y: 6.52, w: 11.9, h: 0.46, fontSize: 12, margin: 0, valign: 'middle', isTextBox: true, objectName: '핵심 Action' });
  s7.addNotes('방문일마다 3칸(1·2·3). 매장명과 방문 구분을 먼저 적고, 사유·확인사항·준비사항·가이드 방향은 매장별 한 줄씩. 칸이 모자라면 표에서 행 추가.');
}

(async () => {
  await pres.writeFile({ fileName: outPath });
  if (applyTheme) await applyTheme(outPath, THEME);
  console.log('saved', outPath);
})();
