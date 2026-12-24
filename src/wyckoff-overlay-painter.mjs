import {layoutWyckoffOverlay} from './wyckoff-overlay-layout.mjs';

const themes = {
  light: {
    surface: '#ffffff',
    levelPill: 'rgba(255,255,255,0.92)',
    ink: '#1e293b',
    wave: 'rgba(36,92,144,0.68)',
    open: 'rgba(36,92,144,0.45)',
    demand: '#dc2626',
    demandBg: 'rgba(220,38,38,0.12)',
    demandBorder: 'rgba(220,38,38,0.42)',
    supply: '#059669',
    supplyBg: 'rgba(5,150,105,0.12)',
    supplyBorder: 'rgba(5,150,105,0.42)',
    support: '#059669',
    supportBand: 'rgba(5,150,105,0.08)',
    resistance: '#d97706',
    resistanceBand: 'rgba(217,119,6,0.08)',
    muted: '#64748b',
    mutedBg: 'rgba(100,116,139,0.11)',
    mutedBorder: 'rgba(100,116,139,0.34)',
    minorDot: 'rgba(100,116,139,0.52)',
    frame: 'rgba(148,163,184,0.30)',
    ribbonDivider: 'rgba(100,116,139,0.45)',
    fillAccumulation: 'rgba(220,38,38,0.10)',
    fillDistribution: 'rgba(5,150,105,0.10)',
    fillNeutral: 'rgba(71,85,105,0.09)',
    band: '#edf2f7',
    alternate: '#f6f9fc',
    bandDemand: 'rgba(220,38,38,0.10)',
    bandSupply: 'rgba(5,150,105,0.10)',
    highlightHalo: 'rgba(27,100,242,0.22)',
    highlightStroke: '#1b64f2',
  },
  dark: {
    surface: '#1e1e22',
    levelPill: 'rgba(30,30,34,0.90)',
    ink: '#e2e8f0',
    wave: 'rgba(140,188,231,0.68)',
    open: 'rgba(140,188,231,0.46)',
    demand: '#f87171',
    demandBg: 'rgba(248,113,113,0.14)',
    demandBorder: 'rgba(248,113,113,0.46)',
    supply: '#34d399',
    supplyBg: 'rgba(52,211,153,0.14)',
    supplyBorder: 'rgba(52,211,153,0.46)',
    support: '#34d399',
    supportBand: 'rgba(52,211,153,0.08)',
    resistance: '#f59e0b',
    resistanceBand: 'rgba(245,158,11,0.08)',
    muted: '#94a3b8',
    mutedBg: 'rgba(148,163,184,0.13)',
    mutedBorder: 'rgba(148,163,184,0.34)',
    minorDot: 'rgba(148,163,184,0.48)',
    frame: 'rgba(148,163,184,0.20)',
    ribbonDivider: 'rgba(148,163,184,0.32)',
    fillAccumulation: 'rgba(248,113,113,0.11)',
    fillDistribution: 'rgba(52,211,153,0.11)',
    fillNeutral: 'rgba(148,163,184,0.10)',
    band: '#27323d',
    alternate: '#202933',
    bandDemand: 'rgba(248,113,113,0.17)',
    bandSupply: 'rgba(52,211,153,0.17)',
    highlightHalo: 'rgba(96,165,250,0.28)',
    highlightStroke: '#60a5fa',
  },
};

function scaleColorAlpha(color, factor) {
  const f = Math.max(0, Math.min(1, Number(factor) || 0));
  if (!color || typeof color !== 'string') return `rgba(148,163,184,${f})`;
  const rgba = color.match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/i);
  if (rgba) {
    const a = Math.max(0.01, Math.min(1, Math.round(Number(rgba[4]) * f * 1000) / 1000));
    return `rgba(${rgba[1]},${rgba[2]},${rgba[3]},${a})`;
  }
  const rgb = color.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
  if (rgb) {
    return `rgba(${rgb[1]},${rgb[2]},${rgb[3]},${Math.round(f * 1000) / 1000})`;
  }
  if (color[0] === '#') {
    let hex = color.slice(1);
    if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    if (hex.length === 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return `rgba(${r},${g},${b},${Math.round(f * 1000) / 1000})`;
    }
  }
  return color;
}

function approxTextWidth(text, size = 10) {
  let width = 0;
  for (const ch of String(text)) width += /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(ch) ? size : size * 0.58;
  return width;
}

