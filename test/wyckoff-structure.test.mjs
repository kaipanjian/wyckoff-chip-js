import test from 'node:test'
import assert from 'node:assert/strict'
import {analyzeWyckoff,normalizeWyckoffBars,wyckoffBarrierLabel,WYCKOFF_FEATURES} from '../src/wyckoff-structure.mjs'
function fixture(){
 const rows=Array.from({length:90},(_,i)=>{
  const close=i<20?14-i*.2:10+Math.sin((i-20)*Math.PI/5)*.6
  return {timestamp:1_700_000_000_000+i*3600000,tradeDate:`d${Math.floor(i/4)}`,open:close-.03,high:close+.12,low:close-.12,close,volumeShares:1000,isFinal:true}
 })
 const set=(i,low,high,close,volume)=>Object.assign(rows[i],{open:(low+high)/2,low,high,close,volumeShares:volume})
 set(75,9.05,9.8,9.7,1400);set(76,9.3,9.9,9.8,650)
 set(80,10.4,11.5,11.4,2000);set(81,10.8,11.4,11.1,1100);set(82,10.65,11.1,10.95,650)
 for(let i=83;i<90;i++)set(i,11.1+(i-83)*.1,11.6+(i-83)*.1,11.5+(i-83)*.1,1000)
 return rows
}
test('appending future bars cannot rewrite earlier features, stages or event confirmations',()=>{
 const rows=fixture(),full=analyzeWyckoff(rows,{period:'60m'})
 for(const end of [40,68,74,76,81,83,87]){
  const prefix=analyzeWyckoff(rows.slice(0,end),{period:'60m'})
  assert.deepEqual(prefix.features,full.features.slice(0,end));assert.deepEqual(prefix.timeline,full.timeline.slice(0,end))
  assert.deepEqual(prefix.events,full.events.filter(e=>e.confirmedIndex<end))
 }
 assert.equal(full.featureNames.length,WYCKOFF_FEATURES.length)
})
test('a range, false downside break, strength and lower-volume pullback create causal events',()=>{
 const result=analyzeWyckoff(fixture(),{period:'60m'}),types=result.events.map(e=>e.type)
 for(const t of ['TR','Spring','Test','SOS','LPS'])assert.ok(types.includes(t),`${t}: ${JSON.stringify(result.events)}`)
 for(const e of result.events)assert.ok(e.index<=e.confirmedIndex&&e.timestamp<=e.confirmedAt)
 const lps=result.events.find(e=>e.type==='LPS');assert.ok(lps.invalidation<lps.price)
})
test('the mirrored breakout identifies weakness and a supply retest rather than a long setup',()=>{
 const rows=fixture().map(b=>({...b,open:25-b.open,high:25-b.low,low:25-b.high,close:25-b.close})),events=analyzeWyckoff(rows,{period:'60m'}).events
 assert.ok(events.some(e=>e.type==='UTAD'));assert.ok(events.some(e=>e.type==='SOW'));assert.ok(events.some(e=>e.type==='LPSY'))
})

test('a new opposite false break clears old trend confirmations before any further pullback signal',()=>{
 const rows=fixture();Object.assign(rows[81],{open:10.7,low:10.4,high:11,close:10.6,volumeShares:1100})
 const events=analyzeWyckoff(rows,{period:'60m'}).events
 assert.ok(events.some(e=>e.type==='SOS'&&e.confirmedIndex===80))
 assert.ok(events.some(e=>e.type==='UTAD'&&e.confirmedIndex===81))
 assert.ok(!events.some(e=>e.type==='LPS'&&e.confirmedIndex>81))
 const mirrored=analyzeWyckoff(rows.map(b=>({...b,open:25-b.open,high:25-b.low,low:25-b.high,close:25-b.close})),{period:'60m'}).events
 assert.ok(mirrored.some(e=>e.type==='Spring'&&e.confirmedIndex===81))
 assert.ok(!mirrored.some(e=>e.type==='LPSY'&&e.confirmedIndex>81))
})
test('missing volume stays missing and cannot confirm a volume-based breakout',()=>{
 const r=analyzeWyckoff(fixture().map(b=>({...b,volumeShares:null})))
 assert.ok(r.features.every(x=>x[4]===null&&x.at(-1)===1));assert.ok(!r.events.some(e=>['SOS','LPS','SOW','LPSY','Test'].includes(e.type)))
})
test('forming bars are excluded and invalid time/order/OHLC are rejected',()=>{
 const rows=fixture();assert.equal(normalizeWyckoffBars([...rows,{...rows.at(-1),timestamp:rows.at(-1).timestamp+1,isFinal:false}]).length,rows.length)
 assert.throws(()=>normalizeWyckoffBars([rows[0],rows[0]]),/TIME_ORDER/)
 assert.throws(()=>normalizeWyckoffBars([{...rows[0],low:100}]),/OHLC/)
 assert.throws(()=>normalizeWyckoffBars([{...rows[0],isFinal:false},rows[1]]),/UNFINISHED/)
})
test('offline barrier labels flag unknown intrabar ordering and never enter feature computation',()=>{
 const rows=fixture(),i=70;rows[i+1]={...rows[i+1],low:5,high:15}
 const l=wyckoffBarrierLabel(rows,i,5);assert.equal(l.ambiguous,true);assert.equal(l.label,null)
 const before=analyzeWyckoff(rows.slice(0,i+1));rows[i+1].close=14
 assert.deepEqual(analyzeWyckoff(rows.slice(0,i+1)),before)
 assert.equal(wyckoffBarrierLabel(rows,rows.length-2,5),null)
})

