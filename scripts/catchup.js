// scripts/catchup.js
// ─────────────────────────────────────────────────────────────────────────────
// [2026-11-24] PC 꺼짐 대비 "지난 날짜 자동 채우기"
//
// 배경: 11/23부터 tpay가 GitHub 서버(해외 IP)의 접속을 403으로 막아서, 갱신 작업을
// 회사 PC(self-hosted runner)에서 돌리게 됐다. 그런데 daily-update.js는 "오늘"만
// 갱신하기 때문에, PC가 저녁에 꺼지면 그날 마감까지의 매출이, 주말 내내 꺼지면
// 토·일 데이터가 통째로 빠진 채 남는다.
//
// 동작: 하루에 한 번(그날 첫 실행 때) 마지막으로 채운 날짜 다음날 ~ 어제까지를
// 전 매장 다시 조회해서 아래 데이터를 채운다. 오늘 이미 채웠으면 바로 종료(호출 0회).
//   1) 일별 확정 매출(REQ_CODE 4)      → data/live-daily.json STORES[code].days
//   2) 채널별 매출(REQ_CODE 3 주문)    → data/live-daily.json STORES[code].channelDays
//   3) 상품별 매출(REQ_CODE 6 품목)    → data/product-daily.json STORES[code].rows
//   4) 시간대별 매출                    → data/hour/*.json (hour-backfill.js 재사용)
// 다른 항목(todayRaw 등)은 절대 지우지 않고 해당 날짜만 교체한다.
//
// 실패가 많으면(10% 초과) 완료 표시를 하지 않아서, 다음 회차(1시간 뒤)에 자동으로
// 다시 시도한다. 기록: data/catchup-state.json
//
// 환경변수
//   TPAY_TOKEN          (필수)
//   CATCHUP_MAX_DAYS    (선택, 기본 7 — 한 번에 거슬러 올라갈 최대 일수. 연휴 대비)
//   CATCHUP_FORCE=1     (선택, 오늘 이미 했어도 다시 실행)
//   CATCHUP_START/END   (선택, yyyymmdd — 직접 구간 지정. 지정하면 기록과 상관없이 실행)
// ─────────────────────────────────────────────────────────────────────────────
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const {
  kstDateString,
  addDaysYmd,
  sleep,
  fetchOneStoreRange,
  fetchOneStoreRealtimeWithOrders,
  aggregateOrdersToChannelDays,
  fetchOneStoreOrderDetail,
  aggregateOrderDetailToProducts,
} = require('./lib');

const DATA_DIR = path.join(__dirname, '..', 'data');
const LIVE_PATH = path.join(DATA_DIR, 'live-daily.json');
const PRODUCT_PATH = path.join(DATA_DIR, 'product-daily.json');
const STORE_MAP_PATH = path.join(DATA_DIR, 'store-map.json');
const STATE_PATH = path.join(DATA_DIR, 'catchup-state.json');

const MAX_DAYS = Math.max(1, Number(process.env.CATCHUP_MAX_DAYS || 7));
const CALL_DELAY_MS = 250; // 호출 사이 쉬는 시간 (tpay 누적 호출량 제한 대비)
const FAIL_RATE_LIMIT = 0.1; // 실패 비율이 이보다 크면 완료 표시 안 함 → 다음 회차 재시도

function listDates(start, end) {
  const out = [];
  let d = start;
  while (d <= end) { out.push(d); d = addDaysYmd(d, 1); }
  return out;
}
function readJson(p, fallback) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fallback; }
}
function writeJsonAtomic(p, obj) {
  fs.writeFileSync(p + '.tmp', JSON.stringify(obj));
  fs.renameSync(p + '.tmp', p);
}

