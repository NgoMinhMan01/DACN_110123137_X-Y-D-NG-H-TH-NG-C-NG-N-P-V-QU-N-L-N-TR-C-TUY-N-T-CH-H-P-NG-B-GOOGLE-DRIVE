const express = require('express');
const db = require('../db/database');
const { authenticate, requireRole } = require('../middlewares/auth');
const { addDriveComment } = require('../services/driveService');
const { createNotification } = require('../services/notificationService');
const { addSystemLog } = require('../services/logService');

const router = express.Router();

// GET /api/reviews/my-notes?tab=all|sent|draft&q= (Giang vien: Nhan xet cua toi)
router.get('/my-notes', authenticate, requireRole('teacher', 'admin'), (req, res) => {
  const tab = String(req.query.tab || 'all');
  const q = String(req.query.q || '').trim();

  const where = [];
  const params = [];

  if (req.user.role === 'teacher') {
    where.push('rn.teacher_id = ?');
    params.push(req.user.id);
  }
  if (tab === 'sent' || tab === 'draft') {
    where.push('rn.status = ?');
    params.push(tab);
  }
  if (q) {
    where.push('(LOWER(s.title) LIKE LOWER(?) OR LOWER(rn.content) LIKE LOWER(?) OR LOWER(s.submission_code) LIKE LOWER(?))');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  const sql = `
    SELECT
      rn.*,
      s.title AS submission_title,
      s.submission_code,
      stu.full_name AS student_name,
      stu.code AS student_code
    FROM review_notes rn
    JOIN submissions s ON s.id = rn.submission_id
    JOIN users stu ON stu.id = s.student_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY rn.updated_at DESC, rn.id DESC
  `;

  const rows = db.prepare(sql).all(...params);
  res.json({ data: rows });
});

// GET /api/reviews/student-notes (Sinh vien: Nhan xet tu giang vien)
router.get('/student-notes', authenticate, requireRole('student'), (req, res) => {
  const rows = db
    .prepare(`
      SELECT
        rn.*,
        s.title AS submission_title,
        s.submission_code,
        s.category,
        s.status AS submission_status,
        t.full_name AS teacher_name
      FROM review_notes rn
      JOIN submissions s ON s.id = rn.submission_id
      JOIN users t ON t.id = rn.teacher_id
      WHERE s.student_id = ? AND rn.status = 'sent'
      ORDER BY rn.created_at DESC, rn.id DESC
    `)
    .all(req.user.id);

  res.json({ data: rows });
});

// POST /api/reviews/submissions/:submissionId/notes (Giang vien ghi chu theo trang)
router.post('/submissions/:submissionId/notes', authenticate, requireRole('teacher', 'admin'), async (req, res) => {
  try {
    const submissionId = Number(req.params.submissionId);
    const submission = db.prepare('SELECT * FROM submissions WHERE id = ?').get(submissionId);
    if (!submission) {
      return res.status(404).json({ message: 'Không tìm thấy bài nộp.' });
    }

    const page_number = Math.max(1, Number(req.body.page_number || 1));
    const location_label = String(req.body.location_label || `Trang ${page_number}`).trim();
    const content = String(req.body.content || '').trim();
    const status = req.body.status === 'draft' ? 'draft' : 'sent';

    if (!content) {
      return res.status(400).json({ message: 'Vui lòng nhập nội dung nhận xét.' });
    }

    let driveCommentId = '';
    if (status === 'sent' && submission.report_drive_id) {
      driveCommentId = await addDriveComment(
        submission.report_drive_id,
        `[${location_label}] ${req.user.full_name}: ${content}`
      );
    }

    const info = db
      .prepare(`
        INSERT INTO review_notes (submission_id, teacher_id, page_number, location_label, content, status, is_read, drive_comment_id)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?)
      `)
      .run(submissionId, req.user.id, page_number, location_label, content, status, driveCommentId);

    const created = db.prepare('SELECT * FROM review_notes WHERE id = ?').get(info.lastInsertRowid);

    if (status === 'sent') {
      createNotification({
        user_id: submission.student_id,
        title: `Giảng viên đã gửi nhận xét (${location_label})`,
        subtitle: `${submission.title} · ${submission.submission_code}`,
        related_type: 'review',
        related_id: submission.submission_code
      });

      addSystemLog({
        event_text: `Gửi nhận xét báo cáo · ${submission.submission_code} (${location_label})`,
        actor_name: req.user.full_name,
        status: 'success'
      });
    }

    res.status(201).json({ data: created });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/reviews/notes/:noteId (Sua ghi chu hoac Gui ban nhap)
router.put('/notes/:noteId', authenticate, requireRole('teacher', 'admin'), async (req, res) => {
  const noteId = Number(req.params.noteId);
  const existing = db.prepare('SELECT * FROM review_notes WHERE id = ?').get(noteId);
  if (!existing) {
    return res.status(404).json({ message: 'Không tìm thấy nhận xét.' });
  }

  const page_number = req.body.page_number ? Math.max(1, Number(req.body.page_number)) : existing.page_number;
  const location_label = req.body.location_label !== undefined ? String(req.body.location_label).trim() : existing.location_label;
  const content = req.body.content !== undefined ? String(req.body.content).trim() : existing.content;
  const nextStatus = req.body.status && ['draft', 'sent'].includes(req.body.status) ? req.body.status : existing.status;

  let driveCommentId = existing.drive_comment_id;
  const submission = db.prepare('SELECT * FROM submissions WHERE id = ?').get(existing.submission_id);

  if (existing.status === 'draft' && nextStatus === 'sent' && submission) {
    if (submission.report_drive_id) {
      driveCommentId = await addDriveComment(
        submission.report_drive_id,
        `[${location_label}] ${req.user.full_name}: ${content}`
      );
    }
    createNotification({
      user_id: submission.student_id,
      title: `Giảng viên đã gửi nhận xét (${location_label})`,
      subtitle: `${submission.title} · ${submission.submission_code}`,
      related_type: 'review',
      related_id: submission.submission_code
    });
  }

  db.prepare(`
    UPDATE review_notes
    SET page_number = ?, location_label = ?, content = ?, status = ?, drive_comment_id = ?, updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(page_number, location_label, content, nextStatus, driveCommentId, noteId);

  const updated = db.prepare('SELECT * FROM review_notes WHERE id = ?').get(noteId);
  res.json({ data: updated });
});

// PATCH /api/reviews/notes/:noteId/read (Sinh vien danh dau da doc nhan xet)
router.patch('/notes/:noteId/read', authenticate, (req, res) => {
  const noteId = Number(req.params.noteId);
  const note = db.prepare('SELECT * FROM review_notes WHERE id = ?').get(noteId);
  if (!note) {
    return res.status(404).json({ message: 'Không tìm thấy nhận xét.' });
  }
  db.prepare('UPDATE review_notes SET is_read = 1 WHERE id = ?').run(noteId);
  res.json({ data: { ...note, is_read: 1 } });
});

// DELETE /api/reviews/notes/:noteId
router.delete('/notes/:noteId', authenticate, requireRole('teacher', 'admin'), (req, res) => {
  const noteId = Number(req.params.noteId);
  db.prepare('DELETE FROM review_notes WHERE id = ?').run(noteId);
  res.json({ message: 'Đã xóa nhận xét.' });
});

// POST /api/reviews/submissions/:submissionId/decision (Duyet bai / Yeu cau chinh sua)
router.post('/submissions/:submissionId/decision', authenticate, requireRole('teacher', 'admin'), (req, res) => {
  const submissionId = Number(req.params.submissionId);
  const submission = db.prepare('SELECT * FROM submissions WHERE id = ?').get(submissionId);
  if (!submission) {
    return res.status(404).json({ message: 'Không tìm thấy bài nộp.' });
  }

  const decision = String(req.body.decision || '');
  if (!['approved', 'needs_revision'].includes(decision)) {
    return res.status(400).json({ message: 'Trạng thái duyệt không hợp lệ (approved hoặc needs_revision).' });
  }

  const score = req.body.score !== undefined && req.body.score !== '' ? Number(req.body.score) : submission.score;

  db.prepare(`
    UPDATE submissions
    SET status = ?, score = ?, updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `).run(decision, score, submissionId);

  const label = decision === 'approved' ? 'Đã duyệt bài nộp' : 'Yêu cầu chỉnh sửa đồ án';
  createNotification({
    user_id: submission.student_id,
    title: label,
    subtitle: `${submission.title} · ${submission.submission_code}${score !== null && score !== undefined ? ` (Điểm: ${score})` : ''}`,
    related_type: 'submission',
    related_id: submission.submission_code
  });

  addSystemLog({
    event_text: `${label} · ${submission.submission_code} (${submission.title})`,
    actor_name: req.user.full_name,
    status: 'success'
  });

  const updated = db.prepare('SELECT * FROM submissions WHERE id = ?').get(submissionId);
  res.json({ data: updated });
});

module.exports = router;