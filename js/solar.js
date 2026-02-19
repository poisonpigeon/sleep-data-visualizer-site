// Sunrise/sunset calculation for a given date at latitude 37.77°N (SF area)
// Returns times in minutes from midnight, DST-aware for America/Los_Angeles

const LAT = 37.77;
const DEG = Math.PI / 180;

function dayOfYear(year, month, day) {
  const d = new Date(year, month - 1, day);
  const start = new Date(year, 0, 1);
  return Math.floor((d - start) / 86400000) + 1;
}

// Check if a date falls in PDT (2nd Sunday of March to 1st Sunday of November)
function isDST(year, month, day) {
  // Find 2nd Sunday of March
  const mar1 = new Date(year, 2, 1).getDay();
  const marSun2 = mar1 === 0 ? 8 : (14 - mar1 + 1);

  // Find 1st Sunday of November
  const nov1 = new Date(year, 10, 1).getDay();
  const novSun1 = nov1 === 0 ? 1 : (7 - nov1 + 1);

  const d = new Date(year, month - 1, day);
  const dstStart = new Date(year, 2, marSun2, 2);
  const dstEnd = new Date(year, 10, novSun1, 2);

  return d >= dstStart && d < dstEnd;
}

export function getSunTimes(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  const n = dayOfYear(year, month, day);

  // Solar declination (Spencer, 1971 approximation)
  const B = (360 / 365) * (n - 81) * DEG;
  const decl = 23.45 * Math.sin(B);

  // Hour angle at sunrise/sunset
  const latRad = LAT * DEG;
  const declRad = decl * DEG;
  const cosHA = -Math.tan(latRad) * Math.tan(declRad);
  const ha = Math.acos(Math.max(-1, Math.min(1, cosHA))) / DEG;

  // Solar noon in minutes (approximate for longitude -122.42, timezone UTC-8)
  // Equation of time approximation
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const solarNoon = 720 - 4 * (-122.42 - (-120)) + eot; // -120 = center of UTC-8

  // Standard time (PST = UTC-8)
  const sunrisePST = solarNoon - ha * 4;
  const sunsetPST = solarNoon + ha * 4;

  // Apply DST offset
  const dstOffset = isDST(year, month, day) ? 60 : 0;

  return {
    sunrise: Math.round(sunrisePST + dstOffset),
    sunset: Math.round(sunsetPST + dstOffset),
  };
}
