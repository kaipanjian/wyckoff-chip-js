import {
  wyckoffDisplayPhase,
  wyckoffEventChartTag,
  wyckoffEventCode,
  wyckoffEventTier,
  wyckoffEventTone,
  wyckoffPhaseTone,
  wyckoffRegimeLabel,
} from './wyckoff-labels.mjs';
import {wyckoffEventKey, wyckoffWindow} from './wyckoff-presentation.mjs';

const priority = {
  Spring: 10, UTAD: 10, SOS: 10, SOW: 10,
  LPS: 9, LPSY: 9, BU: 9, SC: 9, BC: 9,
  AR: 8, ST: 8, Test: 8, DemandTest: 8,
  UT: 7, PS: 7, PSY: 7,
  Markup: 6, Markdown: 6,
  SetupFailed: 4, BreakoutFailed: 4, RangeReentered: 4, UnconfirmedExit: 4,
  TR: 3, SupportTest: 2, ResistanceTest: 2,
};

const phaseText = {
  A: '趋势停顿',
  B: '区间震荡',
  C: '边界测试',
  D: '突破确认',
  E: '趋势延续',
  forming: '筑箱中',
  failed: '失效',
};

const upperTypes = new Set(['PSY', 'BC', 'UT', 'UTAD', 'DemandTest', 'LPSY', 'SOS', 'Markup', 'ResistanceTest']);
const overlap = (a, b, gap = 2) => a.left < b.right + gap && a.right + gap > b.left && a.top < b.bottom + gap && a.bottom + gap > b.top;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const isUpper = e => e.type === 'AR' ? e.direction > 0 : e.type === 'ST' ? e.direction < 0 : upperTypes.has(e.type);

function segmentsIntersect(a1, a2, b1, b2) {
  const ccw = (p, q, r) => (r.y - p.y) * (q.x - p.x) > (q.y - p.y) * (r.x - p.x);
  return ccw(a1, b1, b2) !== ccw(a2, b1, b2) && ccw(a1, a2, b1) !== ccw(a1, a2, b2);
}

function segmentIntersectsRect(p1, p2, rect) {
  const minX = Math.min(p1.x, p2.x), maxX = Math.max(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y), maxY = Math.max(p1.y, p2.y);
  if (maxX < rect.left || minX > rect.right || maxY < rect.top || minY > rect.bottom) return false;
  const tl = {x: rect.left, y: rect.top}, tr = {x: rect.right, y: rect.top};
  const bl = {x: rect.left, y: rect.bottom}, br = {x: rect.right, y: rect.bottom};
  return segmentsIntersect(p1, p2, tl, tr)
    || segmentsIntersect(p1, p2, tr, br)
    || segmentsIntersect(p1, p2, br, bl)
    || segmentsIntersect(p1, p2, bl, tl);
}

function mergePhaseBlips(rawPhases, minBars = 4) {
  if (rawPhases.length <= 1) return rawPhases;
  const list = rawPhases.map(item => ({...item}));
  const coalesced = [];
  for (let i = 0; i < list.length; i++) {
    const seg = list[i];
    const span = seg.last - seg.first + 1;
    const isLast = i === list.length - 1;
    const prev = coalesced[coalesced.length - 1];
    // Merge short interior blips (< 4 bars) into the preceding segment to stop ribbon flicker.
    if (!isLast && prev && span < minBars && seg.phase !== 'forming') {
      prev.last = seg.last;
      prev.right = seg.right;
      continue;
    }
    if (prev && prev.phase === seg.phase && prev.id === seg.id && prev.direction === seg.direction && prev.tone === seg.tone) {
      prev.last = seg.last;
      prev.right = seg.right;
      if (seg.regime && seg.regime !== 'neutral') prev.regime = seg.regime;
      continue;
    }
    coalesced.push(seg);
  }
  // If the leading segment is a tiny non-forming stub followed by a wider segment, absorb into next.
  if (coalesced.length >= 2 && coalesced[0].phase !== 'forming') {
    const firstSpan = coalesced[0].last - coalesced[0].first + 1;
    const nextSpan = coalesced[1].last - coalesced[1].first + 1;
    if (firstSpan < minBars && nextSpan >= minBars) {
      coalesced[1].first = coalesced[0].first;
      coalesced[1].left = coalesced[0].left;
      coalesced.shift();
    }
  }
  return coalesced;
}

