import {analyzeWyckoff} from './wyckoff-structure.mjs'

// 独立研究版本保留旧模型的特征语义。只复用过去波幅与成交量基准，
// 箱体、事件、阶段和失效由本状态机决定，不读取旧模型分数或未来收益。
export const WYCKOFF_CYCLE_VERSION = 'wyckoff-cycle-v2'
const finite = Number.isFinite
const snapshot = event => event ? {...event} : null
const quantile=(values,p)=>{const a=[...values].sort((x,y)=>x-y),t=(a.length-1)*p,i=Math.floor(t);return a[i]+(a[Math.ceil(t)]-a[i])*(t-i)}

/** 连续几根碰到同一侧只算一次到访，不能把单向下跌框成横盘。 */
export function wyckoffRangeCandidate(past,atr){
  if(past.length<24||!(atr>0))return null
  const lower=quantile(past.map(b=>b.low),.12),upper=quantile(past.map(b=>b.high),.88),width=upper-lower
  if(width<2*atr||width>12*atr)return null
  const travel=past.slice(1).reduce((s,b,j)=>s+Math.abs(b.close-past[j].close),0)
  if(travel===0||Math.abs(past[past.length-1].close-past[0].close)/travel>.4)return null
  const visits={lower:0,upper:0};let lastSide=null,lastTouch=-100
  for(let j=0;j<past.length;j++){
    const b=past[j],low=b.low<=lower+.4*atr,high=b.high>=upper-.4*atr
    if(low===high)continue
    const side=low?'lower':'upper'
    if(side!==lastSide&&j-lastTouch>=2){visits[side]++;lastSide=side}
    lastTouch=j
  }
  return visits.lower>=2&&visits.upper>=2?{lower,upper,visits}:null
}

export function analyzeWyckoffCycle(rows, options={}) {
  return refineWyckoffCycle(analyzeWyckoff(rows,options),options)
}

