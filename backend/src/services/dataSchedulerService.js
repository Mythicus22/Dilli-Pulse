const EventEmitter = require('events');
const cron = require('node-cron');
const fs = require('fs').promises;
const path = require('path');
const axios = require('axios');
const WardDataPipeline = require('./wardDataPipeline');
const PollutionAnalysisService = require('./pollutionAnalysisService');

class DataSchedulerService extends EventEmitter {
    constructor() {
        super();
        this.pipeline = new WardDataPipeline();
        this.analysisService = new PollutionAnalysisService();
        this.isRunning = false;
        this.isUpdating = false;
        this.lastUpdate = null;
        this.intervalMinutes = Math.max(5, Math.min(60, parseInt(process.env.SCHEDULER_INTERVAL_MINUTES || '15', 10) || 15));
        this.scheduledTasks = new Map();
    }

    start() {
        if (this.isRunning) {
            console.log('Data scheduler is already running');
            return;
        }

        if (!this.pipeline.API_KEY) {
            console.warn('Data scheduler not started: WAQI_TOKEN is not configured.');
            return;
        }

        console.log(`Starting WAQI station scheduler (every ${this.intervalMinutes} min; static MCD officer data is NOT scheduled)...`);
        this.isRunning = true;

        const cronExpr = `*/${this.intervalMinutes} * * * *`;

        // Fetch live WAQI readings every 15 minutes (deduplicated across unique station UIDs)
        const dataUpdateTask = cron.schedule(cronExpr, async () => {
            console.log('Running scheduled WAQI station update...');
            await this.updateAllData();
        }, { scheduled: false });

        // Recompute hourly zone summaries
        const hourlySummaryTask = cron.schedule('0 * * * *', async () => {
            await this.updateZoneSummaries();
        }, { scheduled: false });

        // Daily pollution report at 06:00 AM IST
        const dailyReportTask = cron.schedule('0 6 * * *', async () => {
            await this.generateAndSaveDailyReport();
        }, { scheduled: false, timezone: 'Asia/Kolkata' });

        this.scheduledTasks.set('dataUpdate', dataUpdateTask);
        this.scheduledTasks.set('hourlySummary', hourlySummaryTask);
        this.scheduledTasks.set('dailyReport', dailyReportTask);

        dataUpdateTask.start();
        hourlySummaryTask.start();
        dailyReportTask.start();

        // Trigger an immediate non-blocking refresh on startup if cached data is stale (> intervalMinutes)
        this.pipeline.getDataAgeMinutes().then((ageMin) => {
            if (ageMin > this.intervalMinutes) {
                console.log(`Cached station data is ${Number.isFinite(ageMin) ? Math.round(ageMin) + ' min' : 'missing'} old — running initial WAQI sync in background...`);
                this.updateAllData().catch(err => console.warn('Initial WAQI sync error:', err.message));
            } else {
                console.log(`Cached station data is fresh (${Math.round(ageMin)} min old). Next refresh on schedule.`);
            }
        }).catch(() => {});

        console.log('Data scheduler started successfully');
    }

    stop() {
        if (!this.isRunning) return;
        this.scheduledTasks.forEach((task) => task.stop());
        this.scheduledTasks.clear();
        this.isRunning = false;
        console.log('Data scheduler stopped');
    }

    async updateAllData() {
        if (this.isUpdating) {
            return { success: false, message: 'Update already in progress', timestamp: new Date().toISOString() };
        }

        this.isUpdating = true;
        try {
            const startTime = Date.now();
            const results = await this.pipeline.processAllZones();
            const duration = Math.round((Date.now() - startTime) / 1000);
            this.lastUpdate = new Date().toISOString();

            const updateResult = {
                success: true,
                wardsUpdated: results.length,
                duration,
                timestamp: this.lastUpdate,
            };

            await this.logUpdate(updateResult);
            this.emit('dataUpdated', updateResult);
            return updateResult;
        } catch (error) {
            console.error('Error updating data:', error.message);
            return {
                success: false,
                error: error.message,
                timestamp: new Date().toISOString(),
            };
        } finally {
            this.isUpdating = false;
        }
    }

