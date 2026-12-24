// 纯量价结构研究：事件只在确认当根追加。
// 更早的价格锚点不代表当时已经知道后续确认结果。
export const WYCKOFF_VERSION = 'wyckoff-structure-v2'
export const WYCKOFF_FEATURES = Object.freeze([
  'ret1','ret5','ret20','atrPct','volumeRatio','spreadAtr','closeLocation',
  'trend20Atr','efficiency20','downVolumeShare','supportDistanceAtr',
  'resistanceDistanceAtr','boxWidthAtr','boxAge','boxPosition','phase',
  'direction','sinceSpring','sinceStrength','recentTests','volumeMissing',
])
const avg = a => a.length ? a.reduce((s,x)=>s+x,0)/a.length : null
const clamp = (v,a,b) => Math.max(a,Math.min(b,v))
const quantile = (a,p) => {if(!a.length)return null;const x=[...a].sort((a,b)=>a-b),t=(x.length-1)*p,i=Math.floor(t);return x[i]+(x[Math.ceil(t)]-x[i])*(t-i)}
const valid = x => typeof x === 'number' && Number.isFinite(x)

export function normalizeWyckoffBars(rows) {
  if(!Array.isArray(rows)||rows.length>30000)throw Error('WYCKOFF_INVALID_WINDOW')
  let previous=-Infinity
  const output=[]
  for(let i=0;i<rows.length;i++){
    const r=rows[i]
    if(!r||typeof r!=='object')throw Error('WYCKOFF_INVALID_BAR')
    const timestamp=r.timestamp??r.tradeTime
    if(!valid(timestamp)||timestamp<=previous)throw Error('WYCKOFF_TIME_ORDER')
    previous=timestamp
    if(r.isFinal===false){if(i!==rows.length-1)throw Error('WYCKOFF_UNFINISHED_HISTORY');continue}
    const {open,high,low,close}=r
    if(![open,high,low,close].every(valid)||low<=0||low>Math.min(open,close)||high<Math.max(open,close))throw Error('WYCKOFF_INVALID_OHLC')
    const volume=r.volumeShares??null
    if(volume!==null&&(!valid(volume)||volume<0))throw Error('WYCKOFF_INVALID_VOLUME')
    if(r.availableAt!==undefined&&(!valid(r.availableAt)||r.availableAt<timestamp))throw Error('WYCKOFF_INVALID_AVAILABILITY')
    output.push({timestamp,tradeDate:r.tradeDate??null,open,high,low,close,volumeShares:volume,...(r.availableAt===undefined?{}:{availableAt:r.availableAt})})
  }
  return output
}