// 研究回放已经算过旧几何时复用结果；此函数不修改输入。
export function refineWyckoffCycle(base,{lookback=48}={}) {
  if(!Number.isSafeInteger(lookback)||lookback<24||lookback>240)throw Error('WYCKOFF_LOOKBACK')
  const {bars}=base,events=[],timeline=[],ranges=[]
  let box=null,stopping=null,stopSequence=null,lastEnd=-1000
  for(let i=0;i<bars.length;i++){
    const b=bars[i],previous=bars[i-1],source=base.timeline[i],x=base.features[i]
    const atr=x[3]*b.close,volumeRatio=x[4],spread=b.high-b.low,location=x[6],emitted=[],ready=source.ready&&i>=lookback+20
    const emit=(type,direction,anchor=i,extra={})=>{
      const e={type,direction,index:anchor,timestamp:bars[anchor].timestamp,confirmedIndex:i,confirmedAt:b.timestamp,
        ...(box?{rangeId:box.id,lower:box.lower,upper:box.upper}:{}),...extra}
      events.push(e);emitted.push(e);return e
    }
    if(box&&(box.phase==='failed'||i-box.confirmedIndex>=160)){emit('RangeEnded',0,i,{price:b.close});box=null;lastEnd=i}
    for(const e of source.events)if(['SC','BC'].includes(e.type)&&!box){
      const prior=bars.slice(Math.max(0,i-20),i)
      if(e.direction>0?b.low>Math.min(...prior.map(r=>r.low)):b.high<Math.max(...prior.map(r=>r.high)))continue
      stopping=emit(e.type,e.direction,i,{price:e.price,volume:b.volumeShares,spread})
      stopSequence={climax:stopping,rally:null,test:null,extremeIndex:i,extreme:e.direction>0?b.high:b.low}
    }
    if(stopSequence&&ready&&i>stopSequence.climax.confirmedIndex&&i-stopSequence.climax.confirmedIndex<=30){
      const q=stopSequence,e=q.climax,d=e.direction
      if(d>0?b.high>q.extreme:b.low<q.extreme){q.extreme=d>0?b.high:b.low;q.extremeIndex=i}
      if(!q.rally&&i>q.extremeIndex&&(d>0?q.extreme-e.price>=2*atr&&q.extreme-b.close>=.5*atr:e.price-q.extreme>=2*atr&&b.close-q.extreme>=.5*atr)){
        q.rally=emit('AR',d,q.extremeIndex,{price:q.extreme,parentConfirmedIndex:e.confirmedIndex})
      }else if(q.rally&&!q.test&&i>q.rally.confirmedIndex&&finite(e.volume)&&e.volume>0&&finite(b.volumeShares)&&b.volumeShares<e.volume*.85&&spread<e.spread*.85){
        const revisited=d>0?b.low>=e.price-.25*atr&&b.low<=e.price+.75*atr&&b.close>previous.close:
          b.high<=e.price+.25*atr&&b.high>=e.price-.75*atr&&b.close<previous.close
        if(revisited)q.test=emit('ST',d,i,{price:d>0?b.low:b.high,parentConfirmedIndex:q.rally.confirmedIndex,volumeContraction:b.volumeShares/e.volume})
      }
    }
    const candidate=!box&&ready&&i-lastEnd>=8?wyckoffRangeCandidate(bars.slice(i-lookback,i),atr):null
    if(candidate){
      box={id:b.timestamp,lower:candidate.lower,upper:candidate.upper,confirmedAt:b.timestamp,
        confirmedIndex:i,phase:'B',direction:0,excursion:null,breakout:null,
        test:null,retest:null,pendingLow:null,pendingHigh:null,inside:0,outside:0,broken:0,unconfirmedAbove:0,unconfirmedBelow:0}
      ranges.push({id:box.id,lower:box.lower,upper:box.upper,confirmedAt:b.timestamp,confirmedIndex:i,visits:candidate.visits})
      emit('TR',0,i,{price:b.close})
    }
    if(box&&ready&&atr>0){
      const {lower:S,upper:R}=box,width=R-S
      const clearEvidence=()=>{box.excursion=null;box.breakout=null;box.test=null;box.retest=null;box.pendingLow=null;box.pendingHigh=null;box.broken=0;box.outside=0}
      let revoked=false
      const setup=box.retest??box.test??box.excursion
      if(setup&&((setup.direction>0&&b.close<setup.invalidation)||(setup.direction<0&&b.close>setup.invalidation))){
        emit('SetupFailed',-setup.direction,i,{price:b.close});clearEvidence();box.phase='B';box.direction=0;revoked=true
      }else if(box.breakout){
        const d=box.breakout.direction,back=d>0?b.close<R-.15*atr:b.close>S+.15*atr
        box.broken=back?box.broken+1:0
        if(box.broken>=2){emit('BreakoutFailed',-d,i,{price:b.close});clearEvidence();box.phase='B';box.direction=0;revoked=true}
      }
      // 已离开箱体后重新进入，也必须撤销延续判断；不能永久锁在 E 阶段。
      if(!revoked&&box.phase==='E'){
        box.inside=b.close>=S&&b.close<=R?box.inside+1:0
        if(box.inside>=2){emit('RangeReentered',0,i,{price:b.close});clearEvidence();box.phase='B';box.direction=0;revoked=true}
      }
      // 没有成交量确认的持续离区只结束箱体，不伪装成已确认突破。
      box.unconfirmedAbove=b.close>R+.5*atr?box.unconfirmedAbove+1:0
      box.unconfirmedBelow=b.close<S-.5*atr?box.unconfirmedBelow+1:0
      if(!box.breakout&&(box.unconfirmedAbove>=3||box.unconfirmedBelow>=3)){
        emit('UnconfirmedExit',0,i,{price:b.close});clearEvidence();box.phase='failed';box.direction=0;revoked=true
      }
      if(!revoked&&box.phase!=='E'){
        if(box.pendingLow&&(i-box.pendingLow.index>3||b.low<S-1.5*atr))box.pendingLow=null
        if(box.pendingHigh&&(i-box.pendingHigh.index>3||b.high>R+1.5*atr))box.pendingHigh=null
        if(b.low<S-.05*atr&&b.low>=S-1.5*atr&&(!box.pendingLow||b.low<box.pendingLow.low))box.pendingLow={index:i,low:b.low,volume:b.volumeShares,spread}
        if(b.high>R+.05*atr&&b.high<=R+1.5*atr&&(!box.pendingHigh||b.high>box.pendingHigh.high))box.pendingHigh={index:i,high:b.high,volume:b.volumeShares,spread}
        const spring=box.pendingLow&&b.close>S+.05*atr&&location>=.55
        const upthrust=box.pendingHigh&&b.close<R-.05*atr&&location<=.45
        // OHLC 无法说明同根先后越过两侧的顺序，不能将它强行归入单边阶段。
        const ambiguous=b.low<S-.05*atr&&b.high>R+.05*atr||spring&&upthrust
        let newExcursion=false
        if(ambiguous){box.pendingLow=null;box.pendingHigh=null}
        else if(spring&&(!box.excursion||box.excursion.direction<0||i-box.excursion.confirmedIndex>=8)){
          const p=box.pendingLow;clearEvidence()
          box.excursion=emit('Spring',1,p.index,{price:p.low,volume:p.volume,spread:p.spread,invalidation:p.low-.25*atr,recovery:b.close})
          box.phase='C';box.direction=1;newExcursion=true
        }else if(upthrust&&(!box.excursion||box.excursion.direction>0||i-box.excursion.confirmedIndex>=8)){
          const p=box.pendingHigh;clearEvidence()
          box.excursion=emit('UTAD',-1,p.index,{price:p.high,volume:p.volume,spread:p.spread,invalidation:p.high+.25*atr,recovery:b.close})
          box.phase='C';box.direction=-1;newExcursion=true
        }
        if(!ambiguous&&!newExcursion&&box.excursion&&!box.breakout&&!box.test){
          const e=box.excursion,d=e.direction,age=i-e.confirmedIndex
          // 必须先离开测试区域，再出现更高低点/更低高点和收盘转向。
          const reaction=bars.slice(e.confirmedIndex+1,i)
          const travelled=d>0?reaction.some(r=>r.high>e.recovery+.5*atr):reaction.some(r=>r.low<e.recovery-.5*atr)
          const priceTest=d>0?b.low>e.price+.05*atr&&b.low<=S+.75*atr&&b.close>S&&b.close>previous.close&&location>=.55:
            b.high<e.price-.05*atr&&b.high>=R-.75*atr&&b.close<R&&b.close<previous.close&&location<=.45
          const lowerEffort=finite(e.volume)&&e.volume>0&&finite(b.volumeShares)&&b.volumeShares<e.volume*.85&&volumeRatio!==null&&volumeRatio<1.1&&spread<e.spread*.85
          if(age>=2&&age<=16&&travelled&&priceTest&&lowerEffort){
            box.test=emit(d>0?'Test':'DemandTest',d,i,{price:b.close,parentConfirmedIndex:e.confirmedIndex,
              invalidation:e.invalidation,volume:b.volumeShares,volumeContraction:b.volumeShares/e.volume})
          }
        }
        // 无 Spring 的吸筹/派发也允许直接确认突破，不人为补造 C 阶段。
        if(!ambiguous&&!newExcursion&&!box.breakout&&i>box.confirmedIndex&&volumeRatio!==null&&volumeRatio>=1.2&&spread>=atr){
          const up=b.close>R+.15*atr&&previous.close<=R+.15*atr&&location>=.65&&b.close>b.open&&b.close>previous.close
          const down=b.close<S-.15*atr&&previous.close>=S-.15*atr&&location<=.35&&b.close<b.open&&b.close<previous.close
          if(up||down){const d=up?1:-1;box.excursion=null;box.test=null;box.retest=null
            box.breakout=emit(up?'SOS':'SOW',d,i,{price:b.close,volume:b.volumeShares,spread,
              invalidation:d>0?R-.8*atr:S+.8*atr,projection:d>0?R+width:S-width})
            box.phase='D';box.direction=d;box.broken=0
          }
        }
        if(!ambiguous&&!newExcursion&&box.breakout&&!box.retest){
          const e=box.breakout,d=e.direction,age=i-e.confirmedIndex,boundary=d>0?R:S
          const turn=d>0?b.close>previous.close&&location>=.6:b.close<previous.close&&location<=.4
          const touch=d>0?b.low>=R-.8*atr&&b.low<=R+.6*atr&&b.close>=R+.05*atr:
            b.high<=S+.8*atr&&b.high>=S-.6*atr&&b.close<=S-.05*atr
          const reactions=bars.slice(e.confirmedIndex+1,i+1)
          const pulledBack=d>0?reactions.some(r=>r.close<bars[e.confirmedIndex].close):reactions.some(r=>r.close>bars[e.confirmedIndex].close)
          if(age>=2&&age<=20&&pulledBack&&touch&&turn&&finite(e.volume)&&e.volume>0&&finite(b.volumeShares)&&b.volumeShares<e.volume*.85&&volumeRatio!==null&&volumeRatio<1.1&&spread<e.spread){
            box.retest=emit(d>0?'LPS':'LPSY',d,i,{price:b.close,parentConfirmedIndex:e.confirmedIndex,
              invalidation:d>0?Math.min(b.low,boundary)-.25*atr:Math.max(b.high,boundary)+.25*atr,
              projection:e.projection,volume:b.volumeShares,volumeContraction:b.volumeShares/e.volume})
          }
        }
        if(box.breakout){
          const d=box.breakout.direction,outside=d>0?b.close>R+.5*atr:b.close<S-.5*atr
          box.outside=outside?box.outside+1:0
          if(box.outside>=3&&(d>0?b.close>=R+.5*width:b.close<=S-.5*width)){
            box.phase='E';emit(d>0?'Markup':'Markdown',d,i,{price:b.close})
          }
        }
      }
    }
    const activeStopping = !box && stopping && i - stopping.confirmedIndex <= 20
    const regime = box
      ? (box.direction > 0 ? 'accumulation' : box.direction < 0 ? 'distribution' : 'neutral')
      : activeStopping
        ? (stopping.direction > 0 ? 'stopping_down' : 'stopping_up')
        : 'neutral'
    const state={index:i,timestamp:b.timestamp,ready,phase:box?.phase??(activeStopping?'A':'unknown'),
      direction:box?.direction??0,regime,range:box?{id:box.id,lower:box.lower,upper:box.upper,confirmedAt:box.confirmedAt,regime}:null,
      events:emitted,volumeAvailable:source.volumeAvailable,atr:atr>0?atr:null,
      evidence:box?{excursion:snapshot(box.excursion),test:snapshot(box.test),breakout:snapshot(box.breakout),retest:snapshot(box.retest)}:null}
    timeline.push(state)
  }
  return {version:WYCKOFF_CYCLE_VERSION,bars,events,ranges,timeline,latest:timeline[timeline.length-1]??null}
}

