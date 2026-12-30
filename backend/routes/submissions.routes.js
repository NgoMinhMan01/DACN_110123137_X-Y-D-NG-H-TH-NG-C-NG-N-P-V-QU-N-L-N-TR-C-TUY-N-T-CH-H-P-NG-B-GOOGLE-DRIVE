const express = require('express');
const crypto = require('crypto');
const db = require('../db/database');
const { authenticate } = require('../middlewares/auth');
const { uploadSubmissionFiles, validateSubmissionFiles, cleanupTempFiles } = require('../middlewares/upload');
const {
  ensureSubmissionFolder,
  uploadFileStream,
  getFileDownloadStream,
  trashSubmissionAssets
} = require('../services/driveService');
const { addSystemLog } = require('../services/logService');
const { createNotification } = require('../services/notificationService');

const router = express.Router();

const VALID_CATEGORIES = ['DoAnCoSo', 'DoAnChuyenNganh', 'KhoaLuanTotNghiep'];
const downloadTickets = new Map();

function ensureSubmissionExtraColumns() {
  const cols = db.prepare('PRAGMA table_info(submissions)').all().map((c) => c.name);
  if (!cols.includes('academic_cohort')) {
    db.exec("ALTER TABLE submissions ADD COLUMN academic_cohort TEXT DEFAULT ''");
  }
  if (!cols.includes('class_name')) {
    db.exec("ALTER TABLE submissions ADD COLUMN class_name TEXT DEFAULT ''");
  }
}
ensureSubmissionExtraColumns();

function createDownloadTicket({ submissionId, type, userId }) {
  const now = Date.now();
  for (const [k, v] of downloadTickets.entries()) {
    if (v.expiresAt < now) downloadTickets.delete(k);
  }
  const ticket = crypto.randomBytes(24).toString('hex');
  downloadTickets.set(ticket, {
    submissionId,
    type,
    userId,
    expiresAt: now + 2 * 60 * 1000
  });
  return ticket;
}

