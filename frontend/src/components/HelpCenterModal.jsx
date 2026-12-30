import React from 'react';

export default function HelpCenterModal({ open, onClose }) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[560px] bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-bold text-slate-900">Trung tâm trợ giúp & Quy định nộp bài</h2>
            <p className="text-[12px] text-slate-500 mt-0.5">Cổng thu thập và Quản lý đồ án · Khoa CNTT</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Đóng
          </button>
        </div>

        <div className="p-6 space-y-4 text-[13px] text-slate-700 leading-relaxed">
          <div className="p-3.5 rounded-xl bg-[#eff6ff] border border-[#bfdbfe]">
            <p className="font-semibold text-[#1d4ed8] mb-1">1. Định dạng & dung lượng tệp cho phép</p>
            <ul className="list-disc pl-5 space-y-1 text-slate-700">
              <li><strong>Báo cáo đồ án:</strong> PDF, DOC, DOCX — dung lượng tối đa <strong>100 MB</strong>.</li>
              <li><strong>Mã nguồn nén:</strong> ZIP, RAR, 7Z, TAR, GZ — dung lượng tối đa <strong>500 MB</strong>.</li>
            </ul>
          </div>

          <div>
            <p className="font-semibold text-slate-900 mb-1">2. Tự động phân loại trên Google Drive Khoa</p>
            <p className="text-slate-600">
              Khi sinh viên gửi bài nộp theo đúng <strong>Đợt nộp (period_id)</strong> và <strong>Loại đồ án</strong>, hệ
              thống tự động tạo thư mục theo cấu trúc <code className="px-1.5 py-0.5 bg-slate-100 rounded text-[12px]">Năm học / Học kỳ / Loại đồ án / MSSV - Tên đề tài</code> trên Google Drive của Khoa.
            </p>
          </div>

          <div>
            <p className="font-semibold text-slate-900 mb-1">3. Quy trình đọc và ghi chú nhận xét</p>
            <p className="text-slate-600">
              Giảng viên hướng dẫn mở trực tiếp báo cáo trên trình duyệt, thêm ghi chú gắn số trang và chọn <strong>Yêu cầu chỉnh sửa</strong> hoặc <strong>Duyệt bài nộp</strong>. Thông báo sẽ hiển thị ngay lập tức ở cổng Sinh viên.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}