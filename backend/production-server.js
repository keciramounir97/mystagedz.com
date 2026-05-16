const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'frontend', 'dist')));

// Health check endpoint
app.get('/api/health', (req, res) => res.json({ status: 'OK', timestamp: new Date().toISOString() }));

// Note: All other API routes should be handled by the main backend server (server.ts)
// This production server only serves the static frontend and provides basic health checks
// Remove mock API routes to allow real data input through the actual backend

// Serve frontend - SPA routing
app.get('*', (req, res) => {
  // Don't intercept API routes
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'API route not found', path: req.path });
  }
  
  // Serve index.html for all other routes (SPA routing)
  const indexPath = path.join(__dirname, '..', 'frontend', 'dist', 'index.html');
  
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(404).json({ error: 'Frontend not built', path: indexPath });
  }
});

// Error handling
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Start server
app.listen(PORT, () => {
  console.log('🚀 StageHub Production Server');
  console.log(`🌐 Server running on http://localhost:${PORT}`);
  console.log(`📁 Frontend served from: ${path.join(__dirname, '..', 'frontend', 'dist')}`);
  console.log(`🔧 API routes available: ${apiRoutes.length}`);
  console.log('✅ Ready for production testing');
  console.log('\n📋 Available Admin Pages:');
  console.log('  - http://localhost:5000/admin/dashboard');
  console.log('  - http://localhost:5000/admin/super-admin-users');
  console.log('  - http://localhost:5000/admin/password-reset-requests');
  console.log('  - http://localhost:5000/admin/account-deletion-requests');
  console.log('  - http://localhost:5000/admin/otp-mail');
  console.log('  - http://localhost:5000/admin/student-requests');
  console.log('  - http://localhost:5000/admin/supervisor-requests');
  console.log('\n🎮 Ready for comprehensive testing!');
});

module.exports = app;
