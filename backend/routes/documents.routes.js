const express = require('express');
const path = require('path');
const db = require('../db/database');
const { authenticate, requireRole } = require('../middlewares/auth');
const { uploadDocumentFile, cleanupTempFiles } = require('../middlewares/upload');
const { ensureSubmissionFolder, uploadFileStream } = require('../services/driveService');
const { addSystemLog } = require('../services/logService');

const router = express.Router();
const VALID_CATEGORIES = ['DoAnCoSo', 'DoAnChuyenNganh', 'KhoaLuanTotNghiep'];

// GET /api/documents?category=&q=&ext=&period_id=
router.get('/', authenticate, (req, res) => {
  const category = String(req.query.category || '').trim();
  const q = String(req.query.q || '').trim();
  const ext = String(req.query.ext || '').trim().toLowerCase();
  const periodId = String(req.query.period_id || '').trim();

  const where = [];
  const params = [];

  if (category && VALID_CATEGORIES.includes(category)) {
    where.push('d.category = ?');
    params.push(category);
  }
  if (q) {
    where.push('(LOWER(d.title) LIKE LOWER(?) OR LOWER(d.file_name) LIKE LOWER(?))');
    params.push(`%${q}%`, `%${q}%`);
  }
  if (ext) {
    where.push('LOWER(d.file_ext) = ?');
    params.push(ext.startsWith('.') ? ext : `.${ext}`);
  }
  if (periodId) {
    where.push('d.period_id = ?');
    params.push(periodId);
  }

  const sql = `
    SELECT d.*, u.full_name AS uploaded_by_name
    FROM documents d
    LEFT JOIN users u ON u.id = d.uploaded_by
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY d.created_at DESC, d.id DESC
  `;

  const rows = db.prepare(sql).all(...params);
  res.json({ data: rows });
});

// POST /api/documents (Giang vien / Admin tai tai lieu mau vao Kho tai lieu)
router.post('/', authenticate, requireRole('teacher', 'admin'), uploadDocumentFile, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Vui lòng chọn tệp tài liệu mẫu.' });
    }

    const category = VALID_CATEGORIES.includes(req.body.category) ? req.body.category : 'KhoaLuanTotNghiep';
    const title = String(req.body.title || req.file.originalname).trim();
    const periodId = req.body.period_id ? String(req.body.period_id).trim() : null;
    const ext = path.extname(req.file.originalname).toLowerCase();

    const folderInfo = await ensureSubmissionFolder({
      academicYear: '2026-2027',
      semester: 'Tai_Lieu_Mau',
      category,
      periodId: periodId || '',
      studentFolderName: 'BieuMau_HuongDan'
    });

    const meta = await uploadFileStream({
      localFilePath: req.file.path,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      folderInfo
    });

    const info = db
      .prepare(`
        INSERT INTO documents (title, category, period_id, file_name, file_ext, file_size, drive_file_id, drive_url, uploaded_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        title,
        category,
        periodId,
        req.file.originalname,
        ext,
        req.file.size,
        meta.fileId,
        meta.webViewLink,
        req.user.id
      );

    const created = db.prepare('SELECT * FROM documents WHERE id = ?').get(info.lastInsertRowid);

    addSystemLog({
      event_text: `Tải tài liệu mẫu lên kho · ${req.file.originalname} (${category})`,
      actor_name: req.user.full_name,
      status: 'success'
    });

    res.status(201).json({ data: created });
  } catch (err) {
    res.status(500).json({ message: err.message });
  } finally {
    cleanupTempFiles(req.file);
  }
});

// DELETE /api/documents/:id
router.delete('/:id', authenticate, requireRole('teacher', 'admin'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ message: 'Không tìm thấy tài liệu.' });
  }
  db.prepare('DELETE FROM documents WHERE id = ?').run(id);
  res.json({ message: 'Đã xóa tài liệu mẫu.' });
});

module.exports = router;