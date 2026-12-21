"""주간업무보고 데이터 만들기 — 매출 현황판 데이터(live-daily.json, index.html의 data26/data25)에서 계산.
사용: python3 weekly_data.py 2026-11-30 [담당자이름]  → weekly_<시작일>.json
- 주차: 월~일 7일 (시작일 = 월요일)
- 전년 동기간: 52주 전 같은 요일 7일 (예: 2026-11-30~12-06 → 2025-12-01~12-07)
- 당월: 주의 마지막 날(일요일)이 속한 달. 당월 목표 = 전년 같은 달 매출 × 1.05
- 월 누적: 해당 월 1일 ~ 이번 주 일요일, 전년도 같은 날짜와 비교 → res['cum'] (1~2p와 4p 뒤 누적 상세에 씀)
- 매출: 정산 매출(SA_AMT_TTL), 정산 0원은 실시간 주문 합계로 채운 값(SRC:'RT') 포함
"""
import json, sys, re, datetime as dt
import os
REPO=os.environ.get('REPO', os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')))  # 저장소 루트 (tools/weekly-report/ 기준 두 단계 위)
start=dt.date.fromisoformat(sys.argv[1]); end=start+dt.timedelta(6)
pstart=start-dt.timedelta(364); pend=pstart+dt.timedelta(6)
html=open(f'{REPO}/index.html',encoding='utf-8').read()
dec=json.JSONDecoder()
d26,_=dec.raw_decode(html,html.index('const data26=')+13)
d25,_=dec.raw_decode(html,html.index('const data25=')+13)
live=json.load(open(f'{REPO}/data/live-daily.json',encoding='utf-8'))
norm=lambda n:re.sub(r'\s+','',str(n or '')).replace('복호두','')
info={norm(b['name']):b for b in d26}
m25={norm(b['name']):b['months'] for b in d25}
ymd=lambda d:d.strftime('%Y%m%d')
def wk(s,a,b):
    A,B=ymd(a),ymd(b); t=0; days=0
    for d in s.get('days') or []:
        if A<=d['SDA_DT']<=B and (d.get('SA_AMT_TTL') or 0)>0: t+=d['SA_AMT_TTL']; days+=1
    return t,days
mon=end.month-1
# 상품별(품목) 데이터로 답례품·사이드·배달 매출 계산
prod=json.load(open(f'{REPO}/data/product-daily.json',encoding='utf-8'))
catmap=json.load(open(f'{REPO}/data/product-category.json',encoding='utf-8')).get('map',{})
def kind(nm):
    if '답례품' in nm: return 'gift'
    c=catmap.get(nm)
    if c=='사이드': return 'side'
    if c=='배달매니저': return 'delivery'
    return None
def mix(code,a,b):
    A,B=ymd(a),ymd(b); o={'gift':0,'side':0,'delivery':0,'giftQty':0,'walnutQty':0,'walnutAmt':0,'byDay':{},'topGift':{}}
    for r in (prod['STORES'].get(code) or {}).get('rows') or []:
        if A<=r[0]<=B:
            k=kind(r[1]); amt=r[3] or 0; q=r[2] or 0
            o['byDay'][r[0]]=o['byDay'].get(r[0],0)+amt
            if k: o[k]+=amt
            if k=='gift': o['giftQty']+=q; o['topGift'][r[1]]=o['topGift'].get(r[1],0)+q
            if catmap.get(r[1])=='호두과자' or re.match(r'^20개입|^NEW|호두과자$',r[1]): o['walnutQty']+=q; o['walnutAmt']+=amt
    return o
def build_stores(a,b,pa,pb):
    out=[]
    for code,s in live['STORES'].items():
        if not s or s.get('error'): continue
        k=norm(s.get('name')); bi=info.get(k)
        cur,cd=wk(s,a,b); prev,pd=wk(s,pa,pb)
        mc=mix(code,a,b); mp=mix(code,pa,pb)
        if not bi and not cur and not prev: continue
        out.append(dict(name=(bi['name'] if bi else s.get('name')), manager=(bi['manager'] if bi else '(폐점·미배정)'),
            region=(bi['region'] if bi else '기타'), cur=cur, curDays=cd, prev=prev, prevDays=pd,
            prevMonth=(m25.get(k,[0]*12)[mon] if bi else 0), active26=bool(bi), mixCur=mc, mixPrev=mp))
    return out
stores=build_stores(start,end,pstart,pend)
def agg(rows):
    cur=sum(r['cur'] for r in rows); prev=sum(r['prev'] for r in rows)
    n26=sum(1 for r in rows if r['cur']>0); n25=sum(1 for r in rows if r['prev']>0)
    target=round(sum(r['prevMonth'] for r in rows if r['active26'])*1.05)
    return dict(cur=cur, prev=prev, diff=cur-prev, rate=(cur-prev)/prev*100 if prev else None,
        n26=n26, n25=n25, avg=round(cur/n26) if n26 else 0, avgPrev=round(prev/n25) if n25 else 0,
        target=target, progress=cur/target*100 if target else None,
        newStores=[r['name'] for r in rows if r['cur']>0 and r['prev']==0],
        goneStores=[r['name'] for r in rows if r['prev']>0 and r['cur']==0],
        mixCur={k:sum(r['mixCur'][k] for r in rows) for k in ('gift','side','delivery','giftQty','walnutQty')},
        mixPrev={k:sum(r['mixPrev'][k] for r in rows) for k in ('gift','side','delivery','giftQty','walnutQty')})
def regions(rows):
    out=[]
    for rg in sorted({r['region'] for r in rows}):
        a=agg([r for r in rows if r['region']==rg]); a['region']=rg; out.append(a)
    return sorted(out,key=lambda x:-x['cur'])
wno=((end.day-1)//7)+1  # 당월 몇 주차인지 (일요일 기준)
# 월 누적: 해당 월 1일 ~ 이번 주 일요일. 전년 동기간은 전년도 같은 날짜(예: 26.12.1~12.20 ↔ 25.12.1~12.20)
cstart=end.replace(day=1)
def ly(d):
    try: return d.replace(year=d.year-1)
    except ValueError: return d.replace(year=d.year-1, day=28)  # 2/29
cpstart=ly(cstart); cpend=ly(end)
def managers_of(rows_all):
    out={}
    for m in sorted({r['manager'] for r in rows_all if r['active26']}):
        rows=[r for r in rows_all if r['manager']==m]
        a=agg(rows); a['regions']=regions(rows)
        a['stores']=sorted([dict(name=r['name'],region=r['region'],cur=r['cur'],prev=r['prev'],days=r['curDays'],prevDays=r['prevDays'],delivery=r['mixCur']['delivery'],mc={k:v for k,v in r['mixCur'].items()},mp={k:v for k,v in r['mixPrev'].items()},target=round(r['prevMonth']*1.05),rate=(r['cur']-r['prev'])/r['prev']*100 if r['prev'] else None) for r in rows],key=lambda x:-x['cur'])
        out[m]=a
    return out
res=dict(week=dict(start=str(start),end=str(end),prevStart=str(pstart),prevEnd=str(pend),month=end.month,
          label=f"{end.month}월 {wno}주차", weekNo=wno),
         total=agg([r for r in stores]), regions=regions([r for r in stores if r['active26']]),
         managers=managers_of(stores))
# 월 누적(1일~): 1+2주차, 1+2+3주차 ... — 1~2p와 4p 지역별 매장 상세 뒤 누적 표에 씀
if cstart!=start:  # 누적 기간이 금주와 다를 때만 (월요일이 1일인 1주차는 누적 = 금주)
    cs=build_stores(cstart,end,cpstart,cpend)
    res['cum']=dict(start=str(cstart),end=str(end),prevStart=str(cpstart),prevEnd=str(cpend),weeks=wno,
        label='+'.join(str(i) for i in range(1,wno+1))+'주차 누적', managers=managers_of(cs),
        total=agg(cs), regions=regions([r for r in cs if r['active26']]))  # 1~2p(전체·담당자 현황)는 누적 기준
json.dump(res,open(os.environ.get('OUT', f'weekly_{start}.json'),'w'),ensure_ascii=False,indent=1)
t=res['total']; print(res['week']); print({k:t[k] for k in ('cur','prev','rate','n26','n25','avg','target','progress')}, t['newStores'][:10])
for m,a in res['managers'].items(): print(m,a['n26'],a['cur'],a['target'],round(a['progress'] or 0,1),round(a['rate'] or 0,1),a['newStores'])
if 'cum' in res:
    print(res['cum']['label'],res['cum']['start'],'~',res['cum']['end'])
    for m,a in res['cum']['managers'].items(): print(' 누적',m,a['cur'],round(a['progress'] or 0,1),round(a['rate'] or 0,1))