/** Support both Uniapp command-recorder contexts (scale=1) and standard Web Canvas 2D contexts. */
function adaptContext(raw, scale = 1) {
  if (typeof raw.setFillStyle === 'function' && scale === 1) return raw;
  return {
    save: () => raw.save(),
    restore: () => raw.restore(),
    setFillStyle: v => { raw.fillStyle = v; },
    setStrokeStyle: v => { raw.strokeStyle = v; },
    setLineWidth: v => { raw.lineWidth = v * scale; },
    setLineDash: arr => raw.setLineDash?.(arr.map(v => v * scale)),
    setFontSize: v => { raw.font = `500 ${v * scale}px "PingFang SC", "Microsoft YaHei", sans-serif`; },
    setTextAlign: v => { raw.textAlign = v; },
    setTextBaseline: v => { raw.textBaseline = v; },
    measureText: text => {
      const m = raw.measureText?.(text);
      return m && Number.isFinite(m.width) ? {width: m.width / scale} : {width: approxTextWidth(text, 10)};
    },
    beginPath: () => raw.beginPath(),
    closePath: () => raw.closePath?.(),
    clip: () => raw.clip(),
    rect: (x, y, w, h) => raw.rect(x * scale, y * scale, w * scale, h * scale),
    moveTo: (x, y) => raw.moveTo(x * scale, y * scale),
    lineTo: (x, y) => raw.lineTo(x * scale, y * scale),
    arc: (x, y, r, s, e) => raw.arc(x * scale, y * scale, r * scale, s, e),
    stroke: () => raw.stroke(),
    fill: () => raw.fill(),
    fillRect: (x, y, w, h) => raw.fillRect(x * scale, y * scale, w * scale, h * scale),
    strokeRect: (x, y, w, h) => raw.strokeRect(x * scale, y * scale, w * scale, h * scale),
    fillText: (text, x, y) => raw.fillText(text, x * scale, y * scale),
  };
}

function rangeFillColor(c, regime) {
  if (regime === 'accumulation' || regime === 'reaccumulation' || regime === 'stopping_down') return c.fillAccumulation;
  if (regime === 'distribution' || regime === 'redistribution' || regime === 'stopping_up') return c.fillDistribution;
  return c.fillNeutral;
}

function toneColors(c, tone) {
  if (tone === 'demand') return {fg: c.demand, bg: c.demandBg, border: c.demandBorder};
  if (tone === 'supply') return {fg: c.supply, bg: c.supplyBg, border: c.supplyBorder};
  return {fg: c.muted, bg: c.mutedBg, border: c.mutedBorder};
}

function levelStrokeColor(c, level) {
  if (level.tone === 'support') return c.support;
  if (level.tone === 'resistance') return c.resistance;
  if (level.tone === 'muted') return c.muted;
  return level.side === 'lower' ? c.support : c.resistance;
}

