const jwt = require('jsonwebtoken');
const db = require('../db/database');

const JWT_SECRET = process.env.JWT_SECRET || 'dacn_portal_super_secret_key_2026';

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      code: user.code,
      full_name: user.full_name
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    let token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token && req.query && req.query.token) {
      token = String(req.query.token);
    }

    if (!token) {
      return res.status(401).json({ message: 'Vui lòng đăng nhập để tiếp tục.' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const user = db
      .prepare('SELECT id, full_name, email, code, role, status FROM users WHERE id = ?')
      .get(decoded.id);

    if (!user) {
      return res.status(401).json({ message: 'Tài khoản không còn tồn tại.' });
    }

    if (user.status !== 'active') {
      return res.status(403).json({
        code: 'ACCOUNT_LOCKED',
        message: 'Tài khoản của bạn đang bị tạm khóa. Vui lòng liên hệ Quản trị viên.'
      });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Chưa xác thực người dùng.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        code: 'FORBIDDEN_ROLE',
        message: 'Bạn không có quyền truy cập chức năng này (403 Forbidden).',
        currentRole: req.user.role,
        requiredRoles: allowedRoles
      });
    }
    next();
  };
}

module.exports = {
  JWT_SECRET,
  signToken,
  authenticate,
  requireRole
};