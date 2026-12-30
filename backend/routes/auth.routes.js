const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/database');
const { signToken, authenticate } = require('../middlewares/auth');

const router = express.Router();

const ROLE_LABELS = {
  student: 'Sinh viên',
  teacher: 'Giảng viên',
  admin: 'Quản trị viên'
};

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { email, password, role } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({ message: 'Vui lòng nhập đầy đủ email và mật khẩu.' });
  }

  const user = db
    .prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)')
    .get(String(email).trim());

  if (!user) {
    return res.status(401).json({ message: 'Email hoặc mật khẩu không chính xác.' });
  }

  const validPass = bcrypt.compareSync(String(password), user.password_hash);
  if (!validPass) {
    return res.status(401).json({ message: 'Email hoặc mật khẩu không chính xác.' });
  }

  if (user.status !== 'active') {
    return res.status(403).json({
      code: 'ACCOUNT_LOCKED',
      message: 'Tài khoản này đang bị tạm khóa. Vui lòng liên hệ Quản trị viên.'
    });
  }

  if (role && user.role !== role) {
    return res.status(403).json({
      code: 'ROLE_MISMATCH',
      message: `Tài khoản thuộc vai trò ${ROLE_LABELS[user.role] || user.role}, không thể đăng nhập ở cổng ${ROLE_LABELS[role] || role}.`
    });
  }

  const token = signToken(user);
  res.json({
    token,
    user: {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      code: user.code,
      role: user.role,
      status: user.status
    }
  });
});

// GET /api/auth/me
router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

// GET /api/auth/check-role?targetRole=admin (dung cho nut Kiem tra quyen 403)
router.get('/check-role', (req, res) => {
  const targetRole = String(req.query.targetRole || 'admin');
  const authHeader = req.headers.authorization || '';
  const hasToken = authHeader.startsWith('Bearer ');

  if (!hasToken) {
    return res.status(403).json({
      code: 'FORBIDDEN_403',
      status: 403,
      message: `Truy cập bị từ chối (403 Forbidden): Chưa được cấp quyền cho cổng ${ROLE_LABELS[targetRole] || targetRole}.`
    });
  }

  return authenticate(req, res, () => {
    if (req.user.role !== targetRole) {
      return res.status(403).json({
        code: 'FORBIDDEN_403',
        status: 403,
        message: `Truy cập bị từ chối (403 Forbidden): Vai trò hiện tại (${ROLE_LABELS[req.user.role]}) không có quyền vào cổng ${ROLE_LABELS[targetRole] || targetRole}.`
      });
    }
    return res.json({
      status: 200,
      message: `Hợp lệ: Tài khoản có quyền truy cập cổng ${ROLE_LABELS[targetRole] || targetRole}.`,
      user: req.user
    });
  });
});

// POST /api/auth/change-password (Tu doi mat khau cho SV, GV, Admin)
router.post('/change-password', require('../middlewares/auth').authenticate, (req, res) => {
  try {
    const _crypto = require('crypto');
    const _db = require('../db/database');
    const { addSystemLog: _addSystemLog } = require('../services/logService');
    let _bcrypt = null;
    try {
      _bcrypt = require('bcryptjs');
    } catch {
      try {
        _bcrypt = require('bcrypt');
      } catch {
        _bcrypt = null;
      }
    }

    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    const confirmPassword = String(req.body?.confirmPassword || '');

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
    }
    if (confirmPassword && newPassword !== confirmPassword) {
      return res.status(400).json({ message: 'Mật khẩu xác nhận không khớp.' });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ message: 'Mật khẩu mới không được trùng với mật khẩu hiện tại.' });
    }

    const cols = _db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
    const pwdCol = cols.includes('password_hash') ? 'password_hash' : 'password';

    const userRow = _db
      .prepare(`SELECT id, full_name, email, ${pwdCol} AS stored_pwd FROM users WHERE id = ?`)
      .get(req.user.id);

    if (!userRow) {
      return res.status(404).json({ message: 'Không tìm thấy thông tin tài khoản.' });
    }

    const stored = String(userRow.stored_pwd || '');
    let isMatch = false;
    let nextStored = '';

    if (/^\$2[aby]\$/.test(stored) && _bcrypt) {
      isMatch = _bcrypt.compareSync(currentPassword, stored);
      nextStored = _bcrypt.hashSync(newPassword, 10);
    } else if (/^[a-f0-9]{64}$/i.test(stored)) {
      const curHash = _crypto.createHash('sha256').update(currentPassword).digest('hex');
      isMatch = curHash === stored;
      nextStored = _crypto.createHash('sha256').update(newPassword).digest('hex');
    } else {
      isMatch = currentPassword === stored;
      nextStored = newPassword;
    }

    if (!isMatch) {
      return res.status(400).json({ message: 'Mật khẩu hiện tại không chính xác.' });
    }

    _db.prepare(`UPDATE users SET ${pwdCol} = ? WHERE id = ?`).run(nextStored, req.user.id);

    _addSystemLog({
      event_text: `Đổi mật khẩu tài khoản · ${userRow.email}`,
      actor_name: userRow.full_name || req.user.full_name,
      status: 'success'
    });

    return res.json({ message: 'Đổi mật khẩu thành công.' });
  } catch (err) {
    return res.status(500).json({ message: `Không thể đổi mật khẩu: ${err.message}` });
  }
});

module.exports = router;