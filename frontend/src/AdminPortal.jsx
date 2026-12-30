import React, { useEffect, useState } from 'react';
import { useAuth } from './context/AuthContext';
import {
  CATEGORY_SHORT_CODES,
  COHORT_OPTIONS,
  STATUS_META,
  portalApi
} from './api/portalApi';
import Sidebar from './components/Sidebar';
import NotificationModal from './components/NotificationModal';
import PdfReviewWorkspace from './components/PdfReviewWorkspace';
import HelpCenterModal from './components/HelpCenterModal';
import ProjectPeriodsDashboard from './ProjectPeriodsDashboard';

const NAV_ITEMS = [
  { id: 'overview', label: 'Trang chủ', icon: 'home' },
  {
    id: 'group_manage',
    label: 'Quản lý',
    icon: 'folder',
    children: [
      { id: 'periods', label: 'Đợt nộp & Lớp (Drive)', icon: 'folder' },
      { id: 'users', label: 'Người dùng & phân quyền', icon: 'user' }
    ]
  },
  { id: 'submissions', label: 'Bài nộp toàn khoa', icon: 'submission' },
  {
    id: 'group_system',
    label: 'Hệ thống',
    icon: 'system',
    children: [
      { id: 'drive', label: 'Cấu hình Google Drive', icon: 'drive' },
      { id: 'logs', label: 'Nhật ký hệ thống', icon: 'log' }
    ]
  }
];

const ROLE_LABELS = {
  student: 'Sinh viên',
  teacher: 'Giảng viên',
  admin: 'Quản trị viên'
};

function formatLogTime(str) {
  if (!str) return '';
  const parts = String(str).split(' ');
  if (parts.length !== 2) return str;
  const [datePart, timePart] = parts;
  const [y, m, d] = datePart.split('-');
  if (!y || !m || !d) return str;
  return `${d}/${m}/${y} ${timePart}`;
}

