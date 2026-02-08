const fs = require('fs').promises;
const path = require('path');
const csv = require('csv-parser');
const wardCoordinates = require('../data/wardCoordinates');
const { createReadStream } = require('fs');

const WARD_DATA_DIR = path.join(__dirname, '../../../data-pipeline/ward_data/static_ward_data');
const CSV_DATA_PATH = path.join(__dirname, '../../../data-pipeline/raw_data/zone_data.csv');
const OFFICER_CSV_PATH = path.join(__dirname, '../../../data-pipeline/raw_data/officer_data.csv');

// In-memory cache
let wardsCache = null;

// Helper to read CSV
const readCSV = (filePath) => {
    return new Promise((resolve, reject) => {
        const results = [];
        createReadStream(filePath)
            .pipe(csv())
            .on('data', (data) => results.push(data))
            .on('end', () => resolve(results))
            .on('error', (err) => reject(err));
    });
};

// Build wardNumber -> { phone, email } map from officer_data.csv
const loadOfficerContacts = async () => {
    const contactMap = new Map();
    try {
        const rows = await readCSV(OFFICER_CSV_PATH);
        for (const row of rows) {
            const contactRaw = row.Contact || '';
            const wardsRaw = row.Ward_Nos_and_Names || '';
            const emailMatch = contactRaw.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
            const phoneMatch = contactRaw.match(/Mob\.?\s*([0-9]{10})/i);
            const email = emailMatch ? emailMatch[0] : null;
            const phone = phoneMatch ? phoneMatch[1] : null;
            const matches = wardsRaw.matchAll(/\b(\d+)-/g);
            for (const m of matches) {
                contactMap.set(parseInt(m[1], 10), { email, phone });
            }
        }
    } catch (err) {
        console.warn('Could not load officer_data.csv:', err.message);
    }
    return contactMap;
};

exports.loadWardData = async () => {
    if (wardsCache) return wardsCache;

    console.log("Loading ward data...");
    try {
        // 1. Load all JSON files
        const files = await fs.readdir(WARD_DATA_DIR);
        const jsonFiles = files.filter(file => file.endsWith('.json'));

        const jsonWards = await Promise.all(jsonFiles.map(async (file) => {
            const content = await fs.readFile(path.join(WARD_DATA_DIR, file), 'utf8');
            const data = JSON.parse(content);
            return Array.isArray(data) ? data[0] : data;
        }));

        // 2. Load CSV data (for enrichment/fallback)
        let csvMap = new Map();
        try {
            const csvWards = await readCSV(CSV_DATA_PATH);
            csvMap = new Map(csvWards.map(w => [parseInt(w.WardNumber, 10), w]));
        } catch (err) {
            console.warn('Could not load zone_data.csv:', err.message);
        }

        const officerContacts = await loadOfficerContacts();

        // 3. Merge and Normalize
        const mergedWards = jsonWards.filter(Boolean).map(ward => {
            const wardNum = parseInt(ward.WardNumber, 10);
            const csvData = csvMap.get(wardNum) || {};
            const extraContact = officerContacts.get(wardNum) || {};
            const coords = wardCoordinates[wardNum] || { lat: 0, lon: 0 };
            const phone = ward.off_contact || extraContact.phone || csvData.Contact || null;

            return {
                wardId: wardNum,
                wardName: ward.WardName || csvData.WardName || `Ward ${wardNum}`,
                zone: ward.Zone || csvData.Zone || 'Unknown',

                // Officer Details (Prefer JSON, enrich phone/email from officer_data.csv)
                officer: {
                    name: (ward.officer_name || csvData.officer_name || 'N/A').trim(),
                    contact: phone ? (String(phone).startsWith('+') ? String(phone) : `+91 ${phone}`) : 'N/A',
                    email: (ward.off_email || extraContact.email || csvData.Email || 'N/A').trim(),
                    designation: (ward.deg_name || csvData.deg_name || 'N/A').trim(),
                    address: (ward.dep_add || csvData.dep_add || 'N/A').trim()
                },

                // Location
                lat: coords.lat,
                lon: coords.lon
            };
        });

        // Sort by ID
        wardsCache = mergedWards.sort((a, b) => a.wardId - b.wardId);
        console.log(`Successfully loaded ${wardsCache.length} wards.`);
        return wardsCache;
    } catch (error) {
        console.error("Failed to load ward data:", error);
        throw error;
    }
};

exports.getWardById = async (id) => {
    const wards = await exports.loadWardData();
    return wards.find(w => w.wardId === parseInt(id, 10));
};
