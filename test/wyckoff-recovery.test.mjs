import test from 'node:test'
import assert from 'node:assert/strict'
import {wyckoffRecoveryScenario,withWyckoffRecoveries} from '../src/wyckoff-recovery.mjs'

function fixture(){
  const bars=[{open:10,low:9.8,high:10.4,close:10.3,volumeShares:500},{open:10.2,low:10,high:10.5,close:10.4,volumeShares:400},{open:10.3,low:10.2,high:10.8,close:10.7,volumeShares:800}].map((b,i)=>({...b,timestamp:1700000000000+i*3600000}))
  const setup={type:'LPS',direction:1,index:0,timestamp:bars[0].timestamp,confirmedIndex:0,confirmedAt:bars[0].timestamp,rangeId:1,lower:9,upper:10,invalidation:9.5,projection:13}
  const timeline=bars.map((b,i)=>({index:i,timestamp:b.timestamp,ready:true,phase:'D',direction:1,range:{id:1,lower:9,upper:10},events:i===0?[setup]:[],evidence:{excursion:null,test:null,breakout:{...setup,direction:1},retest:setup}}))
  return {bars,timeline,events:[setup],ranges:[],latest:timeline.at(-1)}
}
test('低量反弹仍等待；量价同时恢复后才确认，不回填',()=>{
  const a=fixture();assert.equal(wyckoffRecoveryScenario(a,0).status,'watch');assert.equal(wyckoffRecoveryScenario(a,1).status,'watch')
  const s=wyckoffRecoveryScenario(a,2);assert.equal(s.status,'candidate');assert.equal(s.confirmedIndex,2);assert.equal(s.confirmationEvent.parentConfirmedIndex,0)
  const wrapped=withWyckoffRecoveries(a);assert.equal(wrapped.events.at(-1).confirmedIndex,2);assert.equal(a.events.length,1)
  assert.equal(withWyckoffRecoveries({...a,bars:a.bars.slice(0,2),timeline:a.timeline.slice(0,2)}).events.length,1)
})
test('已失效的支撑不因后来反弹重新确认；缺失成交量不能确认',()=>{
  const a=fixture();a.bars[1].close=9.4
  assert.equal(wyckoffRecoveryScenario(a,2).status,'watch')
  const missing=fixture();missing.bars[2].volumeShares=null
  assert.equal(wyckoffRecoveryScenario(missing,2).status,'watch')
})
test('确认后剩余盈亏空间不足或日线偏弱时保持观察',()=>{
  const a=fixture();assert.equal(wyckoffRecoveryScenario(a,2,{ready:true,direction:-1,phase:'D'}).status,'watch')
  a.timeline[0].events[0].projection=11
  assert.equal(wyckoffRecoveryScenario(a,2).status,'watch')
})
test('偏弱反测采用对称收盘与量能确认，不生成做空交易',()=>{
  const a=fixture();a.bars=a.bars.map(b=>({...b,open:25-b.open,close:25-b.close,high:25-b.low,low:25-b.high}))
  a.timeline=a.timeline.map(s=>({...s,direction:-1,range:{id:1,lower:15,upper:16},evidence:{excursion:null,test:null,breakout:{direction:-1},retest:null},events:s.events.map(e=>({...e,type:'LPSY',direction:-1,lower:15,upper:16,invalidation:15.5,projection:12}))}))
  const s=wyckoffRecoveryScenario(a,2);assert.equal(s.status,'candidate');assert.equal(s.direction,-1);assert.ok(s.target<s.reference)
})
