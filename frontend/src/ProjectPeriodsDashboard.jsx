import React, { useEffect, useMemo, useState } from 'react';
import {
  CATEGORY_SHORT_CODES,
  COHORT_OPTIONS,
  STATUS_META,
  portalApi
} from './api/portalApi';

const CATEGORY_TABS = [
  { id: 'DoAnCoSo', folder: 'CoSoNganh', label: 'CoSoNganh · Cơ sở ngành' },
  { id: 'DoAnChuyenNganh', folder: 'ChuyenNganh', label: 'ChuyenNganh · Chuyên ngành' },
  { id: 'KhoaLuanTotNghiep', folder: 'TotNghiep', label: 'TotNghiep · Tốt nghiệp' }
];

export default function ProjectPeriodsDashboard({ onChanged, onOpenSubmission }) {
  const [allPeriods, setAllPeriods] = useState([]);
  const [selectedCohort, setSelectedCohort] = useState('NienKhoa_26-27');
  const [category, setCategory] = useState('DoAnCoSo');
  const [loading, setLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPeriod, setEditingPeriod] = useState(null);
  const [viewingPeriod, setViewingPeriod] = useState(null);
  const [teachers, setTeachers] = useState([]);

  const [form, setForm] = useState({
    academic_cohort: 'NienKhoa_26-27',
    customCohort: '',
    category: 'DoAnCoSo',
    class_name: 'DA23TTA',
    name: '',
    manager_name: 'Giảng Viên Hướng Dẫn',
    deadline: '2027-01-30',
    status: 'open'
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');
  const [pruning, setPruning] = useState(false);
  const [deletingSubId, setDeletingSubId] = useState(null);
  const [modalMsg, setModalMsg] = useState({ type: '', text: '' });

  const loadAllPeriods = async () => {
    setLoading(true);
    try {
      const [perRes, tchRes] = await Promise.all([
        portalApi.getPeriods(),
        portalApi.getTeachers().catch(() => ({ data: [] }))
      ]);
      setAllPeriods(perRes.data || []);
      setTeachers(tchRes.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllPeriods();
  }, []);

  const cohortList = useMemo(() => {
    const set = new Set(['NienKhoa_26-27', 'NienKhoa_25-26']);
    allPeriods.forEach((p) => {
      if (p.academic_cohort) set.add(p.academic_cohort);
    });
    return Array.from(set).sort().reverse();
  }, [allPeriods]);

  const filteredPeriods = useMemo(() => {
    return allPeriods.filter((p) => {
      const matchCohort = selectedCohort === '__ALL__' || p.academic_cohort === selectedCohort;
      const matchCat = p.category === category;
      return matchCohort && matchCat;
    });
  }, [allPeriods, selectedCohort, category]);

  const countByCategory = useMemo(() => {
    const counts = { DoAnCoSo: 0, DoAnChuyenNganh: 0, KhoaLuanTotNghiep: 0 };
    allPeriods.forEach((p) => {
      const matchCohort = selectedCohort === '__ALL__' || p.academic_cohort === selectedCohort;
      if (matchCohort && counts[p.category] !== undefined) {
        counts[p.category] += 1;
      }
    });
    return counts;
  }, [allPeriods, selectedCohort]);

  const activeCatMeta = CATEGORY_TABS.find((t) => t.id === category) || CATEGORY_TABS[0];

  const openCreateModal = () => {
    const defaultCohort = selectedCohort === '__ALL__' ? 'NienKhoa_26-27' : selectedCohort;
    const foundCohort = COHORT_OPTIONS.find((c) => c.id === defaultCohort);
    setEditingPeriod(null);
    setError('');
    setForm({
      academic_cohort: foundCohort ? defaultCohort : '__custom__',
      customCohort: foundCohort ? '' : defaultCohort,
      category,
      class_name: '',
      name: '',
      manager_name: teachers[0]?.full_name || 'Giảng Viên Hướng Dẫn',
      deadline: '2027-01-30',
      status: 'open'
    });
    setModalOpen(true);
  };

  const openEditModal = (p) => {
    const savedCohort = p.academic_cohort || 'NienKhoa_26-27';
    const foundCohort = COHORT_OPTIONS.find((c) => c.id === savedCohort);
    setEditingPeriod(p);
    setError('');
    setForm({
      academic_cohort: foundCohort ? savedCohort : '__custom__',
      customCohort: foundCohort ? '' : savedCohort,
      category: p.category,
      class_name: p.class_name || '',
      name: p.name || '',
      manager_name: p.manager_name || 'Giảng Viên Hướng Dẫn',
      deadline: p.deadline || '',
      status: p.status || 'open'
    });
    setModalOpen(true);
  };

  const effectiveFormCohort =
    form.academic_cohort === '__custom__' ? form.customCohort.trim() : form.academic_cohort;

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    if (!effectiveFormCohort) {
      setError('Vui lòng chọn hoặc nhập Niên khóa (VD: NienKhoa_26-27).');
      return;
    }
    if (!form.class_name.trim()) {
      setError('Vui lòng nhập Mã lớp (VD: DA23TTE).');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        academic_cohort: effectiveFormCohort,
        category: form.category,
        class_name: form.class_name.trim().toUpperCase(),
        name: form.name.trim(),
        manager_name: form.manager_name.trim() || 'Giảng Viên Hướng Dẫn',
        deadline: form.deadline,
        status: form.status
      };

      if (editingPeriod) {
        await portalApi.updatePeriod(editingPeriod.id, payload);
      } else {
        await portalApi.createPeriod(payload);
      }

      setModalOpen(false);
      setSelectedCohort(effectiveFormCohort);
      setCategory(form.category);
      await loadAllPeriods();
      if (onChanged) onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handlePruneDrive = async () => {
    if (
      !window.confirm(
        'Chuyển tất cả thư mục trong NopDoAn_DACN trên Google Drive mà KHÔNG còn trong danh sách hệ thống vào Thùng rác Drive?'
      )
    ) {
      return;
    }
    setPruning(true);
    setSyncMsg('Đang đối chiếu và dọn thư mục thừa trên Google Drive...');
    try {
      const res = await portalApi.pruneDrive();
      const info = res.data || {};
      const detail = info.trashed?.length ? ` (${info.trashed.join(', ')})` : '';
      setSyncMsg((info.message || 'Đã đồng bộ xóa lên Drive.') + detail);
      if (onChanged) onChanged();
    } catch (err) {
      setSyncMsg(`Lỗi đồng bộ Drive: ${err.message}`);
    } finally {
      setPruning(false);
    }
  };

  const handleDelete = async (p) => {
    if (!window.confirm(`Xóa lớp "${p.class_name}" khỏi ${p.academic_cohort} / ${CATEGORY_SHORT_CODES[p.category]}?`)) {
      return;
    }
    try {
      const delRes = await portalApi.deletePeriod(p.id);
      setSyncMsg(delRes.message || 'Đã xóa lớp và đồng bộ Drive.');
      await loadAllPeriods();
      if (onChanged) onChanged();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleViewDetail = async (p) => {
    setModalMsg({ type: '', text: '' });
    try {
      const res = await portalApi.getPeriodDetail(p.id);
      setViewingPeriod(res.data);
    } catch (err) {
      alert(err.message);
    }
  };

  const handleDeleteSubmissionInPeriod = async (sub) => {
    const ok = window.confirm(
      `Xóa bài nộp "${sub.title}" (${sub.submission_code}) của sinh viên ${sub.student_name}?\n\nCác tệp báo cáo/mã nguồn trên Google Drive cũng sẽ được chuyển vào Thùng rác.`
    );
    if (!ok) return;

    setDeletingSubId(sub.id);
    setModalMsg({ type: '', text: '' });
    try {
      const res = await portalApi.deleteSubmission(sub.id);
      const msg = res.message || `Đã xóa bài nộp ${sub.submission_code}.`;
      setModalMsg({ type: 'success', text: msg });
      setSyncMsg(msg);
      if (viewingPeriod) {
        const refreshed = await portalApi.getPeriodDetail(viewingPeriod.id);
        setViewingPeriod(refreshed.data);
      }
      await loadAllPeriods();
      if (onChanged) onChanged();
    } catch (err) {
      setModalMsg({ type: 'error', text: err.message || 'Không thể xóa bài nộp.' });
    } finally {
      setDeletingSubId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* CAP 1: NIEN KHOA */}
      <div className="tvu-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <p className="text-[12px] font-extrabold text-[#1e3a8a] uppercase tracking-wide">
            Cấp 1 · Niên khóa (trong NopDoAn_DACN)
          </p>
          <span className="text-[12px] font-mono text-slate-500">
            NopDoAn_DACN / NienKhoa_XX-YY / CoSoNganh|ChuyenNganh|TotNghiep / Lớp
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setSelectedCohort('__ALL__')}
            className={`px-4 py-1.5 rounded-full text-[12.5px] font-semibold border transition-all cursor-pointer ${
              selectedCohort === '__ALL__'
                ? 'bg-[#2557d6] text-white border-[#2557d6] shadow-sm'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50 hover:text-blue-700'
            }`}
          >
            Tất cả niên khóa
          </button>
          {cohortList.map((cohort) => {
            const active = selectedCohort === cohort;
            return (
              <button
                key={cohort}
                type="button"
                onClick={() => setSelectedCohort(cohort)}
                className={`px-4 py-1.5 rounded-full text-[12.5px] font-semibold border transition-all cursor-pointer ${
                  active
                    ? 'bg-[#2557d6] text-white border-[#2557d6] shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50 hover:text-blue-700'
                }`}
              >
                {cohort}
              </button>
            );
          })}
        </div>
      </div>

      {/* CAP 2: CoSoNganh / ChuyenNganh / TotNghiep */}
      <div className="tvu-card p-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
        {CATEGORY_TABS.map((tab) => {
          const active = tab.id === category;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`py-2.5 px-4 rounded-xl text-[13px] font-bold transition-all flex items-center justify-between cursor-pointer ${
                active
                  ? 'bg-[#1e3a8a] text-white shadow-sm'
                  : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-blue-50 hover:text-blue-700'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                }`}
              >
                {countByCategory[tab.id] || 0} lớp
              </span>
            </button>
          );
        })}
      </div>

      {/* Breadcrumb + Nut thao tac */}
      <div className="tvu-card px-5 py-3.5 flex items-center justify-between gap-3 flex-wrap">
        <p className="text-[12.5px] font-bold text-[#1d4ed8] font-mono">
          Drive của tôi &gt; NopDoAn_DACN &gt; {selectedCohort === '__ALL__' ? 'Tất cả niên khóa' : selectedCohort} &gt;{' '}
          {activeCatMeta.folder}
        </p>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={openCreateModal}
            className="tvu-btn-gold px-4 py-1.5 rounded-full text-[12.5px] font-extrabold cursor-pointer"
          >
            + Thêm Lớp / Niên khóa
          </button>
          <button
            type="button"
            disabled={pruning}
            onClick={handlePruneDrive}
            className="px-4 py-1.5 rounded-full bg-[#dc2626] hover:bg-red-700 text-white text-[12.5px] font-semibold disabled:opacity-60 cursor-pointer"
          >
            {pruning ? 'Đang dọn Drive...' : 'Đồng bộ xóa lên Drive'}
          </button>
          <button
            type="button"
            onClick={loadAllPeriods}
            className="tvu-btn-primary px-4 py-1.5 rounded-full text-white text-[12.5px] font-semibold cursor-pointer"
          >
            Làm Mới
          </button>
        </div>
      </div>

      {syncMsg && (
        <div className="px-4 py-3 rounded-xl bg-blue-50 border border-blue-200 text-[13px] font-medium text-blue-800 flex items-center justify-between gap-3">
          <span>{syncMsg}</span>
          <button
            type="button"
            onClick={() => setSyncMsg('')}
            className="text-[12px] font-bold opacity-70 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* CAP 3: DANH SACH LOP */}
      <div className="tvu-table-shell">
        <div className="overflow-x-auto">
          <table className="tvu-table w-full text-left border-collapse">
            <thead>
              <tr>
                <th>Thư mục Lớp</th>
                <th>Đường dẫn Google Drive</th>
                <th>Giảng viên</th>
                <th className="text-center">Số bài nộp</th>
                <th className="text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Đang tải danh sách lớp...
                  </td>
                </tr>
              ) : filteredPeriods.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    Chưa có lớp nào trong mục này. Bấm <strong>+ Thêm Lớp / Niên khóa</strong> để tạo mới.
                  </td>
                </tr>
              ) : (
                filteredPeriods.map((p) => {
                  const catFolder = CATEGORY_SHORT_CODES[p.category] || p.category;
                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#1d4ed8] text-[12px] font-extrabold font-mono">
                            {p.class_name}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleViewDetail(p)}
                            className="font-bold text-slate-800 hover:text-[#1d4ed8] hover:underline text-left cursor-pointer"
                          >
                            {p.name}
                          </button>
                        </div>
                        <div className="text-[11.5px] text-slate-400 mt-1">
                          Hạn nộp: {p.deadline || 'Chưa đặt'} ·{' '}
                          <span className={p.status === 'open' ? 'text-emerald-600 font-semibold' : 'text-slate-500'}>
                            {p.status === 'open' ? 'Đang mở nộp' : 'Đã đóng'}
                          </span>
                        </div>
                      </td>
                      <td className="font-mono text-[12px] text-slate-700">
                        NopDoAn_DACN / {p.academic_cohort} / <strong className="text-[#2557d6]">{catFolder}</strong> /{' '}
                        <strong>{p.class_name}</strong>
                      </td>
                      <td className="text-slate-700">{p.manager_name}</td>
                      <td className="text-center">
                        <span className="inline-flex items-center justify-center min-w-[28px] px-2.5 py-0.5 rounded-full bg-[#0284c7] text-white text-[12px] font-bold">
                          {p.submission_count ?? 0}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleViewDetail(p)}
                            className="tvu-btn-primary px-3 py-1 rounded-full text-white text-[12px] font-semibold cursor-pointer"
                          >
                            Xem
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            className="tvu-btn-ghost px-3 py-1 rounded-full text-[12px] font-semibold cursor-pointer"
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(p)}
                            className="px-3 py-1 rounded-full bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 text-[12px] font-semibold transition-colors cursor-pointer"
                          >
                            Xóa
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

      {/* Modal them / sua Lop */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-[500px] bg-white rounded-2xl shadow-2xl border border-slate-100 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[17px] font-extrabold text-[#1e3a8a] mb-1">
              {editingPeriod ? 'Cập Nhật Lớp & Thư Mục Drive' : 'Thêm Lớp / Niên Khóa Mới'}
            </h3>
            <p className="text-[12px] text-slate-500 mb-4 font-mono">
              NopDoAn_DACN / <strong className="text-[#2563eb]">{effectiveFormCohort || 'NienKhoa_XX-YY'}</strong> /{' '}
              <strong className="text-[#2563eb]">{CATEGORY_SHORT_CODES[form.category]}</strong> /{' '}
              <strong>{form.class_name.trim().toUpperCase() || 'DA23TT...'}</strong>
            </p>

            {error && <p className="mb-3 text-[12.5px] text-red-600 bg-red-50 p-2.5 rounded-xl">{error}</p>}

            <form onSubmit={handleSave} className="space-y-3.5 text-[13.5px]">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">1. Niên khóa *</label>
                <select
                  value={form.academic_cohort}
                  onChange={(e) => setForm({ ...form, academic_cohort: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white"
                >
                  {COHORT_OPTIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                  <option value="__custom__">Tạo niên khóa mới (VD: NienKhoa_28-29)...</option>
                </select>
                {form.academic_cohort === '__custom__' && (
                  <input
                    type="text"
                    required
                    value={form.customCohort}
                    onChange={(e) => setForm({ ...form, customCohort: e.target.value })}
                    placeholder="VD: NienKhoa_28-29"
                    className="mt-2 w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">2. Loại đồ án *</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white"
                >
                  <option value="DoAnCoSo">CoSoNganh (Đồ án cơ sở ngành)</option>
                  <option value="DoAnChuyenNganh">ChuyenNganh (Đồ án chuyên ngành)</option>
                  <option value="KhoaLuanTotNghiep">TotNghiep (Đồ án tốt nghiệp)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">3. Mã lớp *</label>
                <input
                  type="text"
                  required
                  value={form.class_name}
                  onChange={(e) => setForm({ ...form, class_name: e.target.value.toUpperCase() })}
                  placeholder="VD: DA23TTA, DA23TTB, DA23TTC, DA23TTD..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Giảng viên phụ trách</label>
                  <input
                    type="text"
                    value={form.manager_name}
                    onChange={(e) => setForm({ ...form, manager_name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Trạng thái</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="open">Đang mở nộp</option>
                    <option value="closed">Đã đóng</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Hạn chót nộp bài</label>
                <input
                  type="date"
                  value={form.deadline}
                  onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="tvu-btn-ghost px-4 py-2 rounded-full font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="tvu-btn-primary px-5 py-2 rounded-full text-white font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Đang tạo thư mục Drive...' : 'Lưu lớp nộp'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal xem & xoa bai nop trong lop */}
      {viewingPeriod && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setViewingPeriod(null)}
        >
          <div
            className="w-full max-w-[860px] bg-white rounded-2xl shadow-2xl border border-slate-100 p-6 max-h-[84vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-slate-200">
              <div>
                <h3 className="text-[17px] font-extrabold text-[#1e3a8a]">
                  Lớp {viewingPeriod.class_name} · {CATEGORY_SHORT_CODES[viewingPeriod.category]}
                </h3>
                <p className="text-[12px] text-slate-500 mt-0.5 font-mono">
                  NopDoAn_DACN / {viewingPeriod.academic_cohort} / {CATEGORY_SHORT_CODES[viewingPeriod.category]} /{' '}
                  {viewingPeriod.class_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingPeriod(null)}
                className="tvu-btn-ghost px-4 py-1.5 rounded-full text-[12.5px] font-semibold cursor-pointer"
              >
                Đóng
              </button>
            </div>

            {modalMsg.text && (
              <div
                className={`mt-3 px-4 py-2.5 rounded-xl text-[13px] font-medium border ${
                  modalMsg.type === 'error'
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                {modalMsg.text}
              </div>
            )}

            <div className="mt-4 overflow-y-auto flex-1">
              {!viewingPeriod.submissions || viewingPeriod.submissions.length === 0 ? (
                <p className="text-[13.5px] text-slate-500 py-8 text-center">
                  Chưa có sinh viên nào nộp bài vào lớp này.
                </p>
              ) : (
                <table className="w-full text-left text-[13.5px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-[12px] text-slate-500 uppercase">
                      <th className="py-2.5 pr-3">Đề tài</th>
                      <th className="py-2.5 px-3">Sinh viên</th>
                      <th className="py-2.5 px-3">Trạng thái</th>
                      <th className="py-2.5 pl-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {viewingPeriod.submissions.map((s) => {
                      const sm = STATUS_META[s.status] || STATUS_META.pending_review;
                      const isDeleting = deletingSubId === s.id;
                      return (
                        <tr key={s.id} className="hover:bg-slate-50/80">
                          <td className="py-3 pr-3">
                            <p className="font-bold text-slate-900">{s.title}</p>
                            <p className="text-[11.5px] font-mono text-slate-400">{s.submission_code}</p>
                          </td>
                          <td className="py-3 px-3 text-slate-700">
                            <p className="font-semibold text-slate-800">{s.student_name}</p>
                            <p className="text-[11.5px] font-mono text-slate-500">{s.student_code}</p>
                          </td>
                          <td className="py-3 px-3">
                            <span className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold whitespace-nowrap ${sm.className}`}>
                              {sm.label}
                            </span>
                          </td>
                          <td className="py-3 pl-3">
                            <div className="flex items-center justify-end gap-2">
                              {onOpenSubmission && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setViewingPeriod(null);
                                    onOpenSubmission(s.id);
                                  }}
                                  className="tvu-btn-primary px-3.5 py-1.5 rounded-full text-white text-[12px] font-semibold cursor-pointer"
                                >
                                  Xem
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => handleDeleteSubmissionInPeriod(s)}
                                className="px-3.5 py-1.5 rounded-full bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 text-[12px] font-semibold disabled:opacity-50 transition-colors cursor-pointer"
                              >
                                {isDeleting ? 'Đang xóa...' : 'Xóa bài'}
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
        </div>
      )}
    </div>
  );
}