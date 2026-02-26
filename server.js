// server.js
import 'dotenv/config'; // Loads .env first
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';

import connectDB from './middleware/config/db.js';

// Route imports (must use ESM export default in each file)
import authRoutes from './routes/auth.js';
import documentRoutes from './routes/documents.js';
import aiRoutes from './routes/ai.js';
import flashcardRoutes from './routes/flashcards.js';
import quizRoutes from './routes/quizzes.js';
import progressRoutes from './routes/progress.js';
import notesRoutes from './routes/notes.js';
import aiService from './services/aiService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Check essential environment variables
if (!process.env.JWT_SECRET || !process.env.MONGODB_URI) {
  console.error('🔥 FATAL ERROR: JWT_SECRET or MONGODB_URI is not defined in .env');
  process.exit(1);
}

const app = express();
const PORT = parseInt(process.env.PORT || '5000', 10);

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Request logger
app.use((req, res, next) => {
  console.log(`${new Date().toLocaleTimeString()} - ${req.method} ${req.url}`);
  next();
});

// AI Initialize
aiService.init().catch(err => console.error('🔥 AI Init failed:', err));

// Database connection (Non-blocking startup)
connectDB().catch(err => {
  console.error('🔥 Initial DB connection failed:', err.message);
});

// Handle unhandled rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('🔥 Unhandled Rejection at:', promise, 'reason:', reason);
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('💥 Uncaught Exception:', err);
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/flashcards', flashcardRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/progress', progressRoutes);
app.use('/api/notes', notesRoutes);

// Root route
app.get('/', (req, res) => {
  res.json({ message: 'Learnix API Server Running' });
});

// Debug route
app.get('/api/debug/ai-status', (req, res) => {
  try {
    const status = aiService.getStatus();
    res.json({
      status: status,
      message: 'Checking local AI model status'
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('🔥 Global Error Handler:', err);
  res.status(err.status || 500).json({
    message: err.message || 'Internal Server Error',
    error: process.env.NODE_ENV === 'development' ? err.stack : {}
  });
});

// Start server
app.listen(PORT, '127.0.0.1', () => {
  console.log(`🚀 Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
  console.log(`📡 Local API: http://127.0.0.1:${PORT}`);
});

export default app;