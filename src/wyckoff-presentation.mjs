import {
  wyckoffDisplayPhase,
  wyckoffEventChartTag,
  wyckoffEventCode,
  wyckoffEventLabel,
  wyckoffEventTier,
  wyckoffEventTone,
  wyckoffPhaseTone,
  wyckoffRegimeLabel,
  wyckoffRegimeTone,
} from './wyckoff-labels.mjs';
import {wyckoffPeriodFullLabel, wyckoffPeriodLabel} from './wyckoff-app-study.mjs';

// 只解释识别器已有客观量价证据，不使用任何方向性指令或盈利暗示措辞。
const round1 = v => Math.round(v * 10) / 10;
const round2 = v => Math.round(v * 100) / 100;

export function wyckoffEventTime(timestamp, period = '60m') {
  if (!Number.isFinite(timestamp)) return '';
  const d = new Date(timestamp + 8 * 3600000), pad = n => String(n).padStart(2, '0');
  const datePart = `${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  if (period === 'day' || period === 'week') return `${d.getUTCFullYear()}-${datePart}`;
  return `${datePart} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

const reasons = {
  PS: '下跌途中成交放大，价格从低位回升。随后出现的抛售高潮确认了这次初步承接。',
  PSY: '上涨途中成交放大，价格从高位回落。随后出现的抢购高潮确认了这次初步供应。',
  SC: '下跌中创出新低，成交放大、振幅扩大，收盘收回了至少一半振幅。',
  BC: '上涨中创出新高，成交放大、振幅扩大，收盘回落了至少一半振幅。',
  AR: '高潮后价格向反方向运行，随后一次折返确认了这个拐点。',
  ST: '价格再次接近高潮位置，成交和振幅都比高潮时收敛，收盘出现转向。',
  SupportTest: '价格在这一带反复获得支撑，标记对应一次探低后向上折返的位置。',
  ResistanceTest: '价格在这一带多次遇阻，标记对应一次冲高后向下折返的位置。',
  TR: '价格在上下两端分别完成了至少两次独立测试，区间在这根 K 线上得到确认。',
  UT: '价格一度越过阻力，收盘又回到区间内。',
  Spring: '区间形成后价格跌穿支撑并收回，观察后续回踩时是否缩量且低点抬高。',
  UTAD: '区间后段价格冲破阻力后跌回，观察后续反弹时是否缩量且高点降低。',
  Test: '回踩形成更高的低点，成交和振幅收缩，收盘转强。',
  DemandTest: '反弹形成更低的高点，成交和振幅收缩，收盘转弱。',
  SOS: '价格有效站上区间上沿，量价或跳空动能确认向上突破。',
  SOW: '价格有效跌破区间下沿，量价动能确认向下跌破。',
  LPS: '向上突破后缩量回踩区间附近获得支撑，收盘重新转强。',
  LPSY: '向下跌破后缩量反抽区间附近遇阻，收盘重新转弱。',
  BU: '向上突破后缩量回踩原阻力上沿并企稳，确认原阻力转化为支撑。',
  Markup: '连续收在阻力上方，价格已拉开与原区间的距离。',
  Markdown: '连续收在支撑下方，价格已拉开与原区间的距离。',
  TestConfirmed: '缩量测试后出现放量转强恢复，确认测试区承接有效。',
  RetestConfirmed: '突破后回踩支撑并再次放量恢复，确认原边界转化有效。',
  SetupFailed: '收盘越过前一次测试的失效参考位，恢复区间观察。',
  BreakoutFailed: '突破后连续收回边界内侧，恢复区间观察。',
  RangeReentered: '离区后连续收回原区间，重新观察两侧边界。',
  UnconfirmedExit: '价格持续离开区间，但量价与动能尚未确认有效突破。',
  Invalidated: '原先的区间结构已经失效。',
  RangeEnded: '原区间的跟踪结束，等待下一组边界往返。',
};

const EVENT_WATCH_GUIDES = {
  PS: '观察随后是否出现抛售高潮(SC)与自然反弹(AR)，确认下跌动能减弱。',
  PSY: '观察随后是否出现抢购高潮(BC)与自然回落(AR)，确认上涨动能减弱。',
  SC: '关注自然反弹(AR)高点与后续二次测试(ST)是否缩量且不破低点。',
  BC: '关注自然回落(AR)低点与后续二次测试(ST)是否缩量且不破高点。',
  AR: '自然反弹或回落的极值通常界定后续震荡箱体的另一侧边界。',
  ST: '若二次测试缩量收敛并守住高潮极值，说明原趋势压力明显缓和。',
  TR: '箱体确立后，持续跟踪区间内阳量与阴量的相对变化。',
  UT: '冲高回落回到箱内，观察上方供应压制是否延续。',
  Spring: '观察后续缩量回踩(Test)能否守住弹簧低点上方并向上测试箱顶。',
  UTAD: '观察后续缩量反弹(DemandTest)是否受阻于高点下方并回测箱底。',
  Test: '回踩缩量企稳且未破失效参考位，关注能否放量突破箱顶(SOS)。',
  DemandTest: '反弹缩量受阻且未越失效参考位，关注能否放量跌破箱底(SOW)。',
  SOS: '向上突破确认后，关注缩量回踩原箱顶(BU/LPS)能否企稳承接。',
  SOW: '向下跌破确认后，关注缩量反抽原箱底(LPSY)是否持续承压。',
  LPS: '回踩企稳后若延续放量上行则结构巩固；若连续收回箱内则结构减弱。',
  LPSY: '反抽受阻后若延续放量下行则结构巩固；若连续收回箱内则结构减弱。',
  BU: '原箱顶完成阻力转支撑测试，观察是否进一步拉开距离进入上行延续(E)。',
  Markup: '原箱顶转化为回踩支撑，留意高位放量滞涨或抢购高潮(BC)信号。',
  Markdown: '原箱底转化为反抽阻力，留意低位放量承接或抛售高潮(SC)信号。',
  TestConfirmed: '测试后量价恢复确认，跟踪价格向区间另一侧边界推进的延续性。',
  RetestConfirmed: '回踩恢复确认，跟踪沿突破方向离开箱体的量能配合。',
  SupportTest: '下沿再次出现探低承接，观察后续低点位置与成交量配合。',
  ResistanceTest: '上沿再次出现冲高遇阻，观察上方抛压是否逐步收敛。',
  SetupFailed: '前次测试失效，恢复对上下边界与量价平衡的持续观察。',
  BreakoutFailed: '突破后收回边界内侧，重新观察区间内的多空量能对比。',
  RangeReentered: '重新回到原区间内部，以新箱体边界跟踪后续量价变化。',
  UnconfirmedExit: '离区动能尚待补量或连续收盘确认，继续观察边界得失。',
  Invalidated: '原结构已失效，等待新波段建立有效支撑与阻力边界。',
  RangeEnded: '原区间跟踪结束，关注新周期高低点结构形成。',
};

const BREAKOUT_NOTES = {
  volume: '放量扩幅确认',
  two_bar: '连续两根站稳确认',
  gap_or_limit: '跳空/强板动能确认',
};

const STAGE_DEFS = [
  {key: 'A', label: '停顿', shortLabel: 'A停顿'},
  {key: 'B', label: '构筑', shortLabel: 'B构筑'},
  {key: 'C', label: '测试', shortLabel: 'C测试'},
  {key: 'D', label: '突破', shortLabel: 'D突破'},
  {key: 'E', label: '延续', shortLabel: 'E延续'},
];
const STAGE_ORDER = {A: 0, B: 1, C: 2, D: 3, E: 4};

const RESONANCE_INSIGHTS = {
  aligned_bull: '日线与当前周期均偏向需求承接，关注回踩支撑位的结构延续性',
  aligned_bear: '日线与当前周期均偏向供应承压，关注反抽阻力位的承压表现',
  conflict: '日线背景与小周期节奏存在分歧，小周期波动易受大周期边界制约',
  neutral: '日线处于区间平衡阶段，重点跟踪上下边界量价突破方向',
};

export function wyckoffWindow(sourceIndices, start, end) {
  function lowerBound(source) {
    let low = 0, high = sourceIndices.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (sourceIndices[mid] < source) low = mid + 1;
      else high = mid;
    }
    return low;
  }
  return {first: lowerBound(start), last: lowerBound(end + 1) - 1};
}

