const axios = require('axios');
const fs = require('fs').promises;
const path = require('path');
const mongoose = require('mongoose');
const config = require('../config/env');
const AQIData = require('../models/AQIData');
const wardCoordinates = require('../data/wardCoordinates');
const { fetchDelhiCPCBStations, findNearestStation } = require('./cpcbStationService');

// Shared in-memory cache across instances so all controllers benefit
let sharedWardsCache = null;
let sharedWardsCacheAt = 0;
let sharedOfficersCache = null;
let sharedStaticOfficerMap = null;
const CACHE_TTL_MS = 60 * 1000; // 60 seconds

class WardDataPipeline {
    constructor() {
        this.API_KEY = config.WAQI_TOKEN || process.env.WAQI_TOKEN || process.env.aqicn_api;
        this.BASE_URL = "https://api.waqi.info/feed/@{uid}/?token={token}";
        this.CSV_PATH = path.join(__dirname, '../../../data-pipeline/ward_data/data_source/Ward_monitoring.csv');
        this.OUTPUT_DIR = path.join(__dirname, '../../../data-pipeline/ward_data/dynamic_ward_data');
        this.STATIC_DIR = path.join(__dirname, '../../../data-pipeline/ward_data/static_ward_data');
        this.OFFICER_CSV_PATH = path.join(__dirname, '../../../data-pipeline/raw_data/officer_data.csv');

        if (!this.API_KEY) {
            console.warn("WAQI API key not found in environment variables; live WAQI fetching is disabled and cached ward data will be served.");
        }
    }

    parseCSVLine(line) {
        const result = [];
        let current = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === '"') {
                if (inQuotes && line[i + 1] === '"') {
                    current += '"';
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (ch === ',' && !inQuotes) {
                result.push(current.trim());
                current = '';
            } else {
                current += ch;
            }
        }
        result.push(current.trim());
        return result;
    }

    // Load static MCD officer phone/email map once (no scheduler needed for official MCD data)
    async loadOfficerContactMap() {
        if (sharedOfficersCache) return sharedOfficersCache;
        const map = new Map();
        try {
            const content = await fs.readFile(this.OFFICER_CSV_PATH, 'utf-8');
            const lines = content.split(/\r?\n/).filter(l => l.trim());
            for (let i = 1; i < lines.length; i++) {
                const cols = this.parseCSVLine(lines[i]);
                if (cols.length < 4) continue;
                const details = cols[1] || '';
                const contactRaw = cols[2] || '';
                const wardsRaw = cols[3] || '';

                const emailMatch = contactRaw.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
                const phoneMatch = contactRaw.match(/Mob\.?\s*([0-9]{10})/i);
                const email = emailMatch ? emailMatch[0] : null;
                const phone = phoneMatch ? phoneMatch[1] : null;

                const wardNumMatches = wardsRaw.matchAll(/\b(\d+)-/g);
                for (const m of wardNumMatches) {
                    map.set(String(parseInt(m[1], 10)), { email, phone, rawDetails: details });
                }
            }
        } catch (error) {
            console.warn('Could not load officer_data.csv:', error.message);
        }
        sharedOfficersCache = map;
        return map;
    }

    // Load & cache all 250 static MCD officer profiles once
    async loadAllStaticOfficers() {
        if (sharedStaticOfficerMap) return sharedStaticOfficerMap;
        const contactMap = await this.loadOfficerContactMap();
        const officerMap = new Map();

        try {
            const files = await fs.readdir(this.STATIC_DIR);
            const jsonFiles = files.filter(f => f.startsWith('ward_') && f.endsWith('.json'));
            await Promise.all(
                jsonFiles.map(async (file) => {
                    try {
                        const raw = JSON.parse(await fs.readFile(path.join(this.STATIC_DIR, file), 'utf-8'));
                        const entry = Array.isArray(raw) ? raw[0] : raw;
                        const wardNum = String(parseInt(entry?.WardNumber, 10));
                        if (!wardNum || wardNum === 'NaN') return;
                        const csvContact = contactMap.get(wardNum) || {};
                        const phone = entry?.off_contact || csvContact.phone || null;
                        const email = entry?.off_email || csvContact.email || null;

                        officerMap.set(wardNum, {
                            name: (entry?.officer_name || '').trim() || 'N/A',
                            designation: (entry?.deg_name || '').trim() || 'Nodal Officer',
                            email: email || 'N/A',
                            contact: phone ? (String(phone).startsWith('+') ? String(phone) : `+91 ${phone}`) : 'N/A',
                            address: (entry?.dep_add || '').trim() || 'N/A',
                        });
                    } catch {
                        // Ignore unreadable file
                    }
                })
            );
        } catch (error) {
            console.warn('Could not read static_ward_data directory:', error.message);
        }

        sharedStaticOfficerMap = officerMap;
        return officerMap;
    }