export function paintWyckoffOverlay(
  rawCtx,
  {
    study,
    start,
    end,
    xAt,
    yAt,
    bounds,
    theme = 'light',
    scale = 1,
    layers = null,
    reserveBottomRight = true,
    highlightEventKey = '',
  },
) {
  if (!rawCtx || study?.status !== 'ready' || end < start) return;
  const ctx = adaptContext(rawCtx, scale);
  const c = themes[theme] || themes.light, {left, right, top, bottom} = bounds;
  ctx.save();
  ctx.setFontSize(10);
  ctx.setTextAlign('left');
  ctx.setTextBaseline('alphabetic');
  const measureText = s => {
    const w = ctx.measureText?.(s)?.width;
    return Number.isFinite(w) && w > 0 ? w : approxTextWidth(s, 10);
  };
  const layout = layoutWyckoffOverlay({
    study,
    start,
    end,
    xAt,
    yAt,
    bounds,
    measureText,
    layers,
    reserveBottomRight,
  });
  const stroke = (x1, y1, x2, y2) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  const fill = (color, x, y, w, h) => {
    ctx.setFillStyle(color);
    ctx.fillRect(x, y, w, h);
  };

  ctx.beginPath();
  ctx.rect(left, top, right - left, bottom - top);
  ctx.clip();

  // 1. Scoped TR box fills (capped at bodyRight; historical boxes dimmed at 0.38x alpha).
  for (const r of layout.ranges) {
    const fillRight = Number.isFinite(r.bodyRight) ? r.bodyRight : r.right;
    const fillWidth = fillRight - r.left;
    const y1 = Math.max(top + 18, yAt(r.upper)), y2 = Math.min(bottom, yAt(r.lower));
    if (fillWidth > 0.5 && y2 > y1) {
      const baseFill = rangeFillColor(c, r.regime);
      if (r.isActive === false) {
        fill(scaleColorAlpha(baseFill, 0.38), r.left, y1, fillWidth, y2 - y1);
      } else {
        fill(baseFill, r.left, y1, fillWidth, y2 - y1);
        const bandH = Math.min(5, Math.max(2, (y2 - y1) * 0.08));
        fill(c.resistanceBand, r.left, y1, fillWidth, bandH);
        fill(c.supportBand, r.left, y2 - bandH, fillWidth, bandH);
      }
    }
  }

  // 2. Active Support/Resistance dashed lines (with Phase D/E role flip) & faint historical dotted lines.
  for (const l of layout.levels) {
    const baseColor = levelStrokeColor(c, l);
    if (l.isActive === false) {
      ctx.setLineWidth(0.7);
      ctx.setStrokeStyle(scaleColorAlpha(baseColor, 0.35));
      ctx.setLineDash?.([2, 4]);
    } else if (l.secondary) {
      ctx.setLineWidth(0.85);
      ctx.setStrokeStyle(scaleColorAlpha(baseColor, 0.55));
      ctx.setLineDash?.([3, 4]);
    } else {
      ctx.setLineWidth(l.watch ? 0.85 : 1.25);
      ctx.setStrokeStyle(baseColor);
      ctx.setLineDash?.(l.watch ? [2, 4] : [6, 3]);
    }
    stroke(l.left, l.y, l.right, l.y);
  }

  // 3. Subtle phase boundary dividers.
  ctx.setStrokeStyle(c.frame);
  ctx.setLineWidth(0.65);
  ctx.setLineDash?.([2, 4]);
  for (const phase of layout.phases) {
    if (phase.left > left + 2) stroke(phase.left, top + 17, phase.left, bottom);
  }

  // 4. Sleek semi-transparent cobalt swing line + turns + event anchor dots.
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top + 17, right - left, Math.max(0, bottom - top - 17));
  ctx.clip();
  for (const link of layout.links) {
    ctx.setStrokeStyle(link.open ? c.open : c.wave);
    ctx.setLineWidth(link.closeLine ? 1.0 : link.open ? 1.15 : 1.35);
    ctx.setLineDash?.(link.open ? [3, 3] : []);
    stroke(link.from.x, link.from.y, link.to.x, link.to.y);
  }
  ctx.setLineDash?.([]);
  ctx.setLineWidth(1.0);
  ctx.setStrokeStyle(c.wave);
  for (const turn of layout.turns) {
    ctx.beginPath();
    ctx.arc(turn.x, turn.y, 2.0, 0, 2 * Math.PI);
    ctx.setFillStyle(c.surface);
    ctx.fill();
    ctx.stroke();
  }
  for (const point of layout.points) {
    const isHighlighted = Boolean(highlightEventKey && point.key === highlightEventKey);
    const isSuperseded = Boolean(point.superseded) && !isHighlighted;
    const palette = toneColors(c, point.tone);
    if (isHighlighted) {
      ctx.setStrokeStyle(c.highlightHalo);
      ctx.setLineWidth(1);
      ctx.setLineDash?.([3, 3]);
      stroke(point.x, top + 18, point.x, bottom);
      ctx.setLineDash?.([]);
      ctx.beginPath();
      ctx.arc(point.x, point.y, 7.2, 0, 2 * Math.PI);
      ctx.setFillStyle(c.highlightHalo);
      ctx.fill();
    }
    const radius = isHighlighted ? 3.8 : isSuperseded ? 2.2 : point.tier === 'major' ? 3.1 : 1.9;
    const rawDotColor = point.tier === 'major'
      ? palette.fg
      : point.event.type === 'SupportTest'
        ? c.support
        : point.event.type === 'ResistanceTest'
          ? c.resistance
          : c.minorDot;
    const dotColor = isSuperseded ? scaleColorAlpha(rawDotColor, 0.48) : rawDotColor;
    ctx.beginPath();
    ctx.arc(point.x, point.y, radius, 0, 2 * Math.PI);
    ctx.setFillStyle(dotColor);
    ctx.fill();
    if (isHighlighted) {
      ctx.setStrokeStyle(c.highlightStroke);
      ctx.setLineWidth(1.4);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 5. Top phase ribbon strip (tone-synced, min-width live right edge, crisp 1px vertical dividers).
  ctx.setLineDash?.([]);
  for (const [i, p] of layout.phases.entries()) {
    const bg = p.tone === 'demand'
      ? c.bandDemand
      : p.tone === 'supply'
        ? c.bandSupply
        : i % 2 === 0 ? c.band : c.alternate;
    fill(c.surface, p.left, top + 1, p.right - p.left, 16);
    fill(bg, p.left, top + 1, p.right - p.left, 16);
    if (i > 0 && p.left > left + 1) {
      ctx.setStrokeStyle(c.ribbonDivider);
      ctx.setLineWidth(1);
      stroke(p.left, top + 1, p.left, top + 17);
    }
    if (p.text) {
      const tx = p.left + (p.right - p.left - measureText(p.text)) / 2;
      ctx.setFillStyle(p.tone === 'demand' ? c.demand : p.tone === 'supply' ? c.supply : c.ink);
      ctx.fillText(p.text, tx, top + 12.5);
    }
  }
  if (layout.phases.length) {
    ctx.setStrokeStyle(c.frame);
    ctx.setLineWidth(0.6);
    stroke(left, top + 17, right, top + 17);
  }

  // 6. Active-box right-edge level badges only (flipped emerald/amber in Phase D/E; zero historical pills).
  for (const level of layout.levels) {
    const l = level.label;
    if (!l) continue;
    const color = levelStrokeColor(c, level);
    fill(c.levelPill, l.left, l.top, l.right - l.left, l.bottom - l.top);
    fill(color, l.left, l.top, 2, l.bottom - l.top);
    ctx.setFillStyle(color);
    ctx.fillText(l.text, l.left + 4.5, l.top + 11);
  }

  // 7. Semantic major event pills (dimmed 0.48 alpha + dashed border for superseded historical signals).
  for (const l of layout.labels) {
    const palette = toneColors(c, l.point.tone);
    const isHighlighted = Boolean(highlightEventKey && l.point.key === highlightEventKey);
    const isSuperseded = Boolean(l.point.superseded) && !isHighlighted;
    const w = l.right - l.left, h = l.bottom - l.top;
    if (isSuperseded) {
      ctx.setLineWidth(0.65);
      ctx.setStrokeStyle(scaleColorAlpha(palette.fg, 0.48));
      ctx.setLineDash?.([2, 2]);
      stroke(l.leader.from.x, l.leader.from.y, l.leader.to.x, l.leader.to.y);
      fill(scaleColorAlpha(c.surface, 0.78), l.left, l.top, w, h);
      fill(scaleColorAlpha(palette.bg, 0.55), l.left, l.top, w, h);
      fill(scaleColorAlpha(palette.fg, 0.48), l.left, l.top, 2.0, h);
      ctx.setLineWidth(0.6);
      ctx.setStrokeStyle(scaleColorAlpha(palette.border, 0.65));
      ctx.setLineDash?.([2, 2]);
      ctx.beginPath();
      ctx.rect(l.left, l.top, w, h);
      ctx.stroke();
      ctx.setLineDash?.([]);
      ctx.setFillStyle(scaleColorAlpha(palette.fg, 0.58));
      ctx.fillText(l.text, l.left + 5.5, l.baseline);
    } else {
      ctx.setLineDash?.([]);
      ctx.setLineWidth(isHighlighted ? 1.2 : 0.8);
      ctx.setStrokeStyle(isHighlighted ? c.highlightStroke : palette.fg);
      stroke(l.leader.from.x, l.leader.from.y, l.leader.to.x, l.leader.to.y);
      fill(c.surface, l.left, l.top, w, h);
      fill(palette.bg, l.left, l.top, w, h);
      fill(palette.fg, l.left, l.top, 2.2, h);
      ctx.setLineWidth(isHighlighted ? 1.1 : 0.6);
      ctx.setStrokeStyle(isHighlighted ? c.highlightStroke : palette.border);
      ctx.beginPath();
      ctx.rect(l.left, l.top, w, h);
      ctx.stroke();
      ctx.setFillStyle(palette.fg);
      ctx.fillText(l.text, l.left + 5.5, l.baseline);
    }
  }

  ctx.restore();
  return layout;
}