export const wyckoffEventKey = e => e.type + '-' + e.confirmedIndex + '-' + e.index;

function phaseReading(state) {
  const up = state.direction > 0;
  const regime = state.regime || state.range?.regime || '';
  if (!state.ready) return '这个位置的已收盘 K 线还不足以判断结构。';
  switch (state.phase) {
    case 'A':
      if (up || regime === 'stopping_down') {
        return '下跌后出现承接力量，观察自然反弹及后续二次回踩的量能收敛情况。';
      }
      if (state.direction < 0 || regime === 'stopping_up') {
        return '上涨后出现供应抛压，观察自然回落及后续二次反弹的量能变化。';
      }
      return '原趋势动能出现停顿迹象，观察后续自然反抽与缩量二次测试确认方向。';
    case 'B':
      if (regime === 'accumulation' || regime === 'reaccumulation') {
        return '价格在支撑与阻力间反复换手，当前量价结构偏向需求承接，方向仍待边界突破确认。';
      }
      if (regime === 'distribution' || regime === 'redistribution') {
        return '价格在支撑与阻力间反复换手，当前量价结构偏向供应压制，方向仍待边界跌破确认。';
      }
      return '价格在支撑与阻力之间往返，突破方向仍待确认。';
    case 'C':
      return up
        ? '价格跌破支撑后收回，观察下一次回踩是否缩量、低点是否抬高。'
        : '价格冲过阻力后回落，观察下一次反弹是否缩量、高点是否降低。';
    case 'D':
      return up
        ? '价格已经有效突破上沿，原箱顶转化为回踩核心支撑，观察回踩能否企稳承接。'
        : '价格已经有效跌破下沿，原箱底转化为反抽核心阻力，观察反抽是否继续承压。';
    case 'E':
      return up
        ? '价格连续收在原区间上方，上行波段正在延续；原箱顶转化为回踩支撑，留意高位放量滞涨或抢购高潮(BC)信号。'
        : '价格连续收在原区间下方，下行波段正在延续；原箱底转化为反抽阻力，留意低位放量承接或抛售高潮(SC)信号。';
    case 'failed':
      return '价格已经离开原区间，等待新的支撑和阻力边界形成。';
    default:
      return state.forming
        ? '价格反复测试了图中的观察位，完整交易区间仍在筑箱中。'
        : '还没有确认交易区间，可沿价格波段观察主要高低点转向。';
  }
}

