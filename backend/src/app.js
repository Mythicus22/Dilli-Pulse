const express = require('express');
const cors = require('cors');
const path = require('path');
const config = require('./config/env');
const { securityHeaders, createRateLimiter } = require('./middleware/security');
const dashboardController = require('./controllers/dashboardController');
const testController = require('./controllers/testController');
const otpRoutes = require('./routes/otpRoutes');
const userRoutes = require('./routes/userRoutes');
const authRoutes = require('./routes/authRoutes');
const complaintRoutes = require('./routes/complaintRoutes');
const pollutionRoutes = require('./routes/pollutionRoutes');
const aiRoutes = require('./routes/aiRoutes');
const alertsRoutes = require('./routes/alerts');
const creditsRoutes = require('./routes/credits');
const waterloggingRoutes = require('./routes/waterlogging');
const connectDB = require('./config/database');
const DataSchedulerService = require('./services/dataSchedulerService');

// Connect to Database
connectDB();

// Initialize Data Scheduler
const dataScheduler = new DataSchedulerService();

const app = express();

// Security & Middleware
app.use(securityHeaders);
app.use(cors());
app.use(createRateLimiter({ windowMs: 60 * 1000, max: 240 }));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Routes
app.get('/api/test', testController.testConnection);
app.get('/api/wards', testController.getBasicWards);
app.get('/api/wards/:wardId', testController.getBasicWard);

app.get('/api/pollution/dashboard', dashboardController.getDashboardData);

app.use('/api/otp', otpRoutes);
app.use('/api/users', userRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/pollution', pollutionRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/alerts', alertsRoutes);
app.use('/api/credits', creditsRoutes);
app.use('/api/waterlogging', waterloggingRoutes);

// Health Check
app.get('/health', (req, res) => res.send('OK'));

// Global Error Handler
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ success: false, message: 'Something broke!' });
});

// Start Server
if (require.main === module) {
    app.listen(config.PORT, () => {
        console.log(`Server running on port ${config.PORT} in ${config.NODE_ENV} mode`);

        // Start WAQI station scheduler when in production or explicitly enabled via ENABLE_SCHEDULER=true
        const shouldStartScheduler = config.NODE_ENV === 'production' || process.env.ENABLE_SCHEDULER === 'true';
        if (shouldStartScheduler) {
            dataScheduler.start();
        } else {
            console.log('Data scheduler disabled. Set ENABLE_SCHEDULER=true or call POST /api/pollution/update manually.');
        }
    });

    process.on('SIGTERM', () => {
        console.log('SIGTERM received, shutting down gracefully...');
        dataScheduler.stop();
        process.exit(0);
    });

    process.on('SIGINT', () => {
        console.log('SIGINT received, shutting down gracefully...');
        dataScheduler.stop();
        process.exit(0);
    });
}

module.exports = app;
