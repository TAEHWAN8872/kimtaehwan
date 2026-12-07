// 마감(정산, REQ_CODE 4) 매출이 0원/없음인 매장·날짜를 실시간 주문(REQ_CODE 3) 합계로 채운다. (API 호출 없음)
// - 매장이 포스 마감을 안 하면 정산 데이터가 0원 줄로 와서 현황판 합계가 포스 프로그램보다 적게 나왔다.
//   (2026-12-01~05: 하루 7~10개 점포, 화정점은 매일 0원)
// - 실시간 주문 합계는 data/live-daily.json STORES[code].channelDays[날짜] 에 이미 모여 있으므로 그 값을 쓴다.
// - 채운 줄은 SRC:'RT' 로 표시 → 현황판에서 "미마감(실시간으로 채움)" 표시에 사용.
// - 나중에 마감 데이터(0원보다 큰 값)가 들어오면 catchup.js가 그 줄을 정산값으로 교체한다(SRC 표시 없어짐).
// - 오늘 날짜는 daily-update.js가 실시간으로 계산하므로 건드리지 않는다.
const fs = require('fs');
const path = require('path');
const { kstDateString } = require('./lib');

const LIVE_PATH = path.join(__dirname, '..', 'data', 'live-daily.json');
const live = JSON.parse(fs.readFileSync(LIVE_PATH, 'utf8'));
const today = kstDateString(0);
let filled = 0, cleared = 0;
const byDate = {};

for (const [code, s] of Object.entries(live.STORES || {})) {
  if (!s || s.error) continue;
  const days = s.days || [];
  const idx = {};
  days.forEach((d) => { idx[d.SDA_DT] = d; });
  for (const [ymd, chMap] of Object.entries(s.channelDays || {})) {
    if (ymd >= today) continue;
    let amt = 0, on = 0;
    for (const [ch, v] of Object.entries(chMap || {})) {
      const a = Number(v && v.amount) || 0;
      amt += a; if (ch !== '포스') on += a;
    }
    if (amt <= 0) continue;
    const cur = idx[ymd];
    if (cur && Number(cur.SA_AMT_TTL) > 0 && cur.SRC !== 'RT') continue; // 정산값 있으면 그대로
    if (cur && cur.SRC === 'RT' && cur.SA_AMT_TTL === amt) continue;
    if (cur) Object.assign(cur, { SA_AMT_TTL: amt, SA_ON_AMT: on, SRC: 'RT' });
    else { const d = { SDA_DT: ymd, STR_NO: code, STR_NM: s.name, SA_AMT_TTL: amt, SA_ON_AMT: on, SRC: 'RT' }; days.push(d); idx[ymd] = d; }
    filled++; byDate[ymd] = (byDate[ymd] || 0) + 1;
  }
  // 정산값이 들어왔는데 SRC 표시가 남은 경우 정리 (정산 레코드에는 SA_RL_AMT 등이 함께 있음)
  days.forEach((d) => { if (d.SRC === 'RT' && d.SA_RL_AMT > 0) { delete d.SRC; cleared++; } });
  days.sort((a, b) => (a.SDA_DT < b.SDA_DT ? -1 : a.SDA_DT > b.SDA_DT ? 1 : 0));
  s.days = days;
}
fs.writeFileSync(LIVE_PATH, JSON.stringify(live));
const recent = Object.keys(byDate).sort().slice(-7).map((d) => `${d.slice(4)}:${byDate[d]}`).join(' ');
console.log(`실시간으로 채운 매장·날짜 ${filled}건 (최근: ${recent || '없음'}), 정산값으로 바뀐 표시 정리 ${cleared}건`);