function phaseStageSummary(state) {
  if (!state?.ready) return '样本积累中';
  switch (state.phase) {
    case 'A': return '第1阶段 · 趋势停顿';
    case 'B': return '第2阶段 · 区间换手';
    case 'C': return '第3阶段 · 边界测试';
    case 'D': return state.direction > 0 ? '第4阶段 · 向上突破' : state.direction < 0 ? '第4阶段 · 向下跌破' : '第4阶段 · 趋势确认';
    case 'E': return state.direction > 0 ? '第5阶段 · 上行延续' : state.direction < 0 ? '第5阶段 · 下行延续' : '第5阶段 · 离开区间';
    case 'failed': return '原区间已失效';
    default: return state.forming ? '箱体边界筑箱中' : '等待结构确立';
  }
}

function readRangeAtClose(state, close) {
  const base = {title: wyckoffDisplayPhase(state), reading: phaseReading(state)};
  if (!state.ready || !state.range || !Number.isFinite(close) || !['B', 'C', 'D', 'E'].includes(state.phase)) return base;
  const {lower, upper} = state.range, at = close.toFixed(2);
  if ((state.phase === 'B' || state.phase === 'C') && (close > upper || close < lower)) {
    const above = close > upper, level = (above ? upper : lower).toFixed(2);
    const failed = state.events?.find(e => e.type === 'SetupFailed');
    const context = failed ? (failed.direction > 0 ? '此前的偏弱测试已经失效。' : '此前的偏强测试已经失效。') : '';
    return {
      title: state.phase + ' · ' + (above ? '上破待确认' : '下破待确认'),
      reading: above
        ? `收于 ${at}，高于原阻力 ${level}。${context}接下来看回踩 ${level} 时能否站稳。`
        : `收于 ${at}，低于原支撑 ${level}。${context}接下来看反弹到 ${level} 时能否收回。`,
    };
  }
  if (['D', 'E'].includes(state.phase) && close >= lower && close <= upper) {
    const level = (state.direction > 0 ? upper : lower).toFixed(2);
    return {
      title: state.phase + ' · 回到区间观察',
      reading: `收于 ${at}，已回到原区间。观察后续收盘能否再次${state.direction > 0 ? '站上' : '跌破'} ${level}。`,
    };
  }
  return base;
}

function computeRangePosition(rawPos, box, close) {
  const validRaw = rawPos && typeof rawPos === 'object' && ['above', 'below', 'inside'].includes(rawPos.zone) ? rawPos : null;
  if (validRaw) {
    if (validRaw.zone === 'above') {
      const mag = Number.isFinite(validRaw.pctFromBoundary)
        ? Math.abs(validRaw.pctFromBoundary)
        : Number.isFinite(validRaw.deltaPct)
          ? Math.abs(validRaw.deltaPct)
          : (box && Number.isFinite(box.upper) && box.upper > 0 && Number.isFinite(close) ? round1(((close - box.upper) / box.upper) * 100) : 0);
      const pctStr = mag.toFixed(1);
      return {
        zone: 'above',
        pct: null,
        deltaPct: round1(mag),
        pctFromBoundary: round1(mag),
        label: validRaw.label || `高于原箱顶 +${pctStr}%`,
        shortLabel: validRaw.shortLabel || `高于箱顶 +${pctStr}%`,
        compactLabel: `高箱顶+${pctStr}%`,
        gaugeText: `现价高于原箱顶 +${pctStr}%（脱离区间上行）`,
      };
    }
    if (validRaw.zone === 'below') {
      const mag = Number.isFinite(validRaw.pctFromBoundary)
        ? Math.abs(validRaw.pctFromBoundary)
        : Number.isFinite(validRaw.deltaPct)
          ? Math.abs(validRaw.deltaPct)
          : (box && Number.isFinite(box.lower) && box.lower > 0 && Number.isFinite(close) ? round1(((box.lower - close) / box.lower) * 100) : 0);
      const pctStr = mag.toFixed(1);
      return {
        zone: 'below',
        pct: null,
        deltaPct: -round1(mag),
        pctFromBoundary: round1(mag),
        label: validRaw.label || `低于原箱底 -${pctStr}%`,
        shortLabel: validRaw.shortLabel || `低于箱底 -${pctStr}%`,
        compactLabel: `低箱底-${pctStr}%`,
        gaugeText: `现价低于原箱底 -${pctStr}%（跌破区间下行）`,
      };
    }
    const pct = Number.isFinite(validRaw.pct)
      ? Math.max(0, Math.min(100, Math.round(validRaw.pct)))
      : (box && Number.isFinite(box.lower) && Number.isFinite(box.upper) && box.upper > box.lower && Number.isFinite(close)
        ? Math.max(0, Math.min(100, Math.round(((close - box.lower) / (box.upper - box.lower)) * 100)))
        : 50);
    return {
      zone: 'inside',
      pct,
      deltaPct: null,
      pctFromBoundary: null,
      label: validRaw.label || `位于区间 ${pct}%`,
      shortLabel: validRaw.shortLabel || `位 ${pct}%`,
      compactLabel: `位${pct}%`,
      gaugeText: `现价位于区间 ${pct}%`,
    };
  }
  if (!box || !Number.isFinite(box.lower) || !Number.isFinite(box.upper) || box.upper <= box.lower || !Number.isFinite(close)) {
    return null;
  }
  if (close > box.upper && box.upper > 0) {
    const mag = round1(((close - box.upper) / box.upper) * 100);
    const pctStr = mag.toFixed(1);
    return {
      zone: 'above',
      pct: null,
      deltaPct: mag,
      pctFromBoundary: mag,
      label: `高于原箱顶 +${pctStr}%`,
      shortLabel: `高于箱顶 +${pctStr}%`,
      compactLabel: `高箱顶+${pctStr}%`,
      gaugeText: `现价高于原箱顶 +${pctStr}%（脱离区间上行）`,
    };
  }
  if (close < box.lower && box.lower > 0) {
    const mag = round1(((box.lower - close) / box.lower) * 100);
    const pctStr = mag.toFixed(1);
    return {
      zone: 'below',
      pct: null,
      deltaPct: -mag,
      pctFromBoundary: mag,
      label: `低于原箱底 -${pctStr}%`,
      shortLabel: `低于箱底 -${pctStr}%`,
      compactLabel: `低箱底-${pctStr}%`,
      gaugeText: `现价低于原箱底 -${pctStr}%（跌破区间下行）`,
    };
  }
  const pct = Math.max(0, Math.min(100, Math.round(((close - box.lower) / (box.upper - box.lower)) * 100)));
  return {
    zone: 'inside',
    pct,
    deltaPct: null,
    pctFromBoundary: null,
    label: `位于区间 ${pct}%`,
    shortLabel: `位 ${pct}%`,
    compactLabel: `位${pct}%`,
    gaugeText: `现价位于区间 ${pct}%`,
  };
}

