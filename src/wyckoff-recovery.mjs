import {wyckoffCycleScenario} from './wyckoff-cycle.mjs'

// 低量回测后再等一根真实转强/转弱K线，区分抛压收缩和需求消失。
// 固定观察3根，只在第一次满足条件的收盘确认，不回填到测试低点。
const setupTypes=['Test','LPS','DemandTest','LPSY']
function confirmationAt(analysis,setup,index){
  const anchor=analysis.bars[setup.confirmedIndex],d=setup.direction
  if(!(anchor.volumeShares>0))return null
  for(let k=setup.confirmedIndex+1;k<=index;k++){
    const b=analysis.bars[k],state=analysis.timeline[k]
    if(state.range?.id!==setup.rangeId||state.direction!==d||state.phase==='failed')return null
    if(d>0?b.close<=setup.invalidation:b.close>=setup.invalidation)return null
    const loc=b.high===b.low?.5:(b.close-b.low)/(b.high-b.low)
    const price=d>0?b.close>anchor.high&&b.close>b.open&&loc>=.6:b.close<anchor.low&&b.close<b.open&&loc<=.4
    if(price&&b.volumeShares>anchor.volumeShares)return k
  }
  return null
}

export function wyckoffRecoveryScenario(analysis,index=analysis.bars.length-1,dailyContext=null){
  const base=wyckoffCycleScenario(analysis,index,dailyContext),state=analysis.timeline[index],bar=analysis.bars[index]
  if(!state?.ready||!state.range||state.phase==='failed')return base
  const candidates=analysis.timeline.slice(Math.max(0,index-3),index).flatMap(s=>s.events).filter(e=>setupTypes.includes(e.type)&&e.rangeId===state.range.id).reverse()
  for(const setup of candidates){
    if(confirmationAt(analysis,setup,index)!==index)continue
    const d=setup.direction,target=setup.projection??(d>0?setup.upper:setup.lower),invalidation=setup.invalidation
    const risk=d>0?bar.close-invalidation:invalidation-bar.close,reward=d>0?target-bar.close:bar.close-target
    const ratio=risk>0&&reward>0?reward/risk:null
    const blocked=dailyContext&&(dailyContext.ready!==true||d>0&&dailyContext.direction<0&&['D','E'].includes(dailyContext.phase))
    const qualified=!blocked&&target>0&&invalidation>0&&ratio>=1.5
    const event={...setup,type:['LPS','LPSY'].includes(setup.type)?'RetestConfirmed':'TestConfirmed',index:setup.confirmedIndex,timestamp:analysis.bars[setup.confirmedIndex].timestamp,
      confirmedIndex:index,confirmedAt:bar.timestamp,parentConfirmedIndex:setup.confirmedIndex,price:bar.close,
      volumeRecovery:bar.volumeShares/analysis.bars[setup.confirmedIndex].volumeShares}
    return {...base,status:qualified?'candidate':'watch',type:event.type,confirmedIndex:index,reference:bar.close,target,invalidation,rewardRisk:ratio,confirmationEvent:event,
      reason:blocked?'完整日线不足或日线偏弱，暂缓形成偏强方案':qualified?(d>0?'低量回测后量能恢复，收盘越过测试K线高点':'低量回测后量能恢复，收盘跌破测试K线低点'):'已经确认转向，但剩余目标空间不足',
      scenarios:base.scenarios.map(s=>({...s,status:s.direction===d&&qualified?'confirmed':s.direction===d?'watch':'alternative'}))}
  }
  return {...base,status:'watch',reason:base.status==='candidate'?'低量回测已出现，等待3根内量能恢复并收盘越过测试K线边界':base.reason,
    scenarios:base.scenarios.map(s=>({...s,status:s.status==='confirmed'?'watch':s.status}))}
}

export function withWyckoffRecoveries(analysis){
  const confirmations=[]
  for(let i=0;i<analysis.bars.length;i++){
    const s=wyckoffRecoveryScenario(analysis,i)
    if(s.confirmationEvent)confirmations.push(s.confirmationEvent)
  }
  const byIndex=new Map(confirmations.map(e=>[e.confirmedIndex,e]))
  const timeline=analysis.timeline.map(s=>byIndex.has(s.index)?{...s,events:[...s.events,byIndex.get(s.index)]}:s)
  return {...analysis,events:[...analysis.events,...confirmations].sort((a,b)=>a.confirmedIndex-b.confirmedIndex),timeline,latest:timeline.at(-1)??null}
}
