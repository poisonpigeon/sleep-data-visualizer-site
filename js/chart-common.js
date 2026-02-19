// Shared constants and utilities for chart rendering

export const COLORS = {
  bg: '#1a1d27',
  daytime: '#1e2230',
  sleep: '#4a9eff',
  weight: '#ff8c42',
  height: '#66d9a0',
  grid: '#2a2d37',
  text: '#8890a0',
  textLight: '#e0e4ec',
};

export const CHART_PADDING_TOP = 40;    // Space for x-axis labels
export const CHART_PADDING_BOTTOM = 10;
export const Y_AXIS_WIDTH = 60;

// Hit region registry for tooltip interactions
let hitRegions = [];

export function clearHitRegions() {
  hitRegions = [];
}

export function addHitRegion(x, y, w, h, data) {
  hitRegions.push({ x, y, w, h, data });
}

export function findHitRegion(mouseX, mouseY) {
  // Search in reverse so topmost (last drawn) regions match first
  for (let i = hitRegions.length - 1; i >= 0; i--) {
    const r = hitRegions[i];
    if (mouseX >= r.x && mouseX <= r.x + r.w && mouseY >= r.y && mouseY <= r.y + r.h) {
      return r.data;
    }
  }
  return null;
}

// HiDPI canvas setup
export function setupCanvas(canvas, width, height) {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  canvas.style.width = width + 'px';
  canvas.style.height = height + 'px';
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  return ctx;
}

// Draw y-axis for segment view (00:00 at top, 24:00 at bottom)
export function drawYAxisSegments(canvas, chartHeight) {
  const totalH = CHART_PADDING_TOP + chartHeight + CHART_PADDING_BOTTOM;
  const ctx = setupCanvas(canvas, Y_AXIS_WIDTH, totalH);

  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, Y_AXIS_WIDTH, totalH);

  ctx.fillStyle = COLORS.text;
  ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  // Draw hour labels: 0, 3, 6, 9, 12, 15, 18, 21, 24
  for (let h = 0; h <= 24; h += 3) {
    const y = CHART_PADDING_TOP + (h / 24) * chartHeight;
    const label = h === 0 ? '12 AM' :
                  h < 12 ? `${h} AM` :
                  h === 12 ? '12 PM' :
                  h === 24 ? '12 AM' :
                  `${h - 12} PM`;
    ctx.fillText(label, Y_AXIS_WIDTH - 8, y);
  }
}

// Draw y-axis for duration view (0h at bottom, 24h at top)
export function drawYAxisDuration(canvas, chartHeight) {
  const totalH = CHART_PADDING_TOP + chartHeight + CHART_PADDING_BOTTOM;
  const ctx = setupCanvas(canvas, Y_AXIS_WIDTH, totalH);

  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, Y_AXIS_WIDTH, totalH);

  ctx.fillStyle = COLORS.text;
  ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  for (let h = 0; h <= 24; h += 3) {
    const y = CHART_PADDING_TOP + chartHeight - (h / 24) * chartHeight;
    ctx.fillText(`${h}h`, Y_AXIS_WIDTH - 8, y);
  }
}

// Format date for x-axis label
function formatXLabel(dateStr, mode) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  if (mode === 'daily') {
    return `${m}/${d}`;
  } else if (mode === 'weekly') {
    return `${months[m - 1]} ${d}`;
  } else {
    return `${months[m - 1]} ${y}`;
  }
}

// Draw x-axis labels and vertical grid lines on chart canvas
export function drawXAxis(ctx, days, startIdx, endIdx, dayWidth, scrollOffset, chartHeight) {
  // Choose label mode and minimum spacing to prevent overlap
  const MIN_LABEL_GAP = 50; // minimum px between label centers
  let mode, candidates;

  if (dayWidth >= MIN_LABEL_GAP) {
    mode = 'daily';
  } else if (dayWidth * 7 >= MIN_LABEL_GAP) {
    mode = 'weekly';
  } else if (dayWidth * 14 >= MIN_LABEL_GAP) {
    mode = 'biweekly';
  } else {
    mode = 'monthly';
  }

  ctx.fillStyle = COLORS.text;
  ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 0.5;

  let prevMonth = -1;
  let prevYear = -1;
  let lastLabelX = -Infinity;

  for (let i = startIdx; i < endIdx && i < days.length; i++) {
    const day = days[i];
    const [y, m, d] = day.date.split('-').map(Number);
    const x = (i * dayWidth) - scrollOffset + dayWidth / 2;
    let isCandidate = false;

    if (mode === 'daily') {
      isCandidate = true;
    } else if (mode === 'weekly') {
      const dt = new Date(y, m - 1, d);
      isCandidate = dt.getDay() === 1 || d === 1;
    } else if (mode === 'biweekly') {
      const dt = new Date(y, m - 1, d);
      isCandidate = d === 1 || (d === 15) || (dt.getDay() === 1 && d <= 2);
    } else {
      isCandidate = d === 1;
    }

    // Draw month/year boundary marker
    if (d === 1 && (m !== prevMonth || y !== prevYear)) {
      ctx.strokeStyle = '#3a3d47';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo((i * dayWidth) - scrollOffset, CHART_PADDING_TOP);
      ctx.lineTo((i * dayWidth) - scrollOffset, CHART_PADDING_TOP + chartHeight);
      ctx.stroke();
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 0.5;
    }

    // Only draw label if it's a candidate and won't overlap the previous label
    if (isCandidate && (x - lastLabelX) >= MIN_LABEL_GAP) {
      const label = formatXLabel(day.date, mode === 'biweekly' ? 'weekly' : mode);
      ctx.fillStyle = COLORS.text;
      ctx.fillText(label, x, CHART_PADDING_TOP / 2);
      lastLabelX = x;
    }

    prevMonth = m;
    prevYear = y;
  }
}