function deriveBoxBalance(rawBalance, upVolRatio, upVolShare) {
  if (rawBalance && typeof rawBalance === 'object' && rawBalance.label) {
    const ratio = Number.isFinite(rawBalance.upVolRatio) ? rawBalance.upVolRatio : upVolRatio;
    const share = Number.isFinite(rawBalance.upVolShare) ? rawBalance.upVolShare : upVolShare;
    const tone = rawBalance.tone === 'demand' || rawBalance.tone === 'supply' ? rawBalance.tone : 'neutral';
    return {
      state: rawBalance.state || 'balanced',
      upVolRatio: ratio,
      upVolShare: share,
      label: rawBalance.label,
      note: rawBalance.note || (share != null ? `阳量占比 ${Math.round(share * 100)}%` : '区间多空量能拉锯'),
      tone,
    };
  }
  // Unified thresholds matching API v5: >= 1.20x (upVolShare >= 0.545) demand, <= 0.83x (upVolShare <= 0.455) supply.
  const isDemand = (upVolRatio !== null && upVolRatio >= 1.20) || (upVolShare !== null && upVolShare >= 0.545);
  const isSupply = !isDemand && ((upVolRatio !== null && upVolRatio <= 0.83) || (upVolShare !== null && upVolShare <= 0.455));
  if (isDemand) {
    return {
      state: 'demand_dominant',
      upVolRatio,
      upVolShare,
      label: '阳强阴缩',
      note: upVolShare != null ? `阳量占比 ${Math.round(upVolShare * 100)}% · 承接偏强` : '区间阳量占优 · 承接偏强',
      tone: 'demand',
    };
  }
  if (isSupply) {
    return {
      state: 'supply_dominant',
      upVolRatio,
      upVolShare,
      label: '阴强阳缩',
      note: upVolShare != null ? `阳量占比 ${Math.round(upVolShare * 100)}% · 供应偏重` : '区间阴量偏重 · 供应占优',
      tone: 'supply',
    };
  }
  if (upVolRatio !== null || upVolShare !== null) {
    return {
      state: 'balanced',
      upVolRatio,
      upVolShare,
      label: '量能均衡',
      note: upVolShare != null ? `阳量占比 ${Math.round(upVolShare * 100)}% · 多空拉锯` : '区间多空量能拉锯',
      tone: 'neutral',
    };
  }
  return {
    state: 'neutral',
    upVolRatio: null,
    upVolShare: null,
    label: '',
    note: '',
    tone: 'neutral',
  };
}

function normalizeRecentCue(er) {
  const rc = er?.recentCue;
  if (rc && typeof rc === 'object' && rc.signal) {
    const ratio = Number.isFinite(rc.volumeRatio) ? rc.volumeRatio : null;
    const defaultShort = rc.signal === 'absorption'
      ? '近3根放量承接'
      : rc.signal === 'stalling'
        ? '近3根放量滞涨'
        : rc.signal === 'dry_pullback'
          ? '近3根缩量回踩'
          : '';
    const shortLabel = rc.shortLabel || defaultShort;
    const label = rc.label || (shortLabel ? (ratio !== null ? `${shortLabel}(${ratio.toFixed(1)}x)` : shortLabel) : '');
    const tone = rc.tone === 'demand' || rc.tone === 'supply'
      ? rc.tone
      : rc.signal === 'stalling' ? 'supply' : 'demand';
    return label ? {signal: rc.signal, label, shortLabel, tone, volumeRatio: ratio, barIndex: rc.barIndex ?? null} : null;
  }
  // Legacy v4 fallback: if old API put 3-bar cue in er.signal without boxBalance, decouple it cleanly.
  if (!er?.boxBalance && (er?.signal === 'absorption' || er?.signal === 'stalling' || er?.signal === 'dry_pullback')) {
    const shortLabel = er.signal === 'absorption' ? '近3根放量承接' : er.signal === 'stalling' ? '近3根放量滞涨' : '近3根缩量回踩';
    const ratio = Number.isFinite(er.recentCueBarRatio) ? er.recentCueBarRatio : null;
    return {
      signal: er.signal,
      shortLabel,
      label: ratio !== null ? `${shortLabel}(${ratio.toFixed(1)}x)` : shortLabel,
      tone: er.signal === 'stalling' ? 'supply' : 'demand',
      volumeRatio: ratio,
      barIndex: null,
    };
  }
  return null;
}

