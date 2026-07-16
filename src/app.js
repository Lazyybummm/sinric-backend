const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const { apiLimiter } = require('./middleware/rateLimiter');
const errorHandler = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const deviceRoutes = require('./routes/deviceRoutes');
const deviceRegistrationRoutes = require('./routes/deviceRegistrationRoutes');
const oauthRoutes = require('./routes/oauthRoutes');
const alexaRoutes = require('./routes/alexaRoutes');
const userinfoRoutes = require('./routes/userinfoRoutes');
const healthRoutes = require('./routes/healthRoutes');

// NEW: admin/manager panel routes
const adminAuthRoutes = require('./routes/adminAuthRoutes');
const adminRoutes = require('./routes/adminRoutes');

function createApp() {
    const app = express();

    app.use(helmet());
    app.use(cors());
    app.use(express.json());
    app.use(express.urlencoded({ extended: true })); // needed for the /oauth/authorize login form
    app.use(apiLimiter);

    // ---- Existing API surface (unchanged paths/behaviour) ----
    app.use('/api/auth', authRoutes);
    app.use('/api/user', userRoutes);
    app.use('/api/devices', deviceRoutes);
    app.use('/api/device', deviceRegistrationRoutes);
    app.use('/health', healthRoutes);

    // ---- New: OAuth2 server (Alexa account linking) ----
    app.use('/oauth', oauthRoutes);
    app.use('/userinfo', userinfoRoutes);

    // ---- New: Alexa Smart Home entry point ----
    app.use('/api/alexa', alexaRoutes);

    // ---- New: Admin / manager panel ----
    app.use('/api/admin/auth', adminAuthRoutes);
    app.use('/api/admin', adminRoutes);

    app.use(errorHandler);

    return app;
}

module.exports = createApp;
