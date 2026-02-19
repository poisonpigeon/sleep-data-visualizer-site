import {
  COLORS, CHART_PADDING_TOP, CHART_PADDING_BOTTOM,
  setupCanvas, drawXAxis, drawHGrid, drawGrowthOverlay, drawHeightOverlay,
  clearHitRegions, addHitRegion,
} from './chart-common.js';

// Linear least-squares regression: y = slope * x + intercept
function linearRegression(days) {
  let n = 0, sumX = 0, sumY = 0, sumXX = 0, sumXY = 0;
  for (let i = 0; i < days.length; i++) {
    const y = days[i].totalSleepSeconds;
    if (y === 0) continue;
    n++;
    sumX += i;
    sumY += y;
    sumXX += i * i;
    sumXY += i * y;
  }
  if (n < 2) return null;
  const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

export function renderDuration(canvas, visibleWidth, days, dayWidth, scrollOffset, chartHeight, showWeight, maxWeight, minWeight, showHeight, maxHeight, minHeight) {
  const totalH = CHART_PADDING_TOP + chartHeight + CHART_PADDING_BOTTOM;
  const ctx = setupCanvas(canvas, visibleWidth, totalH);

  // Clear
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, visibleWidth, totalH);

  clearHitRegions();

  // Determine visible range
  const startIdx = Math.max(0, Math.floor(scrollOffset / dayWidth) - 1);
  const endIdx = Math.min(days.length, Math.ceil((scrollOffset + visibleWidth) / dayWidth) + 1);

  // Draw horizontal grid (8 divisions = every 3 hours)
  drawHGrid(ctx, visibleWidth, chartHeight, 8);

  // Draw x-axis labels
  drawXAxis(ctx, days, startIdx, endIdx, dayWidth, scrollOffset, chartHeight);

  // Trend line (behind bars, in front of grid)
  const reg = linearRegression(days);
  if (reg) {
    const x0 = (0 * dayWidth) - scrollOffset + dayWidth / 2;
    const x1 = ((days.length - 1) * dayWidth) - scrollOffset + dayWidth / 2;
    const y0val = Math.max(0, Math.min(reg.intercept / 86400, 1));
    const y1val = Math.max(0, Math.min((reg.slope * (days.length - 1) + reg.intercept) / 86400, 1));
    const cy0 = CHART_PADDING_TOP + chartHeight - y0val * chartHeight;
    const cy1 = CHART_PADDING_TOP + chartHeight - y1val * chartHeight;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, CHART_PADDING_TOP, visibleWidth, chartHeight);
    ctx.clip();
    ctx.strokeStyle = COLORS.sleep;
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0, cy0);
    ctx.lineTo(x1, cy1);
    ctx.stroke();
    ctx.restore();
  }

  // Bar width adapts to zoom
  const padding = dayWidth >= 6 ? Math.max(1, dayWidth * 0.15) : 0;
  const barWidth = Math.max(1, dayWidth - padding * 2);

  for (let i = startIdx; i < endIdx && i < days.length; i++) {
    const day = days[i];
    const colX = (i * dayWidth) - scrollOffset;
    const barX = colX + padding;

    // Bar grows upward from bottom
    const fraction = Math.min(day.totalSleepSeconds / 86400, 1);
    const barH = Math.max(fraction > 0 ? 1 : 0, fraction * chartHeight);
    const barY = CHART_PADDING_TOP + chartHeight - barH;

    if (barH > 0) {
      ctx.fillStyle = COLORS.sleep;
      ctx.fillRect(barX, barY, barWidth, barH);

      addHitRegion(barX, barY, barWidth, barH, {
        type: 'duration',
        date: day.date,
        totalSleepSeconds: day.totalSleepSeconds,
      });
    }
  }

  // Growth overlays
  if (showWeight) {
    drawGrowthOverlay(ctx, days, startIdx, endIdx, dayWidth, scrollOffset, chartHeight, maxWeight, minWeight);
  }
  if (showHeight) {
    drawHeightOverlay(ctx, days, startIdx, endIdx, dayWidth, scrollOffset, chartHeight, maxHeight, minHeight);
  }
}