function formatEffortSummary(rawEffort, box, close, planRangePos = null) {
  const er = rawEffort && typeof rawEffort === 'object' ? rawEffort : null;
  const upVolRatio = Number.isFinite(er?.upVolRatio) ? er.upVolRatio : null;
  const upVolShare = Number.isFinite(er?.upVolShare) ? er.upVolShare : null;
  const causeBars = Number.isFinite(er?.causeBars) ? er.causeBars : null;
  let widthPct = Number.isFinite(er?.widthPct) ? er.widthPct : null;
  if (widthPct === null && box && Number.isFinite(box.lower) && Number.isFinite(box.upper) && box.lower > 0) {
    widthPct = ((box.upper - box.lower) / box.lower) * 100;
  }
  let pricePosPct = Number.isFinite(er?.pricePosPct) ? er.pricePosPct : null;
  if (pricePosPct === null && box && Number.isFinite(box.lower) && Number.isFinite(box.upper) && box.upper > box.lower && Number.isFinite(close)) {
    pricePosPct = Math.round(((close - box.lower) / (box.upper - box.lower)) * 100);
  }
  const rangePosition = computeRangePosition(er?.rangePosition || planRangePos, box, close);
  const boxBalance = deriveBoxBalance(er?.boxBalance, upVolRatio, upVolShare);
  const recentCue = normalizeRecentCue(er);
  const shortLabel = boxBalance.label
    ? (upVolRatio !== null ? `${boxBalance.label} ${upVolRatio.toFixed(2)}x` : boxBalance.label)
    : (typeof er?.note === 'string' ? er.note : '');
  const tone = boxBalance.tone;
  const note = recentCue?.label || boxBalance.note || (typeof er?.note === 'string' ? er.note : '');
  const signal = boxBalance.state || er?.signal || 'neutral';
  return {
    upVolRatio,
    upVolShare,
    causeBars,
    widthPct,
    pricePosPct,
    rangePosition,
    boxBalance,
    recentCue,
    signal,
    note,
    shortLabel,
    tone,
  };
}

function buildConditions(latest, box, plan, state) {
  const rawScenarios = latest && Array.isArray(plan?.scenarios) ? plan.scenarios : [];
  if (rawScenarios.length) {
    return rawScenarios.map(s => {
      const dir = s.direction > 0 ? 1 : -1;
      const label = s.role === 'continuation'
        ? (dir > 0 ? '上行延续观察' : '下行延续观察')
        : s.role === 'reentry_risk'
          ? '回归箱体警示'
          : (dir > 0 ? '向上结构观察' : '向下结构观察');
      return {
        direction: dir,
        role: s.role || null,
        status: s.status || null,
        label,
        triggerLabel: s.triggerLabel || (dir > 0 ? '边界' : '边界'),
        trigger: Number.isFinite(s.trigger) ? s.trigger : null,
        invalidation: Number.isFinite(s.invalidation) ? s.invalidation : null,
        measure: Number.isFinite(s.target) ? s.target : null,
        measureLabel: s.targetNote || '等幅量度参考',
        condition: s.condition || (dir > 0 ? '观察放量站稳阻力上沿后的延续表现' : '观察放量跌破支撑下沿后的承压表现'),
      };
    });
  }
  if (!box || !Number.isFinite(box.lower) || !Number.isFinite(box.upper) || box.upper <= box.lower) return [];
  const width = box.upper - box.lower;
  const mid = (box.upper + box.lower) / 2;
  if (state?.phase === 'E' && state.direction > 0) {
    return [
      {
        direction: 1,
        role: 'continuation',
        status: 'confirmed',
        label: '上行延续观察',
        triggerLabel: '原箱顶支撑',
        trigger: box.upper,
        invalidation: round2(box.upper - width * 0.15),
        measure: round2(box.upper + width),
        measureLabel: '等幅量度参考',
        condition: `已脱离原区间展开上行延续；原箱顶 ${box.upper.toFixed(2)} 转化为回踩核心支撑，留意高位放量滞涨或抢购高潮(BC)信号`,
      },
      {
        direction: -1,
        role: 'reentry_risk',
        status: 'warning',
        label: '回归箱体警示',
        triggerLabel: '跌回箱顶警示',
        trigger: box.upper,
        invalidation: box.lower,
        measure: round2(box.lower),
        measureLabel: '原箱底参考',
        condition: `若放量跌破原箱顶 ${box.upper.toFixed(2)} 并连续收回原箱体内部，则上行延续结构减弱并转入重新观察`,
      },
    ];
  }
  if (state?.phase === 'E' && state.direction < 0) {
    return [
      {
        direction: -1,
        role: 'continuation',
        status: 'confirmed',
        label: '下行延续观察',
        triggerLabel: '原箱底阻力',
        trigger: box.lower,
        invalidation: round2(box.lower + width * 0.15),
        measure: round2(Math.max(0.01, box.lower - width)),
        measureLabel: '等幅量度参考',
        condition: `已脱离原区间展开下行延续；原箱底 ${box.lower.toFixed(2)} 转化为反抽核心阻力，留意低位放量承接或抛售高潮(SC)信号`,
      },
      {
        direction: 1,
        role: 'reentry_risk',
        status: 'warning',
        label: '回归箱体警示',
        triggerLabel: '收复箱底警示',
        trigger: box.lower,
        invalidation: box.upper,
        measure: round2(box.upper),
        measureLabel: '原箱顶参考',
        condition: `若放量收复原箱底 ${box.lower.toFixed(2)} 并连续站回原箱体内部，则下行延续结构减弱`,
      },
    ];
  }
  const upCond = {
    direction: 1,
    role: null,
    status: null,
    label: '向上结构观察',
    triggerLabel: '阻力边界',
    trigger: box.upper,
    invalidation: mid,
    measure: box.upper + width,
    measureLabel: '等幅量度参考',
    condition: `观察能否伴随放量有效站稳阻力 ${box.upper.toFixed(2)} 上方，回踩不破区间中轴视为结构保持`,
  };
  const downCond = {
    direction: -1,
    role: null,
    status: null,
    label: '向下结构观察',
    triggerLabel: '支撑边界',
    trigger: box.lower,
    invalidation: mid,
    measure: Math.max(0.01, box.lower - width),
    measureLabel: '等幅量度参考',
    condition: `观察是否伴随放量跌破支撑 ${box.lower.toFixed(2)} 下方，反抽受阻于区间中轴视为结构走弱`,
  };
  return state?.direction < 0 ? [downCond, upCond] : [upCond, downCond];
}

