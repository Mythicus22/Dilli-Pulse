const mongoose = require('mongoose');

const aqiDataSchema = new mongoose.Schema(
  {
    wardNumber: { type: Number, required: true },
    wardName: { type: String, required: true },
    zone: { type: String, required: true, index: true },
    stationUid: { type: Number, required: true },
    aqi: { type: Number, required: true },
    dominantPollutant: { type: String, default: 'pm25' },
    cityName: String,
    cityGeo: [Number],
    cityUrl: String,
    iaqi: {
      pm25: Number,
      pm10: Number,
      no2: Number,
      o3: Number,
      so2: Number,
      co: Number,
    },
    forecastDailyPm25: [mongoose.Schema.Types.Mixed],
    forecastDailyPm10: [mongoose.Schema.Types.Mixed],
    forecastDailyUvi: [mongoose.Schema.Types.Mixed],
    timestamp: { type: Date, default: Date.now },
    generatedAtIst: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for fast latest-per-ward and station lookups
aqiDataSchema.index({ wardNumber: 1, timestamp: -1 });
aqiDataSchema.index({ stationUid: 1, timestamp: -1 });

module.exports = mongoose.models.AQIData || mongoose.model('AQIData', aqiDataSchema);
