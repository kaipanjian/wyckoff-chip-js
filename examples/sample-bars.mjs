function buildTradingDates(count, startIso = '2025-07-01') {
  const dates = []
  const start = new Date(`${startIso}T00:00:00Z`)
  for (let offset = 0; dates.length < count; offset++) {
    const d = new Date(start.getTime() + offset * 86400000)
    const dow = d.getUTCDay()
    if (dow === 0 || dow === 6) continue
    dates.push(d.toISOString().slice(0, 10))
  }
  return dates
}

function makeBar(tradeDate, open, high, low, close, volumeLots, turnoverRate) {
  const ts = Date.parse(`${tradeDate}T15:00:00+08:00`)
  return {
    tradeDate,
    date: tradeDate,
    timestamp: ts,
    availableAt: ts,
    open: Number(open.toFixed(2)),
    high: Number(high.toFixed(2)),
    low: Number(low.toFixed(2)),
    close: Number(close.toFixed(2)),
    volume: Math.round(volumeLots),
    volumeShares: Math.round(volumeLots * 100),
    turnoverRate: Number(turnoverRate.toFixed(2)),
    isFinal: true,
  }
}

/**
 * Scenario 1: Classic Accumulation -> TR -> Spring -> Test -> SOS -> LPS -> Markup
 * Designed to trigger genuine causal Wyckoff Accumulation structure + realistic A-share turnover.
 */
export function buildAccumulationSample() {
  const count = 115
  const dates = buildTradingDates(count, '2025-07-01')
  const rows = []
  for (let i = 0; i < count; i++) {
    let close
    let open
    let high
    let low
    let vol = 10000
    let turn = 2.1
    if (i < 24) {
      close = 14.8 - i * 0.2
      open = close + 0.08
      high = Math.max(open, close) + 0.14
      low = Math.min(open, close) - 0.14
      vol = 11500 + (i % 4) * 900
      turn = 2.4 + (i % 3) * 0.35
    } else if (i < 95) {
      const phase = i - 24
      close = 10.0 + Math.sin((phase * Math.PI) / 5) * 0.62
      open = close - 0.04
      high = close + 0.13
      low = close - 0.13
      vol = 9500 + Math.round(Math.abs(Math.cos(phase / 3)) * 1200)
      turn = 1.9 + Math.abs(Math.sin(phase / 4)) * 0.9
    } else {
      const k = i - 95
      close = 11.55 + k * 0.16 + Math.sin(k * 0.9) * 0.08
      open = close - 0.1
      high = close + 0.18
      low = open - 0.1
      vol = 12800 + (k % 3) * 1100
      turn = 3.2 + (k % 4) * 0.45
    }
    rows.push(makeBar(dates[i], open, high, low, close, vol, turn))
  }

  const set = (i, low, high, close, volLots, turn) => {
    const open = (low + high) / 2
    rows[i] = makeBar(dates[i], open, high, low, close, volLots, turn)
  }

  // Spring (shakeout below TR support with rebound), recovery, low-vol Test, SOS breakout, LPS pullback, Markup
  set(85, 9.02, 9.92, 9.82, 14500, 3.8)
  set(86, 9.72, 10.32, 10.12, 10200, 2.5)
  set(87, 9.32, 10.06, 9.96, 6400, 1.4)
  set(88, 9.48, 10.1, 10.04, 4900, 1.1)
  set(89, 10.0, 10.42, 10.35, 9800, 2.3)
  set(90, 10.42, 11.55, 11.44, 21500, 5.4)
  set(91, 10.82, 11.42, 11.12, 11000, 2.8)
  set(92, 10.66, 11.12, 10.96, 6300, 1.5)
  set(93, 10.72, 11.44, 11.34, 6500, 1.6)
  set(94, 11.2, 11.72, 11.6, 13800, 3.5)

  return rows
}

/**
 * Scenario 2: Classic Distribution -> TR -> UTAD -> DemandTest -> SOW -> LPSY -> Markdown
 */
export function buildDistributionSample() {
  const acc = buildAccumulationSample()
  const pivot = 26.5
  return acc.map((b) => {
    const open = pivot - b.open
    const close = pivot - b.close
    const high = pivot - b.low
    const low = pivot - b.high
    return makeBar(b.tradeDate, open, high, low, close, b.volume, b.turnoverRate)
  })
}

/**
 * Scenario 3: Climax Stopping Action -> SC -> AR -> Low-Volume Secondary Test (ST) -> Stabilization
 */
export function buildStoppingActionSample() {
  const count = 92
  const dates = buildTradingDates(count, '2025-08-01')
  const rows = []
  for (let i = 0; i < count; i++) {
    const c = 14.2 - i * 0.042
    rows.push(makeBar(dates[i], c + 0.03, c + 0.11, c - 0.11, c, 10000, 2.0))
  }
  const set = (i, low, high, close, volLots, turn) => {
    const open = (low + high) / 2
    rows[i] = makeBar(dates[i], open, high, low, close, volLots, turn)
  }
  // Selling Climax (SC) -> Automatic Rally (AR) -> Pullback -> Low-Volume Secondary Test (ST) -> Recovery
  set(72, 8.75, 10.72, 10.42, 41000, 7.6)
  set(73, 10.32, 11.25, 11.05, 15200, 3.6)
  set(74, 10.92, 11.75, 11.52, 13400, 3.1)
  set(75, 10.8, 11.5, 11.18, 10800, 2.5)
  set(76, 9.0, 9.52, 9.42, 7800, 1.7)
  set(77, 9.12, 9.65, 9.54, 4800, 1.1)
  for (let i = 78; i < count; i++) {
    const k = i - 78
    const base = 9.75 + Math.sin(k * 0.55) * 0.72 + k * 0.055
    set(i, base - 0.18, base + 0.22, base + 0.08, 8600 + (k % 3) * 1400, 1.8 + (k % 3) * 0.4)
  }
  return rows
}

export const SAMPLE_SCENARIOS = {
  accumulation: {
    name: '底部吸筹突破（Spring → SOS → LPS → 主升）',
    subtitle: '箱体震荡洗盘收回后放量突破，筹码底部单峰集中并进入多头获利区',
    build: buildAccumulationSample,
  },
  distribution: {
    name: '高位派发破位（UTAD → SOW → LPSY → 下跌）',
    subtitle: '高位箱体诱多假突破后放量跌破下沿，上方形成密集套牢筹码峰',
    build: buildDistributionSample,
  },
  stopping: {
    name: '恐慌止跌与二次测试（SC → AR → ST 阶段 A）',
    subtitle: '下跌末端放量恐慌抛售、自然反弹后缩量二次测试确认止跌结构',
    build: buildStoppingActionSample,
  },
}
