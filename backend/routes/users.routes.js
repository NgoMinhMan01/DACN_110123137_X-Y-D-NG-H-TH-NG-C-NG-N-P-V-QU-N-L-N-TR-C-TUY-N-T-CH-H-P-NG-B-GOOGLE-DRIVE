const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/database');
const { authenticate, requireRole } = require('../middlewares/auth');
const { addSystemLog } = require('../services/logService');

const router = express.Router();

// GET /api/users/teachers - cho phep SV/GV/Admin lay danh sach giang vien huong dan
router.get('/teachers', authenticate, (_req, res) => {
  const teachers = db
    .prepare("SELECT id, full_name, email, code FROM users WHERE role = 'teacher' AND status = 'active' ORDER BY full_name ASC")
    .all();
  res.json({ data: teachers });
});

// Cac route quan tri tai khoan chi danh cho Admin
router.use(authenticate, requireRole('admin'));

// GET /api/users?q=&role=
router.get('/', (req, res) => {
  const q = String(req.query.q || '').trim();
  const role = String(req.query.role || '').trim();

  const where = [];
  const params = [];

  if (q) {
    where.push('(LOWER(full_name) LIKE LOWER(?) OR LOWER(email) LIKE LOWER(?) OR LOWER(code) LIKE LOWER(?))');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (role && ['student', 'teacher', 'admin'].includes(role)) {
    where.push('role = ?');
    params.push(role);
  }

  const sql = `
    SELECT id, full_name, email, code, role, status, created_at
    FROM users
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY id ASC
  `;
  const rows = db.prepare(sql).all(...params);
  res.json({ data: rows });
});

// POST /api/users
router.post('/', (req, res) => {
  const { full_name, email, code, role = 'student', password = '123456', status = 'active' } = req.body || {};

  if (!full_name || !email || !code) {
    return res.status(400).json({ message: 'Vui lòng nhập đầy đủ họ tên, email và mã số.' });
  }
  if (!['student', 'teacher', 'admin'].includes(role)) {
    return res.status(400).json({ message: 'Vai trò không hợp lệ.' });
  }

  const exists = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(String(email).trim());
  if (exists) {
    return res.status(409).json({ message: 'Email này đã tồn tại trong hệ thống.' });
  }

  const password_hash = bcrypt.hashSync(String(password || '123456'), 10);
  const info = db
    .prepare(`
      INSERT INTO users (full_name, email, code, password_hash, role, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(String(full_name).trim(), String(email).trim(), String(code).trim(), password_hash, role, status === 'locked' ? 'locked' : 'active');

  const created = db
    .prepare('SELECT id, full_name, email, code, role, status, created_at FROM users WHERE id = ?')
    .get(info.lastInsertRowid);

  addSystemLog({
    event_text: `Cập nhật phân quyền · Tạo tài khoản ${created.full_name} (${created.role})`,
    actor_name: req.user.full_name,
    status: 'success'
  });

  res.status(201).json({ data: created });
});

// PUT /api/users/:id
router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
  }

  const full_name = req.body.full_name !== undefined ? String(req.body.full_name).trim() : existing.full_name;
  const email = req.body.email !== undefined ? String(req.body.email).trim() : existing.email;
  const code = req.body.code !== undefined ? String(req.body.code).trim() : existing.code;
  const role = req.body.role && ['student', 'teacher', 'admin'].includes(req.body.role) ? req.body.role : existing.role;
  const status = req.body.status && ['active', 'locked'].includes(req.body.status) ? req.body.status : existing.status;

  const dup = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?) AND id != ?').get(email, id);
  if (dup) {
    return res.status(409).json({ message: 'Email đã được sử dụng bởi tài khoản khác.' });
  }

  let password_hash = existing.password_hash;
  if (req.body.password && String(req.body.password).trim().length >= 4) {
    password_hash = bcrypt.hashSync(String(req.body.password).trim(), 10);
  }

  db.prepare(`
    UPDATE users
    SET full_name = ?, email = ?, code = ?, role = ?, status = ?, password_hash = ?
    WHERE id = ?
  `).run(full_name, email, code, role, status, password_hash, id);

  const updated = db
    .prepare('SELECT id, full_name, email, code, role, status, created_at FROM users WHERE id = ?')
    .get(id);

  addSystemLog({
    event_text: `Cập nhật tài khoản · ${updated.full_name} (${updated.email})`,
    actor_name: req.user.full_name,
    status: 'success'
  });

  res.json({ data: updated });
});

// PATCH /api/users/:id/status
router.patch('/:id/status', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
  }
  if (existing.id === req.user.id) {
    return res.status(400).json({ message: 'Không thể tự tạm khóa tài khoản đang đăng nhập.' });
  }

  const nextStatus = req.body?.status || (existing.status === 'active' ? 'locked' : 'active');
  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(nextStatus, id);

  const updated = db
    .prepare('SELECT id, full_name, email, code, role, status, created_at FROM users WHERE id = ?')
    .get(id);

  addSystemLog({
    event_text: `${nextStatus === 'locked' ? 'Tạm khóa' : 'Mở khóa'} tài khoản · ${updated.full_name}`,
    actor_name: req.user.full_name,
    status: 'success'
  });

  res.json({ data: updated });
});

// DELETE /api/users/:id
router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
  }
  if (existing.id === req.user.id) {
    return res.status(400).json({ message: 'Không thể xóa tài khoản đang đăng nhập.' });
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  addSystemLog({
    event_text: `Xóa tài khoản · ${existing.full_name} (${existing.email})`,
    actor_name: req.user.full_name,
    status: 'success'
  });

  res.json({ message: 'Đã xóa tài khoản thành công.' });
});

module.exports = router;