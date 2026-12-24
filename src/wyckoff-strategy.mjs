// 固定、可解释的研究规则，不自动下单。
// 样本缺少完整历史交易限制，后续观察不冒充可执行的交易盈亏。
export function wyckoffResearchPlan(analysis,index=analysis.bars.length-1,dailyContext=null){
  const b=analysis.bars[index],state=analysis.timeline[index],x=analysis.features[index]
  if(!b||!state?.ready)return {status:'warmup',reason:'历史不足，等待结构形成'}
  if(state.phase==='failed'||state.direction<0)return {status:'watch',reason:state.phase==='failed'?'原结构已失效':'检测到偏弱结构，观察下破风险',range:state.range}
  const event=[...state.events].reverse().find(e=>['Test','LPS'].includes(e.type))
  if(!event)return {status:'watch',reason:state.phase==='failed'?'原结构已失效':state.direction<0?'检测到偏弱结构，观察下破风险':'等待缩量测试或突破后的回测确认',range:state.range}
  const atr=x[3]*b.close
  const spring=[...analysis.events].reverse().find(e=>e.type==='Spring'&&e.confirmedIndex<=index&&e.confirmedIndex>=index-12&&e.rangeId===state.range?.id)
  const invalidation=event.invalidation??(spring?.price??b.low)-.25*atr
  const target=event.type==='LPS'?event.projection:event.upper
  const risk=b.close-invalidation,reward=target-b.close,ratio=reward/risk
  if(!(invalidation>0&&risk>.1*atr&&risk<=6*atr&&reward>0&&ratio>=1.5))return {status:'watch',reason:'已确认事件，但到结构目标的空间不足或失效距离过大',range:state.range}
  if(dailyContext&&dailyContext.ready!==true)return {status:'watch',reason:'已收盘日线历史不足，暂缓形成60分钟观察方案',range:state.range,blockedSetupType:event.type,dailyContext}
  if(dailyContext?.ready&&dailyContext.direction<0&&['D','E'].includes(dailyContext.phase))return {
    status:'watch',reason:'日线仍处于已确认的偏弱阶段，本次 60 分钟偏强信号暂不形成观察方案',range:state.range,blockedSetupType:event.type,dailyContext}
  return {status:'candidate',type:event.type,confirmedIndex:index,confirmedAt:b.timestamp,
    reference:b.close,invalidation,target,rewardRisk:ratio,
    entryCondition:'本根收盘确认后观察下一根；开盘已低于失效价或高于量度参考位则取消',
    reason:event.type==='Test'?'下破收回后缩量回测，观察能否维持箱体支撑':'放量越过箱体后缩量回踩，观察原阻力能否转为支撑',range:state.range,dailyContext}
}

/** 离线后续观察从确认后的下一根开盘开始，不按信号最低价成交。 */
export function observeWyckoffPlan(bars,plan,horizon){
  if(!Array.isArray(bars)||plan?.status!=='candidate'||!Number.isSafeInteger(plan.confirmedIndex)||plan.confirmedIndex<0||![5,10,20].includes(horizon)||!Number.isFinite(plan.invalidation)||!Number.isFinite(plan.target)||plan.invalidation<=0||plan.target<=plan.invalidation)return null
  const start=plan.confirmedIndex+1,end=plan.confirmedIndex+horizon
  if(end>=bars.length)return null
  const future=bars.slice(start,end+1)
  // 仅观察真实且已完成的输入，不用缺失值、未收盘K线生成后续成绩。
  if(!Number.isFinite(bars[plan.confirmedIndex]?.timestamp)||future.some((b,j)=>!b||b.isFinal===false||![b.open,b.high,b.low,b.close,b.timestamp].every(Number.isFinite)||b.low<=0||b.low>Math.min(b.open,b.close)||b.high<Math.max(b.open,b.close)||b.timestamp<=bars[start+j-1].timestamp))return null
  const entry=future[0].open
  if(entry<=plan.invalidation||entry>=plan.target)return {status:'cancelled_gap',horizon}
  let firstTouch='neither'
  for(const b of future){
    if(b.open<=plan.invalidation){firstTouch='lower';break}
    if(b.open>=plan.target){firstTouch='upper';break}
    const upper=b.high>=plan.target,lower=b.low<=plan.invalidation
    if(upper&&lower){firstTouch='ambiguous';break}
    if(upper||lower){firstTouch=upper?'upper':'lower';break}
  }
  return {status:'observed',horizon,entry,firstTouch,
    forwardReturn:future[future.length-1].close/entry-1,
    maxFavourable:Math.max(...future.map(b=>b.high))/entry-1,
    maxAdverse:Math.min(...future.map(b=>b.low))/entry-1,
    endTradeDate:future[future.length-1].tradeDate}
}