    async updateZoneSummaries() {
        try {
            const zoneSummary = await this.pipeline.getZoneSummary();
            const summaryPath = path.join(__dirname, '../../../data-pipeline/zone_summary.json');
            await fs.writeFile(summaryPath, JSON.stringify({
                generated_at: new Date().toISOString(),
                zones: zoneSummary,
            }, null, 2));
            return zoneSummary;
        } catch (error) {
            console.error('Error updating zone summaries:', error.message);
            throw error;
        }
    }

    async generateAndSaveDailyReport() {
        try {
            const report = await this.analysisService.generateDailyReport();
            const reportsDir = path.join(__dirname, '../../../data-pipeline/reports');
            await fs.mkdir(reportsDir, { recursive: true });
            const reportPath = path.join(reportsDir, `daily_report_${report.report_date}.json`);
            await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
            return report;
        } catch (error) {
            console.error('Error generating daily report:', error.message);
            throw error;
        }
    }

    getStatus() {
        return {
            isRunning: this.isRunning,
            isUpdating: this.isUpdating,
            intervalMinutes: this.intervalMinutes,
            lastUpdate: this.lastUpdate,
            activeTasks: Array.from(this.scheduledTasks.keys()),
            nextRuns: this.isRunning ? {
                dataUpdate: `Every ${this.intervalMinutes} minutes`,
                hourlySummary: 'Every hour',
                dailyReport: 'Daily at 6:00 AM IST',
            } : null,
        };
    }

    async triggerDataUpdate() {
        return await this.updateAllData();
    }

    async triggerDailyReport() {
        return await this.generateAndSaveDailyReport();
    }

    async getUpdateHistory(limit = 10) {
        try {
            const historyPath = path.join(__dirname, '../../../data-pipeline/update_history.json');
            const history = JSON.parse(await fs.readFile(historyPath, 'utf-8'));
            return history.slice(-limit);
        } catch {
            return [];
        }
    }

    async logUpdate(updateResult) {
        try {
            const historyPath = path.join(__dirname, '../../../data-pipeline/update_history.json');
            let history = [];
            try {
                history = JSON.parse(await fs.readFile(historyPath, 'utf-8'));
            } catch {
                // ignore
            }
            history.push(updateResult);
            if (history.length > 100) history = history.slice(-100);
            await fs.writeFile(historyPath, JSON.stringify(history, null, 2));
        } catch (error) {
            console.error('Error logging update:', error.message);
        }
    }

    async healthCheck() {
        const status = this.getStatus();
        const recentUpdates = await this.getUpdateHistory(5);
        const ageMinutes = await this.pipeline.getDataAgeMinutes();

        return {
            scheduler: {
                status: status.isRunning ? 'running' : 'stopped',
                intervalMinutes: this.intervalMinutes,
                isUpdating: status.isUpdating,
                lastUpdate: status.lastUpdate,
                activeTasks: status.activeTasks.length,
            },
            dataFreshness: {
                lastUpdate: status.lastUpdate,
                ageMinutes: Number.isFinite(ageMinutes) ? Math.round(ageMinutes) : null,
                isStale: ageMinutes > Math.max(30, this.intervalMinutes * 2),
            },
            recentActivity: recentUpdates.length,
            apiConnectivity: await this.testAPIConnectivity(),
        };
    }

    async testAPIConnectivity() {
        const token = process.env.WAQI_TOKEN || process.env.aqicn_api;
        if (!token) {
            return { status: 'not_configured', error: 'WAQI_TOKEN is not set in backend/.env' };
        }
        try {
            const testUrl = `https://api.waqi.info/feed/geo:28.6139;77.2090/?token=${token}`;
            const response = await axios.get(testUrl, { timeout: 10000 });
            return {
                status: response.data.status === 'ok' ? 'connected' : 'error',
                responseTime: response.headers['x-response-time'] || 'unknown',
            };
        } catch (error) {
            return { status: 'disconnected', error: error.message };
        }
    }
}

module.exports = DataSchedulerService;