function buildDailyResonance(plan, periodLabel, title) {
  const dr = plan?.dailyResonance;
  if (!dr || typeof dr !== 'object') return null;
  const dailyRegimeLabel = wyckoffRegimeLabel(dr.dailyRegime);
  const dailyPart = dr.dailyPhase && dr.dailyPhase !== 'unknown'
    ? `${dr.dailyPhase}·${dailyRegimeLabel || '结构观察'}`
    : (dailyRegimeLabel || '观察波段');
  const relation = dr.relation || 'neutral';
  const relationLabel = relation === 'aligned_bull'
    ? '日线与小周期偏多共振'
    : relation === 'aligned_bear'
      ? '日线与小周期偏弱共振'
      : relation === 'conflict'
        ? '大小周期结构存在分歧'
        : '跨周期中性观察';
  const headline = `日K背景：${dailyPart} → ${periodLabel}节奏：${title}`;
  const rawSummary = typeof dr.summary === 'string' ? dr.summary.trim() : '';
  // Guard against legacy responses whose summary duplicated "日K背景：..." headline text.
  const summary = rawSummary && !rawSummary.startsWith('日K背景') && rawSummary !== headline
    ? rawSummary
    : (RESONANCE_INSIGHTS[relation] || relationLabel);
  return {
    aligned: Boolean(dr.aligned),
    relation,
    relationLabel,
    dailyPhase: dr.dailyPhase || 'unknown',
    dailyRegime: dr.dailyRegime || 'neutral',
    dailyRegimeLabel,
    dailyBias: dr.dailyBias || 'neutral',
    headline,
    summary,
  };
}

function buildEventMetrics(event, bars) {
  const raw = event?.metrics && typeof event.metrics === 'object' ? event.metrics : null;
  const bar = Array.isArray(bars) && Number.isInteger(event?.index) ? bars[event.index] : null;
  const prevBar = Array.isArray(bars) && Number.isInteger(event?.index) && event.index > 0 ? bars[event.index - 1] : null;
  const volumeRatio = Number.isFinite(raw?.volumeRatio) ? round2(raw.volumeRatio) : null;
  const spreadAtr = Number.isFinite(raw?.spreadAtr) ? round2(raw.spreadAtr) : null;
  let closeLocation = Number.isFinite(raw?.closeLocation) ? round2(raw.closeLocation) : null;
  if (closeLocation === null && bar && Number.isFinite(bar.high) && Number.isFinite(bar.low) && Number.isFinite(bar.close) && bar.high > bar.low) {
    closeLocation = round2(Math.max(0, Math.min(1, (bar.close - bar.low) / (bar.high - bar.low))));
  }
  let changePct = Number.isFinite(raw?.changePct) ? round2(raw.changePct) : null;
  if (changePct === null && bar && prevBar && Number.isFinite(bar.close) && Number.isFinite(prevBar.close) && prevBar.close > 0) {
    changePct = round2(((bar.close - prevBar.close) / prevBar.close) * 100);
  }
  return {volumeRatio, spreadAtr, closeLocation, changePct};
}

function formatEventMetricChips(metrics) {
  const {changePct, volumeRatio, spreadAtr, closeLocation} = metrics;
  const locPos = closeLocation !== null
    ? (closeLocation >= 0.67 ? '上沿' : closeLocation <= 0.33 ? '下沿' : '中段')
    : '';
  return [
    {
      key: 'changePct',
      label: '涨跌幅',
      value: changePct !== null ? `${changePct >= 0 ? '+' : ''}${changePct.toFixed(2)}%` : '—',
      tone: changePct !== null ? (changePct > 0 ? 'demand' : changePct < 0 ? 'supply' : 'neutral') : 'neutral',
    },
    {
      key: 'volumeRatio',
      label: '量比',
      value: volumeRatio !== null ? `${volumeRatio.toFixed(2)}x` : '—',
      tone: volumeRatio !== null ? (volumeRatio >= 1.5 ? 'demand' : volumeRatio <= 0.7 ? 'supply' : 'neutral') : 'neutral',
    },
    {
      key: 'spreadAtr',
      label: '振幅',
      value: spreadAtr !== null ? `${spreadAtr.toFixed(1)}×ATR` : '—',
      tone: 'neutral',
    },
    {
      key: 'closeLocation',
      label: '收盘位',
      value: closeLocation !== null ? `${Math.round(closeLocation * 100)}%·${locPos}` : '—',
      tone: closeLocation !== null ? (closeLocation >= 0.67 ? 'demand' : closeLocation <= 0.33 ? 'supply' : 'neutral') : 'neutral',
    },
  ];
}

