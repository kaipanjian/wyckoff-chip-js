import test from 'node:test'
import assert from 'node:assert/strict'
import {analyzeWyckoffCycle,wyckoffCycleScenario,wyckoffRangeCandidate} from '../src/wyckoff-cycle.mjs'

function fixture(){
  const rows=Array.from({length:90},(_,i)=>{
    const close=i<20?14-i*.2:10+Math.sin((i-20)*Math.PI/5)*.6
    return {timestamp:1700000000000+i*3600000,tradeDate:`d${i}`,open:close-.03,high:close+.12,low:close-.12,close,volumeShares:1000,isFinal:true}
  })
  const set=(i,low,high,close,volume)=>Object.assign(rows[i],{open:(low+high)/2,low,high,close,volumeShares:volume})
  set(75,9.05,9.9,9.8,1400);set(76,9.7,10.3,10.1,1000);set(77,9.3,10.05,9.95,650)
  set(78,9.45,10.08,10.02,500)
  set(80,10.4,11.5,11.4,2000);set(81,10.8,11.4,11.1,1100);set(82,10.65,11.1,10.95,650)
  set(83,10.7,11.4,11.3,650)
  for(let i=84;i<90;i++)set(i,11.1+(i-84)*.1,11.6+(i-84)*.1,11.5+(i-84)*.1,1000)
  return rows
}
const mirror=rows=>rows.map(b=>({...b,open:25-b.open,high:25-b.low,low:25-b.high,close:25-b.close}))

test('单边下跌途中连续触碰两端不能当成多次箱体往返',()=>{
  const drift=Array.from({length:48},(_,i)=>{const close=12-i*.03+Math.sin(i)*.06;return {low:close-.12,high:close+.12,close}})
  assert.equal(wyckoffRangeCandidate(drift,.2),null)
  const a=analyzeWyckoffCycle(fixture());assert.ok(a.ranges.length)
  assert.ok(a.ranges.every(r=>r.visits.lower>=2&&r.visits.upper>=2))
})
test('停止趋势候选要先出现高潮、实际反弹和低量二次测试；自然反弹按回落后确认',()=>{
  const rows=Array.from({length:76},(_,i)=>{const c=14-i*.04;return {timestamp:1700000000000+i*3600000,open:c+.02,close:c,high:c+.1,low:c-.1,volumeShares:1000}})
  const set=(i,low,high,close,volume)=>Object.assign(rows[i],{open:(low+high)/2,low,high,close,volumeShares:volume})
  set(70,8.8,10.7,10.4,4000);set(71,10.3,11.2,11,1500);set(72,10.9,11.7,11.5,1300)
  set(73,10.8,11.5,11.2,1100);set(74,9,9.5,9.4,800);set(75,9.1,9.6,9.5,500)
  const a=analyzeWyckoffCycle(rows),sc=a.events.find(e=>e.type==='SC'),ar=a.events.find(e=>e.type==='AR'),st=a.events.find(e=>e.type==='ST')
  assert.ok(sc&&ar&&st,JSON.stringify(a.events));assert.ok(sc.confirmedIndex<ar.confirmedIndex&&ar.confirmedIndex<st.confirmedIndex)
  assert.ok(ar.index<ar.confirmedIndex);assert.ok(st.volumeContraction<.85)
  const before=analyzeWyckoffCycle(rows.slice(0,ar.confirmedIndex))
  assert.ok(!before.events.some(e=>e.type==='AR'))
  const mirrored=analyzeWyckoffCycle(mirror(rows))
  assert.ok(mirrored.events.some(e=>e.type==='BC'));assert.ok(mirrored.events.some(e=>e.type==='ST'&&e.direction<0))
})

