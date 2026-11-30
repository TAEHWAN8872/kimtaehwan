// 신메뉴 판매량 요약 파일 만들기 (API 호출 없음 — 위에서 갱신된 data/product-daily.json 재사용)
// product-daily.json은 77MB라 현황판 첫 화면에서 매번 받기엔 너무 커서,
// LIVE 매출 서브탭 줄 오른쪽 "신메뉴 판매량" 칩용으로 작은 파일(data/new-menu.json)을 따로 만든다.
// 새 신메뉴가 나오면 아래 NEW_MENUS에 한 줄 추가하면 된다.
const fs = require('fs');
const path = require('path');

const NEW_MENUS = [
  { name: '멜팅스노우볼', start: '20261201' },
];

const SRC = path.join(__dirname, '..', 'data', 'product-daily.json');
const OUT = path.join(__dirname, '..', 'data', 'new-menu.json');

const raw = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const menus = NEW_MENUS.map(({ name, start }) => {
  const stores = {};
  for (const [code, st] of Object.entries(raw.STORES || {})) {
    for (const r of st.rows || []) {
      if (r[1] !== name || r[0] < start) continue;
      const o = stores[code] || (stores[code] = { name: st.name, days: {} });
      const d = o.days[r[0]] || (o.days[r[0]] = [0, 0]);
      d[0] += Number(r[2]) || 0;
      d[1] += Number(r[3]) || 0;
    }
  }
  return { name, start, stores };
});
fs.writeFileSync(OUT, JSON.stringify({ updatedAt: new Date().toISOString(), sourceUpdatedAt: raw.updatedAt || null, menus }));
console.log('신메뉴 요약 저장: ' + menus.map((m) => `${m.name} 매장 ${Object.keys(m.stores).length}개`).join(', '));
