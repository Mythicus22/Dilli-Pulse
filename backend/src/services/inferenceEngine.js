/**
 * Rule-based Pollution Source Attribution & Severity Inference Engine
 * Uses normalized pollutant signatures (CPCB thresholds) + time-of-day heuristics.
 */

const CPCB_THRESHOLDS = {
  pm25: 60,
  pm10: 100,
  no2: 80,
  so2: 80,
  co: 2,
  o3: 100,
};

function getAQICategory(aqi) {
  const val = Number(aqi) || 0;
  if (val <= 50) return { label: 'Good', code: 'GOOD', grapStage: 0 };
  if (val <= 100) return { label: 'Moderate', code: 'MODERATE', grapStage: 0 };
  if (val <= 200) return { label: 'Poor', code: 'POOR', grapStage: 1 };
  if (val <= 300) return { label: 'Very Poor', code: 'VERY_POOR', grapStage: 2 };
  if (val <= 400) return { label: 'Severe', code: 'SEVERE', grapStage: 3 };
  return { label: 'Hazardous', code: 'HAZARDOUS', grapStage: 4 };
}

function inferSources(pollutants = {}, date = new Date()) {
  const pm25 = Number(pollutants.pm25) || 0;
  const pm10 = Number(pollutants.pm10) || 0;
  const no2 = Number(pollutants.no2) || 0;
  const so2 = Number(pollutants.so2) || 0;
  const co = Number(pollutants.co) || 0;

  const hour = date.getHours();
  const isPeakTraffic = (hour >= 8 && hour <= 11) || (hour >= 17 && hour <= 21);
  const isNight = hour >= 21 || hour <= 5;
  const pmRatio = pm10 > 0 ? pm25 / pm10 : 0.6;

  // Score each source from normalized chemical markers
  let vehicular = (no2 / CPCB_THRESHOLDS.no2) * 45 + (co / CPCB_THRESHOLDS.co) * 20;
  let dustConstruction = (pm10 / CPCB_THRESHOLDS.pm10) * 35 * (pmRatio < 0.55 ? 1.4 : 0.9);
  let industrial = (so2 / CPCB_THRESHOLDS.so2) * 50 + (pm10 / CPCB_THRESHOLDS.pm10) * 15;
  let biomassWaste = (pm25 / CPCB_THRESHOLDS.pm25) * 25 * (pmRatio > 0.6 ? 1.3 : 0.8);

  if (isPeakTraffic) vehicular *= 1.25;
  if (isNight) biomassWaste *= 1.35;

  const rawTotal = vehicular + dustConstruction + industrial + biomassWaste;
  if (rawTotal <= 0) {
    return {
      dominantSource: 'Background / Regional',
      confidence: 'Low',
      shares: { vehicular: 30, construction: 25, industrial: 20, biomass: 25 },
      reasoning: 'Insufficient pollutant readings to differentiate local sources.',
    };
  }

  const shares = {
    vehicular: Math.round((vehicular / rawTotal) * 100),
    construction: Math.round((dustConstruction / rawTotal) * 100),
    industrial: Math.round((industrial / rawTotal) * 100),
    biomass: Math.round((biomassWaste / rawTotal) * 100),
  };

  // Ensure shares sum to 100
  const sum = shares.vehicular + shares.construction + shares.industrial + shares.biomass;
  if (sum !== 100) {
    shares.vehicular += 100 - sum;
  }

  const ordered = Object.entries(shares).sort((a, b) => b[1] - a[1]);
  const topKey = ordered[0][0];
  const labelMap = {
    vehicular: 'Vehicular Emissions',
    construction: 'Road Dust / Construction',
    industrial: 'Industrial Emissions',
    biomass: 'Waste / Biomass Burning',
  };

  const margin = ordered[0][1] - ordered[1][1];
  const confidence = margin >= 15 ? 'High' : margin >= 7 ? 'Medium' : 'Low';

  return {
    dominantSource: labelMap[topKey],
    confidence,
    shares,
    reasoning: `Derived from normalized PM2.5/PM10 ratio (${pmRatio.toFixed(2)}), NO2 (${no2}), SO2 (${so2}), and CO (${co}) signatures.`,
  };
}

function inferWardProfile(wardData) {
  const pollutants = {
    pm25: wardData?.iaqi_pm25 ?? wardData?.pollutants?.pm25 ?? 0,
    pm10: wardData?.iaqi_pm10 ?? wardData?.pollutants?.pm10 ?? 0,
    no2: wardData?.iaqi_no2 ?? wardData?.pollutants?.no2 ?? 0,
    so2: wardData?.iaqi_so2 ?? wardData?.pollutants?.so2 ?? 0,
    co: wardData?.iaqi_co ?? wardData?.pollutants?.co ?? 0,
    o3: wardData?.iaqi_o3 ?? wardData?.pollutants?.o3 ?? 0,
  };

  const category = getAQICategory(wardData?.aqi);
  const attribution = inferSources(pollutants);

  return {
    category,
    attribution,
    pollutants,
  };
}

module.exports = {
  CPCB_THRESHOLDS,
  getAQICategory,
  inferSources,
  inferWardProfile,
};
