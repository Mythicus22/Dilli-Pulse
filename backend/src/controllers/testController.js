const mongoose = require('mongoose');
const WardDataPipeline = require('../services/wardDataPipeline');
const pipeline = new WardDataPipeline();

function getStatusFromAQI(aqi) {
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Moderate';
  if (aqi <= 200) return 'Poor';
  if (aqi <= 300) return 'Very Poor';
  return 'Severe';
}

function mapWard(ward) {
  const aqi = Number(ward.aqi) || 0;
  return {
    wardId: String(ward.ward_number),
    wardName: ward.ward_name,
    aqi,
    status: getStatusFromAQI(aqi),
    sourceStation: ward.city_name || `Station ${ward.station_uid || ward.ward_number}`,
    lat: Array.isArray(ward.city_geo) ? Number(ward.city_geo[0]) : 28.6139,
    lon: Array.isArray(ward.city_geo) ? Number(ward.city_geo[1]) : 77.2090,
    pollutants: {
      pm25: Number(ward.iaqi_pm25) || 0,
      pm10: Number(ward.iaqi_pm10) || 0,
      no2: Number(ward.iaqi_no2) || 0,
      so2: Number(ward.iaqi_so2) || 0,
      co: Number(ward.iaqi_co) || 0,
      o3: Number(ward.iaqi_o3) || 0,
    },
    zone: ward.zone,
    officer: ward.officer || null,
    lastUpdated: ward.timestamp_ist_iso || ward.generated_at_ist || null,
  };
}

exports.testConnection = async (req, res) => {
  res.json({
    success: true,
    message: 'Backend is running',
    timestamp: new Date().toISOString(),
    services: {
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      api: 'active',
    },
  });
};

exports.getBasicWards = async (req, res) => {
  try {
    const wards = await pipeline.getAllWardsData();
    const mapped = wards.map(mapWard);
    res.json({
      success: true,
      data: mapped,
      total: mapped.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error in getBasicWards:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to load wards data',
      error: error.message,
    });
  }
};

exports.getBasicWard = async (req, res) => {
  try {
    const { wardId } = req.params;
    const ward = await pipeline.getWardData(wardId);
    if (!ward) {
      return res.status(404).json({
        success: false,
        message: `Ward ${wardId} not found`,
      });
    }
    res.json({
      success: true,
      data: mapWard(ward),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error in getBasicWard:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch ward data',
      error: error.message,
    });
  }
};