/** 距离均由此前的真实波幅标准化，不猜测交易日历或收盘时刻。 */
export function analyzeWyckoff(rows, options={}) {
  const bars=normalizeWyckoffBars(rows),lookback=options.lookback??48,warmup=Math.max(lookback+20,34)
  if(!Number.isSafeInteger(lookback)||lookback<24||lookback>240)throw Error('WYCKOFF_LOOKBACK')
  const events=[],timeline=[],features=[],ranges=[],trueRanges=[]
  let box=null,lastEnd=-1000,sc=null,bc=null,pendingLow=null,pendingHigh=null
  const phaseValue={unknown:0,A:1,B:2,C:3,D:4,E:5,failed:-1}
  for(let i=0;i<bars.length;i++){
    const b=bars[i],prev=bars[i-1],past=bars.slice(Math.max(0,i-lookback),i)
    const tr=Math.max(b.high-b.low,prev?Math.abs(b.high-prev.close):0,prev?Math.abs(b.low-prev.close):0)
    // 当前事件只与本根开始之前已经观察到的波动水平比较。
    const atr=avg(trueRanges.slice(-14)),v20=bars.slice(Math.max(0,i-20),i).map(x=>x.volumeShares).filter(valid)
    const minuteSlot=x=>Math.floor(x.timestamp/60000)%1440
    const sameSlot=bars.slice(Math.max(0,i-200),i).filter(x=>minuteSlot(x)===minuteSlot(b)).map(x=>x.volumeShares).filter(valid)
    const vbase=quantile(options.period!=='day'&&sameSlot.length>=8?sameSlot:v20,.5),vr=b.volumeShares!==null&&vbase>0?b.volumeShares/vbase:null
    const loc=b.high===b.low?.5:(b.close-b.low)/(b.high-b.low),spread=atr>0?(b.high-b.low)/atr:0
    const returnAt=n=>i>=n?Math.log(b.close/bars[i-n].close):0
    const changes=bars.slice(Math.max(0,i-20),i+1).map((x,j,a)=>j?Math.abs(x.close-a[j-1].close):0),travel=changes.reduce((a,b)=>a+b,0)
    const efficiency=i>=20&&travel>0?Math.abs(b.close-bars[i-20].close)/travel:0
    const emitted=[]
    const emit=(type,direction,anchor=i,extra={})=>{
      const event={type,direction,index:anchor,timestamp:bars[anchor].timestamp,confirmedIndex:i,confirmedAt:b.timestamp,...(box?{rangeId:box.id}:{}),...extra}
      events.push(event);emitted.push(event);return event
    }
    if(i>=warmup&&atr>0){
      const decline=(b.close-bars[i-20].close)/atr
      if(decline<-2&&vr!==null&&vr>=1.5&&spread>=1.2&&loc>=.5&&(!sc||i-sc.confirmedIndex>20))sc=emit('SC',1,i,{price:b.low})
      if(decline>2&&vr!==null&&vr>=1.5&&spread>=1.2&&loc<=.5&&(!bc||i-bc.confirmedIndex>20))bc=emit('BC',-1,i,{price:b.high})
      if(!box&&i-lastEnd>=8&&past.length===lookback){
        const lower=quantile(past.map(x=>x.low),.12),upper=quantile(past.map(x=>x.high),.88),width=upper-lower
        const lowerTouches=past.filter(x=>x.low<=lower+.4*atr).length,upperTouches=past.filter(x=>x.high>=upper-.4*atr).length
        const historyTravel=past.slice(1).reduce((s,x,j)=>s+Math.abs(x.close-past[j].close),0)
        const rangeEfficiency=historyTravel?Math.abs(past[past.length-1].close-past[0].close)/historyTravel:0
        if(width>=2*atr&&width<=12*atr&&rangeEfficiency<=.4&&lowerTouches>=3&&upperTouches>=3){
          const prior=bars[i-lookback-20],priorMove=prior?(past[0].close-prior.close)/atr:0,direction=Math.abs(priorMove)>=1?Math.sign(priorMove):0
          box={id:b.timestamp,startIndex:i-lookback,confirmedIndex:i,lower,upper,phase:'B',direction:-direction,
            spring:null,utad:null,strength:null,weakness:null,testCount:0,lastTest:-1000,lastLps:-1000,below:0,above:0}
          ranges.push({id:box.id,startIndex:box.startIndex,confirmedIndex:i,confirmedAt:b.timestamp,lower,upper})
          emit('TR',0,i,{lower,upper})
          // 完整箱体确认后才标记自然反弹或回落，不提前回填为已知信号。
          if(sc&&sc.confirmedIndex>=box.startIndex&&sc.confirmedIndex<i)emit('AR',1,i,{price:upper})
          else if(bc&&bc.confirmedIndex>=box.startIndex&&bc.confirmedIndex<i)emit('AR',-1,i,{price:lower})
        }
      }
      if(box){
        const {lower:S,upper:R}=box,width=R-S
        if(pendingLow&&(i-pendingLow.index>3||b.low<S-1.5*atr))pendingLow=null
        if(pendingHigh&&(i-pendingHigh.index>3||b.high>R+1.5*atr))pendingHigh=null
        if(box.phase!=='E'&&b.low<S-.05*atr&&b.low>=S-1.5*atr&&(!pendingLow||b.low<pendingLow.low))pendingLow={index:i,low:b.low}
        if(box.phase!=='E'&&b.high>R+.05*atr&&b.high<=R+1.5*atr&&(!pendingHigh||b.high>pendingHigh.high))pendingHigh={index:i,high:b.high}
        const springReady=pendingLow&&b.close>=S&&(!box.spring||i-box.spring.confirmedIndex>=8)&&box.phase!=='E'
        const utadReady=pendingHigh&&b.close<=R&&(!box.utad||i-box.utad.confirmedIndex>=8)&&box.phase!=='E'
        // 同根两侧收回无法由 OHLC 确定路径，不让代码执行顺序决定方向。
        const ambiguousBreak=springReady&&utadReady
        if(ambiguousBreak){pendingLow=null;pendingHigh=null}
        if(springReady&&!ambiguousBreak){
          box.spring=emit('Spring',1,pendingLow.index,{price:pendingLow.low,lower:S,upper:R});box.phase='C';box.direction=1;box.strength=null;box.weakness=null;pendingLow=null
        }
        if(utadReady&&!ambiguousBreak){
          box.utad=emit('UTAD',-1,pendingHigh.index,{price:pendingHigh.high,lower:S,upper:R});box.phase='C';box.direction=-1;box.strength=null;box.weakness=null;pendingHigh=null
        }
        if(box.phase==='C'&&box.direction===1&&box.spring&&i>box.spring.confirmedIndex&&i-box.spring.confirmedIndex<=12&&i-box.lastTest>=4&&b.low>=box.spring.price&&b.low<=S+.6*atr&&b.close>=S&&vr!==null&&vr<1.1&&spread<1.5){
          emit('Test',1,i,{price:b.low,lower:S,upper:R,invalidation:box.spring.price-.25*atr});box.lastTest=i;box.testCount++
        }else if(sc&&sc.confirmedIndex>=box.startIndex&&i>sc.confirmedIndex&&b.low<=S+.3*atr&&b.close>=S&&vr!==null&&vr<1&&i-box.lastTest>=8&&box.phase==='B'){
          emit('ST',1,i,{price:b.low,lower:S,upper:R});box.lastTest=i;box.testCount++
        }
        if(box.phase!=='E'&&b.close>R+.15*atr&&prev&&prev.close<=R+.15*atr&&vr!==null&&vr>=1.1&&loc>=.6){
          box.strength=emit('SOS',1,i,{price:b.close,lower:S,upper:R,volumeRatio:vr});box.weakness=null;box.phase='D';box.direction=1
        }
        if(box.phase!=='E'&&b.close<S-.15*atr&&prev&&prev.close>=S-.15*atr&&vr!==null&&vr>=1.1&&loc<=.4){
          box.weakness=emit('SOW',-1,i,{price:b.close,lower:S,upper:R,volumeRatio:vr});box.strength=null;box.phase='D';box.direction=-1
        }
        if(box.phase!=='E'&&box.strength&&i>box.strength.confirmedIndex&&i-box.strength.confirmedIndex<=16&&i-box.lastLps>=5&&b.low>=R-.8*atr&&b.low<=R+.5*atr&&b.close>=R&&vr!==null&&vr<=Math.max(1,box.strength.volumeRatio*.85)){
          emit('LPS',1,i,{price:b.close,lower:S,upper:R,invalidation:b.low-.25*atr,projection:R+width});box.lastLps=i;box.phase='D';box.direction=1
        }
        if(box.phase!=='E'&&box.weakness&&i>box.weakness.confirmedIndex&&i-box.weakness.confirmedIndex<=16&&i-box.lastLps>=5&&b.high<=S+.8*atr&&b.high>=S-.5*atr&&b.close<=S&&vr!==null&&vr<=Math.max(1,box.weakness.volumeRatio*.85)){
          emit('LPSY',-1,i,{price:b.close,lower:S,upper:R,invalidation:b.high+.25*atr,projection:S-width});box.lastLps=i;box.phase='D';box.direction=-1
        }
        box.below=b.close<S-.5*atr?box.below+1:0;box.above=b.close>R+.5*atr?box.above+1:0
        if(box.strength&&box.above>=3&&b.close>=R+.5*width&&box.phase!=='E'){box.phase='E';box.direction=1;emit('Markup',1,i,{price:b.close})}
        if(box.weakness&&box.below>=3&&b.close<=S-.5*width&&box.phase!=='E'){box.phase='E';box.direction=-1;emit('Markdown',-1,i,{price:b.close})}
        if((box.direction>=0&&box.below>=2)||(box.direction<=0&&box.above>=2)){
          emit('Invalidated',-box.direction,i,{price:b.close,lower:S,upper:R});box.phase='failed'
        }
      }
    }
    const down=bars.slice(Math.max(0,i-19),i+1).filter(x=>x.volumeShares!==null),total=down.reduce((s,x)=>s+x.volumeShares,0)
    const downShare=total>0?down.filter(x=>x.close<x.open).reduce((s,x)=>s+x.volumeShares,0)/total:null
    const stopping=(sc&&i-sc.confirmedIndex<=20)||(bc&&i-bc.confirmedIndex<=20)
    const state={index:i,timestamp:b.timestamp,phase:box?.phase??(stopping?'A':'unknown'),direction:box?.direction??0,
      range:box?{id:box.id,lower:box.lower,upper:box.upper,confirmedAt:bars[box.confirmedIndex].timestamp}:null,
      events:emitted,ready:i>=warmup&&atr>0,volumeAvailable:vr!==null}
    const x=[returnAt(1),returnAt(5),returnAt(20),atr>0?atr/b.close:0,vr,spread,loc,
      i>=20&&atr>0?(b.close-bars[i-20].close)/atr:0,efficiency,downShare,
      box&&atr>0?(b.close-box.lower)/atr:null,box&&atr>0?(box.upper-b.close)/atr:null,
      box&&atr>0?(box.upper-box.lower)/atr:null,box?i-box.confirmedIndex:null,
      box?(b.close-box.lower)/(box.upper-box.lower):null,phaseValue[state.phase],state.direction,
      box?.spring?clamp(i-box.spring.confirmedIndex,0,100):100,box?.strength?clamp(i-box.strength.confirmedIndex,0,100):100,
      box?.testCount??0,vr===null?1:0]
    features.push(x);timeline.push(state);trueRanges.push(tr)
    if(box&&(box.phase==='failed'||i-box.confirmedIndex>=160)){box=null;pendingLow=null;pendingHigh=null;lastEnd=i}
  }
  return {version:WYCKOFF_VERSION,featureNames:WYCKOFF_FEATURES,bars,events,ranges,timeline,features,
    latest:timeline[timeline.length-1]??null}
}