/** 条件走势是可撤销的结构假设；不把箱体高度当 P&F 计数或校准价格预测。 */
export function wyckoffCycleScenario(analysis,index=analysis.bars.length-1,dailyContext=null){
  const state=analysis.timeline[index],bar=analysis.bars[index]
  if(!state||!bar||!state.ready)return {status:'warmup',reason:'历史不足，等待区间与量价结构形成',scenarios:[]}
  if(!state.range||state.phase==='failed')return {status:'watch',reason:state.phase==='failed'?'原区间已失效，等待新结构':'尚未确认交易区间',scenarios:[]}
  const {lower,upper}=state.range,{excursion,test,breakout,retest}=state.evidence,width=upper-lower,direction=state.direction
  const confirmed=retest??test,anchor=confirmed??breakout??excursion
  const bias=direction>0?'up':direction<0?'down':'neutral'
  const invalidation=anchor?.invalidation??null
  const target=direction>0?(breakout?upper+width:upper):direction<0?(breakout?lower-width:lower):null
  const risk=direction>0?bar.close-invalidation:invalidation-bar.close,reward=direction>0?target-bar.close:bar.close-target
  const rewardRisk=anchor&&risk>0&&reward>0?reward/risk:null
  const blocked=dailyContext&&(dailyContext.ready!==true||direction>0&&dailyContext.direction<0&&['D','E'].includes(dailyContext.phase))
  const active=!blocked&&confirmed&&invalidation>0&&target>0&&rewardRisk>=1.5&&index-confirmed.confirmedIndex<=3
  const phase=state.phase
  return {status:active?'candidate':'watch',bias,direction,phase,range:state.range,reference:bar.close,
    type:confirmed?.type??null,confirmedIndex:confirmed?.confirmedIndex??null,invalidation,target:target>0?target:null,rewardRisk,
    reason:blocked?'完整日线不足或日线偏弱，当前小时结构暂不形成偏强方案':active?(direction>0?'已确认低量回测和收盘转强，观察支撑能否保持':'已确认低量回测和收盘转弱，观察阻力是否继续有效'):
      breakout?'突破方向已出现，等待低量回踩和收盘转向确认':excursion?'破位收回仍是候选，等待反向回测及成交量进一步收缩':'区间方向未确认，继续观察两侧边界',
    targetKind:'range_geometry',probability:null,horizon:null,
    scenarios:[
      {direction:1,status:direction>0?(active?'confirmed':'watch'):'alternative',trigger:upper,
        invalidation:direction>0?invalidation:lower,target:upper+width,
        condition:direction>0&&excursion&&!breakout?'测试低点保持且收盘转强；越过箱顶后再观察延续':'收盘放量越过箱顶，随后低量回踩站稳'},
      {direction:-1,status:direction<0?(active?'confirmed':'watch'):'alternative',trigger:lower,
        invalidation:direction<0?invalidation:upper,target:lower-width>0?lower-width:null,
        condition:direction<0&&excursion&&!breakout?'测试高点受阻且收盘转弱；跌破箱底后再观察延续':'收盘放量跌破箱底，随后低量反弹受阻'},
    ]}
}
