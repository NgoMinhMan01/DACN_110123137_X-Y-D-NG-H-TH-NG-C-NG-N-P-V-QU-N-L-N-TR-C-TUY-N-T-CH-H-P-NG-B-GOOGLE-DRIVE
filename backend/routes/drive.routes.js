const express = require('express');
const db = require('../db/database');
const { authenticate, requireRole } = require('../middlewares/auth');
const {
  getDriveConfig,
  saveDriveConfig,
  isDriveOAuthConfigured,
  isDriveModeActive,
  testDriveConnection,
  ensureSubmissionFolder,
  pruneDriveFolders
} = require('../services/driveService');
const { addSystemLog } = require('../services/logService');

const router = express.Router();

router.use(authenticate, requireRole('admin'));

router.get('/config', (_req, res) => {
  res.json({
    data: {
      storageMode: process.env.STORAGE_MODE || 'drive',
      oauthConfigured: isDriveOAuthConfigured(),
      driveActive: isDriveModeActive(),
      config: getDriveConfig()
    }
  });
});

router.put('/config', (req, res) => {
  try {
    const current = getDriveConfig();
    const nextConfig = {
      ...current,
      ...(req.body.config || req.body)
    };
    saveDriveConfig(nextConfig);

    addSystemLog({
      event_text: 'Cập nhật cấu hình Drive · uploads/categories-drive.json',
      actor_name: req.user.full_name,
      status: 'success'
    });

    res.json({ data: nextConfig, message: 'Đã lưu cấu hình categories-drive.json thành công.' });
  } catch (err) {
    res.status(400).json({ message: `Lỗi lưu cấu hình: ${err.message}` });
  }
});

router.post('/test', async (req, res) => {
  try {
    const result = await testDriveConnection();
    addSystemLog({
      event_text: `Kiểm tra kết nối Drive · ${result.connected ? 'Kho đồ án (Quyền ghi hợp lệ)' : 'Chưa cấu hình OAuth (Dự phòng cục bộ)'}`,
      actor_name: req.user.full_name,
      status: result.connected ? 'success' : 'retry'
    });
    res.json({ data: result });
  } catch (err) {
    addSystemLog({
      event_text: `Kiểm tra kết nối Drive thất bại · ${err.message}`,
      actor_name: req.user.full_name,
      status: 'retry'
    });
    res.status(500).json({ message: `Lỗi kết nối Google Drive: ${err.message}` });
  }
});

router.post('/sync-periods', async (req, res) => {
  try {
    const periods = db.prepare('SELECT * FROM periods').all();
    const synced = [];

    for (const p of periods) {
      const folderInfo = await ensureSubmissionFolder({
        academicCohort: p.academic_cohort || p.academic_year || 'NienKhoa_26-27',
        category: p.category,
        className: p.class_name || '',
        periodId: p.id
      });

      if (folderInfo.periodFolderId) {
        db.prepare('UPDATE periods SET drive_folder_id = ? WHERE id = ?').run(folderInfo.periodFolderId, p.id);
      }
      synced.push({
        period_id: p.id,
        path: folderInfo.displayPath,
        folderId: folderInfo.periodFolderId || '',
        mode: folderInfo.mode
      });
    }

    addSystemLog({
      event_text: `Đồng bộ cây thư mục Niên khóa/Loại/Lớp lên Drive (${synced.length} mục)`,
      actor_name: req.user.full_name,
      status: 'success'
    });

    res.json({ data: synced, config: getDriveConfig() });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/drive/prune -> Chuyen tat ca thu muc trong NopDoAn_DACN khong con tren he thong vao Thung rac Drive
router.post('/prune', async (req, res) => {
  try {
    const periods = db.prepare('SELECT * FROM periods').all();
    const result = await pruneDriveFolders(periods);

    addSystemLog({
      event_text: `Đồng bộ xóa thư mục Drive · ${result.trashed.length} thư mục đã chuyển vào Thùng rác`,
      actor_name: req.user.full_name,
      status: 'success',
      meta: { trashed: result.trashed }
    });

    res.json({ data: result, config: getDriveConfig() });
  } catch (err) {
    res.status(500).json({ message: `Lỗi đồng bộ xóa Drive: ${err.message}` });
  }
});

module.exports = router;