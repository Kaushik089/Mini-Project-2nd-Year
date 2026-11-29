const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const express = require('express');
const cors = require('cors');
const { checkDbConnection } = require('./config/db');
const authRoutes = require('./routes/authRoutes');

const app = express();
const PORT = Number(process.env.PORT || 5000);

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

app.use('/api/auth', authRoutes);

app.get('/api/health', async (_req, res) => {
  try {
    await checkDbConnection();
    res.json({ ok: true, service: 'resolvenow-backend', database: 'connected' });
  } catch (error) {
    res.status(503).json({
      ok: false,
      service: 'resolvenow-backend',
      database: 'disconnected',
      error: error.message,
    });
  }
});

app.use((err, _req, res, _next) => {
  console.error('Unhandled backend error:', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`ResolveNow backend listening on http://localhost:${PORT}`);
  });
}

module.exports = app;
