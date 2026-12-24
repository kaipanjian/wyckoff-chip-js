// 计算使用稳定事件标识，页面和图表统一显示客观中英双语结构名称。
const EVENTS = {
  PS: '初步支撑',
  PSY: '初步供应',
  SC: '抛售高潮',
  BC: '抢购高潮',
  AR: '自然反弹',
  ST: '二次测试',
  TR: '区间确认',
  SupportTest: '支撑测试',
  ResistanceTest: '阻力测试',
  UT: '上冲回落',
  Spring: '弹簧效应',
  UTAD: '末段上冲回落',
  Test: '缩量回测支撑',
  DemandTest: '缩量回测阻力',
  SOS: '强势向上突破',
  SOW: '弱势向下跌破',
  LPS: '最后支撑点',
  LPSY: '最后供应点',
  BU: '突破回踩确认',
  Markup: '上行延续',
  Markdown: '下行延续',
  Invalidated: '结构失效',
  SetupFailed: '测试失效',
  BreakoutFailed: '突破失效',
  RangeReentered: '回到区间',
  RangeEnded: '区间结束',
};

const CODES = {
  SupportTest: '试撑',
  ResistanceTest: '试阻',
  DemandTest: '弹阻',
  Markup: 'E上行',
  Markdown: 'E下行',
  SetupFailed: '失效',
  BreakoutFailed: '失效',
  Invalidated: '失效',
  UnconfirmedExit: '离区',
  RangeReentered: '回区',
  RangeEnded: '结束',
  TestConfirmed: '转向',
  RetestConfirmed: '转向',
};

const CHART_TAGS = {
  PS: 'PS 初支撑',
  PSY: 'PSY 初供应',
  SC: 'SC 抛售潮',
  BC: 'BC 抢购潮',
  ST: 'ST 二次测',
  Spring: 'Spring 弹簧',
  Test: 'Test 缩量测',
  DemandTest: 'Test 反弹阻',
  SOS: 'SOS 强突破',
  SOW: 'SOW 弱跌破',
  LPS: 'LPS 企稳',
  LPSY: 'LPSY 受阻',
  BU: 'BU 回踩确认',
  UT: 'UT 上冲回落',
  UTAD: 'UTAD 假突破',
  Markup: 'E 上行',
  Markdown: 'E 下行',
  TR: 'TR 成箱',
  SupportTest: '试撑',
  ResistanceTest: '试阻',
  SetupFailed: '失效',
  BreakoutFailed: '失效',
  Invalidated: '失效',
  UnconfirmedExit: '离区',
  RangeReentered: '回区',
  RangeEnded: '结束',
};

const MAJOR_EVENT_TYPES = new Set([
  'PS', 'PSY', 'SC', 'BC', 'AR', 'ST',
  'Spring', 'UTAD', 'Test', 'DemandTest',
  'SOS', 'SOW', 'LPS', 'LPSY', 'BU',
  'Markup', 'Markdown',
]);

const DEMAND_TYPES = new Set(['PS', 'SC', 'Spring', 'Test', 'SOS', 'LPS', 'BU', 'Markup']);
const SUPPLY_TYPES = new Set(['PSY', 'BC', 'UT', 'UTAD', 'DemandTest', 'SOW', 'LPSY', 'Markdown']);

const REGIMES = {
  accumulation: '吸筹观察',
  reaccumulation: '再吸筹观察',
  distribution: '派发观察',
  redistribution: '再派发观察',
  stopping_down: '止跌观察',
  stopping_up: '滞涨观察',
  neutral: '中性震荡',
};

const PHASES = {
  unknown: '暂无明确结构',
  A: '停止趋势候选',
  B: '箱体构筑',
  C: '破位测试',
  D: '趋势确认',
  E: '离开箱体',
  failed: '结构失效',
};

export const WYCKOFF_LAYER_OPTIONS = Object.freeze([
  {key: 'showBox', label: '区间箱体'},
  {key: 'showEvents', label: '量价事件'},
  {key: 'showSwings', label: '价格波段'},
  {key: 'showSummary', label: '结构摘要'},
  {key: 'showScenario', label: '后续观察'},
]);

export function wyckoffEventCode(type) {
  return CODES[type] ?? type;
}