function formatPhaseStripText(phase, measureText) {
  let name = phaseText[phase.phase] || '';
  if (phase.phase === 'B' && phase.regime && phase.regime !== 'neutral') {
    const label = wyckoffRegimeLabel(phase.regime);
    if (label) name = label.replace(/观察$/, '构筑');
  } else if (phase.phase === 'A' && phase.regime && phase.regime !== 'neutral') {
    const label = wyckoffRegimeLabel(phase.regime);
    if (label) name = label;
  }
  const code = phase.phase.length === 1 ? phase.phase : '';
  const full = code ? code + ' ' + name : name;
  const room = phase.right - phase.left - 6;
  if (room >= measureText(full)) return full;
  if (code && room >= measureText(code)) return code;
  if (!code && name && room >= measureText(name)) return name;
  return '';
}

export function layoutWyckoffOverlay({
  study,
  start,
  end,
  xAt,
  yAt,
  bounds,
  measureText = text => text.length * 8,
  layers = null,
  reserveBottomRight = true,
  maxLabels = 7,
  minLabelGap = 28,
}) {
  const out = {ranges: [], levels: [], phases: [], points: [], links: [], turns: [], labels: []};
  if (study?.status !== 'ready' || end < start) return out;
  const {analysis, sourceIndices: indices} = study, {left, right, top, bottom} = bounds, width = right - left;
  if (!indices?.length || width <= 0 || bottom - top <= 22) return out;
  const {first, last} = wyckoffWindow(indices, start, end);
  if (first > last) return out;
  const showBox = layers?.showBox !== false;
  const showEvents = layers?.showEvents !== false;
  const showSwings = layers?.showSwings !== false;
  const x = i => xAt(indices[i]), step = Math.abs(xAt(indices[first] + 1) - x(first)) || 6;
  const leftEdge = i => Math.max(left, x(i) - step / 2), rightEdge = i => Math.min(right, x(i) + step / 2);
  const state = analysis.timeline[last], candles = [], bodies = [];
  out.visibleState = state;
  if (state?.ready === false) return out;

  // Only a range known at the right edge of this historical view can cover its formation bars.
  const known = (analysis.ranges || []).filter(r => r.confirmedIndex <= last && r.confirmedIndex >= first && Number.isInteger(r.startIndex));
  let next = 0;
  const rawPhases = [];
  for (let i = first; i <= last; i++) {
    const bar = analysis.bars?.[i], at = analysis.timeline[i];
    if (!at) continue;
    if (bar) {
      const hi = Number.isFinite(bar.high) ? bar.high : Math.max(bar.open, bar.close);
      const lo = Number.isFinite(bar.low) ? bar.low : Math.min(bar.open, bar.close);
      const topY = Math.min(yAt(hi), yAt(lo));
      const botY = Math.max(yAt(hi), yAt(lo));
      const inset = botY - topY > 4 ? 1 : 0;
      const cLeft = x(i) - step * 0.32, cRight = x(i) + step * 0.32;
      candles.push({
        left: cLeft,
        right: cRight,
        top: topY + inset,
        bottom: botY - inset,
      });
      bodies.push({
        left: cLeft,
        right: cRight,
        top: Math.min(yAt(bar.open), yAt(bar.close)),
        bottom: Math.max(yAt(bar.open), yAt(bar.close)),
      });
    }
    while (next < known.length && known[next].confirmedIndex < i) next++;
    const forming = known[next] && i >= known[next].startIndex && i < known[next].confirmedIndex ? known[next] : null;
    // Never let a later range's forming lead-in clobber an active box on at.range.
    const activeRangeAt = at.phase === 'failed' ? null : at.range;
    const box = activeRangeAt || forming;
    const isFormingBar = Boolean(forming && (!activeRangeAt || activeRangeAt.id === forming.id));
    const phase = isFormingBar && at.phase !== 'A' ? 'forming' : at.phase;
    const regime = box?.regime || at.regime || 'neutral';
    const isBodyBar = phase !== 'E' && (box?.markupIndex == null || i < box.markupIndex);
    if (showBox && box) {
      const prev = out.ranges[out.ranges.length - 1];
      if (prev?.id === box.id && prev.last === i - 1) {
        prev.last = i;
        prev.right = rightEdge(i);
        if (isBodyBar) {
          prev.bodyLast = i;
          prev.bodyRight = rightEdge(i);
        }
        if (regime && regime !== 'neutral') prev.regime = regime;
      } else {
        const lEdge = leftEdge(i);
        const rEdge = rightEdge(i);
        out.ranges.push({
          id: box.id,
          first: i,
          last: i,
          left: lEdge,
          right: rEdge,
          bodyLast: isBodyBar ? i : null,
          bodyRight: isBodyBar ? rEdge : lEdge,
          lower: box.lower,
          upper: box.upper,
          regime,
          isActive: false,
        });
      }
    }
    if (!phaseText[phase]) continue;
    const prior = rawPhases[rawPhases.length - 1], id = box?.id, dir = at.direction || 0;
    const segTone = phase === 'forming' ? 'neutral' : wyckoffPhaseTone(at);
    if (prior?.phase === phase && prior.id === id && prior.direction === dir && prior.tone === segTone && prior.last === i - 1) {
      prior.last = i;
      prior.right = rightEdge(i);
      if (regime && regime !== 'neutral') prior.regime = regime;
      prior.tone = segTone;
      continue;
    }
    rawPhases.push({
      id,
      phase,
      direction: dir,
      regime,
      tone: segTone,
      first: i,
      last: i,
      left: leftEdge(i),
      right: rightEdge(i),
      title: phase === 'forming' ? '筑箱中' : wyckoffDisplayPhase(at),
    });
  }

  // Mark ONLY the current active box as isActive = true; all older completed boxes are dimmed historical context.
  const activeRangeId = state.phase === 'failed' ? null : (state.range?.id ?? null);
  for (let idx = 0; idx < out.ranges.length; idx++) {
    const r = out.ranges[idx];
    r.isActive = activeRangeId != null
      ? r.id === activeRangeId
      : (idx === out.ranges.length - 1 && r.last === last);
  }

  out.phases = mergePhaseBlips(rawPhases, 4);
  // Guarantee minimum visible width for a 1-3 bar live right-edge phase so the ribbon ALWAYS matches the HUD.
  if (out.phases.length >= 2) {
    const tail = out.phases[out.phases.length - 1];
    const prev = out.phases[out.phases.length - 2];
    const tailCode = tail.phase.length === 1 ? tail.phase : (phaseText[tail.phase] || '');
    const minTailW = Math.max(20, measureText(tailCode) + 10);
    if (tail.right - tail.left < minTailW) {
      const newSplit = Math.max(prev.left + 14, tail.right - minTailW);
      if (newSplit < tail.left) {
        prev.right = newSplit;
        tail.left = newSplit;
      }
    }
  }
  for (const phase of out.phases) {
    phase.text = formatPhaseStripText(phase, measureText);
  }

  const occupied = [];
  const levelBoxes = [];
  // Reserve bottom-right fullscreen `[ ]` button area so level tags and pills never overlap it.
  if (reserveBottomRight && right - left > 120 && bottom - top > 80) {
    occupied.push({left: right - 46, right, top: bottom - 46, bottom});
  }

  function addLevel(side, price, x1, x2, opts = {}) {
    const watch = Boolean(opts.watch);
    const isActive = opts.isActive !== false;
    const skipLabel = Boolean(opts.skipLabel);
    const secondary = Boolean(opts.secondary);
    const flipped = Boolean(opts.flipped);
    const tone = opts.tone || (side === 'lower' ? 'support' : 'resistance');
    const y = yAt(price);
    if (x2 <= x1 || !Number.isFinite(y) || y < top + 21 || y > bottom) return;
    const baseName = opts.customLabel || ((side === 'upper' ? '阻力' : '支撑') + (watch ? '观察' : ''));
    const full = baseName + ' ' + price.toFixed(2);
    const room = x2 - x1;
    const text = skipLabel
      ? ''
      : (room >= measureText(full) + 14 ? full : room >= measureText(baseName) + 10 ? baseName : '');
    const level = {side, price, y, left: x1, right: x2, watch, isActive, tone, secondary, flipped};
    if (text) {
      const h = 15, w = measureText(text) + 8;
      const aboveFirst = y - h - 2 >= top + 20;
      const yCandidates = aboveFirst ? [y - h - 2, y + 2] : [y + 2, y - h - 2];
      const xRights = [x2 - 2];
      if (reserveBottomRight && x2 - 2 > right - 48) xRights.push(right - 48);
      let placed = null;
      for (const labelRight of xRights) {
        for (const topY of yCandidates) {
          const rect = {left: labelRight - w, right: labelRight, top: topY, bottom: topY + h};
          if (rect.left < left + 4 || rect.right > right - 1 || rect.top < top + 19 || rect.bottom > bottom - 1) continue;
          if (occupied.some(r => overlap(r, rect, 2))) continue;
          placed = rect;
          break;
        }
        if (placed) break;
      }
      if (placed) {
        level.label = {...placed, text};
        occupied.push(placed);
        levelBoxes.push(placed);
      }
    }
    out.levels.push(level);
  }

  if (showBox) {
    const lastClose = analysis.bars?.[last]?.close;
    const isBreakoutUp = (state.phase === 'D' || state.phase === 'E') && state.direction > 0 && Number.isFinite(lastClose);
    const isBreakoutDown = (state.phase === 'D' || state.phase === 'E') && state.direction < 0 && Number.isFinite(lastClose);
    for (const r of out.ranges) {
      if (!r.isActive) {
        // Historical completed boxes: faint dotted boundary lines only, ZERO price pills.
        addLevel('upper', r.upper, r.left, r.bodyRight > r.left ? r.bodyRight : r.right, {isActive: false, skipLabel: true});
        addLevel('lower', r.lower, r.left, r.bodyRight > r.left ? r.bodyRight : r.right, {isActive: false, skipLabel: true});
        continue;
      }
      if (isBreakoutUp && lastClose > r.upper) {
        addLevel('upper', r.upper, r.left, r.right, {isActive: true, customLabel: '原箱顶支撑', tone: 'support', flipped: true});
        addLevel('lower', r.lower, r.left, r.bodyRight > r.left ? r.bodyRight : r.right, {isActive: true, customLabel: '原箱底', tone: 'muted', secondary: true});
      } else if (isBreakoutDown && lastClose < r.lower) {
        addLevel('lower', r.lower, r.left, r.right, {isActive: true, customLabel: '原箱底阻力', tone: 'resistance', flipped: true});
        addLevel('upper', r.upper, r.left, r.bodyRight > r.left ? r.bodyRight : r.right, {isActive: true, customLabel: '原箱顶', tone: 'muted', secondary: true});
      } else {
        addLevel('upper', r.upper, r.left, r.right, {isActive: true});
        addLevel('lower', r.lower, r.left, r.right, {isActive: true});
      }
    }
    for (const side of ['upper', 'lower']) {
      const edge = state?.forming?.[side];
      if (edge && edge.confirmedIndex <= last) {
        addLevel(side, edge.price, leftEdge(Math.max(first, edge.startIndex)), rightEdge(last), {watch: true, isActive: true});
      }
    }
  }

  if (showEvents) {
    const confirmed = analysis.events.filter(e => e.confirmedIndex <= last && priority[e.type]);
    // Track bars that already carry a major event so duplicate minor boundary tests on the same bar don't clutter.
    const majorBarSides = new Set();
    for (const event of confirmed) {
      if (event.index < first || event.index > last) continue;
      if (wyckoffEventTier(event) === 'major') {
        majorBarSides.add(`${event.index}:${isUpper(event) ? 'u' : 'l'}`);
      }
    }
    for (const event of confirmed) {
      if (event.index < first || event.index > last) continue;
      const bar = analysis.bars?.[event.index];
      if (!bar) continue;
      const upper = isUpper(event);
      const tier = wyckoffEventTier(event);
      if (tier === 'minor' && majorBarSides.has(`${event.index}:${upper ? 'u' : 'l'}`)) continue;
      const price = event.price ?? (upper ? bar.high : bar.low);
      const px = x(event.index), py = yAt(price);
      if (!Number.isFinite(py) || px < left || px > right || py < top || py > bottom) continue;
      const isSuperseded = Boolean(event.superseded) && (event.supersededIndex == null || event.supersededIndex <= last);
      const basePriority = priority[event.type];
      const code = wyckoffEventCode(event.type);
      const text = wyckoffEventChartTag(event.type, event.direction);
      out.points.push({
        event,
        key: wyckoffEventKey(event),
        index: indices[event.index],
        barIndex: event.index,
        rangeId: event.rangeId ?? null,
        x: px,
        y: py,
        upper,
        direction: event.direction,
        superseded: isSuperseded,
        priority: isSuperseded ? Math.max(1, basePriority - 5) : basePriority,
        tier,
        tone: isSuperseded ? 'muted' : wyckoffEventTone(event),
        code,
        text,
      });
    }
  }

  if (showSwings) {
    // Earlier servers return semantic events without wave geometry. Draw the observed closes on those charts.
    if (!Array.isArray(analysis.swings)) {
      for (let i = Math.max(1, first); i <= last; i++) {
        const before = analysis.bars?.[i - 1], bar = analysis.bars?.[i];
        if (before && bar) {
          out.links.push({from: {x: x(i - 1), y: yAt(before.close)}, to: {x: x(i), y: yAt(bar.close)}, closeLine: true});
        }
      }
    } else {
      const turns = analysis.swings;
      let previous = null;
      for (const turn of turns) {
        if (turn.confirmedIndex > last || !Number.isFinite(turn.price)) continue;
        const point = {x: x(turn.index), y: yAt(turn.price), side: turn.side, index: turn.index, rangeId: turn.rangeId};
        if (turn.index >= first && point.x <= right && point.x >= left && point.y <= bottom && point.y >= top + 18) {
          out.turns.push(point);
        }
        if (previous && turn.index >= first && turn.index > previous.index && point.side !== previous.side) {
          out.links.push({from: previous, to: point});
        }
        previous = point;
      }
      const close = analysis.bars?.[last]?.close;
      if (previous && previous.index < last && Number.isFinite(close)) {
        out.links.push({from: previous, to: {x: x(last), y: yAt(close)}, open: true});
      }
    }
  }

  if (showEvents) {
    placeLabels(out, bounds, occupied, levelBoxes, candles, bodies, measureText, {
      maxLabels,
      minLabelGap,
      activeRangeId,
      lastBarIndex: last,
    });
  }
  return out;
}

