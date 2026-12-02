// 신메뉴 판매량 요약 파일 만들기 (API 호출 없음 — 위에서 갱신된 data/product-daily.json 재사용)
// product-daily.json은 77MB라 현황판 첫 화면에서 매번 받기엔 너무 커서,
// LIVE 매출 서브탭 줄 오른쪽 "신메뉴 판매량" 칩용으로 작은 파일(data/new-menu.json)을 따로 만든다.
// 새 신메뉴가 나오면 아래 NEW_MENUS에 한 줄 추가하면 된다.
const fs = require('fs');
const path = require('path');

// keyword: 상품명(공백 무시)에 이 글자가 들어가면 같은 메뉴로 합산.
// 배달앱에서는 '멜팅 스노우볼(겨울한정)', '[크리스마스메뉴] 멜팅 스노우볼 (NEW)'처럼 이름이 달라서
// 포스 정식명(name)과 다른 이름은 '배달·기타 이름'으로 따로 집계한다.
const NEW_MENUS = [
  { name: '멜팅스노우볼', keyword: '멜팅', start: '20261201' },
];

const SRC = path.join(__dirname, '..', 'data', 'product-daily.json');
const OUT = path.join(__dirname, '..', 'data', 'new-menu.json');

const raw = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const menus = NEW_MENUS.map(({ name, keyword, start }) => {
  const stores = {};
  const variants = {}; // 정식명 외 이름 → 수량 (확인용)
  const kw = (keyword || name).replace(/\s+/g, '');
  for (const [code, st] of Object.entries(raw.STORES || {})) {
    for (const r of st.rows || []) {
      if (r[0] < start) continue;
      const pn = String(r[1] || '');
      if (!pn.replace(/\s+/g, '').includes(kw)) continue;
      const q = Number(r[2]) || 0, a = Number(r[3]) || 0;
      const o = stores[code] || (stores[code] = { name: st.name, days: {} });
      // [합계수량, 합계금액, 배달·기타이름 수량, 배달·기타이름 금액]
      const d = o.days[r[0]] || (o.days[r[0]] = [0, 0, 0, 0]);
      d[0] += q; d[1] += a;
      if (pn !== name) { d[2] += q; d[3] += a; variants[pn] = (variants[pn] || 0) + q; }
    }
  }
  return { name, keyword, start, stores, variants };
});
fs.writeFileSync(OUT, JSON.stringify({ updatedAt: new Date().toISOString(), sourceUpdatedAt: raw.updatedAt || null, menus }));
console.log('신메뉴 요약 저장: ' + menus.map((m) => `${m.name} 매장 ${Object.keys(m.stores).length}개`).join(', '));