function buildLevels(state, box, close) {
  const levels = [];
  if (box && Number.isFinite(box.lower) && Number.isFinite(box.upper)) {
    const isBreakoutUp = (state.phase === 'D' || state.phase === 'E') && state.direction > 0 && Number.isFinite(close) && close > box.upper;
    const isBreakoutDown = (state.phase === 'D' || state.phase === 'E') && state.direction < 0 && Number.isFinite(close) && close < box.lower;
    if (isBreakoutUp) {
      levels.push({side: 'upper', role: 'support', tone: 'support', label: '原箱顶支撑', shortLabel: '原顶撑', price: box.upper, flipped: true, secondary: false});
      levels.push({side: 'lower', role: 'reference', tone: 'muted', label: '原箱底', shortLabel: '原底', price: box.lower, flipped: false, secondary: true});
      return levels;
    }
    if (isBreakoutDown) {
      levels.push({side: 'lower', role: 'resistance', tone: 'resistance', label: '原箱底阻力', shortLabel: '原底阻', price: box.lower, flipped: true, secondary: false});
      levels.push({side: 'upper', role: 'reference', tone: 'muted', label: '原箱顶', shortLabel: '原顶', price: box.upper, flipped: false, secondary: true});
      return levels;
    }
  }
  for (const [side, name, shortName, defaultTone] of [
    ['lower', '支撑', '撑', 'support'],
    ['upper', '阻力', '阻', 'resistance'],
  ]) {
    const price = box?.[side] ?? state.forming?.[side]?.price;
    if (Number.isFinite(price)) {
      levels.push({
        side,
        role: defaultTone,
        tone: defaultTone,
        label: box ? name : name + '观察',
        shortLabel: shortName,
        price,
        flipped: false,
        secondary: false,
      });
    }
  }
  return levels;
}

