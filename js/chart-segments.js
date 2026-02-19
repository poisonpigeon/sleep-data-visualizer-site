import {
  COLORS, CHART_PADDING_TOP, CHART_PADDING_BOTTOM,
  setupCanvas, drawXAxis, drawHGrid, drawGrowthOverlay, drawHeightOverlay,
  clearHitRegions, addHitRegion,
} from './chart-common.js';

export function renderSegments(canvas, visibleWidth, days, dayWidth, scrollOffset, chartHeight, showWeight, maxWeight, minWeight, showHeight, maxHeight, minHeight) {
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

  // Bar width adapts to zoom
  const padding = dayWidth >= 6 ? Math.max(1, dayWidth * 0.15) : 0;
  const barWidth = Math.max(1, dayWidth - padding * 2);

  for (let i = startIdx; i < endIdx && i < days.length; i++) {
    const day = days[i];
    const colX = (i * dayWidth) - scrollOffset;

    // Draw daytime background band (sunrise → sunset)
    if (day.sunrise != null && day.sunset != null) {
      const sunriseY = CHART_PADDING_TOP + (day.sunrise / 1440) * chartHeight;
      const sunsetY = CHART_PADDING_TOP + (day.sunset / 1440) * chartHeight;
      ctx.fillStyle = COLORS.daytime;
      ctx.fillRect(colX, sunriseY, dayWidth, sunsetY - sunriseY);
    }

    // Draw sleep segments
    for (const seg of day.sleepSegments) {
      const y1 = CHART_PADDING_TOP + (seg.startMinute / 1440) * chartHeight;
      const y2 = CHART_PADDING_TOP + (seg.endMinute / 1440) * chartHeight;
      const barX = colX + padding;
      const barH = Math.max(1, y2 - y1);

      ctx.fillStyle = COLORS.sleep;
      ctx.fillRect(barX, y1, barWidth, barH);

      addHitRegion(barX, y1, barWidth, barH, {
        type: 'sleep',
        date: day.date,
        startMinute: seg.originalStart.minuteOfDay,
        endMinute: seg.originalEnd.minuteOfDay,
        startDate: seg.originalStart.date,
        endDate: seg.originalEnd.date,
        durationSeconds: seg.durationSeconds,
        isContinuation: seg.isContinuation,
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
