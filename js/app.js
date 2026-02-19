import { loadData } from './data.js';
import { renderSegments } from './chart-segments.js';
import { renderDuration } from './chart-duration.js';
import {
  CHART_PADDING_TOP, CHART_PADDING_BOTTOM,
  drawYAxisSegments, drawYAxisDuration,
  findHitRegion, showTooltip, hideTooltip,
  formatTime, formatDuration, formatDate,
} from './chart-common.js';
import { exportPNG } from './export.js';

const CSV_PATH = '_data/sleep_and_growth_data_filtered.csv';
const MAX_DAY_WIDTH = 32;
const BIRTHDAY = { year: 2022, month: 1, day: 1 };

function formatAge(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  let years = y - BIRTHDAY.year;
  let months = m - BIRTHDAY.month;
  let days = d - BIRTHDAY.day;
  if (days < 0) {
    months--;
    // Days in the previous month relative to the target date
    const prevMonth = new Date(y, m - 1, 0).getDate();
    days += prevMonth;
  }
  if (months < 0) {
    years--;
    months += 12;
  }
  let parts = [];
  if (years > 0) parts.push(`${years}y`);
  if (months > 0) parts.push(`${months}m`);
  parts.push(`${days}d`);
  return parts.join('');
}

// DOM elements
const chartArea = document.getElementById('chart-area');
const chartCanvas = document.getElementById('chart-canvas');
const yAxisCanvas = document.getElementById('y-axis-canvas');
const scrollContainer = document.getElementById('scroll-container');
const scrollContent = document.getElementById('scroll-content');
const zoomSlider = document.getElementById('zoom-slider');
const unitToggle = document.getElementById('unit-toggle');
const exportBtn = document.getElementById('export-btn');
const weightToggle = document.getElementById('weight-toggle');
const heightToggle = document.getElementById('height-toggle');
const tabs = document.querySelectorAll('.tab');

// State
const state = {
  view: 'segments',
  showWeight: true,
  showHeight: true,
  useMetric: false,
  zoomLevel: 0, // 0-100
  dayWidth: 1,  // computed from zoom
};

let data = null; // { days, maxWeight, maxHeight }
let renderScheduled = false;

function getChartHeight() {
  // Use chart-area height so the scrollbar overlaps the bottom padding
  // instead of shrinking the chart
  return Math.max(0, chartArea.clientHeight - CHART_PADDING_TOP - CHART_PADDING_BOTTOM);
}

function getMinDayWidth() {
  return scrollContainer.clientWidth / data.days.length;
}

function computeDayWidth() {
  const minW = getMinDayWidth();
  const t = state.zoomLevel / 100;
  // Exponential interpolation
  state.dayWidth = minW * Math.pow(MAX_DAY_WIDTH / minW, t);
}

function updateSpacer() {
  const totalWidth = data.days.length * state.dayWidth;
  scrollContent.style.width = totalWidth + 'px';
}

function render() {
  renderScheduled = false;
  if (!data) return;

  const scrollOffset = scrollContainer.scrollLeft;
  const visibleWidth = scrollContainer.clientWidth;
  const chartHeight = getChartHeight();

  if (state.view === 'segments') {
    drawYAxisSegments(yAxisCanvas, chartHeight);
    renderSegments(chartCanvas, visibleWidth, data.days, state.dayWidth, scrollOffset, chartHeight, state.showWeight, data.maxWeight, data.minWeight, state.showHeight, data.maxHeight, data.minHeight);
  } else {
    drawYAxisDuration(yAxisCanvas, chartHeight);
    renderDuration(chartCanvas, visibleWidth, data.days, state.dayWidth, scrollOffset, chartHeight, state.showWeight, data.maxWeight, data.minWeight, state.showHeight, data.maxHeight, data.minHeight);
  }
}

function scheduleRender() {
  if (!renderScheduled) {
    renderScheduled = true;
    requestAnimationFrame(render);
  }
}

// Event handlers
function onScroll() {
  scheduleRender();
}

function onZoomChange() {
  const prevScrollRatio = scrollContainer.scrollWidth > scrollContainer.clientWidth
    ? scrollContainer.scrollLeft / (scrollContainer.scrollWidth - scrollContainer.clientWidth)
    : 0;

  state.zoomLevel = parseInt(zoomSlider.value, 10);
  computeDayWidth();
  updateSpacer();

  // Restore scroll position proportionally
  const newMaxScroll = scrollContainer.scrollWidth - scrollContainer.clientWidth;
  scrollContainer.scrollLeft = prevScrollRatio * newMaxScroll;

  scheduleRender();
}

