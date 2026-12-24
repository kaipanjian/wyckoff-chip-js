/** 裁剪不可变计算结果，不能暴露回放位置之后才确认的事件。 */
export function wyckoffReplayView(analysis,index){
  if(!analysis||!Number.isSafeInteger(index)||index<0||index>=analysis.bars.length)throw Error('WYCKOFF_REPLAY_POSITION')
  const end=index+1
  return {
    version:analysis.version,
    ...(analysis.period?{period:analysis.period}:{}),
    ...(analysis.minimumBars!=null?{minimumBars:analysis.minimumBars}:{}),
    ...(Array.isArray(analysis.featureNames)?{featureNames:analysis.featureNames}:{}),
    bars:analysis.bars.slice(0,end),
    ...(Array.isArray(analysis.features)?{features:analysis.features.slice(0,end)}:{}),
    timeline:analysis.timeline.slice(0,end),
    events:analysis.events.filter(e=>e.confirmedIndex<=index),
    ranges:analysis.ranges.filter(r=>r.confirmedIndex<=index),
    latest:analysis.timeline[index],
  }
}

/** 根据行情时间确认日线何时可用，不使用设备自然日期。 */
export function wyckoffDailyContext(dailyAnalysis,timestamp){
  if(!dailyAnalysis||!Number.isFinite(timestamp))return {ready:false,reason:'DAILY_HISTORY_UNAVAILABLE'}
  const bars=dailyAnalysis.bars;let index=-1
  // 日K时间可能只是日期锚点；完成时刻必须由行情owner或完整聚合提供。
  // 不按固定钟点、设备日期或周末规则猜测。也不跳过不可用的中间日线借用未来特征。
  for(let i=0;i<bars.length;i++){
    const bar=bars[i]
    if(!Number.isFinite(bar.availableAt)||bar.availableAt<bar.timestamp||bar.availableAt>timestamp)break
    index=i
  }
  if(index<0)return {ready:false,reason:'NO_COMPLETED_DAILY_BAR'}
  const state=dailyAnalysis.timeline[index],bar=bars[index]
  return {ready:state.ready,phase:state.phase,direction:state.direction,tradeDate:bar.tradeDate,knownAt:bar.availableAt,range:state.range}
}
