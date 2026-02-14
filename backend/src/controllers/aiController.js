const axios = require('axios');

const getLyzrConfig = () => ({
  API_URL: process.env.LYZR_API_URL || 'https://agent-prod.studio.lyzr.ai/v3/inference/chat/',
  API_KEY: process.env.LYZR_API_KEY,
  AGENT_ID: process.env.LYZR_AGENT_ID,
  USER_ID: process.env.LYZR_USER_ID || 'dilli-pulse-user'
});

class AIController {
  async chatWithAgent(req, res) {
    try {
      const { message, sessionId } = req.body;
      const cfg = getLyzrConfig();

      if (!message) {
        return res.status(400).json({
          success: false,
          message: 'Message is required'
        });
      }

      if (!cfg.API_KEY || !cfg.AGENT_ID) {
        return res.status(503).json({
          success: false,
          message: 'LYZR_API_KEY or LYZR_AGENT_ID is not configured in backend/.env'
        });
      }

      const requestData = {
        user_id: cfg.USER_ID,
        agent_id: cfg.AGENT_ID,
        session_id: sessionId || `${cfg.AGENT_ID}-${Date.now()}`,
        message
      };

      const response = await axios.post(cfg.API_URL, requestData, {
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': cfg.API_KEY
        }
      });

      res.json({
        success: true,
        data: {
          response: response.data.response || response.data.message || response.data,
          sessionId: requestData.session_id
        }
      });
    } catch (error) {
      console.error('AI Agent Error:', error.response?.data || error.message);
      res.status(500).json({
        success: false,
        message: 'Failed to get AI response',
        error: error.response?.data || error.message
      });
    }
  }

  async getHealthAdvisory(req, res) {
    try {
      const { aqi, wardId } = req.body;
      const cfg = getLyzrConfig();

      if (!cfg.API_KEY || !cfg.AGENT_ID) {
        return res.status(503).json({
          success: false,
          message: 'LYZR_API_KEY or LYZR_AGENT_ID is not configured in backend/.env'
        });
      }

      const requestData = {
        user_id: cfg.USER_ID,
        agent_id: cfg.AGENT_ID,
        session_id: `health-${Date.now()}`,
        message: `HEALTH_ADVISORY AQI ${aqi} Ward ${wardId}`
      };

      const response = await axios.post(cfg.API_URL, requestData, {
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': cfg.API_KEY
        }
      });

      res.json({
        success: true,
        advisory: response.data.response || response.data.message || response.data
      });
    } catch (error) {
      console.error('Health Advisory Error:', error.response?.data || error.message);
      res.status(500).json({
        success: false,
        message: 'Failed to get health advisory'
      });
    }
  }

  async getGovtAction(req, res) {
    try {
      const { aqi, wardId, pollutionLevel } = req.body;
      const cfg = getLyzrConfig();

      if (!cfg.API_KEY || !cfg.AGENT_ID) {
        return res.status(503).json({
          success: false,
          message: 'LYZR_API_KEY or LYZR_AGENT_ID is not configured in backend/.env'
        });
      }

      const requestData = {
        user_id: cfg.USER_ID,
        agent_id: cfg.AGENT_ID,
        session_id: `govt-${Date.now()}`,
        message: `GOVT_ACTION AQI ${aqi} Ward ${wardId} Level ${pollutionLevel}`
      };

      const response = await axios.post(cfg.API_URL, requestData, {
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': cfg.API_KEY
        }
      });

      res.json({
        success: true,
        action: response.data.response || response.data.message || response.data
      });
    } catch (error) {
      console.error('Govt Action Error:', error.response?.data || error.message);
      res.status(500).json({
        success: false,
        message: 'Failed to get government action'
      });
    }
  }
}

module.exports = new AIController();
