const bcrypt = require('bcryptjs');
const db = require('./database');
const { runMigrations } = require('./migrate');

function seedDatabase() {
  runMigrations();

  const existingUsers = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (existingUsers > 0) {
    console.log('[SEED] Du lieu da ton tai, bo qua seed.');
    return;
  }

  const defaultPassHash = bcrypt.hashSync('123456', 10);

  const insertUser = db.prepare(`
    INSERT INTO users (full_name, email, code, password_hash, role, status)
    VALUES (@full_name, @email, @code, @password_hash, @role, @status)
  `);

  const users = [
    { full_name: 'nguyễn văn anh', email: 'mancf778@gmail.com', code: '110123134', password_hash: defaultPassHash, role: 'student', status: 'active' },
    { full_name: 'Mẫn Ngô Minh', email: 'mancf779@gmail.com', code: '110123137', password_hash: defaultPassHash, role: 'student', status: 'active' },
    { full_name: 'Ngô Minh Mẫn', email: '110123137@student.edu.vn', code: '110123137', password_hash: defaultPassHash, role: 'student', status: 'active' },
    { full_name: 'Giảng Viên Hướng Dẫn', email: 'gvhd.dacn@gmail.com', code: 'GV001', password_hash: defaultPassHash, role: 'teacher', status: 'active' },
    { full_name: 'Quản Trị Viên Hệ Thống', email: 'admin.dacn@gmail.com', code: 'Admin01', password_hash: defaultPassHash, role: 'admin', status: 'active' }
  ];

  const tx = db.transaction(() => {
    for (const u of users) insertUser.run(u);

    const studentMain = db.prepare('SELECT id FROM users WHERE email = ?').get('mancf779@gmail.com');
    const teacherMain = db.prepare('SELECT id FROM users WHERE email = ?').get('gvhd.dacn@gmail.com');

    const insertPeriod = db.prepare(`
      INSERT INTO periods (id, name, category, semester, academic_year, manager_name, status, deadline)
      VALUES (@id, @name, @category, @semester, @academic_year, @manager_name, @status, @deadline)
    `);

    const periods = [
      { id: 'CSN-HK1-2627', name: 'Cơ sở ngành · Học kỳ 1', category: 'DoAnCoSo', semester: 'Học kỳ 1', academic_year: '2026-2027', manager_name: 'Quản Trị Viên Hệ Thống', status: 'open', deadline: '2027-01-15' },
      { id: 'CSN-HK2-2627', name: 'Cơ sở ngành · Học kỳ 2', category: 'DoAnCoSo', semester: 'Học kỳ 2', academic_year: '2026-2027', manager_name: 'Quản Trị Viên Hệ Thống', status: 'open', deadline: '2027-05-30' },
      { id: 'CN-HK1-2627', name: 'Chuyên ngành · Học kỳ 1', category: 'DoAnChuyenNganh', semester: 'Học kỳ 1', academic_year: '2026-2027', manager_name: 'Quản Trị Viên Hệ Thống', status: 'open', deadline: '2027-01-20' },
      { id: 'KLTN-HK1-2627', name: 'Tốt nghiệp · Học kỳ 1', category: 'KhoaLuanTotNghiep', semester: 'Học kỳ 1', academic_year: '2026-2027', manager_name: 'Quản Trị Viên Hệ Thống', status: 'open', deadline: '2027-01-25' }
    ];
    for (const p of periods) insertPeriod.run(p);

    const insertSubmission = db.prepare(`
      INSERT INTO submissions (
        submission_code, title, student_id, teacher_id, period_id, category, version, status,
        report_file_name, source_file_name, drive_folder_path, created_at, updated_at
      ) VALUES (
        @submission_code, @title, @student_id, @teacher_id, @period_id, @category, @version, @status,
        @report_file_name, @source_file_name, @drive_folder_path, @created_at, @updated_at
      )
    `);

    const submissions = [
      {
        submission_code: 'BN-24',
        title: 'abc',
        student_id: studentMain.id,
        teacher_id: teacherMain.id,
        period_id: 'KLTN-HK1-2627',
        category: 'KhoaLuanTotNghiep',
        version: 'Phiên bản 01',
        status: 'pending_review',
        report_file_name: 'BaoCao_abc.pdf',
        source_file_name: 'MaNguon_abc.zip',
        drive_folder_path: '2026-2027 / Học kỳ 1 / Đồ án tốt nghiệp / 110123137 - abc',
        created_at: '2026-12-27 07:12:33',
        updated_at: '2026-12-27 07:12:33'
      },
      {
        submission_code: 'BN-23',
        title: '123',
        student_id: studentMain.id,
        teacher_id: teacherMain.id,
        period_id: 'KLTN-HK1-2627',
        category: 'KhoaLuanTotNghiep',
        version: 'Phiên bản 01',
        status: 'pending_review',
        report_file_name: 'BaoCao_123.pdf',
        source_file_name: 'MaNguon_123.zip',
        drive_folder_path: '2026-2027 / Học kỳ 1 / Đồ án tốt nghiệp / 110123137 - 123',
        created_at: '2026-12-27 06:56:46',
        updated_at: '2026-12-27 06:56:46'
      },
      {
        submission_code: 'BN-22',
        title: 'avc',
        student_id: studentMain.id,
        teacher_id: teacherMain.id,
        period_id: 'CSN-HK1-2627',
        category: 'DoAnCoSo',
        version: 'Phiên bản 01',
        status: 'pending_review',
        report_file_name: 'BaoCao_avc.pdf',
        source_file_name: 'MaNguon_avc.zip',
        drive_folder_path: '2026-2027 / Học kỳ 1 / Đồ án cơ sở ngành / 110123137 - avc',
        created_at: '2026-12-27 06:44:44',
        updated_at: '2026-12-27 06:44:44'
      }
    ];
    for (const s of submissions) insertSubmission.run(s);

    const insertNotif = db.prepare(`
      INSERT INTO notifications (user_id, title, subtitle, related_type, related_id, is_read, created_at)
      VALUES (@user_id, @title, @subtitle, 'submission', @related_id, @is_read, @created_at)
    `);

    const notifs = [
      { title: 'Bài nộp đã được tiếp nhận', subtitle: 'abc · BN-2026-24', related_id: 'BN-24', is_read: 0, created_at: '2026-12-27 14:12:33' },
      { title: 'Bài nộp đã được tiếp nhận', subtitle: '123 · BN-2026-23', related_id: 'BN-23', is_read: 0, created_at: '2026-12-27 13:56:46' },
      { title: 'Bài nộp đã được tiếp nhận', subtitle: 'avc · BN-2026-22', related_id: 'BN-22', is_read: 1, created_at: '2026-12-27 13:44:45' },
      { title: 'Bài nộp đã được tiếp nhận', subtitle: '1111 · BN-2026-21', related_id: 'BN-21', is_read: 1, created_at: '2026-12-25 03:37:38' },
      { title: 'Bài nộp đã được tiếp nhận', subtitle: 'ada · BN-2026-20', related_id: 'BN-20', is_read: 1, created_at: '2026-12-24 21:59:29' },
      { title: 'Bài nộp đã được tiếp nhận', subtitle: '010 · BN-2026-19', related_id: 'BN-19', is_read: 1, created_at: '2026-12-24 21:56:31' },
      { title: 'Bài nộp đã được tiếp nhận', subtitle: '111 · BN-2026-16', related_id: 'BN-16', is_read: 1, created_at: '2026-12-24 21:47:14' },
      { title: 'Bài nộp đã được tiếp nhận', subtitle: 'avc · BN-2026-15', related_id: 'BN-15', is_read: 1, created_at: '2026-12-24 21:41:05' },
      { title: 'Bài nộp đã được tiếp nhận', subtitle: '0000 · BN-2026-14', related_id: 'BN-14', is_read: 1, created_at: '2026-12-24 21:35:16' },
      { title: 'Bài nộp đã được tiếp nhận', subtitle: '1234 · BN-2026-13', related_id: 'BN-13', is_read: 1, created_at: '2026-12-24 21:19:52' }
    ];
    for (const n of notifs) insertNotif.run({ ...n, user_id: studentMain.id });

    const insertLog = db.prepare(`
      INSERT INTO system_logs (event_text, actor_name, status, created_at)
      VALUES (@event_text, @actor_name, @status, @created_at)
    `);

    const logs = [
      { event_text: 'Đồng bộ mã nguồn · MaNguon_QuanLyThietBi.zip (Hết thời gian chờ)', actor_name: 'Hệ thống', status: 'retry', created_at: '2026-12-22 09:45:11' },
      { event_text: 'Kiểm tra kết nối Drive · Kho đồ án (Quyền ghi hợp lệ)', actor_name: 'Lê Hoàng Nam', status: 'success', created_at: '2026-12-22 09:42:06' },
      { event_text: 'Lưu báo cáo lên Drive · BaoCao_CongThuVienSo.pdf (BN-2026-0428)', actor_name: 'Hệ thống', status: 'success', created_at: '2026-12-22 09:38:12' },
      { event_text: 'Cập nhật phân quyền · Thêm quyền giảng viên cho tài khoản mới', actor_name: 'Lê Hoàng Nam', status: 'success', created_at: '2026-12-22 08:15:02' }
    ];
    for (const l of logs) insertLog.run(l);
  });

  tx();
  console.log('[SEED] Da khoi tao du lieu mau thanh cong.');
}

if (require.main === module) {
  seedDatabase();
}

module.exports = { seedDatabase };