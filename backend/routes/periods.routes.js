const express = require('express');
const db = require('../db/database');
const { authenticate, requireRole } = require('../middlewares/auth');
const {
  ensureSubmissionFolder,
  trashPeriodFolder,
  normalizeCohortFolder
} = require('../services/driveService');
const { addSystemLog } = require('../services/logService');

const router = express.Router();

const CATEGORY_FOLDER = {
  DoAnCoSo: 'CoSoNganh',
  DoAnChuyenNganh: 'ChuyenNganh',
  KhoaLuanTotNghiep: 'TotNghiep'
};

function ensurePeriodHierarchyColumns() {
  const cols = db.prepare('PRAGMA table_info(periods)').all().map((c) => c.name);
  if (!cols.includes('academic_cohort')) {
    db.exec("ALTER TABLE periods ADD COLUMN academic_cohort TEXT DEFAULT 'NienKhoa_26-27'");
  }
  if (!cols.includes('class_name')) {
    db.exec("ALTER TABLE periods ADD COLUMN class_name TEXT DEFAULT ''");
  }
}

ensurePeriodHierarchyColumns();

// GET /api/periods?academic_cohort=&category=&class_name=&status=
router.get('/', authenticate, (req, res) => {
  const academicCohort = String(req.query.academic_cohort || '').trim();
  const category = String(req.query.category || '').trim();
  const className = String(req.query.class_name || '').trim();
  const status = String(req.query.status || '').trim();

  const where = [];
  const params = [];

  if (academicCohort) {
    where.push('p.academic_cohort = ?');
    params.push(academicCohort);
  }
  if (category && CATEGORY_FOLDER[category]) {
    where.push('p.category = ?');
    params.push(category);
  }
  if (className) {
    where.push('LOWER(p.class_name) = LOWER(?)');
    params.push(className);
  }
  if (status && ['open', 'closed'].includes(status)) {
    where.push('p.status = ?');
    params.push(status);
  }

  const sql = `
    SELECT
      p.*,
      (
        SELECT COUNT(*)
        FROM submissions s
        WHERE s.status != 'draft'
          AND (
            s.period_id = p.id
            OR (
              p.class_name != ''
              AND s.academic_cohort = p.academic_cohort
              AND s.category = p.category
              AND LOWER(s.class_name) = LOWER(p.class_name)
            )
          )
      ) AS submission_count
    FROM periods p
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY p.academic_cohort DESC, p.class_name ASC, p.created_at DESC
  `;

  const rows = db.prepare(sql).all(...params);
  res.json({ data: rows });
});

// GET /api/periods/:id
router.get('/:id', authenticate, (req, res) => {
  const period = db.prepare('SELECT * FROM periods WHERE id = ?').get(req.params.id);
  if (!period) {
    return res.status(404).json({ message: 'Không tìm thấy lớp / đợt nộp đồ án.' });
  }

  const submissions = db
    .prepare(`
      SELECT
        s.*,
        u.full_name AS student_name,
        u.code AS student_code,
        u.email AS student_email
      FROM submissions s
      JOIN users u ON u.id = s.student_id
      WHERE s.status != 'draft'
        AND (
          s.period_id = ?
          OR (
            ? != ''
            AND s.academic_cohort = ?
            AND s.category = ?
            AND LOWER(s.class_name) = LOWER(?)
          )
        )
      ORDER BY s.created_at DESC
    `)
    .all(period.id, period.class_name || '', period.academic_cohort || '', period.category, period.class_name || '');

  res.json({ data: { ...period, submissions } });
});