async function main() {
  const token = process.env.TPAY_TOKEN;
  if (!token) throw new Error('TPAY_TOKEN 환경변수가 없습니다.');

  const yesterday = kstDateString(-1);
  const state = readJson(STATE_PATH, {});
  let start, end;

  if (process.env.CATCHUP_START && process.env.CATCHUP_END) {
    start = process.env.CATCHUP_START; end = process.env.CATCHUP_END;
  } else {
    if (state.lastDone && state.lastDone >= yesterday && process.env.CATCHUP_FORCE !== '1') {
      console.log(`지난 날짜 채우기: 이미 ${state.lastDone}까지 완료 — 건너뜀 (API 호출 없음)`);
      return;
    }
    end = yesterday;
    start = state.lastDone ? addDaysYmd(state.lastDone, 1) : yesterday;
    const minStart = addDaysYmd(yesterday, -(MAX_DAYS - 1));
    if (start < minStart) start = minStart;
    if (start > end) start = end;
  }
  const dates = listDates(start, end);
  // [2026-12-07] 마감(정산)은 하루 늦게 하는 매장이 있어서, 정산 매출(REQ_CODE 4)만 최근 3일을 매번 다시 받는다.
  // (REQ4는 매장당 1번 호출로 구간 전체를 받으므로 호출 수는 늘지 않음. 주문·품목은 새 날짜만)
  const SETTLE_RECHECK_DAYS = Number(process.env.CATCHUP_SETTLE_RECHECK_DAYS || 3);
  const recheckFrom = addDaysYmd(end, -(SETTLE_RECHECK_DAYS - 1));
  const settleStart = (process.env.CATCHUP_START ? start : (recheckFrom < start ? recheckFrom : start));
  const storeMap = readJson(STORE_MAP_PATH, []); // [[name, code], ...]
  console.log(`지난 날짜 채우기 시작: 주문·품목 ${start} ~ ${end} (${dates.length}일), 정산 재확인 ${settleStart} ~ ${end}, 매장 ${storeMap.length}개`);

  const live = readJson(LIVE_PATH, { STORES: {} });
  const prod = readJson(PRODUCT_PATH, { STORES: {} });
  live.STORES = live.STORES || {};
  prod.STORES = prod.STORES || {};

  let calls = 0, fails = 0;
  const failLog = [];
  const inRange = (d) => d >= settleStart && d <= end;

  for (let i = 0; i < storeMap.length; i++) {
    const [name, code] = storeMap[i];

    // 1) 일별 확정 매출 — 매장당 1번 호출로 구간 전체
    const r = await fetchOneStoreRange(token, code, settleStart, end); calls++;
    const prevL = live.STORES[code] || { name, days: [] };
    if (r.error) {
      fails++; failLog.push(`${code}(${name}) 일별: ${r.error}`);
    } else {
      const had = (prevL.days || []).some((d) => inRange(d.SDA_DT));
      // 안전장치: 기존에 값이 있었는데 새로 받은 게 비어 있으면 덮어쓰지 않음
      if (r.days.length || !had) {
        const kept = (prevL.days || []).filter((d) => !inRange(d.SDA_DT));
        live.STORES[code] = { ...prevL, name: prevL.name || name, days: [...kept, ...r.days] };
      }
      if (r.partialError) { fails++; failLog.push(`${code}(${name}) 일별 일부: ${r.partialError}`); }
    }
    await sleep(CALL_DELAY_MS);

    // 2)·3) 날짜별: 주문(채널별) + 품목(상품별)
    for (const date of dates) {
      const o = await fetchOneStoreRealtimeWithOrders(token, code, date); calls++;
      if (o.error) {
        fails++; failLog.push(`${code}(${name}) ${date} 채널: ${o.error}`);
      } else if (o.orders && o.orders.length) {
        const ch = aggregateOrdersToChannelDays(o.orders)[date];
        if (ch) {
          const cur = live.STORES[code] || { name, days: [] };
          live.STORES[code] = { ...cur, channelDays: { ...(cur.channelDays || {}), [date]: ch } };
        }
      }
      await sleep(CALL_DELAY_MS);

      const dt = await fetchOneStoreOrderDetail(token, code, date); calls++;
      if (dt.error) {
        fails++; failLog.push(`${code}(${name}) ${date} 상품: ${dt.error}`);
      } else {
        const rows = aggregateOrderDetailToProducts(dt.rows).map((x) => [x.SDA_DT, x.CMDT_NM, x.SDC_QTY, x.SDC_AMT_TTL]);
        const prevP = prod.STORES[code] || { name, rows: [] };
        const oldSum = (prevP.rows || []).filter((x) => x[0] === date).reduce((a, x) => a + (Number(x[3]) || 0), 0);
        const newSum = rows.reduce((a, x) => a + (Number(x[3]) || 0), 0);
        // 안전장치: 기존 값이 있는데 새 응답이 비었거나 기존의 90% 미만이면(속도제한으로 일부만 온 경우) 유지
        if (!(oldSum > 0 && newSum < oldSum * 0.9)) {
          const kept = (prevP.rows || []).filter((x) => x[0] !== date);
          prod.STORES[code] = { ...prevP, name: prevP.name || name, rows: [...kept, ...rows] };
        }
      }
      await sleep(CALL_DELAY_MS);
    }
    if ((i + 1) % 20 === 0) console.log(`  … ${i + 1}/${storeMap.length}개 매장 처리 (실패 ${fails}건)`);
  }

  live.updatedAt = new Date().toISOString();
  prod.updatedAt = new Date().toISOString();
  writeJsonAtomic(LIVE_PATH, live);
  writeJsonAtomic(PRODUCT_PATH, prod);
  console.log(`일별·채널·상품 채우기 완료: 호출 ${calls}회 / 실패 ${fails}건`);
  if (failLog.length) console.log('실패 내역(최대 20개):\n' + failLog.slice(0, 20).join('\n'));

  // 4) 시간대별 — 기존 hour-backfill.js를 같은 구간으로 실행 (자동 재실행 체인은 끔)
  // 바로 이어서 호출하면 tpay 속도제한으로 품목상세가 거의 빈 채로 와서(11/24 품목없음 99%) 잠깐 쉬고 시작
  const COOLDOWN = Number(process.env.CATCHUP_HOUR_COOLDOWN_MS || 60000);
  console.log(`시간대별 채우기 전 ${COOLDOWN / 1000}초 쉬어갑니다 (속도제한 완화)...`);
  await sleep(COOLDOWN);
  const env = { ...process.env, HOUR_BACKFILL_START: start, HOUR_BACKFILL_END: end, HOUR_BACKFILL_STORE_CODES: '', HOUR_BACKFILL_FAIL_ON_BAD: '1' };
  delete env.GITHUB_OUTPUT;
  const h = spawnSync(process.execPath, [path.join(__dirname, 'hour-backfill.js')], { env, stdio: 'inherit' });
  const hourOk = h.status === 0;

  // 완료 기록: 실패가 적고 시간대별도 정상 종료됐을 때만
  const failRate = calls ? fails / calls : 1;
  // 같은 구간을 하루에 계속 재시도하면 매 실행이 5~9분씩 걸리므로 최대 3번까지만 시도하고 완료 처리
  const attempts = (state.pendingEnd === end ? (state.attempts || 0) : 0) + 1;
  const giveUp = attempts >= 3;
  if ((failRate <= FAIL_RATE_LIMIT && hourOk || giveUp) && !(process.env.CATCHUP_START && process.env.CATCHUP_END)) {
    if (giveUp && !(failRate <= FAIL_RATE_LIMIT && hourOk)) console.log(`⚠️ ${attempts}번 시도해도 일부 부실 — 더 재시도하지 않고 완료 처리합니다 (기존 값은 그대로 유지됨)`);
    writeJsonAtomic(STATE_PATH, { lastDone: end, lastRange: `${start}~${end}`, updatedAt: new Date().toISOString() });
    console.log(`✅ 지난 날짜 채우기 완료: ${start} ~ ${end} (다음 채우기는 내일 첫 실행 때)`);
  } else if (process.env.CATCHUP_START && process.env.CATCHUP_END) {
    console.log(`수동 구간 채우기 끝 (${start} ~ ${end}, 실패율 ${(failRate * 100).toFixed(1)}%) — 기록은 바꾸지 않음`);
  } else {
    writeJsonAtomic(STATE_PATH, { ...state, pendingEnd: end, attempts, updatedAt: new Date().toISOString() });
    console.log(`⚠️ 실패율 ${(failRate * 100).toFixed(1)}%${hourOk ? '' : ' / 시간대별 부실·오류'} — 완료 표시 안 함, 다음 회차에 다시 시도합니다 (${attempts}/3).`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