function generateNextSubmissionCode() {
  const rows = db.prepare('SELECT submission_code FROM submissions').all();
  let maxNum = 24;
  for (const r of rows) {
    const match = String(r.submission_code || '').match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `BN-${maxNum + 1}`;
}

// GET /api/submissions/stats
router.get('/stats', authenticate, (req, res) => {
  const { role, id } = req.user;

  if (role === 'student') {
    const submittedCount = db
      .prepare("SELECT COUNT(*) AS c FROM submissions WHERE student_id = ? AND status != 'draft'")
      .get(id).c;
    const draftCount = db
      .prepare("SELECT COUNT(*) AS c FROM submissions WHERE student_id = ? AND status = 'draft'")
      .get(id).c;
    const unreadNotesCount = db
      .prepare(`
        SELECT COUNT(*) AS c
        FROM review_notes rn
        JOIN submissions s ON s.id = rn.submission_id
        WHERE s.student_id = ? AND rn.status = 'sent' AND rn.is_read = 0
      `)
      .get(id).c;
    const unreadNotificationsCount = db
      .prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0')
      .get(id).c;

    return res.json({
      data: { submittedCount, draftCount, unreadNotesCount, unreadNotificationsCount }
    });
  }

  if (role === 'teacher') {
    const assignedCount = db
      .prepare("SELECT COUNT(*) AS c FROM submissions WHERE (teacher_id = ? OR teacher_id IS NULL) AND status != 'draft'")
      .get(id).c;
    const pendingCount = db
      .prepare("SELECT COUNT(*) AS c FROM submissions WHERE (teacher_id = ? OR teacher_id IS NULL) AND status = 'pending_review'")
      .get(id).c;
    const reviewedCount = db
      .prepare("SELECT COUNT(*) AS c FROM submissions WHERE (teacher_id = ? OR teacher_id IS NULL) AND status IN ('approved', 'needs_revision')")
      .get(id).c;

    return res.json({ data: { assignedCount, pendingCount, reviewedCount } });
  }

  const usersCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  const periodsCount = db.prepare('SELECT COUNT(*) AS c FROM periods').get().c;
  const submissionsCount = db.prepare("SELECT COUNT(*) AS c FROM submissions WHERE status != 'draft'").get().c;
  const logsCount = db.prepare('SELECT COUNT(*) AS c FROM system_logs').get().c;

  return res.json({ data: { usersCount, periodsCount, submissionsCount, logsCount } });
});

// GET /api/submissions
router.get('/', authenticate, (req, res) => {
  const { role, id } = req.user;
  const q = String(req.query.q || '').trim();
  const category = String(req.query.category || '').trim();
  const status = String(req.query.status || '').trim();
  const periodId = String(req.query.period_id || '').trim();
  const academicCohort = String(req.query.academic_cohort || '').trim();
  const className = String(req.query.class_name || '').trim();
  const onlyDrafts = req.query.onlyDrafts === 'true';

  const where = [];
  const params = [];

  if (role === 'student') {
    where.push('s.student_id = ?');
    params.push(id);
    if (onlyDrafts) {
      where.push("s.status = 'draft'");
    } else if (!status) {
      where.push("s.status != 'draft'");
    }
  } else if (role === 'teacher') {
    where.push('(s.teacher_id = ? OR s.teacher_id IS NULL)');
    params.push(id);
    where.push("s.status != 'draft'");
  } else if (status !== 'draft') {
    where.push("s.status != 'draft'");
  }

  if (q) {
    where.push(`(
      LOWER(s.title) LIKE LOWER(?) OR
      LOWER(s.submission_code) LIKE LOWER(?) OR
      LOWER(s.class_name) LIKE LOWER(?) OR
      LOWER(s.academic_cohort) LIKE LOWER(?) OR
      LOWER(stu.full_name) LIKE LOWER(?) OR
      LOWER(stu.code) LIKE LOWER(?)
    )`);
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (category && VALID_CATEGORIES.includes(category)) {
    where.push('s.category = ?');
    params.push(category);
  }
  if (status && ['draft', 'pending_review', 'needs_revision', 'approved'].includes(status)) {
    where.push('s.status = ?');
    params.push(status);
  }
  if (periodId) {
    where.push('s.period_id = ?');
    params.push(periodId);
  }
  if (academicCohort) {
    where.push('s.academic_cohort = ?');
    params.push(academicCohort);
  }
  if (className) {
    where.push('LOWER(s.class_name) = LOWER(?)');
    params.push(className);
  }

  const sql = `
    SELECT
      s.*,
      stu.full_name AS student_name,
      stu.code AS student_code,
      stu.email AS student_email,
      tch.full_name AS teacher_name,
      p.name AS period_name,
      p.semester AS period_semester,
      p.academic_year AS period_academic_year,
      (SELECT COUNT(*) FROM review_notes rn WHERE rn.submission_id = s.id AND rn.status = 'sent') AS sent_notes_count,
      (SELECT COUNT(*) FROM review_notes rn WHERE rn.submission_id = s.id AND rn.status = 'sent' AND rn.is_read = 0) AS unread_notes_count
    FROM submissions s
    JOIN users stu ON stu.id = s.student_id
    LEFT JOIN users tch ON tch.id = s.teacher_id
    LEFT JOIN periods p ON p.id = s.period_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY s.created_at DESC, s.id DESC
  `;

  const rows = db.prepare(sql).all(...params);
  res.json({ data: rows });
});

// POST /api/submissions/:id/download-ticket - Cap ve tai ngan han (2 phut) cho trinh duyet tai truc tiep
router.post('/:id/download-ticket', authenticate, (req, res) => {
  const param = req.params.id;
  const type = String(req.body?.type || '').trim();
  if (!['report', 'source'].includes(type)) {
    return res.status(400).json({ message: 'Loại tệp tải không hợp lệ (report hoặc source).' });
  }

  const submission = db
    .prepare('SELECT * FROM submissions WHERE id = ? OR submission_code = ?')
    .get(Number(param) || -1, String(param));

  if (!submission) {
    return res.status(404).json({ message: 'Không tìm thấy bài nộp.' });
  }

  if (req.user.role === 'student' && submission.student_id !== req.user.id) {
    return res.status(403).json({ message: 'Bạn không có quyền tải bài nộp của sinh viên khác.' });
  }

  const hasFile =
    type === 'report'
      ? Boolean(submission.report_drive_id || submission.report_drive_url)
      : Boolean(submission.source_drive_id || submission.source_drive_url);

  if (!hasFile) {
    return res.status(404).json({
      message: type === 'report' ? 'Bài nộp này chưa đính kèm tệp báo cáo.' : 'Bài nộp này chưa đính kèm tệp mã nguồn.'
    });
  }

  const ticket = createDownloadTicket({
    submissionId: submission.id,
    type,
    userId: req.user.id
  });

  res.json({
    data: {
      ticket,
      downloadUrl: `/api/submissions/${submission.id}/download/${type}?ticket=${ticket}`,
      fileName: type === 'report' ? submission.report_file_name : submission.source_file_name
    }
  });
});

// GET /api/submissions/:id/download/:type?ticket=... - Stream truc tiep tep ve may nguoi dung
router.get('/:id/download/:type', async (req, res) => {
  try {
    const param = req.params.id;
    const type = String(req.params.type || '').trim();
    const ticket = String(req.query.ticket || '').trim();

    if (!['report', 'source'].includes(type)) {
      return res.status(400).json({ message: 'Loại tệp tải không hợp lệ.' });
    }

    const submission = db
      .prepare('SELECT * FROM submissions WHERE id = ? OR submission_code = ?')
      .get(Number(param) || -1, String(param));

    if (!submission) {
      return res.status(404).json({ message: 'Không tìm thấy bài nộp.' });
    }

    const entry = downloadTickets.get(ticket);
    if (!entry || entry.expiresAt < Date.now() || entry.submissionId !== submission.id || entry.type !== type) {
      return res.status(401).json({ message: 'Liên kết tải xuống đã hết hạn hoặc không hợp lệ. Vui lòng bấm tải lại.' });
    }

    const fileId = type === 'report' ? submission.report_drive_id : submission.source_drive_id;
    const fileUrl = type === 'report' ? submission.report_drive_url : submission.source_drive_url;
    const fileName = type === 'report' ? submission.report_file_name : submission.source_file_name;

    const fileInfo = await getFileDownloadStream({ fileId, fileUrl, fileName });
    const finalName = fileInfo.fileName || `${submission.submission_code}_${type}`;
    const safeAsciiName = String(finalName)
      .replace(/[^\x20-\x7E]/g, '_')
      .replace(/["\\]/g, '_');
    const encodedUtf8Name = encodeURIComponent(finalName);

    res.setHeader('Content-Type', fileInfo.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeAsciiName}"; filename*=UTF-8''${encodedUtf8Name}`
    );
    if (fileInfo.size) {
      res.setHeader('Content-Length', String(fileInfo.size));
    }

    fileInfo.stream.on('error', (streamErr) => {
      console.error('[DOWNLOAD] Loi stream tep:', streamErr.message);
      if (!res.headersSent) {
        res.status(500).json({ message: 'Lỗi khi tải tệp từ Google Drive.' });
      } else {
        res.end();
      }
    });

    fileInfo.stream.pipe(res);
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({ message: `Không thể tải tệp: ${err.message}` });
    }
  }
});

// GET /api/submissions/:id
router.get('/:id', authenticate, (req, res) => {
  const param = req.params.id;
  const submission = db
    .prepare(`
      SELECT
        s.*,
        stu.full_name AS student_name,
        stu.code AS student_code,
        stu.email AS student_email,
        tch.full_name AS teacher_name,
        p.name AS period_name,
        p.semester AS period_semester,
        p.academic_year AS period_academic_year
      FROM submissions s
      JOIN users stu ON stu.id = s.student_id
      LEFT JOIN users tch ON tch.id = s.teacher_id
      LEFT JOIN periods p ON p.id = s.period_id
      WHERE s.id = ? OR s.submission_code = ?
    `)
    .get(Number(param) || -1, String(param));

  if (!submission) {
    return res.status(404).json({ message: 'Không tìm thấy bài nộp.' });
  }

  if (req.user.role === 'student' && submission.student_id !== req.user.id) {
    return res.status(403).json({ message: 'Bạn không có quyền xem bài nộp của sinh viên khác.' });
  }

  const notesSql =
    req.user.role === 'student'
      ? `SELECT rn.*, u.full_name AS teacher_name
         FROM review_notes rn
         JOIN users u ON u.id = rn.teacher_id
         WHERE rn.submission_id = ? AND rn.status = 'sent'
         ORDER BY rn.page_number ASC, rn.created_at DESC`
      : `SELECT rn.*, u.full_name AS teacher_name
         FROM review_notes rn
         JOIN users u ON u.id = rn.teacher_id
         WHERE rn.submission_id = ?
         ORDER BY rn.page_number ASC, rn.created_at DESC`;

  const notes = db.prepare(notesSql).all(submission.id);
  res.json({ data: { ...submission, notes } });
});

// POST /api/submissions
router.post('/', authenticate, uploadSubmissionFiles, validateSubmissionFiles, async (req, res) => {
  try {
    const academicCohort = String(req.body.academic_cohort || '').trim();
    const className = String(req.body.class_name || '').trim().toUpperCase();
    const title = String(req.body.title || '').trim();
    const periodId = String(req.body.period_id || '').trim();
    const saveAsDraft = String(req.body.status || '') === 'draft';

    if (!academicCohort) {
      return res.status(400).json({ message: 'Vui lòng chọn Niên khóa.' });
    }
    if (!className) {
      return res.status(400).json({ message: 'Vui lòng chọn hoặc nhập Lớp.' });
    }
    if (!title) {
      return res.status(400).json({ message: 'Vui lòng nhập Tên đề tài.' });
    }

    const category = VALID_CATEGORIES.includes(req.body.category)
      ? req.body.category
      : 'KhoaLuanTotNghiep';

    let period = periodId ? db.prepare('SELECT * FROM periods WHERE id = ?').get(periodId) : null;
    if (!period) {
      period = db
        .prepare("SELECT * FROM periods WHERE category = ? AND status = 'open' ORDER BY created_at DESC LIMIT 1")
        .get(category);
    }
    if (period && period.status === 'closed' && req.user.role === 'student') {
      return res.status(400).json({ message: 'Đợt nộp này đã đóng, không thể gửi bài mới.' });
    }

    let teacherId = req.body.teacher_id ? Number(req.body.teacher_id) : null;
    if (!teacherId) {
      const defaultTeacher = db
        .prepare("SELECT id FROM users WHERE role = 'teacher' AND status = 'active' ORDER BY id ASC LIMIT 1")
        .get();
      teacherId = defaultTeacher ? defaultTeacher.id : null;
    }

    const reportFile = req.files?.report?.[0] || null;
    const sourceFile = req.files?.source?.[0] || null;

    const studentFolderName = `${req.user.code} - ${title.slice(0, 60)}`;
    const folderInfo = await ensureSubmissionFolder({
      academicCohort,
      category,
      className,
      periodId: period?.id || '',
      studentFolderName
    });

    let reportMeta = { fileId: '', webViewLink: '', previewUrl: '' };
    let sourceMeta = { fileId: '', webViewLink: '', downloadUrl: '' };

    if (reportFile) {
      reportMeta = await uploadFileStream({
        localFilePath: reportFile.path,
        originalName: reportFile.originalname,
        mimeType: reportFile.mimetype,
        folderInfo
      });
    }

    if (sourceFile) {
      sourceMeta = await uploadFileStream({
        localFilePath: sourceFile.path,
        originalName: sourceFile.originalname,
        mimeType: sourceFile.mimetype,
        folderInfo
      });
    }

    const submissionCode = generateNextSubmissionCode();
    const status = saveAsDraft ? 'draft' : 'pending_review';

    const existingCount = db
      .prepare('SELECT COUNT(*) AS c FROM submissions WHERE student_id = ? AND LOWER(title) = LOWER(?)')
      .get(req.user.id, title).c;
    const version = `Phiên bản ${String(existingCount + 1).padStart(2, '0')}`;

    const info = db
      .prepare(`
        INSERT INTO submissions (
          submission_code, title, student_id, teacher_id, period_id, category,
          academic_cohort, class_name, version, status,
          report_file_name, report_file_size, report_drive_id, report_drive_url,
          source_file_name, source_file_size, source_drive_id, source_drive_url,
          drive_folder_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        submissionCode,
        title,
        req.user.id,
        teacherId,
        period ? period.id : null,
        category,
        academicCohort,
        className,
        version,
        status,
        reportFile ? reportFile.originalname : '',
        reportFile ? reportFile.size : 0,
        reportMeta.fileId,
        reportMeta.previewUrl || reportMeta.webViewLink,
        sourceFile ? sourceFile.originalname : '',
        sourceFile ? sourceFile.size : 0,
        sourceMeta.fileId,
        sourceMeta.downloadUrl || sourceMeta.webViewLink,
        folderInfo.displayPath
      );

    const created = db.prepare('SELECT * FROM submissions WHERE id = ?').get(info.lastInsertRowid);

    if (!saveAsDraft) {
      createNotification({
        user_id: req.user.id,
        title: 'Bài nộp đã được tiếp nhận',
        subtitle: `${title} · ${academicCohort} / ${className} · ${submissionCode}`,
        related_type: 'submission',
        related_id: submissionCode
      });

      if (teacherId) {
        createNotification({
          user_id: teacherId,
          title: 'Có bài nộp đồ án mới cần duyệt',
          subtitle: `${req.user.full_name} (${className}) · ${title} (${submissionCode})`,
          related_type: 'submission',
          related_id: submissionCode
        });
      }

      addSystemLog({
        event_text: `Lưu bài nộp (${folderInfo.mode === 'drive' ? 'Drive' : 'Local'}) · ${folderInfo.displayPath} (${submissionCode})`,
        actor_name: req.user.full_name,
        status: 'success',
        meta: { submissionCode, academicCohort, category, className, mode: folderInfo.mode }
      });
    }

    res.status(201).json({ data: created, storageMode: folderInfo.mode });
  } catch (err) {
    addSystemLog({
      event_text: `Lỗi đồng bộ bài nộp · ${req.body?.title || 'Chưa rõ đề tài'} (${err.message})`,
      actor_name: req.user?.full_name || 'Hệ thống',
      status: 'retry'
    });
    res.status(500).json({ message: `Không thể nộp đồ án: ${err.message}` });
  } finally {
    cleanupTempFiles(req.files);
  }
});

// PUT /api/submissions/:id
router.put('/:id', authenticate, uploadSubmissionFiles, validateSubmissionFiles, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM submissions WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ message: 'Không tìm thấy bài nộp.' });
    }
    if (req.user.role === 'student' && existing.student_id !== req.user.id) {
      return res.status(403).json({ message: 'Không có quyền chỉnh sửa bài nộp này.' });
    }

    const academicCohort = req.body.academic_cohort !== undefined ? String(req.body.academic_cohort).trim() : (existing.academic_cohort || 'NienKhoa_26-27');
    const className = req.body.class_name !== undefined ? String(req.body.class_name).trim().toUpperCase() : (existing.class_name || '');
    const title = req.body.title !== undefined ? String(req.body.title).trim() : existing.title;
    const periodId = req.body.period_id !== undefined ? String(req.body.period_id).trim() : existing.period_id;
    const category = VALID_CATEGORIES.includes(req.body.category) ? req.body.category : existing.category;
    const nextStatus =
      req.body.status && ['draft', 'pending_review'].includes(req.body.status)
        ? req.body.status
        : existing.status;

    const period = periodId ? db.prepare('SELECT * FROM periods WHERE id = ?').get(periodId) : null;

    let reportFileName = existing.report_file_name;
    let reportFileSize = existing.report_file_size;
    let reportDriveId = existing.report_drive_id;
    let reportDriveUrl = existing.report_drive_url;
    let sourceFileName = existing.source_file_name;
    let sourceFileSize = existing.source_file_size;
    let sourceDriveId = existing.source_drive_id;
    let sourceDriveUrl = existing.source_drive_url;
    let driveFolderPath = existing.drive_folder_path;

    const reportFile = req.files?.report?.[0] || null;
    const sourceFile = req.files?.source?.[0] || null;

    if (reportFile || sourceFile) {
      const folderInfo = await ensureSubmissionFolder({
        academicCohort,
        category,
        className,
        periodId: period?.id || '',
        studentFolderName: `${req.user.code} - ${title.slice(0, 60)}`
      });
      driveFolderPath = folderInfo.displayPath;

      if (reportFile) {
        const meta = await uploadFileStream({
          localFilePath: reportFile.path,
          originalName: reportFile.originalname,
          mimeType: reportFile.mimetype,
          folderInfo
        });
        reportFileName = reportFile.originalname;
        reportFileSize = reportFile.size;
        reportDriveId = meta.fileId;
        reportDriveUrl = meta.previewUrl || meta.webViewLink;
      }

      if (sourceFile) {
        const meta = await uploadFileStream({
          localFilePath: sourceFile.path,
          originalName: sourceFile.originalname,
          mimeType: sourceFile.mimetype,
          folderInfo
        });
        sourceFileName = sourceFile.originalname;
        sourceFileSize = sourceFile.size;
        sourceDriveId = meta.fileId;
        sourceDriveUrl = meta.downloadUrl || meta.webViewLink;
      }
    }

    db.prepare(`
      UPDATE submissions
      SET title = ?, period_id = ?, category = ?, academic_cohort = ?, class_name = ?, status = ?,
          report_file_name = ?, report_file_size = ?, report_drive_id = ?, report_drive_url = ?,
          source_file_name = ?, source_file_size = ?, source_drive_id = ?, source_drive_url = ?,
          drive_folder_path = ?, updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(
      title,
      period ? period.id : null,
      category,
      academicCohort,
      className,
      nextStatus,
      reportFileName,
      reportFileSize,
      reportDriveId,
      reportDriveUrl,
      sourceFileName,
      sourceFileSize,
      sourceDriveId,
      sourceDriveUrl,
      driveFolderPath,
      id
    );

    const updated = db.prepare('SELECT * FROM submissions WHERE id = ?').get(id);

    if (existing.status === 'draft' && nextStatus === 'pending_review') {
      createNotification({
        user_id: existing.student_id,
        title: 'Bài nộp đã được tiếp nhận',
        subtitle: `${title} · ${academicCohort} / ${className} · ${existing.submission_code}`,
        related_type: 'submission',
        related_id: existing.submission_code
      });
      if (existing.teacher_id) {
        createNotification({
          user_id: existing.teacher_id,
          title: 'Có bài nộp đồ án mới cần duyệt',
          subtitle: `${req.user.full_name} (${className}) · ${title} (${existing.submission_code})`,
          related_type: 'submission',
          related_id: existing.submission_code
        });
      }
    }

    res.json({ data: updated });
  } catch (err) {
    res.status(500).json({ message: err.message });
  } finally {
    cleanupTempFiles(req.files);
  }
});

// DELETE /api/submissions/:id (Admin xoa bai nop dong bo Google Drive; SV chi xoa ban nhap)
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const param = req.params.id;
    const existing = db
      .prepare('SELECT * FROM submissions WHERE id = ? OR submission_code = ?')
      .get(Number(param) || -1, String(param));

    if (!existing) {
      return res.status(404).json({ message: 'Không tìm thấy bài nộp.' });
    }
    if (req.user.role === 'student' && (existing.student_id !== req.user.id || existing.status !== 'draft')) {
      return res.status(403).json({ message: 'Sinh viên chỉ có thể xóa bản nháp của chính mình.' });
    }
    if (req.user.role === 'teacher') {
      return res.status(403).json({ message: 'Giảng viên không có quyền xóa bài nộp.' });
    }

    let driveResult = { trashedFiles: 0, trashedFolder: false, mode: 'local_fallback' };
    try {
      driveResult = await trashSubmissionAssets({
        reportDriveId: existing.report_drive_id,
        sourceDriveId: existing.source_drive_id,
        reportDriveUrl: existing.report_drive_url,
        sourceDriveUrl: existing.source_drive_url,
        driveFolderPath: existing.drive_folder_path
      });
    } catch (driveErr) {
      console.warn('[SUBMISSIONS] Khong the xoa tep tren Drive:', driveErr.message);
    }

    db.prepare('DELETE FROM review_notes WHERE submission_id = ?').run(existing.id);
    db.prepare('DELETE FROM submissions WHERE id = ?').run(existing.id);

    const syncedDrive = driveResult.mode === 'drive' && (driveResult.trashedFiles > 0 || driveResult.trashedFolder);
    addSystemLog({
      event_text: `Xóa bài nộp ${existing.submission_code} (${existing.title})${syncedDrive ? ' & chuyển tệp Google Drive vào Thùng rác' : ''}`,
      actor_name: req.user.full_name,
      status: 'success'
    });

    res.json({
      message: syncedDrive
        ? `Đã xóa bài nộp "${existing.title}" (${existing.submission_code}) và chuyển tệp tương ứng vào Thùng rác Google Drive.`
        : `Đã xóa bài nộp "${existing.title}" (${existing.submission_code}) khỏi hệ thống.`,
      drive: driveResult
    });
  } catch (err) {
    res.status(500).json({ message: `Không thể xóa bài nộp: ${err.message}` });
  }
});

module.exports = router;