test('未来追加不改写阶段、证据、确认事件和条件走势',()=>{
  const rows=fixture(),full=analyzeWyckoffCycle(rows)
  for(const end of [40,69,75,77,79,81,84,88]){
    const prefix=analyzeWyckoffCycle(rows.slice(0,end))
    assert.deepEqual(prefix.timeline,full.timeline.slice(0,end));assert.deepEqual(prefix.events,full.events.filter(e=>e.confirmedIndex<end))
    assert.deepEqual(wyckoffCycleScenario(prefix),wyckoffCycleScenario(full,end-1))
  }
})
test('量价回测必须先离开支撑区，再低量、更高低点并收盘转强；偏弱结构对称',()=>{
  const rows=fixture(),a=analyzeWyckoffCycle(rows),types=a.events.map(e=>e.type)
  for(const type of ['TR','Spring','Test','SOS','LPS','Markup'])assert.ok(types.includes(type),type+JSON.stringify(a.events))
  assert.ok(!a.events.some(e=>e.type==='LPS'&&e.confirmedIndex===82),'持续回落中不能提前确认支撑回测')
  const b=analyzeWyckoffCycle(mirror(rows))
  for(const type of ['UTAD','DemandTest','SOW','LPSY','Markdown'])assert.ok(b.events.some(e=>e.type===type),type)
  for(const type of ['Test','LPS']){
    const e=a.events.find(e=>e.type===type);assert.ok(e.volumeContraction<.85);assert.ok(e.parentConfirmedIndex<e.confirmedIndex)
  }
})
test('缺量不能完成测试；比均量低但比破位事件更大量也不能通过',()=>{
  const rows=fixture();rows[75].volumeShares=500
  assert.ok(!analyzeWyckoffCycle(rows).events.some(e=>e.type==='Test'))
  const missing=analyzeWyckoffCycle(fixture().map(b=>({...b,volumeShares:null})))
  assert.ok(!missing.events.some(e=>['Test','DemandTest','SOS','SOW','LPS','LPSY'].includes(e.type)))
})
test('没有 Spring 也可确认突破；不会补造 C 阶段或把中性箱体叫成吸筹',()=>{
  const rows=fixture();for(let i=75;i<=77;i++)rows[i]={...rows[70+i%5],timestamp:rows[i].timestamp,tradeDate:rows[i].tradeDate}
  const a=analyzeWyckoffCycle(rows)
  assert.equal(a.timeline[70].direction,0);assert.ok(a.events.some(e=>e.type==='SOS'));assert.ok(!a.events.some(e=>e.type==='Spring'))
})
test('双侧越界不推断先后；失效后清空旧证据；重返箱体撤销延续',()=>{
  const rows=fixture().slice(0,75),initial=analyzeWyckoffCycle(rows),{lower,upper}=initial.latest.range
  rows.push({...rows.at(-1),timestamp:rows.at(-1).timestamp+3600000,low:lower-.1,high:upper+.1,open:10,close:10})
  assert.ok(!analyzeWyckoffCycle(rows).latest.events.some(e=>['Spring','UTAD'].includes(e.type)))
  const departed=fixture(),a=analyzeWyckoffCycle(departed),e=a.timeline.findIndex(s=>s.phase==='E')
  assert.ok(e>0);departed.length=e+1
  for(let j=0;j<2;j++)departed.push({...departed.at(-1),timestamp:departed.at(-1).timestamp+3600000,open:upper-.1,close:upper-.2,low:upper-.3,high:upper,volumeShares:800})
  const last=analyzeWyckoffCycle(departed).latest
  assert.equal(last.direction,0);assert.equal(last.evidence.breakout,null);assert.equal(wyckoffCycleScenario(analyzeWyckoffCycle(departed)).status,'watch')
})
test('条件预测含两侧触发和失效，不捏造概率、时间路径或做空交易',()=>{
  const a=analyzeWyckoffCycle(fixture()),index=a.events.find(e=>e.type==='Test').confirmedIndex,s=wyckoffCycleScenario(a,index)
  assert.equal(s.status,'watch');assert.equal(s.scenarios.length,2);assert.equal(s.probability,null);assert.equal(s.horizon,null)
  assert.ok(s.target>s.reference&&s.reference>s.invalidation);assert.ok(s.rewardRisk<1.5)
  const moreSpace=structuredClone(a);moreSpace.timeline[index].range.upper=12
  assert.equal(wyckoffCycleScenario(moreSpace,index).status,'candidate')
  assert.equal(wyckoffCycleScenario(moreSpace,index,{ready:false}).status,'watch')
  assert.equal(wyckoffCycleScenario(moreSpace,index,{ready:true,direction:-1,phase:'D'}).status,'watch')
  assert.equal(wyckoffCycleScenario(moreSpace,index,{ready:true,direction:1,phase:'D'}).status,'candidate')
  assert.equal(s.confirmedIndex,index)
})