// POST /api/periods
router.post('/', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const {
      id,
      name,
      academic_cohort = 'NienKhoa_26-27',
      category = 'DoAnCoSo',
      class_name = '',
      semester = 'Học kỳ 1',
      academic_year = '2026-2027',
      manager_name = req.user.full_name,
      deadline = '',
      status = 'open'
    } = req.body || {};

    const cleanCohort = normalizeCohortFolder(academic_cohort);
    const cleanClass = String(class_name || '').trim().toUpperCase();

    if (!cleanCohort) {
      return res.status(400).json({ message: 'Vui lòng chọn hoặc nhập Niên khóa (VD: NienKhoa_26-27).' });
    }
    if (!CATEGORY_FOLDER[category]) {
      return res.status(400).json({ message: 'Loại đồ án không hợp lệ.' });
    }
    if (!cleanClass) {
      return res.status(400).json({ message: 'Vui lòng nhập Mã lớp (VD: DA23TTA).' });
    }

    const catFolder = CATEGORY_FOLDER[category];
    const cleanName =
      String(name || '').trim() || `Lớp ${cleanClass} · ${catFolder} (${cleanCohort})`;
    const periodId =
      (id && String(id).trim()) || `${cleanCohort}-${catFolder}-${cleanClass}`;

    const exists = db.prepare('SELECT id FROM periods WHERE id = ?').get(periodId);
    if (exists) {
      return res.status(409).json({ message: `Lớp ${cleanClass} trong ${cleanCohort} / ${catFolder} đã tồn tại.` });
    }

    let driveFolderId = '';
    try {
      const folderInfo = await ensureSubmissionFolder({
        academicCohort: cleanCohort,
        category,
        className: cleanClass,
        periodId
      });
      driveFolderId = folderInfo.periodFolderId || folderInfo.folderId || '';
    } catch (driveErr) {
      console.warn('[PERIODS] Khong the tao truoc thu muc Drive:', driveErr.message);
    }

    db.prepare(`
      INSERT INTO periods (
        id, name, category, academic_cohort, class_name,
        semester, academic_year, manager_name, drive_folder_id, status, deadline
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      periodId,
      cleanName,
      category,
      cleanCohort,
      cleanClass,
      semester,
      academic_year,
      manager_name,
      driveFolderId,
      status === 'closed' ? 'closed' : 'open',
      deadline
    );

    const created = db
      .prepare('SELECT *, 0 AS submission_count FROM periods WHERE id = ?')
      .get(periodId);

    addSystemLog({
      event_text: `Tạo thư mục lớp nộp · NopDoAn_DACN / ${cleanCohort} / ${catFolder} / ${cleanClass}`,
      actor_name: req.user.full_name,
      status: 'success'
    });

    res.status(201).json({ data: created });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/periods/:id
router.put('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const existing = db.prepare('SELECT * FROM periods WHERE id = ?').get(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: 'Không tìm thấy lớp / đợt nộp.' });
    }

    const academic_cohort =
      req.body.academic_cohort !== undefined
        ? normalizeCohortFolder(req.body.academic_cohort)
        : existing.academic_cohort || 'NienKhoa_26-27';
    const category =
      req.body.category && CATEGORY_FOLDER[req.body.category]
        ? req.body.category
        : existing.category;
    const class_name =
      req.body.class_name !== undefined
        ? String(req.body.class_name).trim().toUpperCase()
        : existing.class_name || '';
    const name =
      req.body.name !== undefined && String(req.body.name).trim()
        ? String(req.body.name).trim()
        : existing.name;
    const manager_name =
      req.body.manager_name !== undefined ? String(req.body.manager_name).trim() : existing.manager_name;
    const status =
      req.body.status && ['open', 'closed'].includes(req.body.status) ? req.body.status : existing.status;
    const deadline =
      req.body.deadline !== undefined ? String(req.body.deadline).trim() : existing.deadline;

    let driveFolderId = existing.drive_folder_id || '';
    try {
      const folderInfo = await ensureSubmissionFolder({
        academicCohort: academic_cohort,
        category,
        className: class_name,
        periodId: existing.id
      });
      driveFolderId = folderInfo.periodFolderId || folderInfo.folderId || driveFolderId;
    } catch (driveErr) {
      console.warn('[PERIODS] Khong the dong bo Drive khi sua:', driveErr.message);
    }

    db.prepare(`
      UPDATE periods
      SET name = ?, category = ?, academic_cohort = ?, class_name = ?,
          manager_name = ?, drive_folder_id = ?, status = ?, deadline = ?
      WHERE id = ?
    `).run(name, category, academic_cohort, class_name, manager_name, driveFolderId, status, deadline, existing.id);

    const updated = db.prepare('SELECT *, 0 AS submission_count FROM periods WHERE id = ?').get(existing.id);

    addSystemLog({
      event_text: `Cập nhật lớp nộp · NopDoAn_DACN / ${academic_cohort} / ${CATEGORY_FOLDER[category]} / ${class_name}`,
      actor_name: req.user.full_name,
      status: 'success'
    });

    res.json({ data: updated });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/periods/:id -> Xoa trong SQLite va chuyen thu muc tren Google Drive vao Thung rac
router.delete('/:id', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const existing = db.prepare('SELECT * FROM periods WHERE id = ?').get(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: 'Không tìm thấy lớp / đợt nộp.' });
    }

    let driveResult = { trashed: false, trashedPaths: [] };
    try {
      driveResult = await trashPeriodFolder({
        academicCohort: existing.academic_cohort,
        category: existing.category,
        className: existing.class_name,
        driveFolderId: existing.drive_folder_id
      });
    } catch (driveErr) {
      console.warn('[PERIODS] Khong the xoa thu muc tren Drive:', driveErr.message);
    }

    db.prepare('DELETE FROM periods WHERE id = ?').run(existing.id);

    const catFolder = CATEGORY_FOLDER[existing.category] || existing.category;
    addSystemLog({
      event_text: `Xóa lớp nộp${driveResult.trashed ? ' & chuyển thư mục Drive vào Thùng rác' : ''} · ${existing.academic_cohort} / ${catFolder} / ${existing.class_name}`,
      actor_name: req.user.full_name,
      status: 'success'
    });

    res.json({
      message: driveResult.trashed
        ? `Đã xóa lớp ${existing.class_name} và chuyển thư mục tương ứng vào Thùng rác Google Drive.`
        : `Đã xóa lớp ${existing.class_name} trên hệ thống (không tìm thấy thư mục tương ứng trên Drive).`,
      drive: driveResult
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;