function placeLabels(
  out,
  bounds,
  occupied,
  levelBoxes,
  candles,
  bodies,
  measure,
  {maxLabels = 7, minLabelGap = 28, activeRangeId = null, lastBarIndex = -1} = {},
) {
  const {left, right, top, bottom} = bounds;
  const width = right - left;
  const cap = Math.max(1, Math.min(maxLabels, width < 320 ? 6 : 7));
  const majorPoints = out.points.filter(p => p.tier === 'major');
  const seen = new Set(), repeats = [];
  // Active (non-superseded) events always sort ahead of superseded ones.
  const ordered = [...majorPoints].sort((a, b) =>
    Number(Boolean(a.superseded)) - Number(Boolean(b.superseded))
    || b.priority - a.priority
    || b.index - a.index
  );
  const primary = ordered.filter(p => {
    const dedupKey = p.superseded ? `sup:${p.event.type}` : p.event.type;
    if (seen.has(dedupKey)) { repeats.push(p); return false; }
    seen.add(dedupKey);
    return true;
  });
  const leaders = [];
  const historicalBoxCounts = new Map();

  for (const p of primary.concat(repeats)) {
    if (out.labels.length >= cap) break;
    const isHistoricalBox = activeRangeId != null && p.rangeId != null && p.rangeId !== activeRangeId;
    if (isHistoricalBox && (historicalBoxCounts.get(p.rangeId) || 0) >= 2) continue;
    const isUrgentRightEdge = !p.superseded && p.priority >= 9 && lastBarIndex >= 0 && (lastBarIndex - p.barIndex <= 3);
    // Enforce minimum horizontal spacing on the same vertical side to prevent crowded clutter.
    const effGap = isUrgentRightEdge ? Math.min(minLabelGap, 14) : minLabelGap;
    if (out.labels.some(l => l.point.upper === p.upper && Math.abs(l.point.x - p.x) < effGap)) continue;
    // Prevent repeated identical event types crowding close together.
    if (out.labels.some(l => l.point.event.type === p.event.type && Math.abs(l.point.x - p.x) < Math.max(56, minLabelGap * 2))) continue;
    const label = findSpace(p, isUrgentRightEdge);
    if (label) {
      out.labels.push(label);
      occupied.push(label);
      leaders.push(label.leader);
      if (isHistoricalBox) historicalBoxCounts.set(p.rangeId, (historicalBoxCounts.get(p.rangeId) || 0) + 1);
    }
  }

  function findSpace(p, isUrgentRightEdge) {
    const candidates = Array.from(new Set([p.text, p.code]));
    const distances = isUrgentRightEdge ? [17, 30, 44, 58] : [17, 31, 45];
    // mode: 'wick' avoids full candle wicks, 'body' avoids candle bodies, 'any' allows overlap only for urgent right-edge escape.
    const tryPlacement = (mode) => {
      const blockers = mode === 'wick' ? candles : mode === 'body' ? bodies : null;
      for (const text of candidates) {
        const w = measure(text) + 10, h = 16;
        if (width < w + 6) continue;
        const shifts = isUrgentRightEdge
          ? [0, -w * 0.36, -w * 0.65, -w * 0.95, -w * 1.25, w * 0.36]
          : [0, -w * 0.36, w * 0.36];
        const signs = p.upper ? [-1, 1] : [1, -1];
        for (const sign of signs) {
          for (const distance of distances) {
            for (const shift of shifts) {
              const lx = clamp(p.x - w / 2 + shift, left + 2, right - w - 2);
              const ly = p.y + sign * distance - h / 2;
              const r = {left: lx, right: lx + w, top: ly, bottom: ly + h};
              if (ly < top + 20 || r.bottom > bottom - 2) continue;
              if (occupied.some(o => overlap(o, r, 3))) continue;
              if (blockers && blockers.some(c => overlap(c, r, 0))) continue;
              const anchorTo = {x: clamp(p.x, r.left + 4, r.right - 4), y: p.y < r.top ? r.top : r.bottom};
              const seg = {from: {x: p.x, y: p.y}, to: anchorTo};
              if (leaders.some(other => segmentsIntersect(seg.from, seg.to, other.from, other.to))) continue;
              if (mode === 'wick' && levelBoxes.some(lb => segmentIntersectsRect(seg.from, seg.to, lb))) continue;
              return {...r, point: p, text, baseline: ly + 11.5, leader: seg};
            }
          }
        }
        // Horizontal & upward escape at chart extremes (ensures right-edge SOW/SOS never drops behind `[ ]`).
        if (p.priority >= 7 || isUrgentRightEdge) {
          const yOffsets = isUrgentRightEdge ? [0, -18, -36, -54, 18] : [0];
          const xPositions = isUrgentRightEdge
            ? [p.x - w - 8, p.x - w - 24, p.x - w - 42, p.x + 8]
            : [p.x - w - 8, p.x + 8];
          for (const dy of yOffsets) {
            const ly = clamp(p.y + dy - h / 2, top + 20, bottom - h - 2);
            for (const lx of xPositions) {
              const r = {left: lx, right: lx + w, top: ly, bottom: ly + h};
              if (r.left < left + 2 || r.right > right - 2) continue;
              if (occupied.some(o => overlap(o, r, 3))) continue;
              if (blockers && blockers.some(c => overlap(c, r, 0))) continue;
              const anchorTo = {x: lx < p.x ? r.right : r.left, y: (r.top + r.bottom) / 2};
              const seg = {from: {x: p.x, y: p.y}, to: anchorTo};
              if (leaders.some(other => segmentsIntersect(seg.from, seg.to, other.from, other.to))) continue;
              if (mode === 'wick' && levelBoxes.some(lb => segmentIntersectsRect(seg.from, seg.to, lb))) continue;
              return {...r, point: p, text, baseline: ly + 11.5, leader: seg};
            }
          }
        }
      }
      return null;
    };
    return tryPlacement('wick') || tryPlacement('body') || (isUrgentRightEdge ? tryPlacement('any') : null);
  }
}

export function hitWyckoffEvent(layout, x, y) {
  if (!layout) return null;
  let nearest = null, distance = Infinity;
  for (const l of layout.labels) {
    if (x >= l.left - 2 && x <= l.right + 2 && y >= l.top - 2 && y <= l.bottom + 2) return l.point.event;
  }
  for (const p of layout.points) {
    const d = Math.hypot(x - p.x, y - p.y);
    if (d <= 10 && (d < distance || d === distance && p.priority > nearest.priority)) {
      nearest = p;
      distance = d;
    }
  }
  return nearest?.event ?? null;
}
