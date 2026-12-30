const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

// Nap .env tu thu muc goc dacn-portal khi chay local (trong Docker bien da duoc inject qua env_file)
const rootEnvPath = path.resolve(__dirname, '..', '.env');
if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
} else {
  dotenv.config();
}

const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const multer = require('multer');

const { runMigrations } = require('./db/migrate');
const { seedDatabase } = require('./db/seed');
const { LOCAL_STORAGE_DIR, isDriveOAuthConfigured, isDriveModeActive } = require('./services/driveService');

// Khoi tao SQLite schema (gom cot period_id) va du lieu mau neu trong
runMigrations();
seedDatabase();

const app = express();
const PORT = Number(process.env.PORT || 5000);

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true,
    credentials: true
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

// Phuc vu tep du phong cuc bo khi chua cau hinh Google OAuth
if (!fs.existsSync(LOCAL_STORAGE_DIR)) {
  fs.mkdirSync(LOCAL_STORAGE_DIR, { recursive: true });
}
app.use('/uploads/local_storage', express.static(LOCAL_STORAGE_DIR));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'dacn-backend',
    storageMode: process.env.STORAGE_MODE || 'drive',
    driveOAuthConfigured: isDriveOAuthConfigured(),
    driveActive: isDriveModeActive(),
    timestamp: new Date().toISOString()
  });
});

// Mount toan bo routes
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/users', require('./routes/users.routes'));
app.use('/api/periods', require('./routes/periods.routes'));
app.use('/api/submissions', require('./routes/submissions.routes'));
app.use('/api/reviews', require('./routes/reviews.routes'));
app.use('/api/documents', require('./routes/documents.routes'));
app.use('/api/drive', require('./routes/drive.routes'));
app.use('/api/notifications', require('./routes/notifications.routes'));
app.use('/api/logs', require('./routes/logs.routes'));

// 404 cho API
app.use('/api/*', (_req, res) => {
  res.status(404).json({ message: 'Không tìm thấy endpoint API yêu cầu.' });
});

// Xu ly loi tap trung (bao gom loi Multer vuot dung luong / sai dinh dang)
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: 'Tệp tải lên vượt quá dung lượng tối đa cho phép.' });
    }
    return res.status(400).json({ message: `Lỗi tải tệp: ${err.message}` });
  }
  console.error('[ERROR]', err);
  res.status(err.status || 500).json({
    message: err.message || 'Đã xảy ra lỗi nội bộ máy chủ.'
  });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[dacn-backend] Server dang chay tai http://localhost:${PORT}`);
  console.log(`[dacn-backend] STORAGE_MODE=${process.env.STORAGE_MODE || 'drive'} | Drive OAuth=${isDriveOAuthConfigured() ? 'ACTIVE' : 'LOCAL_FALLBACK'}`);
});