export function wyckoffEventChartTag(type, direction = 0) {
  if (type === 'AR') return direction < 0 ? 'AR 自然回落' : 'AR 自然反弹';
  return CHART_TAGS[type] ?? wyckoffEventCode(type);
}

export function wyckoffEventLabel(type, direction = 0) {
  if (type === 'AR' && direction < 0) return '自然回落';
  if (type === 'UnconfirmedExit') return '离区待确认';
  if (type === 'TestConfirmed') return direction < 0 ? '测试后转弱' : '测试后转强';
  if (type === 'RetestConfirmed') return direction < 0 ? '反弹后转弱' : '回踩后转强';
  return EVENTS[type] ?? '结构事件';
}

export function wyckoffEventTier(eventOrType) {
  if (eventOrType && typeof eventOrType === 'object') {
    if (eventOrType.tier === 'major' || eventOrType.tier === 'minor') return eventOrType.tier;
    return MAJOR_EVENT_TYPES.has(eventOrType.type) ? 'major' : 'minor';
  }
  return MAJOR_EVENT_TYPES.has(eventOrType) ? 'major' : 'minor';
}

export function wyckoffEventTone(eventOrType, direction = 0) {
  const type = eventOrType && typeof eventOrType === 'object' ? eventOrType.type : eventOrType;
  const dir = eventOrType && typeof eventOrType === 'object' ? (eventOrType.direction ?? 0) : direction;
  if (DEMAND_TYPES.has(type)) return 'demand';
  if (SUPPLY_TYPES.has(type)) return 'supply';
  if (type === 'AR') return dir < 0 ? 'supply' : 'demand';
  if (type === 'ST') return dir > 0 ? 'demand' : dir < 0 ? 'supply' : 'neutral';
  return 'neutral';
}

export function wyckoffRegimeLabel(regime) {
  return REGIMES[regime] ?? '';
}

export function wyckoffRegimeTone(regime) {
  if (regime === 'accumulation' || regime === 'reaccumulation' || regime === 'stopping_down') return 'demand';
  if (regime === 'distribution' || regime === 'redistribution' || regime === 'stopping_up') return 'supply';
  return 'neutral';
}

export function wyckoffPhaseLabel(phase) {
  return PHASES[phase] ?? PHASES.unknown;
}

export function wyckoffDisplayPhase(state) {
  const phase = state?.phase, d = state?.direction ?? 0;
  const regime = state?.regime || state?.range?.regime || '';
  if (phase === 'A') {
    if (regime === 'stopping_down') return 'A · 止跌观察';
    if (regime === 'stopping_up') return 'A · 滞涨观察';
    return 'A · ' + (d > 0 ? '止跌观察' : d < 0 ? '滞涨观察' : '趋势停顿');
  }
  if (phase === 'B') {
    const label = regime && regime !== 'neutral' ? wyckoffRegimeLabel(regime) : '区间震荡';
    return 'B · ' + (label || '区间震荡');
  }
  const names = {
    C: d > 0 ? '测试支撑' : d < 0 ? '测试阻力' : '破位测试',
    D: d > 0 ? '向上突破' : d < 0 ? '向下跌破' : '趋势确认',
    E: d > 0 ? '上行延续' : d < 0 ? '下行延续' : '离开区间',
  };
  return names[phase]
    ? phase + ' · ' + names[phase]
    : phase === 'failed'
      ? '区间失效'
      : state?.forming
        ? '筑箱中'
        : '观察价格波段';
}

export function wyckoffPhaseTone(state) {
  if (!state || state.phase === 'failed' || state.phase === 'unknown') return 'neutral';
  if (state.direction > 0) return 'demand';
  if (state.direction < 0) return 'supply';
  return wyckoffRegimeTone(state.regime || state.range?.regime);
}

export function normalizeWyckoffSettings(raw) {
  const showScenario = raw?.showScenario !== undefined
    ? raw.showScenario !== false
    : raw?.forecast !== false;
  return {
    enabled: raw?.enabled === true,
    forecast: showScenario,
    horizon: [5, 10, 20].includes(raw?.horizon) ? raw.horizon : 5,
    showBox: raw?.showBox !== false,
    showEvents: raw?.showEvents !== false,
    showSwings: raw?.showSwings !== false,
    showSummary: raw?.showSummary !== false,
    showScenario,
  };
}
