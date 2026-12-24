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

test('all 3 showcase scenarios produce rich Wyckoff structures and 150-bin chip profiles', () => {
  const accBars = SAMPLE_SCENARIOS.accumulation.build()
  const accStudy = analyzeWyckoffStudy(accBars, { period: 'day' })
  assert.equal(accStudy.status, 'ready')
  const accTypes = accStudy.analysis.events.map((e) => e.type)
  for (const t of ['TR', 'Spring', 'Test', 'SOS', 'LPS', 'Markup']) {
    assert.ok(accTypes.includes(t), `accumulation missing ${t}: ${JSON.stringify(accTypes)}`)
  }
  const accDesc = describeWyckoffStudy(accStudy, 0, accBars.length - 1)
  assert.ok(accDesc.title && accDesc.events.length >= 4)

  const distBars = SAMPLE_SCENARIOS.distribution.build()
  const distStudy = analyzeWyckoffStudy(distBars, { period: 'day' })
  assert.equal(distStudy.status, 'ready')
  const distTypes = distStudy.analysis.events.map((e) => e.type)
  for (const t of ['TR', 'UTAD', 'DemandTest', 'SOW', 'LPSY', 'Markdown']) {
    assert.ok(distTypes.includes(t), `distribution missing ${t}: ${JSON.stringify(distTypes)}`)
  }

  const stopBars = SAMPLE_SCENARIOS.stopping.build()
  const stopStudy = analyzeWyckoffStudy(stopBars, { period: 'day' })
  assert.equal(stopStudy.status, 'ready')
  const stopTypes = stopStudy.analysis.events.map((e) => e.type)
  for (const t of ['SC', 'AR', 'ST']) {
    assert.ok(stopTypes.includes(t), `stopping missing ${t}: ${JSON.stringify(stopTypes)}`)
  }
  const stopDesc = describeWyckoffStudy(stopStudy, 0, stopBars.length - 1)
  assert.ok(stopDesc.reading.includes('下跌') || stopDesc.reading.includes('承接'), `unexpected stopping reading: ${stopDesc.reading}`)
  for (const ev of accDesc.events) {
    assert.ok(ev.name && ev.time && ev.detail, `incomplete event fields: ${JSON.stringify(ev)}`)
  }

  for (const [key, entry] of Object.entries(SAMPLE_SCENARIOS)) {
    const bars = entry.build()
    const chip = calculateChipDistribution(bars, bars.at(-1).tradeDate)
    assert.equal(chip.status, 'ready', `${key} chip status`)
    assert.equal(chip.data.histogram.prices.length, 150)
    assert.equal(chip.data.histogram.ratios.length, 150)
    assert.ok(chip.data.avgCost > 0 && chip.data.peakPrice > 0)
    const metrics = formatChipMetrics(chip)
    assert.equal(metrics.length, 7)
    assert.ok(metrics.every((m) => m.value !== '--'))
    console.log(
      `[PASS] ${key}: events=[${analyzeWyckoffStudy(bars, { period: 'day' }).analysis.events.map((e) => e.type).join(',')}] chipAvg=${chip.data.avgCost} profit=${(chip.data.profitRatio * 100).toFixed(1)}%`
    )
  }
})

test('zero-lookahead replay view strictly hides events confirmed after replayIndex', () => {
  const bars = SAMPLE_SCENARIOS.accumulation.build()
  const full = analyzeWyckoffCycle(bars, { period: 'day' })
  for (const idx of [69, 80, 85, 88, 90, 93, 100, bars.length - 1]) {
    const replayed = wyckoffReplayView(full, idx)
    assert.equal(replayed.bars.length, idx + 1)
    assert.ok(replayed.events.every((e) => e.confirmedIndex <= idx))
    assert.ok(replayed.ranges.every((r) => r.confirmedIndex <= idx))
  }
})

test('layoutWyckoffOverlay computes valid screen coordinates for playground viewport', () => {
  const bars = SAMPLE_SCENARIOS.accumulation.build()
  const study = analyzeWyckoffStudy(bars, { period: 'day' })
  const layout = layoutWyckoffOverlay({
    study,
    start: 0,
    end: bars.length - 1,
    xAt: (i) => 20 + i * 6,
    yAt: (p) => 400 - (p - 8) * 35,
    bounds: { left: 10, right: 740, top: 10, bottom: 420 },
    measureText: (s) => String(s).length * 7,
  })
  assert.ok(layout.ranges.length >= 1)
  assert.ok(layout.points.length >= 1)
  assert.ok(layout.labels.length >= 1)
})

test('analyzeWyckoffStudy accepts minimal OHLCV objects without isFinal/timestamp and guards empty replayIndex', () => {
  const minimal = SAMPLE_SCENARIOS.accumulation.build().map(({ tradeDate, open, high, low, close, volume }) => ({
    date: tradeDate, open, high, low, close, volume,
  }))
  const study = analyzeWyckoffStudy(minimal, { period: 'day', replayIndex: 95 })
  assert.equal(study.status, 'ready')
  assert.equal(study.analysis.bars.length, 96)
  const emptyStudy = analyzeWyckoffStudy([], { period: 'day', replayIndex: 0 })
  assert.equal(emptyStudy.status, 'warmup')
})

test('index.html playground exists and imports ESM barrel cleanly', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8')
  assert.ok(html.includes('./src/index.mjs'))
  assert.ok(html.includes('./examples/sample-bars.mjs'))
})
