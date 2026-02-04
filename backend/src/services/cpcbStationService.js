const axios = require('axios');

const DEFAULT_RESOURCE_ID = '3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69';

// Official Indian CPCB National AQI breakpoints (piecewise linear)
const BREAKPOINTS = {
  pm25: [
    [0, 30, 0, 50],
    [31, 60, 51, 100],
    [61, 90, 101, 200],
    [91, 120, 201, 300],
    [121, 250, 301, 400],
    [251, 500, 401, 500],
  ],
  pm10: [
    [0, 50, 0, 50],
    [51, 100, 51, 100],
    [101, 250, 101, 200],
    [251, 350, 201, 300],
    [351, 430, 301, 400],
    [431, 600, 401, 500],
  ],
  no2: [
    [0, 40, 0, 50],
    [41, 80, 51, 100],
    [81, 180, 101, 200],
    [181, 280, 201, 300],
    [281, 400, 301, 400],
    [401, 600, 401, 500],
  ],
  so2: [
    [0, 40, 0, 50],
    [41, 80, 51, 100],
    [81, 380, 101, 200],
    [381, 800, 201, 300],
    [801, 1600, 301, 400],
    [1601, 2400, 401, 500],
  ],
  co: [
    [0, 1.0, 0, 50],
    [1.1, 2.0, 51, 100],
    [2.1, 10, 101, 200],
    [10.1, 17, 201, 300],
    [17.1, 34, 301, 400],
    [34.1, 50, 401, 500],
  ],
  o3: [
    [0, 50, 0, 50],
    [51, 100, 51, 100],
    [101, 168, 101, 200],
    [169, 208, 201, 300],
    [209, 748, 301, 400],
    [749, 1000, 401, 500],
  ],
};

function calcSubIndex(pollutant, value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  const ranges = BREAKPOINTS[pollutant];
  if (!ranges) return null;

  for (const [bpLow, bpHigh, iLow, iHigh] of ranges) {
    if (num <= bpHigh) {
      const clamped = Math.max(bpLow, num);
      return Math.round(((iHigh - iLow) / (bpHigh - bpLow)) * (clamped - bpLow) + iLow);
    }
  }
  return 500;
}

function computeOfficialAQI(iaqi) {
  const subIndices = [];
  for (const key of ['pm25', 'pm10', 'no2', 'so2', 'co', 'o3']) {
    const val = iaqi[key];
    if (val === null || val === undefined) continue;
    const sub = calcSubIndex(key, val);
    if (sub !== null) subIndices.push({ pollutant: key, sub });
  }
  if (subIndices.length === 0) return { aqi: 0, dominantPollutant: 'pm25' };
  const top = subIndices.reduce((best, curr) => (curr.sub > best.sub ? curr : best));
  return { aqi: top.sub, dominantPollutant: top.pollutant };
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function findNearestStation(lat, lon, stations) {
  if (!stations || stations.length === 0) return null;
  let best = null;
  let bestDist = Infinity;
  for (const st of stations) {
    const sLat = Number(st.lat ?? st.city_geo?.[0]);
    const sLon = Number(st.lon ?? st.city_geo?.[1]);
    if (!Number.isFinite(sLat) || !Number.isFinite(sLon)) continue;
    const dist = haversineKm(lat, lon, sLat, sLon);
    if (dist < bestDist) {
      bestDist = dist;
      best = st;
    }
  }
  return best ? { station: best, distanceKm: Math.round(bestDist * 100) / 100 } : null;
}

function normalizePollutantKey(rawId = '') {
  const id = String(rawId).toUpperCase().replace(/[^A-Z0-9.]/g, '');
  if (id === 'PM2.5' || id === 'PM25') return 'pm25';
  if (id === 'PM10') return 'pm10';
  if (id === 'NO2') return 'no2';
  if (id === 'SO2') return 'so2';
  if (id === 'CO') return 'co';
  if (id === 'OZONE' || id === 'O3') return 'o3';
  if (id === 'NH3') return 'nh3';
  return null;
}

// Fetch all active Delhi CPCB/DPCC stations (up to 59) from official data.gov.in API
async function fetchDelhiCPCBStations() {
  const apiKey = process.env.DATA_GOV_IN_API_KEY;
  if (!apiKey) {
    return null;
  }

  const resourceId = process.env.DATA_GOV_IN_RESOURCE_ID || DEFAULT_RESOURCE_ID;
  const url = `https://api.data.gov.in/resource/${resourceId}`;

  const response = await axios.get(url, {
    timeout: 15000,
    params: {
      'api-key': apiKey,
      format: 'json',
      'filters[state]': 'Delhi',
      limit: 1000,
    },
  });

  const records = response.data?.records;
  if (!Array.isArray(records) || records.length === 0) {
    return [];
  }

  const stationMap = new Map();
  for (const r of records) {
    const name = (r.station || '').trim();
    const lat = parseFloat(r.latitude);
    const lon = parseFloat(r.longitude);
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    if (!stationMap.has(name)) {
      stationMap.set(name, {
        name,
        city: r.city || 'Delhi',
        state: r.state || 'Delhi',
        lat,
        lon,
        lastUpdate: r.last_update || null,
        iaqi: { pm25: null, pm10: null, no2: null, so2: null, co: null, o3: null, nh3: null },
        source: 'data.gov.in (CPCB/DPCC)',
      });
    }

    const st = stationMap.get(name);
    const pKey = normalizePollutantKey(r.pollutant_id);
    const avg = parseFloat(r.pollutant_avg);
    if (pKey && Number.isFinite(avg)) {
      st.iaqi[pKey] = avg;
    }
    if (r.last_update) {
      st.lastUpdate = r.last_update;
    }
  }

  // Deterministic numeric UID hash for compatibility with existing station_uid schema
  const hashUid = (str) => {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 900000 + (Math.abs(h) % 99000);
  };

  return Array.from(stationMap.values()).map((st) => {
    const { aqi, dominantPollutant } = computeOfficialAQI(st.iaqi);
    return {
      ...st,
      uid: hashUid(st.name),
      aqi,
      dominantPollutant,
    };
  });
}

module.exports = {
  fetchDelhiCPCBStations,
  computeOfficialAQI,
  haversineKm,
  findNearestStation,
};
