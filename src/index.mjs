export * from './wyckoff-structure.mjs'
export * from './wyckoff-cycle.mjs'
export * from './wyckoff-recovery.mjs'
export * from './wyckoff-replay.mjs'
export * from './wyckoff-strategy.mjs'
export * from './wyckoff-app-study.mjs'
export * from './wyckoff-labels.mjs'
export * from './wyckoff-presentation.mjs'
export * from './wyckoff-overlay-layout.mjs'
export * from './wyckoff-overlay-painter.mjs'
export * from './chip-distribution.mjs'

import { readWyckoffAppBars, createWyckoffStudyResult } from './wyckoff-app-study.mjs'
import { analyzeWyckoffCycle } from './wyckoff-cycle.mjs'
import { withWyckoffRecoveries, wyckoffRecoveryScenario } from './wyckoff-recovery.mjs'
import { wyckoffReplayView } from './wyckoff-replay.mjs'

/**
 * Convenience one-call helper: normalizes OHLCV bars, runs strict zero-lookahead
 * Wyckoff cycle & recovery analysis, and returns a study ready for `describeWyckoffStudy`
 * and `paintWyckoffOverlay`.
 */
export function analyzeWyckoffStudy(rows, options = {}) {
  const { period = 'day', maxBars, lookback = 48, replayIndex = null, dailyContext = null } = options
  const preparedRows = Array.isArray(rows)
    ? rows.map((r) => {
        if (!r || typeof r !== 'object') return r
        const out = { ...r }
        if (out.isFinal === undefined) out.isFinal = true
        if (out.timestamp == null && out.tradeTime == null) {
          const d = String(out.tradeDate ?? out.date ?? '').trim()
          if (/^\d{4}-\d{2}-\d{2}/.test(d)) {
            const parsed = Date.parse(`${d.slice(0, 10)}T15:00:00+08:00`)
            if (Number.isFinite(parsed)) out.timestamp = parsed
          }
        }
        return out
      })
    : rows
  const normalized = readWyckoffAppBars(preparedRows, maxBars ? { maxBars } : {})
  const fullAnalysis = withWyckoffRecoveries(analyzeWyckoffCycle(normalized.bars, { period, lookback }))
  const clampedReplay = Number.isInteger(replayIndex) && fullAnalysis.bars.length > 0
    ? Math.max(0, Math.min(fullAnalysis.bars.length - 1, replayIndex))
    : null
  const analysis = clampedReplay != null ? wyckoffReplayView(fullAnalysis, clampedReplay) : fullAnalysis
  const slicedNormalized = clampedReplay != null
    ? {
        bars: normalized.bars.slice(0, clampedReplay + 1),
        sourceIndices: normalized.sourceIndices.slice(0, clampedReplay + 1),
        unconfirmed: normalized.unconfirmed,
      }
    : normalized
  const plan = analysis.bars.length > 0
    ? wyckoffRecoveryScenario(analysis, analysis.bars.length - 1, dailyContext)
    : null
  return createWyckoffStudyResult(slicedNormalized, { analysis, plan }, period)
}
