"""주간업무보고 데이터 만들기 — 매출 현황판 데이터(live-daily.json, index.html의 data26/data25)에서 계산.
사용: python3 weekly_data.py 2026-11-30 [담당자이름]  → weekly_<시작일>.json
- 주차: 월~일 7일 (시작일 = 월요일)
- 전년 동기간: 52주 전 같은 요일 7일 (예: 2026-11-30~12-06 → 2025-12-01~12-07)
- 당월: 주의 마지막 날(일요일)이 속한 달. 당월 목표 = 전년 같은 달 매출 × 1.05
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
stores=[]
for code,s in live['STORES'].items():
    if not s or s.get('error'): continue
    k=norm(s.get('name')); b=info.get(k)
    cur,cd=wk(s,start,end); prev,pd=wk(s,pstart,pend)
    mc=mix(code,start,end); mp=mix(code,pstart,pend)
    if not b and not cur and not prev: continue
    stores.append(dict(name=(b['name'] if b else s.get('name')), manager=(b['manager'] if b else '(폐점·미배정)'),
        region=(b['region'] if b else '기타'), cur=cur, curDays=cd, prev=prev, prevDays=pd,
        prevMonth=(m25.get(k,[0]*12)[mon] if b else 0), active26=bool(b), mixCur=mc, mixPrev=mp))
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
res=dict(week=dict(start=str(start),end=str(end),prevStart=str(pstart),prevEnd=str(pend),month=end.month,
          label=f"{end.month}월 {((end.day-1)//7)+1}주차"),
         total=agg([r for r in stores]), regions=regions([r for r in stores if r['active26']]),
         managers={})
for m in sorted({r['manager'] for r in stores if r['active26']}):
    rows=[r for r in stores if r['manager']==m]
    a=agg(rows); a['regions']=regions(rows)
    a['stores']=sorted([dict(name=r['name'],region=r['region'],cur=r['cur'],prev=r['prev'],days=r['curDays'],prevDays=r['prevDays'],delivery=r['mixCur']['delivery'],mc={k:v for k,v in r['mixCur'].items()},mp={k:v for k,v in r['mixPrev'].items()},target=round(r['prevMonth']*1.05),rate=(r['cur']-r['prev'])/r['prev']*100 if r['prev'] else None) for r in rows],key=lambda x:-x['cur'])
    res['managers'][m]=a
json.dump(res,open(os.environ.get('OUT', f'weekly_{start}.json'),'w'),ensure_ascii=False,indent=1)
t=res['total']; print(res['week']); print({k:t[k] for k in ('cur','prev','rate','n26','n25','avg','target','progress')}, t['newStores'][:10])
for m,a in res['managers'].items(): print(m,a['n26'],a['cur'],a['target'],round(a['progress'] or 0,1),round(a['rate'] or 0,1),a['newStores'])
