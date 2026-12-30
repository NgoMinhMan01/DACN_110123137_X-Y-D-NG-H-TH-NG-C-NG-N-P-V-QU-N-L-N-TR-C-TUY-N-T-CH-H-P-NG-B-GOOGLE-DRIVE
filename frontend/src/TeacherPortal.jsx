import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from './context/AuthContext';
import { portalApi } from './api/portalApi';
import Sidebar from './components/Sidebar';
import NotificationModal from './components/NotificationModal';
import PdfReviewWorkspace from './components/PdfReviewWorkspace';
import HelpCenterModal from './components/HelpCenterModal';

const NAV_ITEMS = [
  { id: 'overview', label: 'Trang chủ', icon: 'home' },
  {
    id: 'group_review',
    label: 'Duyệt đồ án',
    icon: 'list',
    children: [
      { id: 'submissions', label: 'Bài nộp cần duyệt', icon: 'submission' },
      { id: 'notes', label: 'Nhận xét đã ghi', icon: 'note' }
    ]
  },
  { id: 'documents', label: 'Kho tài liệu', icon: 'folder' }
];

const CATEGORY_META = {
  DoAnCoSo: { code: 'CoSoNganh', label: 'Cơ sở ngành', pill: 'bg-sky-50 text-sky-700 border-sky-200' },
  DoAnChuyenNganh: { code: 'ChuyenNganh', label: 'Chuyên ngành', pill: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  KhoaLuanTotNghiep: { code: 'TotNghiep', label: 'Tốt nghiệp', pill: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
};

const STATUS_BADGE = {
  draft: { label: 'Bản nháp', cls: 'bg-slate-100 text-slate-600 border-slate-200', dot: 'bg-slate-400' },
  pending_review: { label: 'Chờ nhận xét', cls: 'bg-amber-50 text-amber-800 border-amber-200', dot: 'bg-amber-500' },
  needs_revision: { label: 'Cần chỉnh sửa', cls: 'bg-orange-50 text-orange-800 border-orange-200', dot: 'bg-orange-500' },
  approved: { label: 'Đã duyệt', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200', dot: 'bg-emerald-500' }
};

function splitDateTime(str = '') {
  if (!str) return { date: '—', time: '' };
  const clean = String(str).replace('T', ' ').slice(0, 19);
  const [dPart, tPart = ''] = clean.split(' ');
  const parts = dPart.split('-');
  const date = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dPart;
  return { date, time: tPart.slice(0, 5) };
}

export default function TeacherPortal() {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState({ assignedCount: 0, pendingCount: 0, reviewedCount: 0 });
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  const [submissions, setSubmissions] = useState([]);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [downloadingKey, setDownloadingKey] = useState('');

  const [notes, setNotes] = useState([]);

  const [documents, setDocuments] = useState([]);
  const [docCategory, setDocCategory] = useState('KhoaLuanTotNghiep');
  const [docSearch, setDocSearch] = useState('');
  const [docType, setDocType] = useState('');
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docFile, setDocFile] = useState(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const [notifOpen, setNotifOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [activeSubmissionId, setActiveSubmissionId] = useState(null);

  const loadStats = async () => {
    try {
      const [statsRes, notifRes] = await Promise.all([
        portalApi.getStats(),
        portalApi.getNotifications('unread')
      ]);
      setStats(statsRes.data || {});
      setUnreadNotifCount(notifRes.unreadCount ?? 0);
    } catch (err) {
      console.error(err);
    }
  };

  const loadSubmissions = async () => {
    try {
      const res = await portalApi.getSubmissions({
        q: search,
        category: categoryFilter,
        status: statusFilter
      });
      setSubmissions(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadNotes = async () => {
    try {
      const res = await portalApi.getMyNotes();
      setNotes(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadDocuments = async () => {
    try {
      const res = await portalApi.getDocuments({
        category: docCategory,
        q: docSearch,
        type: docType
      });
      setDocuments(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadStats();
    loadSubmissions();
  }, []);

  useEffect(() => {
    if (activeTab === 'overview') {
      loadStats();
      loadSubmissions();
    }
    if (activeTab === 'submissions') loadSubmissions();
    if (activeTab === 'notes') loadNotes();
    if (activeTab === 'documents') loadDocuments();
  }, [activeTab, search, categoryFilter, statusFilter, docCategory, docSearch, docType]);

  const pendingBadgeCount = useMemo(
    () => submissions.filter((s) => s.status === 'pending_review').length,
    [submissions]
  );
  const reviewedBadgeCount = useMemo(
    () => submissions.filter((s) => s.status === 'approved' || s.status === 'needs_revision').length,
    [submissions]
  );

  const handleDownloadFile = async (e, item, type) => {
    e.stopPropagation();
    const key = `${item.id}-${type}`;
    setDownloadingKey(key);
    try {
      if (typeof portalApi.createDownloadTicket === 'function') {
        const res = await portalApi.createDownloadTicket(item.id, type);
        const url = res.data?.downloadUrl;
        if (url) {
          const a = document.createElement('a');
          a.href = url;
          a.download = res.data?.fileName || '';
          document.body.appendChild(a);
          a.click();
          a.remove();
          return;
        }
      }
      const fallbackUrl = type === 'report' ? item.report_drive_url : item.source_drive_url;
      if (fallbackUrl) {
        window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
      } else {
        alert(type === 'report' ? 'Bài nộp chưa đính kèm báo cáo.' : 'Bài nộp chưa đính kèm mã nguồn.');
      }
    } catch (err) {
      const fallbackUrl = type === 'report' ? item.report_drive_url : item.source_drive_url;
      if (fallbackUrl) {
        window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
      } else {
        alert(err.message || 'Không thể tải tệp về máy.');
      }
    } finally {
      setDownloadingKey('');
    }
  };

  const handleUploadDoc = async (e) => {
    e.preventDefault();
    if (!docFile) {
      alert('Vui lòng chọn tệp tài liệu.');
      return;
    }
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.append('title', docTitle.trim() || docFile.name);
      fd.append('category', docCategory);
      fd.append('file', docFile);
      await portalApi.uploadDocument(fd);
      setDocModalOpen(false);
      setDocTitle('');
      setDocFile(null);
      await loadDocuments();
    } catch (err) {
      alert(err.message || 'Không thể tải tài liệu lên.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleDeleteDoc = async (docId) => {
    if (!window.confirm('Xóa tài liệu mẫu này?')) return;
    try {
      await portalApi.deleteDocument(docId);
      await loadDocuments();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteNote = async (noteId) => {
    if (!window.confirm('Xóa nhận xét này?')) return;
    try {
      await portalApi.deleteReviewNote(noteId);
      await loadNotes();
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
          {/* TAB 1: TRANG CHU (Bo cuc 2 cot giong clip: Trai Hero + nut Vang/Kinh, Phai The trang Danh sach moi) */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Ben trai: Hero Panel */}
              <div className="lg:col-span-7 tvu-hero-panel p-8 lg:p-10 text-white flex flex-col justify-between gap-7">
                <div className="space-y-4">
                  <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/15 border border-white/25 text-[12px] font-bold tracking-wider uppercase">
                    GIẢNG VIÊN HƯỚNG DẪN · {user?.code}
                  </span>

                  <h2 className="text-[30px] lg:text-[36px] font-extrabold leading-tight tracking-tight">
                    Hệ Thống Duyệt &amp; Nhận Xét Đồ Án
                  </h2>

                  <p className="text-[14.5px] text-blue-100/90 leading-relaxed max-w-xl">
                    Xin chào <strong>{user?.full_name}</strong>. Đọc trực tiếp báo cáo PDF toàn màn hình, ghi chú theo từng trang, tải mã nguồn và phản hồi nhanh chóng cho sinh viên trên một hệ thống thống nhất.
                  </p>

                  {/* 3 The kinh mo giong clip */}
                  <div className="pt-2 flex items-center gap-3 flex-wrap">
                    <div className="tvu-glass-chip px-4 py-2.5 rounded-xl text-[13px] font-semibold inline-flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-amber-300" />
                      Được giao: <strong>{stats.assignedCount ?? 0}</strong> bài
                    </div>
                    <div className="tvu-glass-chip px-4 py-2.5 rounded-xl text-[13px] font-semibold inline-flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-sky-300" />
                      Chờ duyệt: <strong>{stats.pendingCount ?? 0}</strong> bài
                    </div>
                    <div className="tvu-glass-chip px-4 py-2.5 rounded-xl text-[13px] font-semibold inline-flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-300" />
                      Đã nhận xét: <strong>{stats.reviewedCount ?? 0}</strong> bài
                    </div>
                  </div>
                </div>

                {/* 2 Nut CTA: Vang cam + Kinh mo vien trang */}
                <div className="flex items-center gap-3.5 flex-wrap pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('');
                      setActiveTab('submissions');
                    }}
                    className="tvu-btn-gold px-6 py-3 rounded-full text-[13.5px] font-extrabold tracking-wide uppercase cursor-pointer"
                  >
                    BÀI NỘP CẦN DUYỆT
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('documents')}
                    className="tvu-btn-glass px-6 py-3 rounded-full text-[13.5px] font-bold tracking-wide uppercase cursor-pointer"
                  >
                    KHO TÀI LIỆU MẪU
                  </button>
                </div>
              </div>

              {/* Ben phai: The trang noi giong "Thong Bao Moi Nhat" */}
              <div className="lg:col-span-5 tvu-card p-6 flex flex-col max-h-[540px]">
                <div className="flex items-center justify-center gap-2.5 pb-4 border-b border-slate-100">
                  <h3 className="text-[18px] font-extrabold text-[#1e3a8a]">Bài Nộp Mới Nhất</h3>
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 tvu-red-dot" />
                </div>

                <div className="mt-4 space-y-3 overflow-y-auto pr-1 flex-1">
                  {submissions.length === 0 ? (
                    <div className="p-6 text-center text-slate-500 text-[13.5px]">
                      Chưa có bài nộp nào được phân công.
                    </div>
                  ) : (
                    submissions.slice(0, 6).map((s) => {
                      const dt = splitDateTime(s.created_at);
                      const st = STATUS_BADGE[s.status] || STATUS_BADGE.pending_review;
                      const cat = CATEGORY_META[s.category] || { code: s.category };
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setActiveSubmissionId(s.id)}
                          className="tvu-list-item w-full text-left p-4 flex items-start gap-3.5 cursor-pointer"
                        >
                          <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-100 text-red-500 flex items-center justify-center shrink-0 mt-0.5">
                            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                              <polyline points="14 2 14 8 20 8" />
                            </svg>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-bold text-[14px] text-slate-900 truncate">{s.title}</p>
                              <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold shrink-0 ${st.cls}`}>
                                {st.label}
                              </span>
                            </div>
                            <p className="text-[12.5px] text-slate-600 mt-1 truncate">
                              SV: <strong>{s.student_name}</strong> ({s.student_code}) · {cat.code}
                              {s.class_name ? ` / ${s.class_name}` : ''}
                            </p>
                            <p className="text-[11.5px] font-mono text-slate-400 mt-1.5">
                              Nộp lúc: {dt.date} {dt.time} · {s.submission_code}
                            </p>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="pt-3 mt-3 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setActiveTab('submissions')}
                    className="text-[13px] font-bold text-[#2557d6] hover:underline cursor-pointer"
                  >
                    Xem toàn bộ danh sách →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: BAI NOP CAN DUYET */}
          {activeTab === 'submissions' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h2 className="text-[22px] font-extrabold text-[#1e3a8a]">Bài Nộp Cần Duyệt</h2>
                  <p className="text-[13.5px] text-slate-500 mt-0.5">
                    Chọn bài nộp để đọc PDF toàn màn hình, hoặc bấm <strong>Tải PDF / ZIP</strong> để lưu trực tiếp về máy.
                  </p>
                </div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="px-3.5 py-1.5 rounded-full bg-white border border-amber-200 text-amber-800 text-[12.5px] font-bold shadow-xs">
                    Chờ nhận xét: {pendingBadgeCount}
                  </span>
                  <span className="px-3.5 py-1.5 rounded-full bg-white border border-emerald-200 text-emerald-800 text-[12.5px] font-bold shadow-xs">
                    Đã nhận xét: {reviewedBadgeCount}
                  </span>
                </div>
              </div>

              <div className="tvu-table-shell">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap bg-white">
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Tìm theo đề tài, mã bài, lớp, tên hoặc MSSV..."
                    className="flex-1 min-w-[260px] max-w-[440px] px-4 py-2 rounded-full border border-slate-200 bg-slate-50/70 focus:bg-white text-[13.5px]"
                  />
                  <div className="flex items-center gap-2 flex-wrap">
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="px-4 py-2 rounded-full border border-slate-200 bg-white text-[13px] font-medium"
                    >
                      <option value="">Tất cả loại đồ án</option>
                      <option value="DoAnCoSo">CoSoNganh</option>
                      <option value="DoAnChuyenNganh">ChuyenNganh</option>
                      <option value="KhoaLuanTotNghiep">TotNghiep</option>
                    </select>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="px-4 py-2 rounded-full border border-slate-200 bg-white text-[13px] font-medium"
                    >
                      <option value="">Mọi trạng thái</option>
                      <option value="pending_review">Chờ nhận xét</option>
                      <option value="needs_revision">Cần chỉnh sửa</option>
                      <option value="approved">Đã duyệt</option>
                    </select>
                    {(search || categoryFilter || statusFilter) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearch('');
                          setCategoryFilter('');
                          setStatusFilter('');
                        }}
                        className="tvu-btn-ghost px-3.5 py-2 rounded-full text-[12.5px] font-semibold cursor-pointer"
                      >
                        Xóa lọc
                      </button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="tvu-table w-full text-left border-collapse">
                    <thead>
                      <tr>
                        <th>Đề tài &amp; Mã nộp</th>
                        <th>Sinh viên</th>
                        <th>Phân cấp Drive</th>
                        <th>Thời gian nộp</th>
                        <th>Trạng thái</th>
                        <th className="text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {submissions.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-slate-500">
                            Không có bài nộp nào phù hợp.
                          </td>
                        </tr>
                      ) : (
                        submissions.map((item) => {
                          const st = STATUS_BADGE[item.status] || STATUS_BADGE.pending_review;
                          const cat = CATEGORY_META[item.category] || {
                            code: item.category || 'Khác',
                            pill: 'bg-slate-100 text-slate-700 border-slate-200'
                          };
                          const dt = splitDateTime(item.created_at);
                          const hasReport = Boolean(item.report_drive_id || item.report_drive_url);
                          const hasSource = Boolean(item.source_drive_id || item.source_drive_url);

                          return (
                            <tr
                              key={item.id}
                              onClick={() => setActiveSubmissionId(item.id)}
                              className="cursor-pointer"
                            >
                              <td>
                                <p className="font-bold text-slate-900">{item.title}</p>
                                <p className="text-[12px] font-mono text-slate-400 mt-0.5">{item.submission_code}</p>
                              </td>
                              <td>
                                <p className="font-semibold text-slate-800">{item.student_name}</p>
                                <p className="text-[12px] font-mono text-slate-500">{item.student_code}</p>
                              </td>
                              <td>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={`px-2.5 py-0.5 rounded-full border font-mono text-[11.5px] font-semibold ${cat.pill}`}>
                                    {cat.code}
                                  </span>
                                  {item.class_name && (
                                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 font-mono text-[11.5px] font-bold text-slate-700">
                                      {item.class_name}
                                    </span>
                                  )}
                                  {item.academic_cohort && (
                                    <span className="font-mono text-[11.5px] text-slate-400">{item.academic_cohort}</span>
                                  )}
                                </div>
                              </td>
                              <td className="font-mono text-[12.5px] text-slate-600 whitespace-nowrap">
                                {dt.date} <span className="text-slate-400">{dt.time}</span>
                              </td>
                              <td>
                                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[12px] font-semibold whitespace-nowrap ${st.cls}`}>
                                  <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                                  {st.label}
                                </span>
                              </td>
                              <td>
                                <div className="flex items-center justify-end gap-1.5">
                                  {hasReport && (
                                    <button
                                      type="button"
                                      disabled={downloadingKey === `${item.id}-report`}
                                      onClick={(e) => handleDownloadFile(e, item, 'report')}
                                      className="tvu-btn-ghost px-3 py-1.5 rounded-full text-[12px] font-semibold cursor-pointer"
                                    >
                                      {downloadingKey === `${item.id}-report` ? '...' : 'Tải PDF'}
                                    </button>
                                  )}
                                  {hasSource && (
                                    <button
                                      type="button"
                                      disabled={downloadingKey === `${item.id}-source`}
                                      onClick={(e) => handleDownloadFile(e, item, 'source')}
                                      className="tvu-btn-ghost px-3 py-1.5 rounded-full text-[12px] font-mono font-semibold cursor-pointer"
                                    >
                                      {downloadingKey === `${item.id}-source` ? '...' : 'ZIP'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveSubmissionId(item.id);
                                    }}
                                    className="tvu-btn-primary px-4 py-1.5 rounded-full text-white text-[12.5px] font-semibold cursor-pointer whitespace-nowrap"
                                  >
                                    Đọc &amp; nhận xét →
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

          {/* TAB 3: NHAN XET DA GHI */}
          {activeTab === 'notes' && (
            <div className="tvu-card p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-[20px] font-extrabold text-[#1e3a8a]">Nhận Xét Đã Ghi</h2>
                  <p className="text-[13px] text-slate-500 mt-0.5">Toàn bộ ghi chú góp ý theo từng trang cho sinh viên.</p>
                </div>
              </div>

              {notes.length === 0 ? (
                <p className="py-8 text-center text-slate-500 text-[13.5px]">Chưa có ghi chú nhận xét nào.</p>
              ) : (
                <div className="space-y-3">
                  {notes.map((n) => (
                    <div key={n.id} className="tvu-list-item p-4 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-[14.5px] text-slate-900">
                            {n.submission_title || `Bài nộp #${n.submission_id}`}
                          </span>
                          {n.submission_code && (
                            <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-mono text-[11.5px] font-bold">
                              {n.submission_code}
                            </span>
                          )}
                          <span className="px-2.5 py-0.5 rounded-full bg-white border border-blue-200 text-[12px] font-semibold text-blue-700">
                            {n.location_label || `Trang ${n.page_number}`}
                          </span>
                        </div>
                        <p className="mt-2 text-[13.5px] text-slate-700 whitespace-pre-wrap">{n.content}</p>
                        <p className="mt-1.5 font-mono text-[11.5px] text-slate-400">{n.created_at}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveSubmissionId(n.submission_id)}
                          className="tvu-btn-primary px-3.5 py-1.5 rounded-full text-white text-[12.5px] font-semibold cursor-pointer"
                        >
                          Mở bài →
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(n.id)}
                          className="tvu-btn-ghost px-3 py-1.5 rounded-full text-[12.5px] font-semibold text-red-600 hover:!border-red-300 hover:!bg-red-50 cursor-pointer"
                        >
                          Xóa
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: KHO TAI LIEU */}
          {activeTab === 'documents' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h2 className="text-[22px] font-extrabold text-[#1e3a8a]">Kho Tài Liệu &amp; Biểu Mẫu</h2>
                  <p className="text-[13.5px] text-slate-500 mt-0.5">Quản lý biểu mẫu báo cáo theo từng nhóm đồ án.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setDocModalOpen(true)}
                  className="tvu-btn-gold px-5 py-2.5 rounded-full text-[13px] font-extrabold cursor-pointer"
                >
                  + TẢI TỆP MẪU MỚI
                </button>
              </div>

              <div className="tvu-table-shell">
                <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap bg-white">
                  <div className="flex items-center gap-2 flex-wrap">
                    {[
                      { id: 'KhoaLuanTotNghiep', label: 'Đồ án tốt nghiệp' },
                      { id: 'DoAnCoSo', label: 'Đồ án cơ sở ngành' },
                      { id: 'DoAnChuyenNganh', label: 'Đồ án chuyên ngành' }
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDocCategory(t.id)}
                        className={`px-4 py-2 rounded-full text-[13px] font-bold transition-all cursor-pointer ${
                          docCategory === t.id
                            ? 'bg-[#2557d6] text-white shadow-sm'
                            : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={docSearch}
                      onChange={(e) => setDocSearch(e.target.value)}
                      placeholder="Tìm tên tệp..."
                      className="w-[210px] px-3.5 py-2 rounded-full border border-slate-200 text-[13px]"
                    />
                    <select
                      value={docType}
                      onChange={(e) => setDocType(e.target.value)}
                      className="px-3.5 py-2 rounded-full border border-slate-200 bg-white text-[13px]"
                    >
                      <option value="">Mọi định dạng</option>
                      <option value="pdf">PDF</option>
                      <option value="doc">Word</option>
                      <option value="zip">Nén (ZIP/RAR)</option>
                    </select>
                  </div>
                </div>

                {documents.length === 0 ? (
                  <div className="p-10 text-center text-slate-500 text-[13.5px]">
                    Chưa có tệp mẫu nào trong danh mục này.
                  </div>
                ) : (
                  <table className="tvu-table w-full text-left border-collapse">
                    <thead>
                      <tr>
                        <th>Tên tài liệu</th>
                        <th>Định dạng</th>
                        <th>Ngày tải lên</th>
                        <th className="text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {documents.map((d) => {
                        const dt = splitDateTime(d.created_at);
                        const link = d.file_url || d.drive_url || d.web_view_link;
                        return (
                          <tr key={d.id}>
                            <td className="font-bold text-slate-900">{d.title || d.file_name || d.name}</td>
                            <td className="font-mono text-[12px] text-slate-600 uppercase">{d.file_type || 'FILE'}</td>
                            <td className="font-mono text-[12.5px] text-slate-500">{dt.date}</td>
                            <td className="text-right">
                              <div className="flex items-center justify-end gap-2">
                                {link && (
                                  <a
                                    href={link}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="tvu-btn-ghost px-3.5 py-1.5 rounded-full text-[12px] font-semibold"
                                  >
                                    Mở tệp
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDoc(d.id)}
                                  className="tvu-btn-ghost px-3.5 py-1.5 rounded-full text-[12px] font-semibold text-red-600 hover:!border-red-300 cursor-pointer"
                                >
                                  Xóa
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {docModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setDocModalOpen(false)}
        >
          <div
            className="w-full max-w-[460px] bg-white rounded-2xl shadow-2xl border border-slate-100 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[17px] font-extrabold text-[#1e3a8a] mb-4">Tải Tệp Mẫu Mới</h3>
            <form onSubmit={handleUploadDoc} className="space-y-3.5 text-[13.5px]">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tên hiển thị</label>
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="Ví dụ: Mẫu báo cáo đồ án 2026"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Chọn tệp *</label>
                <input
                  type="file"
                  required
                  onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                  className="w-full text-[13px] text-slate-600"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDocModalOpen(false)}
                  className="tvu-btn-ghost px-4 py-2 rounded-full font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={uploadingDoc}
                  className="tvu-btn-primary px-5 py-2 rounded-full text-white font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {uploadingDoc ? 'Đang tải...' : 'Tải lên'}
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
          loadSubmissions();
          if (activeTab === 'notes') loadNotes();
        }}
      />
    </div>
  );
}