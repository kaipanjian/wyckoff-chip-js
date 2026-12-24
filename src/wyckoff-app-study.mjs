// APP 绘图数据以手为单位；计算输入始终保留实际成交股数。
const numeric = value => value === null || value === undefined || value === '' || !['number', 'string'].includes(typeof value)
  ? null
  : Number.isFinite(Number(value)) ? Number(value) : null;

export const WYCKOFF_SUPPORTED_PERIODS = Object.freeze(['week', 'day', '60m', '30m']);
export const WYCKOFF_MAX_STUDY_BARS = 360;

export function wyckoffStudyPeriod(period) {
  if (period === 'week' || period === 'weekly' || period === '1w') return 'week';
  if (period === 'day' || period === 'daily' || period === '1d') return 'day';
  if (period === 'time60' || period === '60m' || period === '60min') return '60m';
  if (period === 'time30' || period === '30m' || period === '30min') return '30m';
  return null;
}

export function wyckoffPeriodLabel(period) {
  const normalized = wyckoffStudyPeriod(period);
  if (normalized === 'week') return '周K';
  if (normalized === 'day') return '日K';
  if (normalized === '30m') return '30分';
  return '60分';
}

export function wyckoffPeriodFullLabel(period) {
  const normalized = wyckoffStudyPeriod(period);
  if (normalized === 'week') return '周K';
  if (normalized === 'day') return '日K';
  if (normalized === '30m') return '30 分钟';
  return '60 分钟';
}

export function completeWyckoffDays(bars) {
  const groups = new Map(), result = [];
  for (const bar of bars) {
    const rows = groups.get(bar.tradeDate) || [];
    rows.push(bar);
    groups.set(bar.tradeDate, rows);
  }
  for (const [tradeDate, rows] of groups) {
    const slots = rows.map(r => (Math.floor(r.timestamp / 60000) + 480) % 1440);
    if (rows.length !== 4 || slots.join(',') !== '630,690,840,900') continue;
    if (rows.some(r => r.isFinal === false)) continue;
    result.push({
      timestamp: rows[3].timestamp,
      availableAt: rows[3].timestamp,
      tradeDate,
      open: rows[0].open,
      high: Math.max(...rows.map(r => r.high)),
      low: Math.min(...rows.map(r => r.low)),
      close: rows[3].close,
      volumeShares: rows.every(r => typeof r.volumeShares === 'number' && Number.isFinite(r.volumeShares) && r.volumeShares >= 0)
        ? rows.reduce((s, r) => s + r.volumeShares, 0) : null,
      isFinal: true,
    });
  }
  return result;
}

export function readWyckoffAppBars(rows, options = {}) {
  if (!Array.isArray(rows) || rows.length > 30000) throw Error('研究历史数量超出可处理范围');
  const bars = [], sourceIndices = [];
  let unknown = 0, sawUnconfirmed = false;
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    if (!row || typeof row !== 'object') throw Error('K线数据行无效');
    if (row.isFinal !== true) { unknown++; sawUnconfirmed = true; continue; }
    if (sawUnconfirmed) throw Error('历史K线的收盘状态不连续');
    const timestamp = numeric(row.timestamp ?? row.tradeTime);
    if (!(timestamp > 0)) throw Error('K线缺少有效交易时间');
    const epoch = timestamp < 1e12 ? timestamp * 1000 : timestamp;
    // 这里仅读取行情的业务日期，不据此推断是否为交易日或是否收盘。
    const tradeDate = row.tradeDate || new Date(epoch + 8 * 3600000).toISOString().slice(0, 10);
    const hands = numeric(row.volume), shares = numeric(row.volumeShares);
    if (row.volumeShares != null && row.volumeShares !== '' && shares === null) throw Error('成交股数字段无效');
    bars.push({
      timestamp: epoch,
      ...(row.availableAt == null ? {} : {availableAt: numeric(row.availableAt)}),
      tradeDate,
      open: numeric(row.open),
      high: numeric(row.high),
      low: numeric(row.low),
      close: numeric(row.close),
      volumeShares: shares ?? (hands === null ? null : hands * 100),
      isFinal: true,
    });
    sourceIndices.push(index);
  }
  const maxBars = options?.maxBars;
  if (Number.isInteger(maxBars) && maxBars > 0 && bars.length > maxBars) {
    return {
      bars: bars.slice(-maxBars),
      sourceIndices: sourceIndices.slice(-maxBars),
      unconfirmed: unknown,
    };
  }
  return {bars, sourceIndices, unconfirmed: unknown};
}

const VALID_PHASES = new Set(['A', 'B', 'C', 'D', 'E', 'unknown', 'failed']);
const VALID_REGIMES = new Set(['accumulation', 'reaccumulation', 'distribution', 'redistribution', 'stopping_down', 'stopping_up', 'neutral']);

export function extractWyckoffDailyContext(source) {
  const analysis = source?.analysis ?? source;
  const plan = source?.plan ?? null;
  const latest = analysis?.latest ?? null;
  if (!latest || typeof latest !== 'object' || latest.ready === false) return null;
  const phase = VALID_PHASES.has(latest.phase) ? latest.phase : 'unknown';
  const direction = latest.direction > 0 ? 1 : latest.direction < 0 ? -1 : 0;
  const rawRegime = latest.regime ?? latest.range?.regime ?? plan?.regime;
  const regime = VALID_REGIMES.has(rawRegime) ? rawRegime : 'neutral';
  const rawBias = plan?.bias;
  let bias = rawBias === 'up' || rawBias === 'down' || rawBias === 'neutral'
    ? rawBias
    : direction > 0 ? 'up' : direction < 0 ? 'down' : 'neutral';
  if (bias === 'neutral' && direction === 0) {
    if (regime === 'accumulation' || regime === 'reaccumulation' || regime === 'stopping_down') bias = 'up';
    else if (regime === 'distribution' || regime === 'redistribution' || regime === 'stopping_up') bias = 'down';
  }
  const support = Number.isFinite(latest.range?.lower)
    ? latest.range.lower
    : Number.isFinite(latest.forming?.lower?.price) ? latest.forming.lower.price : null;
  const resistance = Number.isFinite(latest.range?.upper)
    ? latest.range.upper
    : Number.isFinite(latest.forming?.upper?.price) ? latest.forming.upper.price : null;
  return {
    phase,
    bias,
    regime,
    support,
    resistance,
    ready: true,
    direction,
  };
}

export function createWyckoffStudyResult(normalized, {analysis, plan}, period) {
  const bar = analysis.bars[analysis.bars.length - 1] ?? null;
  const minimum = analysis.minimumBars ?? 69;
  const resolvedPeriod = wyckoffStudyPeriod(period || analysis?.period) || '60m';
  const ready = Boolean(analysis.latest?.ready);
  return {
    status: ready ? 'ready' : 'warmup',
    period: resolvedPeriod,
    analysis,
    bar,
    plan,
    ...normalized,
    message: ready
      ? ''
      : analysis.bars.length < minimum
        ? `已有 ${analysis.bars.length} 根已收盘 K 线，至少需要 ${minimum} 根`
        : '尚无足够的价格波动，可加载更早 K 线或等待后续行情',
  };
}
