import { getSunTimes } from './solar.js';

// Parse "YYYY-MM-DD HH:MM:SS" into { date: "YYYY-MM-DD", minuteOfDay: number }
function parseDateTime(str) {
  const [datePart, timePart] = str.split(' ');
  const [h, m] = timePart.split(':').map(Number);
  return { date: datePart, minuteOfDay: h * 60 + m };
}

function dateToKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return dateToKey(d);
}

export async function loadData(csvPath) {
  const resp = await fetch(csvPath);
  const text = await resp.text();
  const lines = text.trim().split('\n');
  const header = lines[0].split(',');

  const colIdx = {};
  header.forEach((h, i) => colIdx[h.trim()] = i);

  const sleepEntries = [];
  const growthEntries = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    const type = cols[colIdx['Type']];

    if (type === 'Sleep') {
      const startDT = cols[colIdx['Start Date/time']];
      const endDT = cols[colIdx['[Sleep] End Date/time']];
      const duration = parseInt(cols[colIdx['[Sleep] Duration (Seconds)']], 10);
      if (!startDT || !endDT || isNaN(duration)) continue;

      const start = parseDateTime(startDT);
      const end = parseDateTime(endDT);
      sleepEntries.push({ start, end, durationSeconds: duration });
    } else if (type === 'Growth') {
      const dateStr = cols[colIdx['Start Date/time']].split(' ')[0];
      const entry = { date: dateStr, weightLb: null, heightIn: null };

      const weightStr = cols[colIdx['[Growth] Weight']];
      const weightUnit = cols[colIdx['[Growth] Weight Unit']];
      if (weightStr && weightStr.trim()) {
        let weightLb = parseFloat(weightStr);
        if (weightUnit && weightUnit.trim().toUpperCase() === 'KG') {
          weightLb = weightLb * 2.20462;
        }
        if (!isNaN(weightLb)) entry.weightLb = weightLb;
      }

      const heightStr = cols[colIdx['[Growth] Height']];
      const heightUnit = cols[colIdx['[Growth] Height Unit']];
      if (heightStr && heightStr.trim()) {
        let heightIn = parseFloat(heightStr);
        if (heightUnit && heightUnit.trim().toUpperCase() === 'CM') {
          heightIn = heightIn / 2.54;
        }
        if (!isNaN(heightIn)) entry.heightIn = heightIn;
      }

      if (entry.weightLb !== null || entry.heightIn !== null) {
        growthEntries.push(entry);
      }
    }
  }

  // Find date range
  let minDate = null;
  let maxDate = null;
  for (const s of sleepEntries) {
    if (!minDate || s.start.date < minDate) minDate = s.start.date;
    if (!maxDate || s.end.date > maxDate) maxDate = s.end.date;
  }
  for (const g of growthEntries) {
    if (!minDate || g.date < minDate) minDate = g.date;
    if (!maxDate || g.date > maxDate) maxDate = g.date;
  }

  // Pad date range by 1 week on each side
  minDate = addDays(minDate, -7);
  maxDate = addDays(maxDate, 7);

  // Build day map for every calendar day in range
  const dayMap = new Map();
  let current = minDate;
  while (current <= maxDate) {
    dayMap.set(current, {
      date: current,
      sleepSegments: [],
      totalSleepSeconds: 0,
      weightLb: null,
      heightIn: null,
      ...getSunTimes(current),
    });
    current = addDays(current, 1);
  }

  // Add growth data
  for (const g of growthEntries) {
    const day = dayMap.get(g.date);
    if (!day) continue;
    if (g.weightLb !== null) day.weightLb = g.weightLb;
    if (g.heightIn !== null) day.heightIn = g.heightIn;
  }

  // Process sleep entries — split midnight-crossing segments
  for (const s of sleepEntries) {
    const startDay = dayMap.get(s.start.date);
    if (!startDay) continue;

    // Attribute full duration to start date
    startDay.totalSleepSeconds += s.durationSeconds;

    if (s.start.date === s.end.date) {
      // Same-day segment
      startDay.sleepSegments.push({
        startMinute: s.start.minuteOfDay,
        endMinute: s.end.minuteOfDay,
        durationSeconds: s.durationSeconds,
        originalStart: s.start,
        originalEnd: s.end,
        isContinuation: false,
      });
    } else {
      // Midnight-crossing: split into two visual segments
      // Part 1: start time → midnight on start date
      startDay.sleepSegments.push({
        startMinute: s.start.minuteOfDay,
        endMinute: 1440,
        durationSeconds: s.durationSeconds,
        originalStart: s.start,
        originalEnd: s.end,
        isContinuation: false,
      });

      // Part 2: midnight → end time on end date
      const endDay = dayMap.get(s.end.date);
      if (endDay) {
        endDay.sleepSegments.push({
          startMinute: 0,
          endMinute: s.end.minuteOfDay,
          durationSeconds: s.durationSeconds,
          originalStart: s.start,
          originalEnd: s.end,
          isContinuation: true,
        });
      }
    }
  }

  // Sort days chronologically
  const days = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  // Find min/max weight and height for y-axis scaling
  let minWeight = Infinity, maxWeight = 0;
  let minHeight = Infinity, maxHeight = 0;
  for (const d of days) {
    if (d.weightLb !== null) {
      if (d.weightLb > maxWeight) maxWeight = d.weightLb;
      if (d.weightLb < minWeight) minWeight = d.weightLb;
    }
    if (d.heightIn !== null) {
      if (d.heightIn > maxHeight) maxHeight = d.heightIn;
      if (d.heightIn < minHeight) minHeight = d.heightIn;
    }
  }
  if (minWeight === Infinity) minWeight = 0;
  if (minHeight === Infinity) minHeight = 0;

  // Add 15% breathing room above and below the data range
  const PADDING = 0.15;
  const weightRange = maxWeight - minWeight;
  const heightRange = maxHeight - minHeight;
  minWeight = Math.max(0, minWeight - weightRange * PADDING);
  maxWeight = maxWeight + weightRange * PADDING;
  minHeight = Math.max(0, minHeight - heightRange * PADDING);
  maxHeight = maxHeight + heightRange * PADDING;

  return { days, maxWeight, minWeight, maxHeight, minHeight };
}
