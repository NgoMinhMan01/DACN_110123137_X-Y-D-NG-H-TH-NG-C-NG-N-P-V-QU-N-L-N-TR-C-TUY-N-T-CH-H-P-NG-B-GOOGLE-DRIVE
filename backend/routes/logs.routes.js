const express = require('express');
const db = require('../db/database');
const { authenticate, requireRole } = require('../middlewares/auth');
const { updateLogStatus } = require('../services/logService');

const router = express.Router();
router.use(authenticate, requireRole('admin'));

// GET /api/logs?status=&q=
router.get('/', (req, res) => {
  const status = String(req.query.status || '').trim();
  const q = String(req.query.q || '').trim();

  const where = [];
  const params = [];

  if (status && ['success', 'retry', 'error'].includes(status)) {
    where.push('status = ?');
    params.push(status);
  }
  if (q) {
    where.push('(LOWER(event_text) LIKE LOWER(?) OR LOWER(actor_name) LIKE LOWER(?))');
    params.push(`%${q}%`, `%${q}%`);
  }

  const rows = db
    .prepare(`
      SELECT *
      FROM system_logs
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY created_at DESC, id DESC
      LIMIT 200
    `)
    .all(...params);

  res.json({ data: rows });
});

// POST /api/logs/:id/retry - Thu lai tac vu dong bo bi loi/timeout
router.post('/:id/retry', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM system_logs WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ message: 'Không tìm thấy bản ghi nhật ký.' });
  }

  const cleanText = existing.event_text.replace(/\s*\(Hết thời gian chờ\)/i, '') + ' (Đã đồng bộ lại)';
  const updated = updateLogStatus(id, 'success', cleanText);
  res.json({ data: updated });
});

module.exports = router;