    async loadStaticOfficerData(wardNumber) {
        const map = await this.loadAllStaticOfficers();
        return map.get(String(parseInt(wardNumber, 10))) || null;
    }

    normalizeToIST(timeBlock) {
        if (!timeBlock) return null;
        if (timeBlock.iso) {
            const dt = new Date(timeBlock.iso);
            return {
                iso: dt.toISOString(),
                epoch: Math.floor(dt.getTime() / 1000),
                date: dt.toISOString().split('T')[0],
                time: dt.toTimeString().split(' ')[0],
            };
        }
        if (timeBlock.v) {
            const dt = new Date(timeBlock.v * 1000);
            return {
                iso: dt.toISOString(),
                epoch: timeBlock.v,
                date: dt.toISOString().split('T')[0],
                time: dt.toTimeString().split(' ')[0],
            };
        }
        return null;
    }

    async loadCSVData() {
        const csvContent = await fs.readFile(this.CSV_PATH, 'utf-8');
        const lines = csvContent.split(/\r?\n/).filter(line => line.trim());
        const headers = this.parseCSVLine(lines[0]).map(h => h.replace(/"/g, '').trim());

        const data = [];
        for (let i = 1; i < lines.length; i++) {
            const values = this.parseCSVLine(lines[i]);
            if (values.length >= headers.length) {
                const row = {};
                headers.forEach((header, index) => {
                    row[header] = values[index];
                });
                if (!row.Zone || row.Zone === 'Zone' || !row.WardNum || isNaN(parseInt(row.WardNum, 10))) {
                    continue;
                }
                data.push(row);
            }
        }
        return data;
    }

    // Fetch a single WAQI station feed
    async fetchStationFeed(uid) {
        const url = this.BASE_URL.replace('{uid}', uid).replace('{token}', this.API_KEY);
        const response = await axios.get(url, { timeout: 12000 });
        if (response.data?.status !== 'ok' || !response.data?.data) {
            return null;
        }
        return response.data.data;
    }

    // Convert station feed + ward mapping row to unified ward document
    buildWardOutput(row, d) {
        const timeBlock = d.time || {};
        const istTime = this.normalizeToIST(timeBlock);
        const numericAqi = Number(d.aqi);

        return {
            zone: row.Zone,
            ward_number: String(row.WardNum),
            ward_name: row.WardName,
            station_uid: parseInt(row.UID, 10),
            generated_at_ist: new Date().toISOString(),
            aqi: Number.isFinite(numericAqi) ? numericAqi : 0,
            idx: d.idx,
            dominentpol: d.dominentpol || 'pm25',
            city_name: d.city?.name,
            city_geo: d.city?.geo,
            city_url: d.city?.url,
            iaqi_pm25: d.iaqi?.pm25?.v ?? null,
            iaqi_pm10: d.iaqi?.pm10?.v ?? null,
            iaqi_no2: d.iaqi?.no2?.v ?? null,
            iaqi_o3: d.iaqi?.o3?.v ?? null,
            iaqi_so2: d.iaqi?.so2?.v ?? null,
            iaqi_co: d.iaqi?.co?.v ?? null,
            timestamp_ist_iso: istTime?.iso || new Date().toISOString(),
            timestamp_ist_epoch: istTime?.epoch || Math.floor(Date.now() / 1000),
            reading_date_ist: istTime?.date,
            reading_time_ist: istTime?.time,
            time_raw: timeBlock,
            forecast_daily_pm25: d.forecast?.daily?.pm25 || [],
            forecast_daily_pm10: d.forecast?.daily?.pm10 || [],
            forecast_daily_uvi: d.forecast?.daily?.uvi || [],
        };
    }

    // Persist ward readings to MongoDB if connected
    async persistToMongo(wardOutputs) {
        if (mongoose.connection.readyState !== 1 || wardOutputs.length === 0) return 0;

        try {
            const docs = wardOutputs.map(w => ({
                wardNumber: parseInt(w.ward_number, 10),
                wardName: w.ward_name,
                zone: w.zone,
                stationUid: w.station_uid,
                aqi: w.aqi,
                dominantPollutant: w.dominentpol || 'pm25',
                cityName: w.city_name,
                cityGeo: Array.isArray(w.city_geo) ? w.city_geo : [],
                cityUrl: w.city_url,
                iaqi: {
                    pm25: w.iaqi_pm25,
                    pm10: w.iaqi_pm10,
                    no2: w.iaqi_no2,
                    o3: w.iaqi_o3,
                    so2: w.iaqi_so2,
                    co: w.iaqi_co,
                },
                forecastDailyPm25: w.forecast_daily_pm25 || [],
                forecastDailyPm10: w.forecast_daily_pm10 || [],
                forecastDailyUvi: w.forecast_daily_uvi || [],
                timestamp: w.timestamp_ist_iso ? new Date(w.timestamp_ist_iso) : new Date(),
                generatedAtIst: new Date(w.generated_at_ist),
            }));

            await AQIData.insertMany(docs, { ordered: false });
            return docs.length;
        } catch (error) {
            console.warn('MongoDB AQI persistence warning:', error.message);
            return 0;
        }
    }

    // Parallel deduplicated refresh for a subset of CSV rows
    async refreshRowsDeduplicated(rows, concurrency = 6) {
        if (!this.API_KEY) {
            throw new Error("WAQI_TOKEN is not set in backend/.env.");
        }

        // Deduplicate by station UID so shared stations are fetched only once
        const uniqueUids = Array.from(
            new Set(rows.map(r => parseInt(r.UID, 10)).filter(uid => Number.isFinite(uid) && uid > 0))
        );

        console.log(`Refreshing ${rows.length} wards from ${uniqueUids.length} unique WAQI stations (concurrency=${concurrency})...`);

        const stationCache = new Map();
        for (let i = 0; i < uniqueUids.length; i += concurrency) {
            const batch = uniqueUids.slice(i, i + concurrency);
            await Promise.all(
                batch.map(async (uid) => {
                    try {
                        const feed = await this.fetchStationFeed(uid);
                        if (feed) stationCache.set(uid, feed);
                    } catch (err) {
                        console.warn(`WAQI fetch failed for station @${uid}:`, err.message);
                    }
                })
            );
        }

        const results = [];
        await Promise.all(
            rows.map(async (row) => {
                const uid = parseInt(row.UID, 10);
                const feed = stationCache.get(uid);
                if (!feed) return;

                const wardOutput = this.buildWardOutput(row, feed);
                results.push(wardOutput);

                try {
                    const outputPath = path.join(this.OUTPUT_DIR, `ward_${row.WardNum}.json`);
                    await fs.writeFile(outputPath, JSON.stringify(wardOutput, null, 2));
                } catch (err) {
                    console.warn(`Failed writing cache JSON for ward ${row.WardNum}:`, err.message);
                }
            })
        );

        const savedMongo = await this.persistToMongo(results);
        console.log(`Refresh complete: ${results.length}/${rows.length} wards updated (${stationCache.size}/${uniqueUids.length} stations OK, ${savedMongo} saved to MongoDB).`);

        // Invalidate shared cache
        sharedWardsCache = null;
        sharedWardsCacheAt = 0;
        return results;
    }

    async processZone(zoneName) {
        const csvData = await this.loadCSVData();
        const zoneRows = csvData.filter(row => row.Zone && row.Zone.toLowerCase() === zoneName.toLowerCase());
        if (zoneRows.length === 0) {
            throw new Error(`No wards found for zone: ${zoneName}`);
        }
        return await this.refreshRowsDeduplicated(zoneRows);
    }

    // Refresh ALL 250 wards using official data.gov.in CPCB/DPCC stations (up to 59) first,
    // falling back to deduplicated WAQI stations (29) if DATA_GOV_IN_API_KEY is missing or fails.
    async processAllZones() {
        const csvData = await this.loadCSVData();

        if (process.env.DATA_GOV_IN_API_KEY) {
            try {
                const cpcbStations = await fetchDelhiCPCBStations();
                if (Array.isArray(cpcbStations) && cpcbStations.length > 0) {
                    console.log(`Fetched ${cpcbStations.length} official CPCB/DPCC Delhi stations from data.gov.in.`);
                    const results = [];

                    await Promise.all(
                        csvData.map(async (row) => {
                            const wardNum = parseInt(row.WardNum, 10);
                            const coords = wardCoordinates[wardNum] || null;
                            const fallbackLat = coords?.lat || 28.6139;
                            const fallbackLon = coords?.lon || 77.2090;
                            const nearest = findNearestStation(fallbackLat, fallbackLon, cpcbStations);
                            if (!nearest) return;

                            const st = nearest.station;
                            const wardOutput = {
                                zone: row.Zone,
                                ward_number: String(row.WardNum),
                                ward_name: row.WardName,
                                station_uid: st.uid,
                                generated_at_ist: new Date().toISOString(),
                                aqi: st.aqi,
                                idx: st.uid,
                                dominentpol: st.dominantPollutant || 'pm25',
                                city_name: `${st.name} (${st.source})`,
                                city_geo: [st.lat, st.lon],
                                city_url: 'https://aqi.delhi.gov.in/',
                                distance_km: nearest.distanceKm,
                                data_source: st.source,
                                iaqi_pm25: st.iaqi.pm25,
                                iaqi_pm10: st.iaqi.pm10,
                                iaqi_no2: st.iaqi.no2,
                                iaqi_o3: st.iaqi.o3,
                                iaqi_so2: st.iaqi.so2,
                                iaqi_co: st.iaqi.co,
                                timestamp_ist_iso: st.lastUpdate ? new Date(st.lastUpdate).toISOString() : new Date().toISOString(),
                                timestamp_ist_epoch: Math.floor(Date.now() / 1000),
                                forecast_daily_pm25: [],
                                forecast_daily_pm10: [],
                                forecast_daily_uvi: [],
                            };

                            results.push(wardOutput);
                            try {
                                const outputPath = path.join(this.OUTPUT_DIR, `ward_${row.WardNum}.json`);
                                await fs.writeFile(outputPath, JSON.stringify(wardOutput, null, 2));
                            } catch (err) {
                                console.warn(`Failed writing cache JSON for ward ${row.WardNum}:`, err.message);
                            }
                        })
                    );

                    const savedMongo = await this.persistToMongo(results);
                    console.log(`CPCB refresh complete: ${results.length}/${csvData.length} wards mapped to ${cpcbStations.length} official stations (${savedMongo} saved to MongoDB).`);
                    sharedWardsCache = null;
                    sharedWardsCacheAt = 0;
                    return results;
                }
            } catch (err) {
                console.warn('data.gov.in CPCB fetch failed, falling back to WAQI:', err.message);
            }
        }

        return await this.refreshRowsDeduplicated(csvData, 6);
    }

    // Get nearest monitoring station / ward AQI for exact GPS coordinates
    async getNearestReading(lat, lon) {
        const wards = await this.getAllWardsData();
        const stationMap = new Map();
        for (const w of wards) {
            const uid = w.station_uid || w.idx;
            if (!uid || stationMap.has(uid)) continue;
            if (Array.isArray(w.city_geo) && w.city_geo.length >= 2) {
                stationMap.set(uid, {
                    uid,
                    name: w.city_name || `Station #${uid}`,
                    lat: Number(w.city_geo[0]),
                    lon: Number(w.city_geo[1]),
                    aqi: w.aqi,
                    dominentpol: w.dominentpol,
                    iaqi: {
                        pm25: w.iaqi_pm25,
                        pm10: w.iaqi_pm10,
                        no2: w.iaqi_no2,
                        o3: w.iaqi_o3,
                        so2: w.iaqi_so2,
                        co: w.iaqi_co,
                    },
                    data_source: w.data_source || 'WAQI/CPCB',
                    lastUpdated: w.timestamp_ist_iso || w.generated_at_ist,
                    ward_number: w.ward_number,
                    ward_name: w.ward_name,
                    zone: w.zone,
                });
            }
        }
        return findNearestStation(lat, lon, Array.from(stationMap.values()));
    }

    // Map Mongo AQIData doc back to API shape
    mapMongoDocToWard(doc) {
        return {
            zone: doc.zone,
            ward_number: String(doc.wardNumber),
            ward_name: doc.wardName,
            station_uid: doc.stationUid,
            generated_at_ist: doc.generatedAtIst ? new Date(doc.generatedAtIst).toISOString() : new Date().toISOString(),
            aqi: doc.aqi,
            idx: doc.stationUid,
            dominentpol: doc.dominantPollutant || 'pm25',
            city_name: doc.cityName,
            city_geo: doc.cityGeo,
            city_url: doc.cityUrl,
            iaqi_pm25: doc.iaqi?.pm25 ?? null,
            iaqi_pm10: doc.iaqi?.pm10 ?? null,
            iaqi_no2: doc.iaqi?.no2 ?? null,
            iaqi_o3: doc.iaqi?.o3 ?? null,
            iaqi_so2: doc.iaqi?.so2 ?? null,
            iaqi_co: doc.iaqi?.co ?? null,
            timestamp_ist_iso: doc.timestamp ? new Date(doc.timestamp).toISOString() : null,
            forecast_daily_pm25: doc.forecastDailyPm25 || [],
            forecast_daily_pm10: doc.forecastDailyPm10 || [],
            forecast_daily_uvi: doc.forecastDailyUvi || [],
        };
    }

    // Get latest data for a specific ward (MongoDB -> disk fallback, enriched with static MCD officer data)
    async getWardData(wardNumber) {
        const num = parseInt(wardNumber, 10);
        let wardData = null;

        if (mongoose.connection.readyState === 1 && Number.isFinite(num)) {
            try {
                const latest = await AQIData.findOne({ wardNumber: num }).sort({ timestamp: -1 }).lean();
                if (latest) wardData = this.mapMongoDocToWard(latest);
            } catch (err) {
                console.warn(`Mongo lookup failed for ward ${wardNumber}:`, err.message);
            }
        }

        if (!wardData) {
            try {
                const filePath = path.join(this.OUTPUT_DIR, `ward_${wardNumber}.json`);
                wardData = JSON.parse(await fs.readFile(filePath, 'utf-8'));
            } catch (error) {
                console.error(`Error reading ward ${wardNumber} data:`, error.message);
                return null;
            }
        }

        const officer = await this.loadStaticOfficerData(wardNumber);
        if (officer) wardData.officer = officer;
        return wardData;
    }

    // Get all 250 wards (in-memory TTL cache -> MongoDB aggregation -> disk JSON fallback)
    async getAllWardsData() {
        const now = Date.now();
        if (sharedWardsCache && (now - sharedWardsCacheAt) < CACHE_TTL_MS) {
            return sharedWardsCache;
        }

        const officerMap = await this.loadAllStaticOfficers();
        let allWards = [];

        // 1. Try MongoDB latest-per-ward aggregation
        if (mongoose.connection.readyState === 1) {
            try {
                const docs = await AQIData.aggregate([
                    { $sort: { timestamp: -1 } },
                    { $group: { _id: '$wardNumber', doc: { $first: '$$ROOT' } } },
                    { $replaceRoot: { newRoot: '$doc' } },
                    { $sort: { wardNumber: 1 } },
                ]);
                if (docs && docs.length >= 100) {
                    allWards = docs.map(doc => {
                        const w = this.mapMongoDocToWard(doc);
                        const officer = officerMap.get(String(parseInt(w.ward_number, 10)));
                        if (officer) w.officer = officer;
                        return w;
                    });
                }
            } catch (err) {
                console.warn('Mongo aggregation failed, falling back to cached JSON:', err.message);
            }
        }

        // 2. Fallback to disk JSON cache
        if (allWards.length === 0) {
            try {
                const files = await fs.readdir(this.OUTPUT_DIR);
                const wardFiles = files.filter(file => file.startsWith('ward_') && file.endsWith('.json'));
                const loaded = await Promise.all(
                    wardFiles.map(async (file) => {
                        try {
                            const wardData = JSON.parse(await fs.readFile(path.join(this.OUTPUT_DIR, file), 'utf-8'));
                            const officer = officerMap.get(String(parseInt(wardData.ward_number, 10)));
                            if (officer) wardData.officer = officer;
                            return wardData;
                        } catch {
                            return null;
                        }
                    })
                );
                allWards = loaded
                    .filter(Boolean)
                    .sort((a, b) => parseInt(a.ward_number, 10) - parseInt(b.ward_number, 10));
            } catch (error) {
                console.error('Error getting all wards data:', error.message);
                return [];
            }
        }

        sharedWardsCache = allWards;
        sharedWardsCacheAt = now;
        return allWards;
    }

    // Check age of latest reading in minutes
    async getDataAgeMinutes() {
        const wards = await this.getAllWardsData();
        if (wards.length === 0) return Infinity;
        let newest = 0;
        for (const w of wards) {
            const ts = Date.parse(w.generated_at_ist || w.timestamp_ist_iso || 0);
            if (Number.isFinite(ts) && ts > newest) newest = ts;
        }
        return newest === 0 ? Infinity : (Date.now() - newest) / (60 * 1000);
    }

    analyzePollutionTrends(wardData) {
        if (!wardData || !wardData.forecast_daily_pm25) return null;

        const pm25Forecast = wardData.forecast_daily_pm25;
        const trend = {
            current_aqi: wardData.aqi,
            dominant_pollutant: wardData.dominentpol,
            trend_direction: 'stable',
            avg_forecast: 0,
            peak_day: null,
            improvement_expected: false,
        };

        if (pm25Forecast.length > 0) {
            const avgForecast = pm25Forecast.reduce((sum, day) => sum + day.avg, 0) / pm25Forecast.length;
            trend.avg_forecast = Math.round(avgForecast);
            trend.peak_day = pm25Forecast.reduce((max, day) => day.avg > max.avg ? day : max);

            if (avgForecast > wardData.aqi * 1.1) {
                trend.trend_direction = 'worsening';
            } else if (avgForecast < wardData.aqi * 0.9) {
                trend.trend_direction = 'improving';
                trend.improvement_expected = true;
            }
        }

        return trend;
    }

    async getZoneSummary() {
        const allWards = await this.getAllWardsData();
        const zoneSummary = {};

        allWards.forEach(ward => {
            if (!zoneSummary[ward.zone]) {
                zoneSummary[ward.zone] = {
                    zone_name: ward.zone,
                    ward_count: 0,
                    avg_aqi: 0,
                    max_aqi: 0,
                    min_aqi: Infinity,
                    dominant_pollutants: {},
                    wards: [],
                };
            }

            const zone = zoneSummary[ward.zone];
            zone.ward_count++;
            zone.wards.push({
                ward_number: ward.ward_number,
                ward_name: ward.ward_name,
                aqi: ward.aqi,
                dominant_pollutant: ward.dominentpol,
            });

            if (ward.aqi) {
                zone.max_aqi = Math.max(zone.max_aqi, ward.aqi);
                zone.min_aqi = Math.min(zone.min_aqi, ward.aqi);
                if (ward.dominentpol) {
                    zone.dominant_pollutants[ward.dominentpol] =
                        (zone.dominant_pollutants[ward.dominentpol] || 0) + 1;
                }
            }
        });

        Object.values(zoneSummary).forEach(zone => {
            const validAQIs = zone.wards.filter(w => w.aqi).map(w => w.aqi);
            zone.avg_aqi = validAQIs.length > 0 ?
                Math.round(validAQIs.reduce((sum, aqi) => sum + aqi, 0) / validAQIs.length) : 0;
            if (zone.min_aqi === Infinity) zone.min_aqi = 0;
        });

        return zoneSummary;
    }
}

module.exports = WardDataPipeline;
