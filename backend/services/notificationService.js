const db = require('../db/database');

function createNotification({ user_id, title, subtitle, related_type = 'submission', related_id = '' }) {
  const stmt = db.prepare(`
    INSERT INTO notifications (user_id, title, subtitle, related_type, related_id, is_read)
    VALUES (?, ?, ?, ?, ?, 0)
  `);
  const info = stmt.run(user_id, title, subtitle, related_type, String(related_id || ''));
  return db.prepare('SELECT * FROM notifications WHERE id = ?').get(info.lastInsertRowid);
}

function notifyRole(role, { title, subtitle, related_type = 'submission', related_id = '' }) {
  const users = db.prepare("SELECT id FROM users WHERE role = ? AND status = 'active'").all(role);
  const insert = db.prepare(`
    INSERT INTO notifications (user_id, title, subtitle, related_type, related_id, is_read)
    VALUES (?, ?, ?, ?, ?, 0)
  `);
  const tx = db.transaction(() => {
    for (const u of users) {
      insert.run(u.id, title, subtitle, related_type, String(related_id || ''));
    }
  });
  tx();
}

module.exports = {
  createNotification,
  notifyRole
};