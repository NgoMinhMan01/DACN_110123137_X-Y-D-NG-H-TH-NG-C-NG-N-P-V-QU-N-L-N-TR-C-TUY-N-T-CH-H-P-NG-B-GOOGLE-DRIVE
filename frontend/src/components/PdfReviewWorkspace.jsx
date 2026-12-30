import React, { useEffect, useState } from 'react';
import { CATEGORY_LABELS, STATUS_META, portalApi } from '../api/portalApi';

export default function PdfReviewWorkspace({ submissionId, canReview = false, onClose, onUpdated }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pageNumber, setPageNumber] = useState(1);
  const [noteContent, setNoteContent] = useState('');
  const [score, setScore] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const loadDetail = async () => {
    setLoading(true);
    try {
      const res = await portalApi.getSubmissionDetail(submissionId);
      setDetail(res.data);
      setScore(res.data?.score ?? '');
    } catch (err) {
      setMessage(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (submissionId) loadDetail();
  }, [submissionId]);

  const handleSaveNote = async (status) => {
    if (!noteContent.trim()) return;
    setSaving(true);
    setMessage('');
    try {
      await portalApi.addReviewNote(detail.id, {
        page_number: Number(pageNumber) || 1,
        location_label: `Trang ${Number(pageNumber) || 1}`,
        content: noteContent.trim(),
        status
      });
      setNoteContent('');
      setMessage(status === 'draft' ? 'Đã lưu bản nháp nhận xét.' : 'Đã gửi nhận xét cho sinh viên.');
      await loadDetail();
      if (onUpdated) onUpdated();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDecision = async (decision) => {
    setSaving(true);
    setMessage('');
    try {
      await portalApi.submitDecision(detail.id, {
        decision,
        score: score !== '' ? Number(score) : undefined
      });
      setMessage(decision === 'approved' ? 'Đã duyệt bài nộp thành công.' : 'Đã gửi yêu cầu chỉnh sửa cho sinh viên.');
      await loadDetail();
      if (onUpdated) onUpdated();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleMarkRead = async (noteId) => {
    try {
      await portalApi.markNoteRead(noteId);
      await loadDetail();
      if (onUpdated) onUpdated();
    } catch (err) {
      console.error(err);
    }
  };

  if (!submissionId) return null;

  const statusMeta = STATUS_META[detail?.status] || STATUS_META.pending_review;
  const hasRealReportUrl = Boolean(detail?.report_drive_url);

  return (
    <div className="fixed inset-0 review-workspace-backdrop z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-[1160px] h-[88vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-[16px] font-bold text-slate-900 truncate">
                {detail ? `${detail.title} (${detail.submission_code})` : 'Đang tải chi tiết bài nộp...'}
              </h2>
              {detail && (
                <span className={`px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold ${statusMeta.className}`}>
                  {statusMeta.label}
                </span>
              )}
            </div>
            {detail && (
              <p className="text-[12px] text-slate-500 mt-1">
                SV: {detail.student_name} ({detail.student_code}) · {CATEGORY_LABELS[detail.category] || detail.category} ·{' '}
                {detail.period_name || detail.period_id || 'Chưa gắn đợt'} · {detail.version}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-[12.5px] font-semibold text-slate-700 cursor-pointer"
          >
            Đóng
          </button>
        </div>

        {loading || !detail ? (
          <div className="flex-1 flex items-center justify-center text-[13.5px] text-slate-500">
            Đang tải nội dung báo cáo và nhận xét...
          </div>
        ) : (
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
            {/* Cot trai: Trình đọc báo cáo & thông tin Drive */}
            <div className="lg:col-span-7 border-r border-slate-200 bg-[#f8fafc] flex flex-col overflow-hidden">
              <div className="px-5 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap text-[12px]">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-700">Thư mục Drive: </span>
                  <span className="text-slate-600">{detail.drive_folder_path || 'Kho_Do_An_Khoa_CNTT'}</span>
                </div>
                <div className="flex items-center gap-2">
                  {detail.report_drive_url && (
                    <a
                      href={detail.report_drive_url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1 rounded-md bg-[#eef5ff] text-[#2563eb] font-semibold hover:bg-blue-100"
                    >
                      Mở báo cáo
                    </a>
                  )}
                  {detail.source_drive_url && (
                    <a
                      href={detail.source_drive_url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-slate-700 font-semibold hover:bg-slate-50"
                    >
                      Tải mã nguồn ({detail.source_file_name || 'ZIP'})
                    </a>
                  )}
                </div>
              </div>

              <div className="flex-1 p-4 overflow-auto flex flex-col">
                {hasRealReportUrl ? (
                  <iframe
                    title="Report Preview"
                    src={detail.report_drive_url}
                    className="w-full flex-1 min-h-[420px] bg-white rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="flex-1 bg-white rounded-xl border border-slate-200 p-8 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-5">
                        <span className="text-[12px] font-semibold text-slate-500">
                          Bản xem trước tài liệu · {detail.report_file_name || 'Chưa tải tệp báo cáo'}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                            className="px-2.5 py-1 rounded border border-slate-200 text-[12px] hover:bg-slate-50 cursor-pointer"
                          >
                            ← Trang trước
                          </button>
                          <span className="text-[12px] font-semibold text-slate-800">Trang {pageNumber}</span>
                          <button
                            type="button"
                            onClick={() => setPageNumber((p) => p + 1)}
                            className="px-2.5 py-1 rounded border border-slate-200 text-[12px] hover:bg-slate-50 cursor-pointer"
                          >
                            Trang sau →
                          </button>
                        </div>
                      </div>
                      <h3 className="text-[18px] font-bold text-slate-900 mb-2">{detail.title}</h3>
                      <p className="text-[13px] text-slate-600 leading-relaxed">
                        Bài nộp mẫu khởi tạo chưa đính kèm tệp PDF thật. Khi sinh viên tải lên báo cáo PDF/DOCX mới ở mục
                        <strong> Nộp đồ án</strong>, trình xem trực tiếp từ Google Drive (hoặc bộ nhớ dự phòng cục bộ) sẽ tự
                        động hiển thị ngay tại khung này.
                      </p>
                      <div className="mt-5 p-4 rounded-xl bg-slate-50 border border-slate-200 text-[12.5px] text-slate-600 space-y-1">
                        <p><strong>Mã biên nhận:</strong> {detail.submission_code}</p>
                        <p><strong>Báo cáo:</strong> {detail.report_file_name || '—'}</p>
                        <p><strong>Mã nguồn:</strong> {detail.source_file_name || '—'}</p>
                        <p><strong>Điểm đánh giá:</strong> {detail.score !== null && detail.score !== undefined ? `${detail.score} / 10` : 'Chưa chấm'}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Cot phai: Ghi chu theo trang & Duyet bai */}
            <div className="lg:col-span-5 flex flex-col overflow-hidden bg-white">
              <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-[14px] font-bold text-slate-900">
                  Nhận xét theo từng trang ({detail.notes?.length || 0})
                </h3>
                {detail.score !== null && detail.score !== undefined && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#eef5ff] text-[#2563eb] text-[12px] font-bold">
                    Điểm: {detail.score}
                  </span>
                )}
              </div>

              {message && (
                <div className="mx-4 mt-3 px-3 py-2 rounded-lg bg-[#eff6ff] border border-[#bfdbfe] text-[#1d4ed8] text-[12.5px]">
                  {message}
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {!detail.notes || detail.notes.length === 0 ? (
                  <p className="text-[13px] text-slate-500">Chưa có ghi chú nhận xét nào cho bài nộp này.</p>
                ) : (
                  detail.notes.map((n) => (
                    <div
                      key={n.id}
                      className={`p-3.5 rounded-xl border ${
                        n.status === 'draft'
                          ? 'bg-amber-50/60 border-amber-200'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-bold text-[#2563eb]">
                          {n.location_label || `Trang ${n.page_number}`}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-400">{n.created_at}</span>
                          {n.status === 'draft' && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10.5px] font-semibold">
                              Bản nháp
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="text-[13px] text-slate-800 whitespace-pre-wrap">{n.content}</p>
                      <div className="mt-2 flex items-center justify-between text-[11.5px] text-slate-500">
                        <span>GV: {n.teacher_name || 'Giảng Viên Hướng Dẫn'}</span>
                        {!canReview && n.is_read === 0 && (
                          <button
                            type="button"
                            onClick={() => handleMarkRead(n.id)}
                            className="text-[#2563eb] font-semibold hover:underline cursor-pointer"
                          >
                            Đánh dấu đã đọc
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {canReview && (
                <div className="p-4 border-t border-slate-200 bg-[#f8fafc] space-y-3">
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11.5px] font-semibold text-slate-600 mb-1">Số trang</label>
                      <input
                        type="number"
                        min={1}
                        value={pageNumber}
                        onChange={(e) => setPageNumber(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-[13px]"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[11.5px] font-semibold text-slate-600 mb-1">
                        Điểm đánh giá (tùy chọn)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="10"
                        placeholder="Ví dụ: 8.5"
                        value={score}
                        onChange={(e) => setScore(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-[13px]"
                      />
                    </div>
                  </div>

                  <textarea
                    rows={3}
                    placeholder="Nhập ghi chú nhận xét cho trang đang xem..."
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-[13px] focus:outline-none focus:ring-2 focus:ring-blue-200"
                  />

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={saving || !noteContent.trim()}
                      onClick={() => handleSaveNote('draft')}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12px] font-semibold text-slate-700 disabled:opacity-50 cursor-pointer"
                    >
                      Lưu nháp nhận xét
                    </button>
                    <button
                      type="button"
                      disabled={saving || !noteContent.trim()}
                      onClick={() => handleSaveNote('sent')}
                      className="px-3.5 py-1.5 rounded-lg bg-[#2563eb] hover:bg-blue-700 text-white text-[12px] font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      Gửi nhận xét
                    </button>
                  </div>

                  <div className="pt-2 border-t border-slate-200 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleDecision('needs_revision')}
                      className="flex-1 py-2 rounded-lg border border-orange-300 bg-orange-50 hover:bg-orange-100 text-orange-800 text-[12.5px] font-semibold cursor-pointer"
                    >
                      Yêu cầu chỉnh sửa
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleDecision('approved')}
                      className="flex-1 py-2 rounded-lg bg-[#16a34a] hover:bg-green-700 text-white text-[12.5px] font-semibold cursor-pointer"
                    >
                      ✓ Duyệt bài nộp
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}