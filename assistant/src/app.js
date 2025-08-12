const express = require('express');

const app = express();

// Middlewares
app.use(express.json());

// Routes
app.use('/api/schedule', require('./routes/schedule'));

// Health
app.get('/health', (_req, res) => res.json({ ok: true }));

module.exports = app; 