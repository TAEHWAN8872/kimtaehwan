// 일별 매출 변동(튀는 매장) 요약 파일 만들기 — API 호출 없음
// - 비교: 어떤 날(D)의 배달 제외 매출 vs 전년 같은 요일(D-364일) 매출
//   (25년은 배달 구분 데이터가 없어 전년은 전체 매출 그대로)
// - 차이가 ±THRESHOLD% 이상인 매장만 담당자별로 저장 → 현황판 첫 화면 담당자 알림창(6개)에서 사용
// - 최근 DAYS일치를 저장 (현황판은 기본으로 '어제'를 보여주고, 확인 현황 화면에서 지난 날짜도 봄)
const fs = require('fs');
const path = require('path');
const { kstDateString } = require('./lib');

const THRESHOLD = Number(process.env.SPIKE_THRESHOLD || 20);
const DAYS = Number(process.env.SPIKE_DAYS || 42); // 6주치 (지난 기록 화면에서 주차별로 다시 보기)
const ROOT = path.join(__dirname, '..');
const live = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'live-daily.json'), 'utf8'));
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

// 현황판 index.html의 data26에서 매장 → 담당자·지역
const i0 = html.indexOf('const data26=') + 'const data26='.length;
let depth = 0, j = i0;
for (; j < html.length; j++) { const ch = html[j]; if (ch === '[') depth++; else if (ch === ']') { depth--; if (depth === 0) { j++; break; } } }
const data26 = JSON.parse(html.slice(i0, j));
const norm = (n) => String(n || '').replace(/\s+/g, '').replace('복호두', '');
const info = {}; data26.forEach((b) => { info[norm(b.name)] = b; });

const ymdAdd = (ymd, n) => { const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8) + n)); return d.toISOString().slice(0, 10).replace(/-/g, ''); };
const today = kstDateString(0);
const out = { updatedAt: new Date().toISOString(), threshold: THRESHOLD, managers: [...new Set(data26.map((b) => b.manager))].sort(), days: {} };

for (let k = 1; k <= DAYS; k++) {
  if (ymdAdd(today, -k) < (process.env.SPIKE_FROM || '20261101')) break; // 기록 시작일 이전은 제외
  const d = ymdAdd(today, -k), p = ymdAdd(d, -364);
  const list = [];
  for (const s of Object.values(live.STORES || {})) {
    if (!s || s.error) continue;
    const b = info[norm(s.name)]; if (!b) continue;
    const dayOf = (y) => (s.days || []).find((x) => x.SDA_DT === y);
    const cur = Number((dayOf(d) || {}).SA_AMT_TTL) || 0;
    const prev = Number((dayOf(p) || {}).SA_AMT_TTL) || 0;
    let delivery = 0;
    for (const [ch, v] of Object.entries((s.channelDays || {})[d] || {})) if (ch !== '포스') delivery += Number(v && v.amount) || 0;
    const net = Math.max(0, cur - delivery);
    if (prev <= 0) continue; // 전년 매출이 없는 매장(신규 등)은 비교 제외
    const rate = (net - prev) / prev * 100;
    if (Math.abs(rate) < THRESHOLD) continue;
    list.push({ name: b.name, manager: b.manager, region: b.region, cur, delivery, net, prev, rate: Math.round(rate * 10) / 10 });
  }
  list.sort((a, b) => a.rate - b.rate);
  out.days[d] = { prevDate: p, stores: list };
}
fs.writeFileSync(path.join(ROOT, 'data', 'daily-spike.json'), JSON.stringify(out));
const y = ymdAdd(today, -1);
console.log(`일별 변동 요약 저장: 어제(${y}) ${out.days[y].stores.length}개 매장 (±${THRESHOLD}% 이상), ${DAYS}일치`);
