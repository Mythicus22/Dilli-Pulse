const fs = require('fs').promises;
const path = require('path');

// Path to ward_data directory relative to this file
const WARD_DATA_DIR = path.join(__dirname, '../../../data-pipeline/ward_data/static_ward_data');

/**
 * Reads all ward data files and returns a list of basic ward info.
 */
exports.getAllWards = async () => {
    try {
        const files = await fs.readdir(WARD_DATA_DIR);
        const jsonFiles = files.filter(file => file.endsWith('.json'));

        const wards = await Promise.all(jsonFiles.map(async (file) => {
            const filePath = path.join(WARD_DATA_DIR, file);
            const content = await fs.readFile(filePath, 'utf8');
            const data = JSON.parse(content);
            const ward = Array.isArray(data) ? data[0] : data;

            return {
                wardId: ward.WardNumber,
                wardName: ward.WardName,
                zone: ward.Zone
            };
        }));

        return wards.sort((a, b) => a.wardId - b.wardId);
    } catch (error) {
        console.error("Error reading ward files:", error);
        throw new Error("Failed to fetch ward list");
    }
};

/**
 * Reads a specific ward file and returns full details.
 */
exports.getWardDetails = async (wardNumber) => {
    try {
        const fileName = `ward_${wardNumber}.json`;
        const filePath = path.join(WARD_DATA_DIR, fileName);

        const content = await fs.readFile(filePath, 'utf8');
        const data = JSON.parse(content);
        const ward = Array.isArray(data) ? data[0] : data;

        return {
            ...ward,
            pollution: null
        };
    } catch (error) {
        console.error(`Error reading ward ${wardNumber}:`, error);
        if (error.code === 'ENOENT') {
            return null;
        }
        throw new Error("Failed to fetch ward details");
    }
};
