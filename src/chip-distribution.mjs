export const CHIP_HISTOGRAM_BINS = 150
export const DEFAULT_CHIP_WINDOW_BARS = 120

function finitePositive(value) {
  if (value == null || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? num : null
}

function finiteNonNegative(value) {
  if (value == null || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) && num >= 0 ? num : null
}

function normalizeDateKey(raw) {
  const text = String(raw ?? '').trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text
  if (/^\d{8}$/.test(text)) return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`
  const prefix = /^(\d{4}-\d{2}-\d{2})/.exec(text)
  if (prefix) return prefix[1]
  const num = Number(raw)
  if (Number.isFinite(num) && num > 0) {
    const ms = num < 1e12 ? num * 1000 : num
    const d = new Date(ms + 8 * 3600000)
    if (Number.isFinite(d.getTime())) return d.toISOString().slice(0, 10)
  }
  return ''
}

function barDateKey(bar) {
  if (!bar || typeof bar !== 'object') return ''
  return (
    normalizeDateKey(bar.tradeDate) ||
    normalizeDateKey(bar.date) ||
    normalizeDateKey(bar.tradeTime) ||
    normalizeDateKey(bar.timestamp)
  )
}

function readBarTurnoverPercent(bar) {
  if (!bar || typeof bar !== 'object') return null
  const raw = bar.turnoverRate ?? bar.turnover ?? bar.turnover_rate
  if (raw == null || raw === '') return null
  const num = Number(raw)
  return Number.isFinite(num) && num >= 0 && num <= 100 ? num : null
}

/**
 * Compute A-share CYQ (筹码分布) using a 150-bin triangular price distribution
 * with daily turnover retention decay (1 - turnoverRate / 100).
 *
 * Input semantics contract:
 * - Requires chronological daily OHLC bars (unit: CNY 元) and per-bar turnoverRate (unit: %, 0..100).
 * - Never fabricates historical turnover from raw volume or a single-day quote snapshot.
 * - When historical turnoverRate is absent on the daily K-line source, explicitly returns
 *   `{ status: 'unavailable', reason: 'missing-historical-turnover', ... }`.
 */
export function calculateChipDistribution(dayBars, targetDate = '', options = {}) {
  if (!Array.isArray(dayBars) || !dayBars.length) {
    return {
      status: 'unavailable',
      reason: 'empty-bars',
      message: '暂无日K线数据，无法计算筹码分布',
      data: null,
    }
  }

  let needsSort = false
  let prevKey = ''
  for (let i = 0; i < dayBars.length; i++) {
    const key = barDateKey(dayBars[i])
    if (key) {
      if (prevKey && key < prevKey) {
        needsSort = true
        break
      }
      prevKey = key
    }
  }
  const orderedBars = needsSort
    ? dayBars.slice().sort((a, b) => {
        const ka = barDateKey(a)
        const kb = barDateKey(b)
        if (!ka && !kb) return 0
        if (!ka) return -1
        if (!kb) return 1
        return ka < kb ? -1 : ka > kb ? 1 : 0
      })
    : dayBars

  const normalizedTarget = targetDate ? normalizeDateKey(targetDate) : barDateKey(orderedBars[orderedBars.length - 1])
  if (!normalizedTarget) {
    return {
      status: 'unavailable',
      reason: 'invalid-target-date',
      message: '目标交易日无效，无法计算筹码分布',
      data: null,
    }
  }

  let targetIndex = -1
  for (let i = orderedBars.length - 1; i >= 0; i--) {
    if (barDateKey(orderedBars[i]) === normalizedTarget) {
      targetIndex = i
      break
    }
  }
  if (targetIndex < 0) {
    return {
      status: 'unavailable',
      reason: 'missing-target-date',
      message: '所选交易日不在当前日K窗口内，暂无筹码分布',
      data: null,
    }
  }

  const windowSize = Math.max(5, Math.trunc(Number(options.range) || DEFAULT_CHIP_WINDOW_BARS))
  const startIndex = Math.max(0, targetIndex - windowSize + 1)
  const rawSlice = orderedBars.slice(startIndex, targetIndex + 1)
  // Trim leading pre-collection bars that carry no turnoverRate so CYQ evaluates the contiguous
  // turnover-bearing window (e.g. 60+ trading days since daily turnover collection began) without
  // distorting price bounds or falsely failing the 120-bar coverage ratio.
  let firstTurnoverIdx = -1
  for (let i = 0; i < rawSlice.length; i++) {
    const tr = readBarTurnoverPercent(rawSlice[i])
    if (tr != null && tr > 0) {
      firstTurnoverIdx = i
      break
    }
  }
  const slice = firstTurnoverIdx > 0 ? rawSlice.slice(firstTurnoverIdx) : rawSlice

  let activeBars = 0
  let turnoverBearingBars = 0
  let historicalTurnoverBars = 0
  let maxHigh = 0
  let minLow = Infinity

  for (let i = 0; i < slice.length; i++) {
    const bar = slice[i]
    const open = finitePositive(bar?.open)
    const high = finitePositive(bar?.high)
    const low = finitePositive(bar?.low)
    const close = finitePositive(bar?.close)
    if (open == null || high == null || low == null || close == null || high < low) continue
    const vol = finiteNonNegative(bar?.volume ?? bar?.volumeShares)
    const suspended = vol === 0
    if (!suspended) {
      activeBars += 1
      const tr = readBarTurnoverPercent(bar)
      if (tr != null && tr > 0) {
        turnoverBearingBars += 1
        if (i < slice.length - 1) historicalTurnoverBars += 1
      }
    }
    if (high > maxHigh) maxHigh = high
    if (low < minLow) minLow = low
  }

  if (activeBars === 0 || !(maxHigh >= minLow) || maxHigh <= 0 || !Number.isFinite(minLow)) {
    return {
      status: 'unavailable',
      reason: 'invalid-ohlc',
      message: '日K价格区间无效，无法计算筹码分布',
      data: null,
    }
  }

  const minRequiredBars = Math.min(5, Math.max(activeBars, rawSlice.length >= 5 ? 5 : activeBars))
  const coverage = turnoverBearingBars / activeBars
  if (
    turnoverBearingBars < minRequiredBars ||
    coverage < 0.6 ||
    (rawSlice.length > 1 && historicalTurnoverBars === 0)
  ) {
    return {
      status: 'unavailable',
      reason: 'missing-historical-turnover',
      message: '当前标的缺少足够历史换手数据，暂无法计算筹码分布',
      data: null,
    }
  }

  const step = Math.max(0.01, (maxHigh - minLow) / (CHIP_HISTOGRAM_BINS - 1))
  const bins = new Array(CHIP_HISTOGRAM_BINS).fill(0)

  for (let i = 0; i < slice.length; i++) {
    const bar = slice[i]
    const open = finitePositive(bar?.open)
    const close = finitePositive(bar?.close)
    const high = finitePositive(bar?.high)
    const low = finitePositive(bar?.low)
    if (open == null || close == null || high == null || low == null || high < low) continue
    const trPct = readBarTurnoverPercent(bar)
    if (trPct == null || trPct <= 0) continue

    const tau = Math.min(1, Math.max(0, trPct / 100))
    const typical = (open + close + high + low) / 4
    for (let b = 0; b < CHIP_HISTOGRAM_BINS; b++) {
      bins[b] *= 1 - tau
    }
    const lowBin = Math.max(0, Math.min(CHIP_HISTOGRAM_BINS - 1, Math.ceil((low - minLow) / step)))
    const highBin = Math.max(lowBin, Math.min(CHIP_HISTOGRAM_BINS - 1, Math.floor((high - minLow) / step)))

    if (high === low || lowBin === highBin) {
      bins[lowBin] += tau
      continue
    }

    const weights = []
    let weightSum = 0
    for (let b = lowBin; b <= highBin; b++) {
      const price = minLow + step * b
      const w = price <= typical
        ? (Math.abs(typical - low) < 1e-8 ? 1 : Math.max(0, (price - low) / (typical - low)))
        : (Math.abs(high - typical) < 1e-8 ? 1 : Math.max(0, (high - price) / (high - typical)))
      weights.push({ bin: b, w })
      weightSum += w
    }
    if (weightSum > 0) {
      for (let k = 0; k < weights.length; k++) {
        bins[weights[k].bin] += tau * (weights[k].w / weightSum)
      }
    } else {
      const each = tau / (highBin - lowBin + 1)
      for (let b = lowBin; b <= highBin; b++) bins[b] += each
    }
  }

  let totalMass = 0
  for (let b = 0; b < CHIP_HISTOGRAM_BINS; b++) totalMass += bins[b]
  if (!(totalMass > 0)) {
    return {
      status: 'unavailable',
      reason: 'zero-mass',
      message: '区间换手率为零，无法生成有效筹码分布',
      data: null,
    }
  }

  const quantilePrice = (targetMass) => {
    let acc = 0
    for (let b = 0; b < CHIP_HISTOGRAM_BINS; b++) {
      if (acc + bins[b] >= targetMass) {
        return minLow + b * step
      }
      acc += bins[b]
    }
    return maxHigh
  }

  const band = (ratio) => {
    const low = quantilePrice((totalMass * (1 - ratio)) / 2)
    const high = quantilePrice((totalMass * (1 + ratio)) / 2)
    return {
      low,
      high,
      concentration: low + high > 0 ? (high - low) / (low + high) : 0,
    }
  }

  const close = finitePositive(orderedBars[targetIndex]?.close)
  let profitMass = 0
  let peakBin = 0
  let peakMass = 0
  for (let b = 0; b < CHIP_HISTOGRAM_BINS; b++) {
    const price = minLow + b * step
    if (close != null && price <= close + 1e-8) profitMass += bins[b]
    if (bins[b] > peakMass) {
      peakMass = bins[b]
      peakBin = b
    }
  }

  const band70 = band(0.7)
  const band90 = band(0.9)
  const data = {
    tradeDate: normalizedTarget,
    windowBars: slice.length,
    turnoverBars: turnoverBearingBars,
    close,
    profitRatio: close == null ? 0 : profitMass / totalMass,
    avgCost: Number(quantilePrice(0.5 * totalMass).toFixed(2)),
    peakPrice: Number((minLow + peakBin * step).toFixed(2)),
    peakRatio: peakMass / totalMass,
    cost70Low: Number(band70.low.toFixed(2)),
    cost70High: Number(band70.high.toFixed(2)),
    concentration70: band70.concentration,
    cost90Low: Number(band90.low.toFixed(2)),
    cost90High: Number(band90.high.toFixed(2)),
    concentration90: band90.concentration,
    histogram: {
      prices: bins.map((_, idx) => Number((minLow + idx * step).toFixed(2))),
      ratios: bins.map((mass) => mass / totalMass),
    },
  }

  return {
    status: 'ready',
    reason: '',
    message: '',
    data,
  }
}

export function formatChipMetrics(chipResult) {
  const data = chipResult && chipResult.status === 'ready' ? chipResult.data : null
  if (!data || data.avgCost == null) {
    return [
      { label: '平均成本', value: '--', tone: '' },
      { label: '获利比例', value: '--', tone: '' },
      { label: '筹码峰', value: '--', tone: '' },
      { label: '70%筹码', value: '--', tone: '' },
      { label: '70集中度', value: '--', tone: '' },
      { label: '90%筹码', value: '--', tone: '' },
      { label: '90集中度', value: '--', tone: '' },
    ]
  }
  const close = Number(data.close)
  const toneVsClose = (price) => {
    const p = Number(price)
    if (!Number.isFinite(p) || !Number.isFinite(close)) return ''
    return p > close ? 'rise' : p < close ? 'fall' : ''
  }
  const profitPct = (Number(data.profitRatio) || 0) * 100
  return [
    { label: '平均成本', value: Number(data.avgCost).toFixed(2), tone: toneVsClose(data.avgCost) },
    { label: '获利比例', value: `${profitPct.toFixed(1)}%`, tone: profitPct >= 50 ? 'rise' : 'fall' },
    { label: '筹码峰', value: data.peakPrice == null ? '--' : Number(data.peakPrice).toFixed(2), tone: toneVsClose(data.peakPrice) },
    { label: '70%筹码', value: `${Number(data.cost70Low).toFixed(2)}~${Number(data.cost70High).toFixed(2)}`, tone: '' },
    { label: '70集中度', value: `${(Number(data.concentration70) * 100).toFixed(2)}%`, tone: '' },
    { label: '90%筹码', value: `${Number(data.cost90Low).toFixed(2)}~${Number(data.cost90High).toFixed(2)}`, tone: '' },
    { label: '90集中度', value: `${(Number(data.concentration90) * 100).toFixed(2)}%`, tone: '' },
  ]
}