export function describeWyckoffStudy(study, start = 0, end = Infinity) {
  const analysis = study?.analysis;
  const period = study?.period || analysis?.period || '60m';
  const periodLabel = wyckoffPeriodLabel(period);
  const periodFullLabel = wyckoffPeriodFullLabel(period);
  const empty = {
    title: study?.message || '等待行情',
    reading: '',
    period,
    periodLabel,
    periodFullLabel,
    phase: 'unknown',
    tone: 'neutral',
    regime: 'neutral',
    regimeLabel: '',
    regimeTone: 'neutral',
    showRegimePill: false,
    effortResult: null,
    rangePosition: null,
    pricePosPct: null,
    diagnostics: [],
    dailyResonance: null,
    rangeGeometry: null,
    conditions: [],
    stages: [],
    facts: [],
    events: [],
    majorEvents: [],
    minorEvents: [],
    levels: [],
    latest: false,
  };
  if (study?.status !== 'ready' || !analysis?.latest) return empty;
  const {first, last} = wyckoffWindow(study.sourceIndices, start, end);
  const state = analysis.timeline[last];
  if (!state || first > last) {
    return {...empty, title: '当前窗口没有已收盘 K 线', reading: '向左拖动主图，可查看此前已收盘的行情。'};
  }
  const box = state.phase === 'failed' ? null : state.range;
  const range = box && analysis.ranges.find(r => r.id === box.id);
  const origin = range?.startIndex ?? range?.confirmedIndex ?? first;
  const observed = new Set(
    analysis.timeline
      .slice(Math.max(0, origin), last + 1)
      .filter(s => !box || s.range?.id === box.id || (!s.range && s.phase === 'A'))
      .map(s => s.phase),
  );
  // Strict monotonic clamp: future stages (idx > activeOrder) must NEVER be marked completed/lit.
  const activeOrder = STAGE_ORDER[state.phase] ?? -1;
  const stages = STAGE_DEFS.map((item, idx) => ({
    key: item.key,
    label: item.label,
    shortLabel: item.shortLabel,
    active: state.phase === item.key,
    observed: activeOrder >= 0 ? (idx <= activeOrder && observed.has(item.key)) : observed.has(item.key),
    completed: activeOrder >= 0 && idx < activeOrder,
  }));
  const latest = last === analysis.bars.length - 1;
  const close = analysis.bars[last]?.close;
  const levels = buildLevels(state, box, close);
  const events = analysis.events
    .filter(e => e.index >= first && e.index <= last && e.confirmedIndex <= last)
    .sort((a, b) => a.index - b.index || a.confirmedIndex - b.confirmedIndex)
    .map(e => {
      const breakoutNote = e.breakoutKind ? BREAKOUT_NOTES[e.breakoutKind] || '' : '';
      const baseDetail = reasons[e.type] || '';
      const isSuperseded = Boolean(e.superseded) && (e.supersededIndex == null || e.supersededIndex <= last);
      const supersededBy = isSuperseded ? (e.supersededBy || null) : null;
      const supersededByCode = supersededBy ? wyckoffEventCode(supersededBy) : '';
      const status = isSuperseded ? 'superseded' : 'active';
      const statusShort = isSuperseded ? '已失效' : '有效';
      const statusLabel = isSuperseded
        ? (supersededByCode ? `已失效（被 ${supersededByCode} 替代）` : '已失效')
        : '结构有效';
      const metrics = buildEventMetrics(e, analysis.bars);
      const metricChips = formatEventMetricChips(metrics);
      const invalidation = Number.isFinite(e.invalidation) ? e.invalidation : null;
      const watchGuide = EVENT_WATCH_GUIDES[e.type] || '';
      return {
        key: wyckoffEventKey(e),
        type: e.type,
        tier: wyckoffEventTier(e),
        tone: isSuperseded ? 'neutral' : wyckoffEventTone(e),
        originalTone: wyckoffEventTone(e),
        code: wyckoffEventCode(e.type),
        chartTag: wyckoffEventChartTag(e.type, e.direction),
        name: wyckoffEventLabel(e.type, e.direction),
        time: wyckoffEventTime(e.timestamp, period),
        confirmedTime: e.confirmedAt !== e.timestamp ? wyckoffEventTime(e.confirmedAt, period) : '',
        price: e.price,
        direction: e.direction,
        breakoutKind: e.breakoutKind || null,
        breakoutNote,
        superseded: isSuperseded,
        supersededBy,
        supersededByCode,
        status,
        statusShort,
        statusLabel,
        invalidation,
        watchGuide,
        metrics,
        metricChips,
        detail: breakoutNote ? `${baseDetail}（${breakoutNote}）` : baseDetail,
        volume: Number.isFinite(e.volumeContraction) ? '成交量为前次的 ' + Math.round(e.volumeContraction * 100) + '%' : '',
      };
    });
  const majorEvents = events.filter(e => e.tier === 'major');
  const minorEvents = events.filter(e => e.tier === 'minor');
  const header = readRangeAtClose(state, close);
  const regime = state.regime || box?.regime || range?.regime || (latest ? study.plan?.regime : null) || 'neutral';
  const regimeLabel = wyckoffRegimeLabel(regime);
  const regimeTone = wyckoffRegimeTone(regime);
  const showRegimePill = Boolean(regimeLabel && !header.title.includes(regimeLabel));
  const rawEffort = state.effortResult || range?.effortResult || (latest ? study.plan?.effortResult : null);
  const planRangePos = latest ? study.plan?.rangePosition : null;
  const effortResult = formatEffortSummary(rawEffort, box, close, planRangePos);
  const rangePosition = effortResult.rangePosition;
  const causeBars = effortResult.causeBars ?? (range && Number.isInteger(range.startIndex) ? Math.max(1, last - range.startIndex + 1) : null);
  const visitsText = range?.visits ? ` · 触碰 ${range.visits.lower + range.visits.upper} 次` : '';
  const diagnostics = [
    {
      key: 'bias',
      label: '结构偏向',
      value: regimeLabel || '观察波段',
      sub: phaseStageSummary(state),
      tone: regimeTone,
    },
    {
      key: 'effort',
      label: '量价平衡',
      value: effortResult.shortLabel || '常态观察',
      sub: effortResult.recentCue?.label
        || effortResult.boxBalance?.note
        || (effortResult.upVolShare != null ? `阳量占比 ${Math.round(effortResult.upVolShare * 100)}%` : '量价结构持续跟踪'),
      tone: effortResult.tone,
    },
    {
      key: 'scale',
      label: '区间尺度',
      value: causeBars ? `历时 ${causeBars} 根` : '区间待成',
      sub: effortResult.widthPct != null
        ? `振幅 ${effortResult.widthPct.toFixed(1)}%${visitsText}`
        : rangePosition?.label
          ? rangePosition.label
          : '等待上下边界确认',
      tone: 'neutral',
    },
  ];
  const facts = [];
  if (range?.visits) facts.push({label: '确认区间时', value: `支撑测试 ${range.visits.lower} 次 · 阻力测试 ${range.visits.upper} 次`});
  if (range) facts.push({label: '区间确认于', value: wyckoffEventTime(range.confirmedAt, period)});
  if (rangePosition && box) facts.push({label: '区间相对位置', value: rangePosition.label});
  else if (effortResult.pricePosPct !== null && box) facts.push({label: '区间相对位置', value: `${effortResult.pricePosPct}%`});
  const dailyResonance = latest ? buildDailyResonance(study.plan, periodLabel, header.title) : null;
  const rawGeo = latest && study.plan?.rangeGeometry ? study.plan.rangeGeometry : null;
  const rangeGeometry = rawGeo ? {
    ...rawGeo,
    note: '区间等幅量度参考（仅作结构比例对照）',
  } : null;
  const conditions = buildConditions(latest, box, study.plan, state);

  return {
    ...header,
    period,
    periodLabel,
    periodFullLabel,
    phase: state.phase,
    tone: wyckoffPhaseTone(state),
    regime,
    regimeLabel,
    regimeTone,
    showRegimePill,
    effortResult,
    rangePosition,
    pricePosPct: effortResult.pricePosPct,
    diagnostics,
    dailyResonance,
    rangeGeometry,
    conditions,
    asOf: wyckoffEventTime(state.timestamp, period),
    latest,
    stages,
    facts,
    levels,
    events,
    majorEvents,
    minorEvents,
    state,
  };
}
