const mongoose = require('mongoose');

let retryTimer = null;

mongoose.connection.on('connected', () => {
    console.log(`MongoDB Connected: ${mongoose.connection.host}`);
});

mongoose.connection.on('error', (err) => {
    console.error(`MongoDB Connection Error: ${err.message}`);
});

mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB disconnected.');
});

const connectDB = async () => {
    if (!process.env.MONGO_URI) {
        console.warn('MONGO_URI not set, skipping database connection.');
        return false;
    }

    if (mongoose.connection.readyState === 1 || mongoose.connection.readyState === 2) {
        return true;
    }

    try {
        await mongoose.connect(process.env.MONGO_URI, {
            serverSelectionTimeoutMS: 8000,
            connectTimeoutMS: 10000,
            socketTimeoutMS: 20000,
            family: 4, // Prefer IPv4 to avoid Atlas SRV/IPv6 hangs on Linux
        });
        if (retryTimer) {
            clearTimeout(retryTimer);
            retryTimer = null;
        }
        return true;
    } catch (error) {
        console.error(`MongoDB Error: ${error.message}`);
        console.error('Hint: Check MongoDB Atlas Network Access (whitelist your IP or 0.0.0.0/0), verify MONGO_URI credentials, and ensure your DNS can resolve mongodb+srv://.');

        // Schedule a background retry without blocking server startup
        if (!retryTimer) {
            retryTimer = setTimeout(() => {
                retryTimer = null;
                connectDB();
            }, 15000);
            if (typeof retryTimer.unref === 'function') retryTimer.unref();
        }
        return false;
    }
};

module.exports = connectDB;
