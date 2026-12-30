const db = require('../db/database');

function addSystemLog({ event_text, actor_name = 'Hệ thống', status = 'success', meta = {} }) {
  const stmt = db.prepare(`
    INSERT INTO system_logs (event_text, actor_name, status, meta_json)
    VALUES (?, ?, ?, ?)
  `);
  const info = stmt.run(event_text, actor_name, status, JSON.stringify(meta));
  return db.prepare('SELECT * FROM system_logs WHERE id = ?').get(info.lastInsertRowid);
}

function updateLogStatus(id, status, event_text = null) {
  if (event_text) {
    db.prepare('UPDATE system_logs SET status = ?, event_text = ? WHERE id = ?').run(status, event_text, id);
  } else {
    db.prepare('UPDATE system_logs SET status = ? WHERE id = ?').run(status, id);
  }
  return db.prepare('SELECT * FROM system_logs WHERE id = ?').get(id);
}

module.exports = {
  addSystemLog,
  updateLogStatus
};