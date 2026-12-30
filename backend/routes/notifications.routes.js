const express = require('express');
const db = require('../db/database');
const { authenticate } = require('../middlewares/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/notifications?filter=all|unread
router.get('/', (req, res) => {
  const filter = String(req.query.filter || 'all');
  const where = ['user_id = ?'];
  const params = [req.user.id];

  if (filter === 'unread') {
    where.push('is_read = 0');
  }

  const rows = db
    .prepare(`
      SELECT *
      FROM notifications
      WHERE ${where.join(' AND ')}
      ORDER BY created_at DESC, id DESC
      LIMIT 100
    `)
    .all(...params);

  const unreadCount = db
    .prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0')
    .get(req.user.id).c;

  res.json({ data: rows, unreadCount });
});

// PATCH /api/notifications/read-all
router.patch('/read-all', (req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0').run(req.user.id);
  res.json({ message: 'Đã đánh dấu tất cả thông báo là đã đọc.', unreadCount: 0 });
});

// PATCH /api/notifications/:id/read
router.patch('/:id/read', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM notifications WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!existing) {
    return res.status(404).json({ message: 'Không tìm thấy thông báo.' });
  }
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id);
  const unreadCount = db
    .prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0')
    .get(req.user.id).c;
  res.json({ data: { ...existing, is_read: 1 }, unreadCount });
});

module.exports = router;