test('a deeper excursion cancels the earlier shallow false-break anchor',()=>{
 const rows=fixture().slice(0,75),base=analyzeWyckoff(rows,{period:'60m'}),S=base.latest.range.lower,atr=base.features.at(-1)[3]*rows.at(-1).close
 const push=(low,high,close)=>rows.push({timestamp:rows.at(-1).timestamp+3600000,open:close,low,high,close,volumeShares:1000,isFinal:true})
 push(S-.3*atr,S+.1*atr,S-.1*atr)
 push(S-3*atr,S+.1*atr,S-.3*atr)
 push(S+.1*atr,S+.6*atr,S+.4*atr)
 assert.ok(!analyzeWyckoff(rows,{period:'60m'}).events.some(e=>e.type==='Spring'&&e.index===75))
 const mirrored=rows.map(b=>({...b,open:25-b.open,high:25-b.low,low:25-b.high,close:25-b.close}))
 assert.ok(!analyzeWyckoff(mirrored,{period:'60m'}).events.some(e=>e.type==='UTAD'&&e.index===75))
})

test('an outside bar cannot imply the ordering of two false breaks',()=>{
 const rows=fixture().slice(0,75),base=analyzeWyckoff(rows),{lower:S,upper:R}=base.latest.range,atr=base.features.at(-1)[3]*rows.at(-1).close
 rows.push({timestamp:rows.at(-1).timestamp+3600000,open:(S+R)/2,close:(S+R)/2,low:S-.3*atr,high:R+.3*atr,volumeShares:1000,isFinal:true})
 const result=analyzeWyckoff(rows)
 assert.ok(!result.latest.events.some(e=>['Spring','UTAD'].includes(e.type)))
 assert.equal(result.latest.direction,base.latest.direction)
})

test('the completed departure phase cannot fall back to a new pullback setup',()=>{
 const original=fixture(),base=analyzeWyckoff(original),departure=base.timeline.findIndex(s=>s.phase==='E')
 assert.ok(departure>=0)
 const rows=original.slice(0,departure+1),R=base.timeline[departure].range.upper,atr=base.features[departure][3]*rows.at(-1).close
 for(let j=0;j<6;j++)rows.push({timestamp:rows.at(-1).timestamp+3600000,open:R+.15*atr,close:R+.2*atr,low:R-.1*atr,high:R+.4*atr,volumeShares:650,isFinal:true})
 const result=analyzeWyckoff(rows)
 assert.ok(result.timeline.slice(departure).every(s=>s.phase==='E'))
 assert.ok(!result.events.some(e=>e.confirmedIndex>departure&&['LPS','SOS','Spring'].includes(e.type)))
})

test('barrier labels respect a known opening gap and reject invalid or forming observations',()=>{
 const rows=fixture(),index=70,initial=wyckoffBarrierLabel(rows,index,5)
 rows[index+1]={...rows[index+1],open:initial.upper+.1,close:initial.upper+.1,high:initial.upper+.3,low:initial.lower-.3}
 assert.equal(wyckoffBarrierLabel(rows,index,5).label,1)
 rows[index+1].open=initial.lower-.1;rows[index+1].close=initial.lower-.1
 assert.equal(wyckoffBarrierLabel(rows,index,5).label,2)
 rows[index+1].isFinal=false
 assert.equal(wyckoffBarrierLabel(rows,index,5),null)
 assert.equal(wyckoffBarrierLabel(fixture(),70.5,5),null)
 assert.equal(wyckoffBarrierLabel(fixture(),70,5,-1),null)
})

test('explicit availability metadata survives normalization and cannot predate its price anchor',()=>{
 const row=fixture()[0]
 assert.equal(normalizeWyckoffBars([{...row,availableAt:row.timestamp+1000}])[0].availableAt,row.timestamp+1000)
 assert.throws(()=>normalizeWyckoffBars([{...row,availableAt:row.timestamp-1}]),/AVAILABILITY/)
})
