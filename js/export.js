import {
  COLORS, CHART_PADDING_TOP, CHART_PADDING_BOTTOM, Y_AXIS_WIDTH,
} from './chart-common.js';
import { renderSegments } from './chart-segments.js';
import { renderDuration } from './chart-duration.js';

export function exportPNG(state, days, maxWeight, minWeight, maxHeight, minHeight, chartHeight) {
  const { view, showWeight, showHeight, dayWidth } = state;
  const totalWidth = days.length * dayWidth;
  const totalH = CHART_PADDING_TOP + chartHeight + CHART_PADDING_BOTTOM;
  const fullW = Y_AXIS_WIDTH + totalWidth;

  // Use device pixel ratio for retina-quality export, capped to canvas size limits
  const origDPR = window.devicePixelRatio || 1;
  const MAX_CANVAS_DIM = 16384;
  const exportScale = Math.max(1, Math.min(origDPR, MAX_CANVAS_DIM / Math.max(fullW, totalH)));

  const MAX_TILE_PIXELS = 8192;
  const maxTile = Math.floor(MAX_TILE_PIXELS / exportScale);

  // Create full canvas at export resolution
  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = Math.ceil(fullW * exportScale);
  fullCanvas.height = Math.ceil(totalH * exportScale);
  const fullCtx = fullCanvas.getContext('2d');
  fullCtx.scale(exportScale, exportScale);

  // Draw y-axis directly on full canvas
  fullCtx.fillStyle = COLORS.bg;
  fullCtx.fillRect(0, 0, Y_AXIS_WIDTH, totalH);
  fullCtx.fillStyle = COLORS.text;
  fullCtx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
  fullCtx.textAlign = 'right';
  fullCtx.textBaseline = 'middle';

  if (view === 'segments') {
    for (let h = 0; h <= 24; h += 3) {
      const y = CHART_PADDING_TOP + (h / 24) * chartHeight;
      const label = h === 0 ? '12 AM' :
                    h < 12 ? `${h} AM` :
                    h === 12 ? '12 PM' :
                    h === 24 ? '12 AM' :
                    `${h - 12} PM`;
      fullCtx.fillText(label, Y_AXIS_WIDTH - 8, y);
    }
  } else {
    for (let h = 0; h <= 24; h += 3) {
      const y = CHART_PADDING_TOP + chartHeight - (h / 24) * chartHeight;
      fullCtx.fillText(`${h}h`, Y_AXIS_WIDTH - 8, y);
    }
  }

  // Override DPR so setupCanvas inside renderers uses the export scale
  Object.defineProperty(window, 'devicePixelRatio', { value: exportScale, writable: true, configurable: true });

  // Render chart in tiles (avoids browser canvas size limits)
  for (let offset = 0; offset < totalWidth; offset += maxTile) {
    const tileWidth = Math.min(maxTile, totalWidth - offset);
    const tileCanvas = document.createElement('canvas');

    if (view === 'segments') {
      renderSegments(tileCanvas, tileWidth, days, dayWidth, offset, chartHeight, showWeight, maxWeight, minWeight, showHeight, maxHeight, minHeight);
    } else {
      renderDuration(tileCanvas, tileWidth, days, dayWidth, offset, chartHeight, showWeight, maxWeight, minWeight, showHeight, maxHeight, minHeight);
    }

    // Draw tile at logical coordinates; explicit size handles DPR scaling
    fullCtx.drawImage(tileCanvas, Y_AXIS_WIDTH + offset, 0, tileWidth, totalH);
  }

  Object.defineProperty(window, 'devicePixelRatio', { value: origDPR, writable: true, configurable: true });

  // Trigger download
  const link = document.createElement('a');
  link.download = `sleep-data-${view}.png`;
  link.href = fullCanvas.toDataURL('image/png');
  link.click();
}