/** 离线标签与实时特征、决策路径分离，避免未来信息进入计算。 */
export function wyckoffBarrierLabel(bars,index,horizon,barrierAtr=1.5) {
  if(!Array.isArray(bars)||!Number.isSafeInteger(index)||!Number.isSafeInteger(horizon)||horizon<1||horizon>60||index<20||index+horizon>=bars.length||!valid(barrierAtr)||barrierAtr<=0)return null
  if(bars.slice(index-15,index+horizon+1).some(b=>!b||b.isFinal===false||![b.open,b.high,b.low,b.close].every(valid)||b.low<=0||b.low>Math.min(b.open,b.close)||b.high<Math.max(b.open,b.close)))return null
  const b=bars[index],tr=bars.slice(index-14,index).map((x,j)=>Math.max(x.high-x.low,Math.abs(x.high-bars[index-15+j].close),Math.abs(x.low-bars[index-15+j].close)))
  const distance=avg(tr)*barrierAtr,upper=b.close+distance,lower=b.close-distance
  if(!(distance>0&&lower>0))return null
  let label=0,ambiguous=false
  for(let j=index+1;j<=index+horizon;j++){
    // 开盘越障的先后已知；即使随后反向触及，也不能改判为同根路径不明。
    if(bars[j].open>=upper){label=1;break}
    if(bars[j].open<=lower){label=2;break}
    const up=bars[j].high>=upper,down=bars[j].low<=lower
    if(up&&down){ambiguous=true;break}
    if(up||down){label=up?1:2;break}
  }
  return {label:ambiguous?null:label,ambiguous,logReturn:Math.log(bars[index+horizon].close/b.close),
    endTimestamp:bars[index+horizon].timestamp,endTradeDate:bars[index+horizon].tradeDate,upper,lower,volatility:distance/barrierAtr/b.close}
}