function onTabClick(e) {
  const view = e.currentTarget.dataset.view;
  if (!view || view === state.view) return;

  state.view = view;
  tabs.forEach(t => t.classList.toggle('active', t.dataset.view === view));
  scheduleRender();
}

function onWeightToggle() {
  state.showWeight = !state.showWeight;
  weightToggle.classList.toggle('off', !state.showWeight);
  scheduleRender();
}

function onHeightToggle() {
  state.showHeight = !state.showHeight;
  heightToggle.classList.toggle('off', !state.showHeight);
  scheduleRender();
}

function onUnitToggle() {
  state.useMetric = !state.useMetric;
  unitToggle.textContent = state.useMetric ? 'Metric' : 'Imperial';
  // No re-render needed — only affects tooltip display
}

function onExport() {
  exportPNG(state, data.days, data.maxWeight, data.minWeight, data.maxHeight, data.minHeight, getChartHeight());
}

function onMouseMove(e) {
  const rect = chartCanvas.getBoundingClientRect();
  const mouseX = e.clientX - rect.left;
  const mouseY = e.clientY - rect.top;

  const hit = findHitRegion(mouseX, mouseY);

  let html = '';
  if (hit && hit.type === 'sleep') {
    const startTime = formatTime(hit.startMinute);
    const endTime = formatTime(hit.endMinute);
    const dur = formatDuration(hit.durationSeconds);
    const dateLabel = hit.startDate === hit.endDate
      ? formatDate(hit.startDate)
      : `${formatDate(hit.startDate)} – ${formatDate(hit.endDate)}`;
    const age = formatAge(hit.startDate);
    html = `<div class="tip-label">${dateLabel} · ${age}</div>
            <div class="tip-value">${startTime} – ${endTime} (${dur})</div>`;
  } else if (hit && hit.type === 'duration') {
    const dur = formatDuration(hit.totalSleepSeconds);
    const age = formatAge(hit.date);
    html = `<div class="tip-label">${formatDate(hit.date)} · ${age}</div>
            <div class="tip-value">Total sleep: ${dur}</div>`;
  } else if (hit && hit.type === 'weight') {
    const w = state.useMetric
      ? `${(hit.weightLb / 2.20462).toFixed(1)} kg`
      : `${hit.weightLb.toFixed(1)} lb`;
    const age = formatAge(hit.date);
    html = `<div class="tip-label">${formatDate(hit.date)} · ${age}</div>
            <div class="tip-value">Weight: ${w}</div>`;
  } else if (hit && hit.type === 'height') {
    const h = state.useMetric
      ? `${(hit.heightIn * 2.54).toFixed(1)} cm`
      : `${hit.heightIn.toFixed(1)} in`;
    const age = formatAge(hit.date);
    html = `<div class="tip-label">${formatDate(hit.date)} · ${age}</div>
            <div class="tip-value">Height: ${h}</div>`;
  } else if (mouseY >= CHART_PADDING_TOP && mouseY <= CHART_PADDING_TOP + getChartHeight()) {
    // Hovering over empty chart space — show date and age for the column
    const scrollOffset = scrollContainer.scrollLeft;
    const dayIdx = Math.floor((mouseX + scrollOffset) / state.dayWidth);
    if (dayIdx >= 0 && dayIdx < data.days.length) {
      const day = data.days[dayIdx];
      const age = formatAge(day.date);
      html = `<div class="tip-label">${formatDate(day.date)} · ${age}</div>`;
    }
  }

  if (html) {
    showTooltip(e.clientX, e.clientY, html);
  } else {
    hideTooltip();
  }
}

function onMouseLeave() {
  hideTooltip();
}

// Resize handler
const resizeObserver = new ResizeObserver(() => {
  computeDayWidth();
  updateSpacer();
  scheduleRender();
});

// Init
async function init() {
  data = await loadData(CSV_PATH);

  computeDayWidth();
  updateSpacer();

  // Wire events
  scrollContainer.addEventListener('scroll', onScroll, { passive: true });
  zoomSlider.addEventListener('input', onZoomChange);
  tabs.forEach(t => t.addEventListener('click', onTabClick));
  weightToggle.addEventListener('click', onWeightToggle);
  heightToggle.addEventListener('click', onHeightToggle);
  unitToggle.addEventListener('click', onUnitToggle);
  exportBtn.addEventListener('click', onExport);
  chartCanvas.addEventListener('mousemove', onMouseMove);
  chartCanvas.addEventListener('mouseleave', onMouseLeave);
  resizeObserver.observe(scrollContainer);

  render();
}

init();
