// server.js - Main Entry Point
// Secure File Transfer System - Express Backend

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');

const uploadRoutes = require('./routes/upload');

// ─── App Initialization ───────────────────────────────────────────────────────
const app = express();
const PORT = process.env.PORT || 3000;

// ─── Security Middleware ──────────────────────────────────────────────────────

// Helmet - sets various HTTP security headers
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false, // Allow inline scripts for demo frontend
}));

// CORS Configuration
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
  : ['http://localhost:3000', 'http://127.0.0.1:5500', 'http://localhost:5500'];

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (e.g. mobile apps, curl, Postman)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`CORS policy violation: ${origin} not allowed`));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}));

// Rate Limiting - prevents abuse
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,                  // max 100 requests per window
  message: {
    success: false,
    error: 'Too many requests from this IP. Please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20,                   // max 20 upload URL generations per hour
  message: {
    success: false,
    error: 'Upload limit reached. Maximum 20 uploads per hour.',
  },
});

app.use('/api/', limiter);
app.use('/api/generate-upload-url', uploadLimiter);

// ─── General Middleware ───────────────────────────────────────────────────────
app.use(morgan('combined')); // HTTP request logging
app.use(express.json({ limit: '10kb' })); // Body parser with size limit
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// Trust proxy (needed for rate limiting behind reverse proxy / ALB)
app.set('trust proxy', 1);

// ─── Static Files (Frontend) ──────────────────────────────────────────────────
// Serve frontend from the /frontend directory
app.use(express.static(path.join(__dirname, '../frontend'), {
  maxAge: '1h',
  etag: true,
}));

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api', uploadRoutes);

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'Secure File Transfer System',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development',
    aws: {
      region: process.env.AWS_REGION || 'us-east-1',
      bucket: process.env.S3_BUCKET_NAME ? '✅ Configured' : '❌ Not configured',
    },
  });
});

// ─── API Info ─────────────────────────────────────────────────────────────────
app.get('/api', (req, res) => {
  res.json({
    service: 'Secure File Transfer API',
    version: '1.0.0',
    endpoints: [
      { method: 'GET',  path: '/api/generate-upload-url',   description: 'Generate pre-signed S3 upload URL' },
      { method: 'POST', path: '/api/confirm-upload',         description: 'Confirm upload completed' },
      { method: 'GET',  path: '/api/generate-download-url',  description: 'Generate temporary download link' },
      { method: 'GET',  path: '/api/history',                description: 'Get upload history' },
      { method: 'GET',  path: '/api/file/:fileId',           description: 'Get file metadata' },
      { method: 'GET',  path: '/health',                     description: 'Health check' },
    ],
  });
});

// ─── Catch-All: Serve Frontend SPA ───────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// ─── Global Error Handler ─────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('🔥 Unhandled Error:', err.stack);

  if (err.message && err.message.includes('CORS')) {
    return res.status(403).json({ success: false, error: err.message });
  }

  res.status(err.status || 500).json({
    success: false,
    error: process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message,
  });
});

// ─── Start Server ─────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log('\n');
  console.log('╔══════════════════════════════════════════════════════╗');
  console.log('║        🔐 SECURE FILE TRANSFER SYSTEM               ║');
  console.log('╠══════════════════════════════════════════════════════╣');
  console.log(`║  🚀 Server running at: http://localhost:${PORT}         ║`);
  console.log(`║  🌍 Environment:       ${(process.env.NODE_ENV || 'development').padEnd(28)}║`);
  console.log(`║  📦 S3 Bucket:         ${(process.env.S3_BUCKET_NAME || 'NOT SET ⚠️').substring(0,28).padEnd(28)}║`);
  console.log(`║  🌐 AWS Region:        ${(process.env.AWS_REGION || 'us-east-1').padEnd(28)}║`);
  console.log('╚══════════════════════════════════════════════════════╝');
  console.log('\n📋 API Docs: http://localhost:' + PORT + '/api');
  console.log('🏥 Health:   http://localhost:' + PORT + '/health\n');
});

module.exports = app;
