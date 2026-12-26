require('dotenv').config();
const express = require('express');
const path = require('path');
const helmet = require('helmet');
const connectDB = require('./config/db');

const app = express();


// Security headers
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json());

// Serve static files from the public directory
app.use(express.static(path.join(__dirname, 'public')));

// Readiness: only report ready while MongoDB is connected.
app.get('/healthz', (_req, res) => {
  const ready = require('mongoose').connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ ready });
});

// Define Routes
app.use('/api/url', require('./routes/url'));
app.use('/', require('./routes/index'));

const PORT = Number(process.env.PORT || 5000);

async function start() {
  await connectDB();
  app.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
}

start().catch((error) => {
  console.error('Server startup failed:', error.message);
  process.exit(1);
});