export default function AdminPortal() {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState({ usersCount: 0, periodsCount: 0, submissionsCount: 0, logsCount: 0 });
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState({ full_name: '', email: '', code: '', role: 'student', password: '' });
  const [userErr, setUserErr] = useState('');

  const [submissions, setSubmissions] = useState([]);
  const [subSearch, setSubSearch] = useState('');
  const [subCohort, setSubCohort] = useState('');
  const [subCategory, setSubCategory] = useState('');
  const [subStatus, setSubStatus] = useState('');
  const [deletingSubId, setDeletingSubId] = useState(null);
  const [subMsg, setSubMsg] = useState({ type: '', text: '' });

  const [driveInfo, setDriveInfo] = useState(null);
  const [driveJsonText, setDriveJsonText] = useState('');
  const [driveStatusMsg, setDriveStatusMsg] = useState('');

  const [logs, setLogs] = useState([]);

  const [notifOpen, setNotifOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [activeSubmissionId, setActiveSubmissionId] = useState(null);

  const loadStats = async () => {
    try {
      const [statsRes, notifRes, logsRes] = await Promise.all([
        portalApi.getStats(),
        portalApi.getNotifications('unread'),
        portalApi.getLogs().catch(() => ({ data: [] }))
      ]);
      setStats(statsRes.data || {});
      setUnreadNotifCount(notifRes.unreadCount ?? 0);
      setLogs(logsRes.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadUsers = async () => {
    try {
      const res = await portalApi.getUsers({ q: userSearch });
      setUsers(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadSubmissions = async () => {
    try {
      const res = await portalApi.getSubmissions({
        q: subSearch,
        academic_cohort: subCohort,
        category: subCategory,
        status: subStatus
      });
      setSubmissions(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadDriveConfig = async () => {
    try {
      const res = await portalApi.getDriveConfig();
      setDriveInfo(res.data);
      setDriveJsonText(JSON.stringify(res.data?.config || {}, null, 2));
    } catch (err) {
      console.error(err);
    }
  };

  const loadLogs = async () => {
    try {
      const res = await portalApi.getLogs();
      setLogs(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  useEffect(() => {
    if (activeTab === 'overview') loadStats();
    if (activeTab === 'users') loadUsers();
    if (activeTab === 'submissions') loadSubmissions();
    if (activeTab === 'drive') loadDriveConfig();
    if (activeTab === 'logs') loadLogs();
  }, [activeTab, userSearch, subSearch, subCohort, subCategory, subStatus]);

  const openCreateUser = () => {
    setEditingUser(null);
    setUserErr('');
    setUserForm({ full_name: '', email: '', code: '', role: 'student', password: '' });
    setUserModalOpen(true);
  };

  const openEditUser = (u) => {
    setEditingUser(u);
    setUserErr('');
    setUserForm({ full_name: u.full_name, email: u.email, code: u.code, role: u.role, password: '' });
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setUserErr('');
    try {
      if (editingUser) {
        await portalApi.updateUser(editingUser.id, userForm);
      } else {
        await portalApi.createUser(userForm);
      }
      setUserModalOpen(false);
      await loadUsers();
      await loadStats();
    } catch (err) {
      setUserErr(err.message);
    }
  };

  const handleToggleLock = async (u) => {
    try {
      await portalApi.toggleUserStatus(u.id, u.status === 'active' ? 'locked' : 'active');
      await loadUsers();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Xóa tài khoản "${u.full_name}"?`)) return;
    try {
      await portalApi.deleteUser(u.id);
      await loadUsers();
      await loadStats();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteSubmission = async (e, sub) => {
    e.stopPropagation();
    const ok = window.confirm(
      `Xóa bài nộp "${sub.title}" (${sub.submission_code}) của sinh viên ${sub.student_name}?\n\nCác tệp báo cáo/mã nguồn trên Google Drive cũng sẽ được chuyển vào Thùng rác.`
    );
    if (!ok) return;

    setDeletingSubId(sub.id);
    setSubMsg({ type: '', text: '' });
    try {
      const res = await portalApi.deleteSubmission(sub.id);
      setSubMsg({ type: 'success', text: res.message || `Đã xóa bài nộp ${sub.submission_code}.` });
      if (activeSubmissionId === sub.id) setActiveSubmissionId(null);
      await Promise.all([loadSubmissions(), loadStats()]);
    } catch (err) {
      setSubMsg({ type: 'error', text: err.message || 'Không thể xóa bài nộp.' });
    } finally {
      setDeletingSubId(null);
    }
  };

  const handleSaveDriveJson = async () => {
    setDriveStatusMsg('');
    try {
      const parsed = JSON.parse(driveJsonText);
      const res = await portalApi.updateDriveConfig(parsed);
      setDriveStatusMsg(res.message || 'Đã lưu cấu hình.');
      await loadDriveConfig();
      await loadStats();
    } catch (err) {
      setDriveStatusMsg(`Lỗi: ${err.message}`);
    }
  };

  const handleTestDrive = async () => {
    setDriveStatusMsg('Đang kiểm tra kết nối Google Drive...');
    try {
      const res = await portalApi.testDriveConnection();
      setDriveStatusMsg(res.data?.message || 'Hoàn tất kiểm tra.');
      await loadStats();
    } catch (err) {
      setDriveStatusMsg(`Lỗi: ${err.message}`);
    }
  };

  const handleSyncDrivePeriods = async () => {
    setDriveStatusMsg('Đang đồng bộ thư mục lên Google Drive...');
    try {
      const res = await portalApi.syncDrivePeriods();
      setDriveStatusMsg(`Đã đồng bộ ${res.data?.length || 0} thư mục lớp nộp lên Google Drive.`);
      await loadDriveConfig();
      await loadStats();
    } catch (err) {
      setDriveStatusMsg(`Lỗi: ${err.message}`);
    }
  };

  const handleRetryLog = async (logId) => {
    try {
      await portalApi.retryLog(logId);
      await loadLogs();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#eef3fb]">
      <Sidebar
        user={user}
        items={NAV_ITEMS}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        unreadCount={unreadNotifCount}
        onOpenNotifications={() => setNotifOpen(true)}
        onOpenHelp={() => setHelpOpen(true)}
        onLogout={logout}
      />

      <main className="flex-1 w-full max-w-[1460px] mx-auto px-5 lg:px-8 py-7">
        <div key={activeTab} className="tvu-anim-page space-y-6">
          {/* TAB 1: TRANG CHU ADMIN */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 tvu-hero-panel p-8 lg:p-10 text-white flex flex-col justify-between gap-7">
                <div className="space-y-4">
                  <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/15 border border-white/25 text-[12px] font-bold tracking-wider uppercase">
                    QUẢN TRỊ HỆ THỐNG · KHOA CNTT
                  </span>

                  <h2 className="text-[30px] lg:text-[36px] font-extrabold leading-tight tracking-tight">
                    Hệ Thống Quản Lý Đồ Án
                  </h2>

                  <p className="text-[14.5px] text-blue-100/90 leading-relaxed max-w-xl">
                    Quản lý tài khoản, phân cấp thư mục Google Drive (Niên khóa → CoSoNganh / ChuyenNganh / TotNghiep → Lớp), theo dõi bài nộp toàn khoa và nhật ký đồng bộ.
                  </p>

                  <div className="pt-2 flex items-center gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setActiveTab('users')}
                      className="tvu-glass-chip px-4 py-2.5 rounded-xl text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span className="w-2 h-2 rounded-full bg-sky-300" />
                      Tài khoản: <strong>{stats.usersCount ?? 0}</strong>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('periods')}
                      className="tvu-glass-chip px-4 py-2.5 rounded-xl text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span className="w-2 h-2 rounded-full bg-amber-300" />
                      Lớp mở nộp: <strong>{stats.periodsCount ?? 0}</strong>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('submissions')}
                      className="tvu-glass-chip px-4 py-2.5 rounded-xl text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span className="w-2 h-2 rounded-full bg-emerald-300" />
                      Bài nộp: <strong>{stats.submissionsCount ?? 0}</strong>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3.5 flex-wrap pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('periods')}
                    className="tvu-btn-gold px-6 py-3 rounded-full text-[13.5px] font-extrabold tracking-wide uppercase cursor-pointer"
                  >
                    QUẢN LÝ ĐỢT NỘP &amp; LỚP
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('submissions')}
                    className="tvu-btn-glass px-6 py-3 rounded-full text-[13.5px] font-bold tracking-wide uppercase cursor-pointer"
                  >
                    BÀI NỘP TOÀN KHOA
                  </button>
                </div>
              </div>

              {/* Cot phai: Nhat ky hoat dong */}
              <div className="lg:col-span-5 tvu-card p-6 flex flex-col max-h-[540px]">
                <div className="flex items-center justify-center gap-2.5 pb-4 border-b border-slate-100">
                  <h3 className="text-[18px] font-extrabold text-[#1e3a8a]">Hoạt Động Mới Nhất</h3>
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 tvu-red-dot" />
                </div>

                <div className="mt-4 space-y-3 overflow-y-auto pr-1 flex-1">
                  {logs.length === 0 ? (
                    <p className="py-8 text-center text-slate-500 text-[13.5px]">Chưa có nhật ký hoạt động nào.</p>
                  ) : (
                    logs.slice(0, 6).map((l) => (
                      <div key={l.id} className="tvu-list-item p-4 flex items-start gap-3.5">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                            l.status === 'retry'
                              ? 'bg-amber-50 text-amber-600 border border-amber-200'
                              : 'bg-blue-50 text-blue-600 border border-blue-100'
                          }`}
                        >
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                            <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                          </svg>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-[13.5px] text-slate-900 leading-snug">{l.event_text}</p>
                          <p className="text-[12px] text-slate-500 mt-1">
                            Thực hiện: <strong>{l.actor_name}</strong>
                          </p>
                          <p className="text-[11.5px] font-mono text-slate-400 mt-1">
                            {formatLogTime(l.created_at)}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setActiveTab('drive')}
                    className="text-[13px] font-semibold text-slate-600 hover:text-blue-700 cursor-pointer"
                  >
                    Cấu hình Drive
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('logs')}
                    className="text-[13px] font-bold text-[#2557d6] hover:underline cursor-pointer"
                  >
                    Xem toàn bộ nhật ký →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: NGUOI DUNG */}
          {activeTab === 'users' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h2 className="text-[22px] font-extrabold text-[#1e3a8a]">Người Dùng &amp; Phân Quyền</h2>
                  <p className="text-[13.5px] text-slate-500 mt-0.5">Quản lý tài khoản Sinh viên, Giảng viên và Quản trị viên.</p>
                </div>
                <button
                  type="button"
                  onClick={openCreateUser}
                  className="tvu-btn-gold px-5 py-2.5 rounded-full text-[13px] font-extrabold cursor-pointer"
                >
                  + TẠO TÀI KHOẢN
                </button>
              </div>

              <div className="tvu-table-shell">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap bg-white">
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Tìm họ tên, email hoặc MSSV..."
                    className="w-full max-w-[360px] px-4 py-2 rounded-full border border-slate-200 bg-slate-50/70 focus:bg-white text-[13.5px]"
                  />
                  <span className="text-[13px] font-semibold text-slate-500">
                    Tổng cộng: <strong className="text-[#1e3a8a]">{users.length}</strong> tài khoản
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="tvu-table w-full text-left border-collapse">
                    <thead>
                      <tr>
                        <th>Họ tên</th>
                        <th>Email / Mã định danh</th>
                        <th>Vai trò</th>
                        <th>Trạng thái</th>
                        <th className="text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td className="font-bold text-slate-900">{u.full_name}</td>
                          <td className="text-slate-600">
                            <span>{u.email}</span>
                            {u.code ? (
                              <span className="ml-2 px-2 py-0.5 rounded-full bg-slate-100 font-mono text-[11.5px] font-semibold text-slate-700">
                                {u.code}
                              </span>
                            ) : null}
                          </td>
                          <td className="font-semibold text-slate-700">{ROLE_LABELS[u.role] || u.role}</td>
                          <td>
                            <span
                              className={`inline-block px-3 py-0.5 rounded-full border text-[12px] font-semibold ${
                                u.status === 'active'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-red-50 text-red-700 border-red-200'
                              }`}
                            >
                              {u.status === 'active' ? 'Hoạt động' : 'Tạm khóa'}
                            </span>
                          </td>
                          <td>
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditUser(u)}
                                className="tvu-btn-ghost px-3 py-1 rounded-full text-[12px] font-semibold cursor-pointer"
                              >
                                Sửa
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleLock(u)}
                                className="tvu-btn-ghost px-3 py-1 rounded-full text-[12px] font-semibold cursor-pointer"
                              >
                                {u.status === 'active' ? 'Khóa' : 'Mở khóa'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                className="tvu-btn-ghost px-3 py-1 rounded-full text-[12px] font-semibold text-red-600 hover:!border-red-300 cursor-pointer"
                              >
                                Xóa
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: DOT NOP & LOP */}
          {activeTab === 'periods' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[22px] font-extrabold text-[#1e3a8a]">Quản Lý Đợt Nộp &amp; Lớp (Google Drive)</h2>
                <p className="text-[13.5px] text-slate-500 mt-0.5">
                  Đồng bộ 2 chiều với thư mục gốc <span className="font-mono font-semibold text-slate-700">NopDoAn_DACN</span>.
                </p>
              </div>
              <ProjectPeriodsDashboard
                onChanged={loadStats}
                onOpenSubmission={(id) => setActiveSubmissionId(id)}
              />
            </div>
          )}

          {/* TAB 4: BAI NOP TOAN KHOA */}
          {activeTab === 'submissions' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h2 className="text-[22px] font-extrabold text-[#1e3a8a]">Bài Nộp Toàn Khoa</h2>
                  <p className="text-[13.5px] text-slate-500 mt-0.5">
                    Bấm <strong>Xem</strong> để mở trình đọc PDF hoặc <strong>Xóa</strong> để gỡ bài nộp đồng bộ với Google Drive.
                  </p>
                </div>
                <span className="px-3.5 py-1.5 rounded-full bg-white border border-slate-200 text-[12.5px] font-bold text-slate-700 shadow-xs">
                  Tổng: <strong className="text-[#1e3a8a] tabular-nums">{submissions.length}</strong> bài nộp
                </span>
              </div>

              {subMsg.text && (
                <div
                  className={`px-4 py-3 rounded-xl text-[13px] font-medium border flex items-center justify-between gap-3 ${
                    subMsg.type === 'error'
                      ? 'bg-red-50 border-red-200 text-red-700'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}
                >
                  <span>{subMsg.text}</span>
                  <button
                    type="button"
                    onClick={() => setSubMsg({ type: '', text: '' })}
                    className="text-[12px] font-bold opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              <div className="tvu-table-shell">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap bg-white">
                  <input
                    type="text"
                    value={subSearch}
                    onChange={(e) => setSubSearch(e.target.value)}
                    placeholder="Tìm đề tài, tên, MSSV, lớp..."
                    className="flex-1 min-w-[240px] max-w-[380px] px-4 py-2 rounded-full border border-slate-200 bg-slate-50/70 focus:bg-white text-[13.5px]"
                  />
                  <div className="flex items-center gap-2 flex-wrap">
                    <select
                      value={subCohort}
                      onChange={(e) => setSubCohort(e.target.value)}
                      className="px-3.5 py-2 rounded-full border border-slate-200 bg-white text-[13px]"
                    >
                      <option value="">Mọi niên khóa</option>
                      {COHORT_OPTIONS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.id}
                        </option>
                      ))}
                    </select>
                    <select
                      value={subCategory}
                      onChange={(e) => setSubCategory(e.target.value)}
                      className="px-3.5 py-2 rounded-full border border-slate-200 bg-white text-[13px]"
                    >
                      <option value="">Mọi loại đồ án</option>
                      <option value="DoAnCoSo">CoSoNganh</option>
                      <option value="DoAnChuyenNganh">ChuyenNganh</option>
                      <option value="KhoaLuanTotNghiep">TotNghiep</option>
                    </select>
                    <select
                      value={subStatus}
                      onChange={(e) => setSubStatus(e.target.value)}
                      className="px-3.5 py-2 rounded-full border border-slate-200 bg-white text-[13px]"
                    >
                      <option value="">Mọi trạng thái</option>
                      <option value="pending_review">Chờ nhận xét</option>
                      <option value="needs_revision">Cần chỉnh sửa</option>
                      <option value="approved">Đã duyệt</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="tvu-table w-full text-left border-collapse">
                    <thead>
                      <tr>
                        <th>Đề tài</th>
                        <th>Sinh viên</th>
                        <th>Phân cấp Drive</th>
                        <th>Trạng thái</th>
                        <th className="text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {submissions.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-slate-500">
                            Không có bài nộp phù hợp.
                          </td>
                        </tr>
                      ) : (
                        submissions.map((s) => {
                          const sm = STATUS_META[s.status] || STATUS_META.pending_review;
                          const shortCode = CATEGORY_SHORT_CODES[s.category] || s.category;
                          const isDeleting = deletingSubId === s.id;
                          return (
                            <tr
                              key={s.id}
                              onClick={() => setActiveSubmissionId(s.id)}
                              className="cursor-pointer"
                            >
                              <td>
                                <p className="font-bold text-slate-900">{s.title}</p>
                                <p className="text-[12px] font-mono text-slate-400">{s.submission_code}</p>
                              </td>
                              <td>
                                <p className="font-semibold text-slate-800">{s.student_name}</p>
                                <p className="text-[12px] font-mono text-slate-500">{s.student_code}</p>
                              </td>
                              <td className="font-mono text-[12.5px] text-slate-700">
                                {s.academic_cohort || 'NienKhoa_26-27'} / <strong className="text-[#2557d6]">{shortCode}</strong> /{' '}
                                <strong>{s.class_name || '—'}</strong>
                              </td>
                              <td>
                                <span className={`inline-block px-3 py-1 rounded-full text-[12px] font-semibold whitespace-nowrap ${sm.className}`}>
                                  {sm.label}
                                </span>
                              </td>
                              <td>
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveSubmissionId(s.id);
                                    }}
                                    className="tvu-btn-primary px-3.5 py-1.5 rounded-full text-white text-[12px] font-semibold cursor-pointer"
                                  >
                                    Xem
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isDeleting}
                                    onClick={(e) => handleDeleteSubmission(e, s)}
                                    className="tvu-btn-ghost px-3.5 py-1.5 rounded-full text-[12px] font-semibold text-red-600 hover:!border-red-300 hover:!bg-red-50 disabled:opacity-50 cursor-pointer"
                                  >
                                    {isDeleting ? 'Đang xóa...' : 'Xóa'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: CAU HINH DRIVE */}
          {activeTab === 'drive' && (
            <div className="tvu-card p-6 space-y-4">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h2 className="text-[20px] font-extrabold text-[#1e3a8a]">Cấu Hình Google Drive API</h2>
                  <p className="text-[13px] text-slate-500 mt-0.5">
                    OAuth 2.0:{' '}
                    <strong className={driveInfo?.oauthConfigured ? 'text-emerald-700' : 'text-amber-700'}>
                      {driveInfo?.oauthConfigured ? 'Đã kết nối trực tuyến' : 'Chưa cấu hình (Dự phòng cục bộ)'}
                    </strong>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTestDrive}
                    className="tvu-btn-ghost px-4 py-2 rounded-full text-[13px] font-semibold cursor-pointer"
                  >
                    Kiểm tra kết nối
                  </button>
                  <button
                    type="button"
                    onClick={handleSyncDrivePeriods}
                    className="tvu-btn-primary px-4 py-2 rounded-full text-white text-[13px] font-semibold cursor-pointer"
                  >
                    Đồng bộ thư mục lên Drive
                  </button>
                </div>
              </div>

              {driveStatusMsg && (
                <div className="px-4 py-3 rounded-xl bg-blue-50 border border-blue-200 text-[13px] font-medium text-blue-800">
                  {driveStatusMsg}
                </div>
              )}

              <textarea
                rows={14}
                value={driveJsonText}
                onChange={(e) => setDriveJsonText(e.target.value)}
                className="w-full p-4 rounded-xl border border-slate-200 font-mono text-[12.5px] bg-slate-50 text-slate-800"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveDriveJson}
                  className="tvu-btn-gold px-5 py-2.5 rounded-full text-[13px] font-extrabold cursor-pointer"
                >
                  LƯU CẤU HÌNH
                </button>
              </div>
            </div>
          )}

          {/* TAB 6: NHAT KY */}
          {activeTab === 'logs' && (
            <div className="space-y-4">
              <h2 className="text-[22px] font-extrabold text-[#1e3a8a]">Nhật Ký Hệ Thống</h2>
              <div className="tvu-table-shell">
                <div className="overflow-x-auto">
                  <table className="tvu-table w-full text-left border-collapse">
                    <thead>
                      <tr>
                        <th>Thời gian</th>
                        <th>Sự kiện</th>
                        <th>Người thực hiện</th>
                        <th className="text-right">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logs.map((l) => (
                        <tr key={l.id}>
                          <td className="font-mono text-[12.5px] text-slate-500 whitespace-nowrap">
                            {formatLogTime(l.created_at)}
                          </td>
                          <td className="font-medium text-slate-900">{l.event_text}</td>
                          <td className="text-slate-600 whitespace-nowrap">{l.actor_name}</td>
                          <td className="text-right whitespace-nowrap">
                            {l.status === 'retry' ? (
                              <button
                                type="button"
                                onClick={() => handleRetryLog(l.id)}
                                className="px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[12px] font-semibold cursor-pointer"
                              >
                                Thử lại
                              </button>
                            ) : (
                              <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[12px] font-semibold">
                                Thành công
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {userModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4" onClick={() => setUserModalOpen(false)}>
          <div className="w-full max-w-[460px] bg-white rounded-2xl shadow-2xl border border-slate-100 p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-[17px] font-extrabold text-[#1e3a8a] mb-4">
              {editingUser ? 'Cập Nhật Tài Khoản' : 'Tạo Tài Khoản Mới'}
            </h3>
            {userErr && <p className="mb-3 text-[13px] text-red-600 bg-red-50 p-3 rounded-xl">{userErr}</p>}
            <form onSubmit={handleSaveUser} className="space-y-3.5 text-[13.5px]">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Họ và tên *</label>
                <input
                  type="text"
                  required
                  value={userForm.full_name}
                  onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={userForm.email}
                  onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">MSSV / Mã GV *</label>
                  <input
                    type="text"
                    required
                    value={userForm.code}
                    onChange={(e) => setUserForm({ ...userForm, code: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vai trò</label>
                  <select
                    value={userForm.role}
                    onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="student">Sinh viên</option>
                    <option value="teacher">Giảng viên</option>
                    <option value="admin">Quản trị viên</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {editingUser ? 'Mật khẩu mới (để trống nếu giữ nguyên)' : 'Mật khẩu (mặc định: 123456)'}
                </label>
                <input
                  type="password"
                  value={userForm.password}
                  onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="tvu-btn-ghost px-4 py-2 rounded-full font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="tvu-btn-primary px-5 py-2 rounded-full text-white font-semibold cursor-pointer"
                >
                  Lưu tài khoản
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <NotificationModal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        onUnreadChange={setUnreadNotifCount}
        onOpenRelated={(item) => {
          if (item.related_id) setActiveSubmissionId(item.related_id);
        }}
      />

      <HelpCenterModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      <PdfReviewWorkspace
        submissionId={activeSubmissionId}
        canReview={true}
        onClose={() => setActiveSubmissionId(null)}
        onUpdated={() => {
          loadStats();
          if (activeTab === 'submissions') loadSubmissions();
        }}
      />
    </div>
  );
}