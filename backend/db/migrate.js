const db = require('./database');

function ensureColumn(tableName, columnName, columnDef) {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all();
  const exists = columns.some((c) => c.name === columnName);
  if (!exists) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDef}`);
    console.log(`[MIGRATE] Da bo sung cot '${columnName}' vao bang '${tableName}'`);
  }
}

function runMigrations() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('student', 'teacher', 'admin')),
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'locked')),
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS periods (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('DoAnCoSo', 'DoAnChuyenNganh', 'KhoaLuanTotNghiep')),
      semester TEXT NOT NULL DEFAULT 'Học kỳ 1',
      academic_year TEXT NOT NULL DEFAULT '2026-2027',
      manager_name TEXT NOT NULL DEFAULT 'Quản Trị Viên Hệ Thống',
      drive_folder_id TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'closed')),
      deadline TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      submission_code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      student_id INTEGER NOT NULL,
      teacher_id INTEGER,
      period_id TEXT,
      category TEXT NOT NULL CHECK(category IN ('DoAnCoSo', 'DoAnChuyenNganh', 'KhoaLuanTotNghiep')),
      version TEXT NOT NULL DEFAULT 'Phiên bản 01',
      status TEXT NOT NULL DEFAULT 'pending_review' CHECK(status IN ('draft', 'pending_review', 'needs_revision', 'approved')),
      report_file_name TEXT DEFAULT '',
      report_file_size INTEGER DEFAULT 0,
      report_drive_id TEXT DEFAULT '',
      report_drive_url TEXT DEFAULT '',
      source_file_name TEXT DEFAULT '',
      source_file_size INTEGER DEFAULT 0,
      source_drive_id TEXT DEFAULT '',
      source_drive_url TEXT DEFAULT '',
      drive_folder_path TEXT DEFAULT '',
      score REAL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (period_id) REFERENCES periods(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS review_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      submission_id INTEGER NOT NULL,
      teacher_id INTEGER NOT NULL,
      page_number INTEGER NOT NULL DEFAULT 1,
      location_label TEXT DEFAULT 'Trang 1',
      content TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'sent' CHECK(status IN ('draft', 'sent')),
      is_read INTEGER NOT NULL DEFAULT 0,
      drive_comment_id TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE,
      FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('DoAnCoSo', 'DoAnChuyenNganh', 'KhoaLuanTotNghiep')),
      period_id TEXT,
      file_name TEXT NOT NULL,
      file_ext TEXT NOT NULL,
      file_size INTEGER DEFAULT 0,
      drive_file_id TEXT DEFAULT '',
      drive_url TEXT DEFAULT '',
      uploaded_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (period_id) REFERENCES periods(id) ON DELETE SET NULL,
      FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      related_type TEXT DEFAULT 'submission',
      related_id TEXT DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS system_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_text TEXT NOT NULL,
      actor_name TEXT NOT NULL DEFAULT 'Hệ thống',
      status TEXT NOT NULL DEFAULT 'success' CHECK(status IN ('success', 'retry', 'error')),
      meta_json TEXT DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_submissions_period ON submissions(period_id);
    CREATE INDEX IF NOT EXISTS idx_submissions_student ON submissions(student_id);
    CREATE INDEX IF NOT EXISTS idx_submissions_teacher ON submissions(teacher_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
  `);

  // Dam bao bo sung cot period_id neu portal.sqlite da ton tai tu phien ban cu
  ensureColumn('submissions', 'period_id', 'TEXT');
  ensureColumn('documents', 'period_id', 'TEXT');

  console.log('[MIGRATE] Hoan tat khoi tao schema portal.sqlite.');
}

if (require.main === module) {
  runMigrations();
}

module.exports = { runMigrations };