// Draw horizontal grid lines
export function drawHGrid(ctx, chartWidth, chartHeight, divisions) {
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 0.5;

  for (let i = 0; i <= divisions; i++) {
    const y = CHART_PADDING_TOP + (i / divisions) * chartHeight;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(chartWidth, y);
    ctx.stroke();
  }
}

// Draw growth overlay (weight line + dots)
export function drawGrowthOverlay(ctx, days, startIdx, endIdx, dayWidth, scrollOffset, chartHeight, maxWeight, minWeight) {
  const range = maxWeight - minWeight;
  if (range <= 0) return;

  // Collect weight points
  const points = [];
  for (let i = 0; i < days.length; i++) {
    if (days[i].weightLb !== null) {
      const x = (i * dayWidth) - scrollOffset + dayWidth / 2;
      const yFrac = (days[i].weightLb - minWeight) / range;
      const y = CHART_PADDING_TOP + chartHeight - yFrac * chartHeight;
      points.push({ x, y, idx: i, weight: days[i].weightLb, date: days[i].date });
    }
  }

  if (points.length < 2) return;

  // Draw line through all points (including off-screen for continuity)
  ctx.strokeStyle = COLORS.weight;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Draw dots and register hit regions for visible points
  const visibleLeft = -20;
  const visibleRight = ctx.canvas.width / (window.devicePixelRatio || 1) + 20;

  for (const p of points) {
    if (p.x < visibleLeft || p.x > visibleRight) continue;

    ctx.fillStyle = COLORS.weight;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();

    addHitRegion(p.x - 8, p.y - 8, 16, 16, {
      type: 'weight',
      date: p.date,
      weightLb: p.weight,
    });
  }
}

// Draw height overlay (height line + dots)
export function drawHeightOverlay(ctx, days, startIdx, endIdx, dayWidth, scrollOffset, chartHeight, maxHeight, minHeight) {
  const range = maxHeight - minHeight;
  if (range <= 0) return;

  // Collect height points
  const points = [];
  for (let i = 0; i < days.length; i++) {
    if (days[i].heightIn !== null) {
      const x = (i * dayWidth) - scrollOffset + dayWidth / 2;
      const yFrac = (days[i].heightIn - minHeight) / range;
      const y = CHART_PADDING_TOP + chartHeight - yFrac * chartHeight;
      points.push({ x, y, idx: i, height: days[i].heightIn, date: days[i].date });
    }
  }

  if (points.length < 2) return;

  // Draw line through all points (including off-screen for continuity)
  ctx.strokeStyle = COLORS.height;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Draw dots and register hit regions for visible points
  const visibleLeft = -20;
  const visibleRight = ctx.canvas.width / (window.devicePixelRatio || 1) + 20;

  for (const p of points) {
    if (p.x < visibleLeft || p.x > visibleRight) continue;

    ctx.fillStyle = COLORS.height;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();

    addHitRegion(p.x - 8, p.y - 8, 16, 16, {
      type: 'height',
      date: p.date,
      heightIn: p.height,
    });
  }
}

// Tooltip logic
const tooltip = typeof document !== 'undefined' ? document.getElementById('tooltip') : null;

export function showTooltip(x, y, html) {
  if (!tooltip) return;
  tooltip.innerHTML = html;
  tooltip.classList.remove('hidden');

  // Position tooltip avoiding viewport edges
  const rect = tooltip.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let left = x + 12;
  let top = y - 10;

  if (left + rect.width > vw - 10) left = x - rect.width - 12;
  if (top + rect.height > vh - 10) top = y - rect.height + 10;
  if (top < 10) top = 10;

  tooltip.style.left = left + 'px';
  tooltip.style.top = top + 'px';
}

export function hideTooltip() {
  if (tooltip) tooltip.classList.add('hidden');
}

// Format time from minutes
export function formatTime(minuteOfDay) {
  const h = Math.floor(minuteOfDay / 60);
  const m = minuteOfDay % 60;
  const ampm = h < 12 || h === 24 ? 'AM' : 'PM';
  const h12 = h === 0 || h === 24 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

// Format duration in seconds to "Xh Ym"
export function formatDuration(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h === 0) return `${m}m`;
  return `${h}h ${m}m`;
}

// Format date for tooltip display
export function formatDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${months[m - 1]} ${d}, ${y}`;
}
