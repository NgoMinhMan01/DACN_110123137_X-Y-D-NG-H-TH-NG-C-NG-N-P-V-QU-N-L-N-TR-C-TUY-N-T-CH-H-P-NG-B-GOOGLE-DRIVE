import React, { useEffect, useMemo, useState } from 'react';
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

const NAV_ITEMS = [
  { id: 'overview', label: 'Trang chủ', icon: 'home' },
  {
    id: 'group_project',
    label: 'Đồ án',
    icon: 'folder',
    children: [
      { id: 'submit', label: 'Nộp đồ án trực tuyến', icon: 'upload' },
      { id: 'history', label: 'Lịch sử bài nộp', icon: 'history' }
    ]
  },
  { id: 'feedback', label: 'Nhận xét từ GV', icon: 'feedback' }
];

export default function StudentPortal() {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [stats, setStats] = useState({
    submittedCount: 0,
    draftCount: 0,
    unreadNotesCount: 0,
    unreadNotificationsCount: 0
  });
  const [periods, setPeriods] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [drafts, setDrafts] = useState([]);
  const [studentNotes, setStudentNotes] = useState([]);
  const [showDrafts, setShowDrafts] = useState(false);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [editingDraftId, setEditingDraftId] = useState(null);
  const [academicCohort, setAcademicCohort] = useState('NienKhoa_26-27');
  const [customCohort, setCustomCohort] = useState('');
  const [category, setCategory] = useState('DoAnCoSo');
  const [className, setClassName] = useState('DA23TTA');
  const [customClassName, setCustomClassName] = useState('');
  const [title, setTitle] = useState('');
  const [reportFile, setReportFile] = useState(null);
  const [sourceFile, setSourceFile] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [formMsg, setFormMsg] = useState({ type: '', text: '' });

  const [notifOpen, setNotifOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [activeSubmissionId, setActiveSubmissionId] = useState(null);

  const cohortList = useMemo(() => {
    const map = new Map();
    COHORT_OPTIONS.forEach((c) => map.set(c.id, c.label));
    periods.forEach((p) => {
      if (p.academic_cohort && !map.has(p.academic_cohort)) {
        map.set(p.academic_cohort, p.academic_cohort);
      }
    });
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [periods]);

  const effectiveCohort = academicCohort === '__custom__' ? customCohort.trim() : academicCohort;

  const classOptions = useMemo(() => {
    const adminClasses = periods
      .filter((p) => p.academic_cohort === effectiveCohort && p.category === category && p.class_name)
      .map((p) => p.class_name.toUpperCase());

    const fallbackCohort = COHORT_OPTIONS.find((c) => c.id === effectiveCohort);
    return Array.from(new Set([...adminClasses, ...(fallbackCohort?.classes || ['DA23TTA', 'DA23TTB', 'DA23TTC', 'DA23TTD'])]));
  }, [periods, effectiveCohort, category]);

  const effectiveClass = className === '__custom__' ? customClassName.trim().toUpperCase() : className;

  const matchedPeriod = useMemo(() => {
    return periods.find(
      (p) =>
        p.academic_cohort === effectiveCohort &&
        p.category === category &&
        String(p.class_name || '').toUpperCase() === effectiveClass
    );
  }, [periods, effectiveCohort, category, effectiveClass]);

  const loadBaseData = async () => {
    try {
      const [statsRes, periodsRes, notesRes] = await Promise.all([
        portalApi.getStats(),
        portalApi.getPeriods({ status: 'open' }),
        portalApi.getStudentNotes().catch(() => ({ data: [] }))
      ]);
      setStats(statsRes.data || {});
      setPeriods(periodsRes.data || []);
      setStudentNotes(notesRes.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadHistory = async () => {
    try {
      const [subRes, draftRes] = await Promise.all([
        portalApi.getSubmissions({ q: search, category: categoryFilter, status: statusFilter }),
        portalApi.getSubmissions({ onlyDrafts: 'true' })
      ]);
      setSubmissions(subRes.data || []);
      setDrafts(draftRes.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const loadFeedback = async () => {
    try {
      const res = await portalApi.getStudentNotes();
      setStudentNotes(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadBaseData();
  }, []);

  useEffect(() => {
    if (className !== '__custom__' && classOptions.length > 0 && !classOptions.includes(className)) {
      setClassName(classOptions[0]);
    }
  }, [classOptions]);

  useEffect(() => {
    if (activeTab === 'history') loadHistory();
    if (activeTab === 'feedback') loadFeedback();
    if (activeTab === 'overview') loadBaseData();
  }, [activeTab, search, categoryFilter, statusFilter]);

  const handleCohortChange = (nextCohort) => {
    setAcademicCohort(nextCohort);
    if (nextCohort === '__custom__') {
      setClassName('__custom__');
      return;
    }
    setCustomClassName('');
    setClassName('');
  };

  const resetForm = () => {
    setEditingDraftId(null);
    setTitle('');
    setReportFile(null);
    setSourceFile(null);
    setUploadProgress(0);
  };

  const handleSubmitForm = async (saveAsDraft = false) => {
    setFormMsg({ type: '', text: '' });
    if (!effectiveCohort) {
      setFormMsg({ type: 'error', text: 'Vui lòng chọn hoặc nhập Niên khóa.' });
      return;
    }
    if (!effectiveClass) {
      setFormMsg({ type: 'error', text: 'Vui lòng chọn hoặc nhập Lớp.' });
      return;
    }
    if (!title.trim()) {
      setFormMsg({ type: 'error', text: 'Vui lòng nhập Tên đề tài.' });
      return;
    }

    const fd = new FormData();
    fd.append('academic_cohort', effectiveCohort);
    fd.append('category', category);
    fd.append('class_name', effectiveClass);
    fd.append('period_id', matchedPeriod ? matchedPeriod.id : '');
    fd.append('title', title.trim());
    fd.append('status', saveAsDraft ? 'draft' : 'pending_review');
    if (reportFile) fd.append('report', reportFile);
    if (sourceFile) fd.append('source', sourceFile);

    setSubmitting(true);
    setUploadProgress(5);
    try {
      const onProg = (e) => {
        if (e.total) setUploadProgress(Math.round((e.loaded * 100) / e.total));
      };
      if (editingDraftId) {
        await portalApi.updateSubmission(editingDraftId, fd, onProg);
      } else {
        await portalApi.createSubmission(fd, onProg);
      }

      setFormMsg({
        type: 'success',
        text: saveAsDraft
          ? 'Đã lưu bản nháp thành công.'
          : `Đã tải bài nộp lên Google Drive: NopDoAn_DACN / ${effectiveCohort} / ${CATEGORY_SHORT_CODES[category]} / ${effectiveClass}.`
      });
      resetForm();
      await loadBaseData();
      if (!saveAsDraft) {
        setTimeout(() => setActiveTab('history'), 900);
      }
    } catch (err) {
      setFormMsg({ type: 'error', text: err.message || 'Lỗi khi gửi bài nộp.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditDraft = (d) => {
    setEditingDraftId(d.id);
    setTitle(d.title || '');
    if (d.category) setCategory(d.category);

    const savedCohort = d.academic_cohort || 'NienKhoa_26-27';
    if (cohortList.some((c) => c.id === savedCohort)) {
      setAcademicCohort(savedCohort);
    } else {
      setAcademicCohort('__custom__');
      setCustomCohort(savedCohort);
    }
    if (d.class_name) setClassName(d.class_name.toUpperCase());

    setFormMsg({ type: '', text: '' });
    setActiveTab('submit');
  };

  const handleDeleteDraft = async (id) => {
    if (!window.confirm('Xóa bản nháp này?')) return;
    try {
      await portalApi.deleteSubmission(id);
      await loadHistory();
      await loadBaseData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleMarkNoteRead = async (noteId) => {
    try {
      await portalApi.markNoteRead(noteId);
      await loadFeedback();
      await loadBaseData();
    } catch (err) {
      console.error(err);
    }
  };

  const catFolder = CATEGORY_SHORT_CODES[category] || category;

  return (
    <div className="min-h-screen flex flex-col bg-[#eef3fb]">
      <Sidebar
        user={user}
        items={NAV_ITEMS}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setShowDrafts(false);
          setActiveTab(tab);
        }}
        unreadCount={stats.unreadNotificationsCount || 0}
        onOpenNotifications={() => setNotifOpen(true)}
        onOpenHelp={() => setHelpOpen(true)}
        onLogout={logout}
      />

      <main className="flex-1 w-full max-w-[1460px] mx-auto px-5 lg:px-8 py-7">
        <div key={activeTab} className="tvu-anim-page space-y-6">
          {/* TAB 1: TRANG CHU SINH VIEN (Bo cuc 2 cot giong clip) */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 tvu-hero-panel p-8 lg:p-10 text-white flex flex-col justify-between gap-7">
                <div className="space-y-4">
                  <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/15 border border-white/25 text-[12px] font-bold tracking-wider uppercase">
                    SINH VIÊN · MSSV {user?.code}
                  </span>

                  <h2 className="text-[30px] lg:text-[36px] font-extrabold leading-tight tracking-tight">
                    Hệ Thống Nộp Đồ Án Trực Tuyến
                  </h2>

                  <p className="text-[14.5px] text-blue-100/90 leading-relaxed max-w-xl">
                    Xin chào <strong>{user?.full_name}</strong>. Nộp báo cáo PDF/Word (tối đa 100 MB), gói mã nguồn nén (tối đa 500 MB) và theo dõi nhận xét theo từng trang từ giảng viên hướng dẫn.
                  </p>

                  <div className="pt-2 flex items-center gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setActiveTab('history')}
                      className="tvu-glass-chip px-4 py-2.5 rounded-xl text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span className="w-2 h-2 rounded-full bg-emerald-300" />
                      Đã nộp: <strong>{stats.submittedCount ?? 0}</strong> bài
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowDrafts(true);
                        setActiveTab('history');
                      }}
                      className="tvu-glass-chip px-4 py-2.5 rounded-xl text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span className="w-2 h-2 rounded-full bg-amber-300" />
                      Bản nháp: <strong>{stats.draftCount ?? 0}</strong>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('feedback')}
                      className="tvu-glass-chip px-4 py-2.5 rounded-xl text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span className="w-2 h-2 rounded-full bg-sky-300" />
                      Nhận xét mới: <strong>{stats.unreadNotesCount ?? 0}</strong>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3.5 flex-wrap pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setActiveTab('submit');
                    }}
                    className="tvu-btn-gold px-6 py-3 rounded-full text-[13.5px] font-extrabold tracking-wide uppercase cursor-pointer"
                  >
                    + NỘP ĐỒ ÁN NGAY
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('history')}
                    className="tvu-btn-glass px-6 py-3 rounded-full text-[13.5px] font-bold tracking-wide uppercase cursor-pointer"
                  >
                    LỊCH SỬ BÀI NỘP
                  </button>
                </div>
              </div>

              {/* Cot phai: Dot nop dang mo & Nhan xet moi */}
              <div className="lg:col-span-5 tvu-card p-6 flex flex-col max-h-[540px]">
                <div className="flex items-center justify-center gap-2.5 pb-4 border-b border-slate-100">
                  <h3 className="text-[18px] font-extrabold text-[#1e3a8a]">Đợt Nộp Đang Mở</h3>
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 tvu-red-dot" />
                </div>

                <div className="mt-4 space-y-3 overflow-y-auto pr-1 flex-1">
                  {periods.length === 0 ? (
                    <p className="py-8 text-center text-slate-500 text-[13.5px]">Hiện chưa có đợt nộp nào đang mở.</p>
                  ) : (
                    periods.slice(0, 6).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          if (p.academic_cohort) setAcademicCohort(p.academic_cohort);
                          if (p.category) setCategory(p.category);
                          if (p.class_name) setClassName(p.class_name.toUpperCase());
                          setActiveTab('submit');
                        }}
                        className="tvu-list-item w-full text-left p-4 flex items-start gap-3.5 cursor-pointer"
                      >
                        <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-100 text-red-500 flex items-center justify-center shrink-0 mt-0.5">
                          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="3" y="4" width="18" height="18" rx="2" />
                            <line x1="16" y1="2" x2="16" y2="6" />
                            <line x1="8" y1="2" x2="8" y2="6" />
                            <line x1="3" y1="10" x2="21" y2="10" />
                          </svg>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-[14px] text-slate-900 truncate">
                            {p.name || `${CATEGORY_SHORT_CODES[p.category]} · Lớp ${p.class_name}`}
                          </p>
                          <p className="text-[12.5px] text-slate-600 mt-1 font-mono">
                            {p.academic_cohort} / {CATEGORY_SHORT_CODES[p.category]} / <strong>{p.class_name}</strong>
                          </p>
                          <p className="text-[11.5px] text-slate-400 mt-1">
                            Hạn nộp: {p.deadline || 'Đang mở'} · GV: {p.manager_name}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>

                {studentNotes.length > 0 && (
                  <div className="pt-3 mt-3 border-t border-slate-100 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setActiveTab('feedback')}
                      className="text-[13px] font-bold text-[#2557d6] hover:underline cursor-pointer"
                    >
                      Xem {studentNotes.length} nhận xét từ giảng viên →
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: NOP DO AN */}
          {activeTab === 'submit' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h2 className="text-[22px] font-extrabold text-[#1e3a8a]">
                    {editingDraftId ? 'Chỉnh Sửa Bản Nháp Đồ Án' : 'Nộp Đồ Án Trực Tuyến'}
                  </h2>
                  <p className="text-[13.5px] text-slate-500 mt-0.5">
                    Chọn theo thứ tự Niên khóa → Loại đồ án → Lớp và đính kèm báo cáo/mã nguồn.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHelpOpen(true)}
                  className="tvu-btn-ghost px-4 py-2 rounded-full text-[13px] font-semibold cursor-pointer"
                >
                  Quy định nộp bài
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-8 tvu-card p-6 lg:p-7">
                  {formMsg.text && (
                    <div
                      className={`mb-4 px-4 py-3 rounded-xl text-[13px] font-medium border ${
                        formMsg.type === 'error'
                          ? 'bg-red-50 border-red-200 text-red-700'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      }`}
                    >
                      {formMsg.text}
                    </div>
                  )}

                  <div className="space-y-4">
                    <div>
                      <label className="block text-[13px] font-bold text-slate-700 mb-1.5">1. Niên khóa *</label>
                      <select
                        value={academicCohort}
                        onChange={(e) => handleCohortChange(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-[13.5px]"
                      >
                        {cohortList.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                        <option value="__custom__">Nhập niên khóa khác...</option>
                      </select>
                      {academicCohort === '__custom__' && (
                        <input
                          type="text"
                          value={customCohort}
                          onChange={(e) => setCustomCohort(e.target.value)}
                          placeholder="Ví dụ: NienKhoa_28-29"
                          className="mt-2 w-full px-4 py-2.5 rounded-xl border border-slate-200 text-[13.5px]"
                        />
                      )}
                    </div>

                    <div>
                      <label className="block text-[13px] font-bold text-slate-700 mb-1.5">2. Loại đồ án *</label>
                      <div className="grid grid-cols-3 gap-3">
                        {[
                          { id: 'DoAnCoSo', folder: 'CoSoNganh', name: 'Cơ sở ngành' },
                          { id: 'DoAnChuyenNganh', folder: 'ChuyenNganh', name: 'Chuyên ngành' },
                          { id: 'KhoaLuanTotNghiep', folder: 'TotNghiep', name: 'Tốt nghiệp' }
                        ].map((item) => {
                          const active = category === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setCategory(item.id)}
                              className={`px-4 py-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                                active
                                  ? 'bg-[#2557d6] border-[#2557d6] text-white shadow-md'
                                  : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50/40'
                              }`}
                            >
                              <p className="text-[13px] font-extrabold font-mono">{item.folder}</p>
                              <p className={`text-[12px] mt-0.5 ${active ? 'text-blue-100' : 'text-slate-500'}`}>{item.name}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[13px] font-bold text-slate-700 mb-1.5">3. Lớp *</label>
                      <select
                        value={className}
                        onChange={(e) => setClassName(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-[13.5px]"
                      >
                        {classOptions.map((cls) => (
                          <option key={cls} value={cls}>
                            {cls}
                          </option>
                        ))}
                        <option value="__custom__">Nhập mã lớp khác...</option>
                      </select>
                      {className === '__custom__' && (
                        <input
                          type="text"
                          value={customClassName}
                          onChange={(e) => setCustomClassName(e.target.value)}
                          placeholder="Ví dụ: DA23TTA"
                          className="mt-2 w-full px-4 py-2.5 rounded-xl border border-slate-200 text-[13.5px] uppercase"
                        />
                      )}
                      {matchedPeriod && (
                        <p className="mt-1.5 text-[12px] font-semibold text-emerald-700">
                          ✓ Lớp đang mở nhận bài · Hạn chót: {matchedPeriod.deadline || 'Chưa đặt'}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-[13px] font-bold text-slate-700 mb-1.5">4. Tên đề tài *</label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Nhập đầy đủ tên đề tài đồ án"
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-[13.5px]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl border border-dashed border-blue-200 bg-[#f8fbff]">
                        <p className="text-[13px] font-bold text-[#1e3a8a] mb-2">Báo cáo (PDF, Word ≤ 100 MB)</p>
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx"
                          onChange={(e) => setReportFile(e.target.files?.[0] || null)}
                          className="block w-full text-[12.5px] text-slate-600 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:bg-[#2557d6] file:text-white file:text-[12px] file:font-semibold cursor-pointer"
                        />
                        <p className="mt-2 text-[12px] text-slate-500 truncate">
                          {reportFile ? `${reportFile.name} (${(reportFile.size / (1024 * 1024)).toFixed(2)} MB)` : 'Chưa chọn tệp'}
                        </p>
                      </div>

                      <div className="p-4 rounded-xl border border-dashed border-blue-200 bg-[#f8fbff]">
                        <p className="text-[13px] font-bold text-[#1e3a8a] mb-2">Mã nguồn (ZIP, RAR, 7Z ≤ 500 MB)</p>
                        <input
                          type="file"
                          accept=".zip,.rar,.7z,.tar,.gz"
                          onChange={(e) => setSourceFile(e.target.files?.[0] || null)}
                          className="block w-full text-[12.5px] text-slate-600 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:bg-slate-800 file:text-white file:text-[12px] file:font-semibold cursor-pointer"
                        />
                        <p className="mt-2 text-[12px] text-slate-500 truncate">
                          {sourceFile ? `${sourceFile.name} (${(sourceFile.size / (1024 * 1024)).toFixed(2)} MB)` : 'Chưa chọn tệp'}
                        </p>
                      </div>
                    </div>

                    {submitting && (
                      <div>
                        <div className="h-2.5 rounded-full bg-blue-100 overflow-hidden">
                          <div className="h-full bg-[#2557d6] transition-all duration-200" style={{ width: `${uploadProgress}%` }} />
                        </div>
                        <p className="text-[12px] font-semibold text-[#2557d6] mt-1.5">
                          Đang tải lên Google Drive: {uploadProgress}%
                        </p>
                      </div>
                    )}

                    <div className="pt-2 flex items-center gap-3">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleSubmitForm(true)}
                        className="tvu-btn-ghost px-5 py-2.5 rounded-full text-[13px] font-bold disabled:opacity-60 cursor-pointer"
                      >
                        Lưu nháp
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleSubmitForm(false)}
                        className="tvu-btn-gold px-6 py-2.5 rounded-full text-[13px] font-extrabold disabled:opacity-60 cursor-pointer"
                      >
                        GỬI BÀI NỘP LÊN DRIVE →
                      </button>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-4 tvu-card p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[15.5px] font-extrabold text-[#1e3a8a]">Vị Trí Lưu Google Drive</h3>
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  </div>
                  <div className="p-4 rounded-xl bg-[#f4f8ff] border border-blue-100 font-mono text-[12.5px] text-slate-700 leading-relaxed break-words">
                    NopDoAn_DACN / {effectiveCohort || 'NienKhoa_26-27'} / <strong className="text-[#2557d6]">{catFolder}</strong> /{' '}
                    <strong>{effectiveClass || 'DA23TTA'}</strong> / {user?.code} - {title.trim() || 'Tên đề tài'}
                  </div>
                  <p className="text-[12.5px] text-slate-500 leading-relaxed">
                    Thư mục bài nộp sẽ được tự động tạo đúng theo Niên khóa, Loại đồ án và Lớp bạn đã chọn.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: LICH SU BAI NOP */}
          {activeTab === 'history' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h2 className="text-[22px] font-extrabold text-[#1e3a8a]">
                    {showDrafts ? 'Bản Nháp Đã Lưu' : 'Lịch Sử Bài Nộp'}
                  </h2>
                  <p className="text-[13.5px] text-slate-500 mt-0.5">
                    {submissions.length} bài nộp chính thức · {drafts.length} bản nháp
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setShowDrafts((v) => !v)}
                    className={`px-4 py-2 rounded-full text-[13px] font-bold transition-all cursor-pointer ${
                      showDrafts ? 'bg-[#2557d6] text-white' : 'tvu-btn-ghost'
                    }`}
                  >
                    Bản nháp ({drafts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setActiveTab('submit');
                    }}
                    className="tvu-btn-gold px-5 py-2 rounded-full text-[13px] font-extrabold cursor-pointer"
                  >
                    + NỘP ĐỒ ÁN
                  </button>
                </div>
              </div>

              <div className="tvu-table-shell">
                {!showDrafts && (
                  <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-3 flex-wrap bg-white">
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Tìm đề tài, mã, lớp..."
                      className="flex-1 min-w-[240px] max-w-[380px] px-4 py-2 rounded-full border border-slate-200 bg-slate-50/70 focus:bg-white text-[13.5px]"
                    />
                    <div className="flex items-center gap-2 flex-wrap">
                      <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="px-3.5 py-2 rounded-full border border-slate-200 bg-white text-[13px]"
                      >
                        <option value="">Tất cả loại đồ án</option>
                        <option value="DoAnCoSo">CoSoNganh</option>
                        <option value="DoAnChuyenNganh">ChuyenNganh</option>
                        <option value="KhoaLuanTotNghiep">TotNghiep</option>
                      </select>
                      <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="px-3.5 py-2 rounded-full border border-slate-200 bg-white text-[13px]"
                      >
                        <option value="">Mọi trạng thái</option>
                        <option value="pending_review">Chờ nhận xét</option>
                        <option value="needs_revision">Cần chỉnh sửa</option>
                        <option value="approved">Đã duyệt</option>
                      </select>
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="tvu-table w-full text-left border-collapse">
                    <thead>
                      <tr>
                        <th>Đề tài / Mã</th>
                        <th>Phân cấp Drive</th>
                        <th>Phiên bản</th>
                        <th>Thời gian</th>
                        <th>Trạng thái</th>
                        <th className="text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(showDrafts ? drafts : submissions).length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-12 text-center text-slate-500">
                            {showDrafts ? 'Chưa có bản nháp nào.' : 'Không có bài nộp phù hợp.'}
                          </td>
                        </tr>
                      ) : (
                        (showDrafts ? drafts : submissions).map((item) => {
                          const sm = STATUS_META[item.status] || STATUS_META.pending_review;
                          const folderCode = CATEGORY_SHORT_CODES[item.category] || item.category;
                          return (
                            <tr key={item.id}>
                              <td>
                                <p className="font-bold text-slate-900">{item.title}</p>
                                <p className="text-[12px] font-mono text-slate-400">{item.submission_code}</p>
                              </td>
                              <td className="font-mono text-[12.5px] text-slate-700">
                                {item.academic_cohort || 'NienKhoa_26-27'} / <strong className="text-[#2557d6]">{folderCode}</strong> /{' '}
                                <strong>{item.class_name || '—'}</strong>
                              </td>
                              <td className="text-slate-600">{item.version}</td>
                              <td className="font-mono text-[12.5px] text-slate-500">{item.created_at}</td>
                              <td>
                                <span className={`inline-block px-3 py-1 rounded-full text-[12px] font-semibold ${sm.className}`}>
                                  {sm.label}
                                </span>
                              </td>
                              <td className="text-right">
                                {showDrafts ? (
                                  <div className="flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleEditDraft(item)}
                                      className="tvu-btn-primary px-3.5 py-1.5 rounded-full text-white text-[12px] font-semibold cursor-pointer"
                                    >
                                      Tiếp tục nộp
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteDraft(item.id)}
                                      className="tvu-btn-ghost px-3 py-1.5 rounded-full text-[12px] font-semibold text-red-600 cursor-pointer"
                                    >
                                      Xóa
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setActiveSubmissionId(item.id)}
                                    className="tvu-btn-primary px-3.5 py-1.5 rounded-full text-white text-[12.5px] font-semibold cursor-pointer"
                                  >
                                    Xem chi tiết →
                                  </button>
                                )}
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

          {/* TAB 4: NHAN XET TU GV */}
          {activeTab === 'feedback' && (
            <div className="tvu-card p-6 space-y-4">
              <div className="border-b border-slate-100 pb-4">
                <h2 className="text-[20px] font-extrabold text-[#1e3a8a]">Nhận Xét Từ Giảng Viên</h2>
                <p className="text-[13px] text-slate-500 mt-0.5">Góp ý theo từng trang và yêu cầu chỉnh sửa từ giảng viên hướng dẫn.</p>
              </div>

              {studentNotes.length === 0 ? (
                <p className="py-8 text-center text-slate-500 text-[13.5px]">Chưa có nhận xét nào.</p>
              ) : (
                <div className="space-y-3">
                  {studentNotes.map((n) => (
                    <div
                      key={n.id}
                      className={`tvu-list-item p-4 flex items-start justify-between gap-4 ${
                        n.is_read === 0 ? '!border-blue-300 !bg-blue-50/60' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-[14.5px] text-slate-900">
                            {n.submission_title} ({n.submission_code})
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-white border border-blue-200 text-[12px] font-semibold text-blue-700">
                            {n.location_label || `Trang ${n.page_number}`}
                          </span>
                        </div>
                        <p className="mt-2 text-[13.5px] text-slate-700 whitespace-pre-wrap">{n.content}</p>
                        <p className="mt-1.5 text-[12px] text-slate-400">
                          GV: {n.teacher_name} · {n.created_at}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveSubmissionId(n.submission_id)}
                          className="tvu-btn-primary px-3.5 py-1.5 rounded-full text-white text-[12.5px] font-semibold cursor-pointer"
                        >
                          Mở bài nộp →
                        </button>
                        {n.is_read === 0 && (
                          <button
                            type="button"
                            onClick={() => handleMarkNoteRead(n.id)}
                            className="tvu-btn-ghost px-3 py-1.5 rounded-full text-[12px] font-semibold cursor-pointer"
                          >
                            Đã đọc
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      <NotificationModal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        onUnreadChange={(cnt) => setStats((s) => ({ ...s, unreadNotificationsCount: cnt }))}
        onOpenRelated={(item) => {
          if (item.related_id) setActiveSubmissionId(item.related_id);
        }}
      />

      <HelpCenterModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      <PdfReviewWorkspace
        submissionId={activeSubmissionId}
        canReview={false}
        onClose={() => setActiveSubmissionId(null)}
        onUpdated={() => {
          loadBaseData();
          if (activeTab === 'feedback') loadFeedback();
        }}
      />
    </div>
  );
}