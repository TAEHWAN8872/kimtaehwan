// 이번 달 1일~어제 누적 매출 (올해 vs 작년 같은 날짜) 요약 파일 — API 호출 없음
// - 현황판 '가맹점 매출 성장' 화면의 좌(25년)/우(26년) 비교 카드용
// - 매장별 일자별 SA_AMT_TTL(전체 매출, 배달 포함)을 저장 → 화면에서 원하는 매장만 합산
// - 오늘은 진행 중이라 제외하고 '어제'까지만 (매달 1일에는 지난달 1일~말일)
const fs = require('fs');
const path = require('path');
const { kstDateString } = require('./lib');

const ROOT = path.join(__dirname, '..');
const live = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'live-daily.json'), 'utf8'));

const today = kstDateString(0);           // 예: 20261209
const base = kstDateString(-1);           // 어제 (예: 20261208)
const yyyy = base.slice(0, 4), mm = base.slice(4, 6), dd = +base.slice(6, 8);
const lastY = String(+yyyy - 1);
const norm = (n) => String(n || '').replace(/\s+/g, '').replace('복호두', '');

const out = { updatedAt: new Date().toISOString(), today, base, month: +mm, thisYear: +yyyy, lastYear: +lastY, days: dd, stores: {} };
for (const s of Object.values(live.STORES || {})) {
  const name = norm(s.name);
  if (!name) continue;
  const byDay = {};
  (s.days || []).forEach((r) => { byDay[r.SDA_DT] = Number(r.SA_AMT_TTL) || 0; });
  const cur = [], prev = [];
  for (let d = 1; d <= dd; d++) {
    const dStr = String(d).padStart(2, '0');
    cur.push(byDay[yyyy + mm + dStr] || 0);
    prev.push(byDay[lastY + mm + dStr] || 0);
  }
  const old = out.stores[name];
  if (old) { // 같은 이름(코드 변경 등)은 합산
    old.cur = old.cur.map((v, i) => v + cur[i]); old.prev = old.prev.map((v, i) => v + prev[i]);
  } else out.stores[name] = { cur, prev };
}
fs.writeFileSync(path.join(ROOT, 'data', 'growth-mtd.json'), JSON.stringify(out));
console.log(`growth-mtd: ${yyyy}.${mm}.01~${dd}일, 매장 ${Object.keys(out.stores).length}개`);
