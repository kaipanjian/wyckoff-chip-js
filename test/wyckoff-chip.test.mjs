import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  analyzeWyckoffStudy,
  analyzeWyckoffCycle,
  wyckoffReplayView,
  describeWyckoffStudy,
  layoutWyckoffOverlay,
  calculateChipDistribution,
  formatChipMetrics,
} from '../src/index.mjs'
import { SAMPLE_SCENARIOS } from '../examples/sample-bars.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

test('all 4 real A-share historical cases produce genuine Wyckoff structures and 150-bin chip profiles', () => {
  const catlBars = SAMPLE_SCENARIOS.catl_2024.build()
  const catlStudy = analyzeWyckoffStudy(catlBars, { period: 'day' })
  assert.equal(catlStudy.status, 'ready')
  const catlTypes = catlStudy.analysis.events.map((e) => e.type)
  for (const t of ['SC', 'AR', 'ST', 'TR', 'Spring', 'SOS', 'Markup']) {
    assert.ok(catlTypes.includes(t), `catl_2024 missing ${t}: ${JSON.stringify(catlTypes)}`)
  }
  const catlDesc = describeWyckoffStudy(catlStudy, 0, catlBars.length - 1)
  assert.equal(catlDesc.regime, 'accumulation')
  assert.equal(catlDesc.phase, 'E')
  for (const ev of catlDesc.events) {
    assert.ok(ev.name && ev.time && ev.detail, `incomplete event fields: ${JSON.stringify(ev)}`)
  }

  const moutaiBars = SAMPLE_SCENARIOS.moutai_2024.build()
  const moutaiStudy = analyzeWyckoffStudy(moutaiBars, { period: 'day' })
  assert.equal(moutaiStudy.status, 'ready')
  const moutaiTypes = moutaiStudy.analysis.events.map((e) => e.type)
  for (const t of ['TR', 'UTAD', 'SOW', 'LPSY', 'Markdown']) {
    assert.ok(moutaiTypes.includes(t), `moutai_2024 missing ${t}: ${JSON.stringify(moutaiTypes)}`)
  }

  const hygonBars = SAMPLE_SCENARIOS.hygon_2026.build()
  const hygonStudy = analyzeWyckoffStudy(hygonBars, { period: 'day' })
  assert.equal(hygonStudy.status, 'ready')
  const hygonTypes = hygonStudy.analysis.events.map((e) => e.type)
  for (const t of ['TR', 'UTAD', 'DemandTest', 'SOW', 'LPSY', 'Markdown']) {
    assert.ok(hygonTypes.includes(t), `hygon_2026 missing ${t}: ${JSON.stringify(hygonTypes)}`)
  }

  const iflyBars = SAMPLE_SCENARIOS.iflytek_2023.build()
  const iflyStudy = analyzeWyckoffStudy(iflyBars, { period: 'day' })
  assert.equal(iflyStudy.status, 'ready')
  const iflyTypes = iflyStudy.analysis.events.map((e) => e.type)
  for (const t of ['SC', 'AR', 'TR', 'Spring', 'SOS', 'Markup']) {
    assert.ok(iflyTypes.includes(t), `iflytek_2023 missing ${t}: ${JSON.stringify(iflyTypes)}`)
  }

  for (const [key, entry] of Object.entries(SAMPLE_SCENARIOS)) {
    const bars = entry.build()
    assert.ok(bars.length >= 150, `${key} should have real multi-month history`)
    const chip = calculateChipDistribution(bars, bars.at(-1).tradeDate)
    assert.equal(chip.status, 'ready', `${key} chip status`)
    assert.equal(chip.data.histogram.prices.length, 150)
    assert.equal(chip.data.histogram.ratios.length, 150)
    assert.ok(chip.data.avgCost > 0 && chip.data.peakPrice > 0)
    const metrics = formatChipMetrics(chip)
    assert.equal(metrics.length, 7)
    assert.ok(metrics.every((m) => m.value !== '--'))
    console.log(
      `[PASS] ${key} (${entry.stockName} ${entry.code}): events=[${analyzeWyckoffStudy(bars, { period: 'day' }).analysis.events.map((e) => e.type).join(',')}] chipAvg=${chip.data.avgCost} profit=${(chip.data.profitRatio * 100).toFixed(1)}%`
    )
  }
})

test('zero-lookahead replay view strictly hides events confirmed after replayIndex on real CATL data', () => {
  const bars = SAMPLE_SCENARIOS.catl_2024.build()
  const full = analyzeWyckoffCycle(bars, { period: 'day' })
  for (const idx of [69, 85, 100, 115, 130, 145, bars.length - 1]) {
    const replayed = wyckoffReplayView(full, idx)
    assert.equal(replayed.bars.length, idx + 1)
    assert.ok(replayed.events.every((e) => e.confirmedIndex <= idx))
    assert.ok(replayed.ranges.every((r) => r.confirmedIndex <= idx))
  }
})

test('layoutWyckoffOverlay computes valid screen coordinates for playground viewport', () => {
  const bars = SAMPLE_SCENARIOS.catl_2024.build()
  const study = analyzeWyckoffStudy(bars, { period: 'day' })
  const layout = layoutWyckoffOverlay({
    study,
    start: 0,
    end: bars.length - 1,
    xAt: (i) => 20 + i * 5,
    yAt: (p) => 420 - (p - 120) * 2.2,
    bounds: { left: 10, right: 780, top: 10, bottom: 420 },
    measureText: (s) => String(s).length * 7,
  })
  assert.ok(layout.ranges.length >= 1)
  assert.ok(layout.points.length >= 1)
  assert.ok(layout.labels.length >= 1)
})

test('analyzeWyckoffStudy accepts minimal OHLCV objects without isFinal/timestamp and guards empty replayIndex', () => {
  const minimal = SAMPLE_SCENARIOS.catl_2024.build().map(({ tradeDate, open, high, low, close, volume }) => ({
    date: tradeDate, open, high, low, close, volume,
  }))
  const study = analyzeWyckoffStudy(minimal, { period: 'day', replayIndex: 135 })
  assert.equal(study.status, 'ready')
  assert.equal(study.analysis.bars.length, 136)
  const emptyStudy = analyzeWyckoffStudy([], { period: 'day', replayIndex: 0 })
  assert.equal(emptyStudy.status, 'warmup')
})

test('index.html playground exists and imports ESM barrel cleanly', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8')
  assert.ok(html.includes('./src/index.mjs'))
  assert.ok(html.includes('./examples/sample-bars.mjs'))
  assert.ok(html.includes('catl_2024'))
})
