import React, { useState } from 'react';
import { useAuth } from './context/AuthContext';
import { portalApi } from './api/portalApi';

const ROLES = [
  {
    id: 'student',
    label: 'Sinh viên',
    badge: 'CỔNG SINH VIÊN',
    title: 'Đăng nhập Sinh viên',
    desc: 'Nộp báo cáo PDF, mã nguồn ZIP, xem biên nhận và phản hồi của giảng viên.',
    cardDesc: 'Nộp báo cáo, lưu bản nháp, xem biên nhận và nhận xét.',
    sampleEmail: 'mancf779@gmail.com'
  },
  {
    id: 'teacher',
    label: 'Giảng viên',
    badge: 'CỔNG GIẢNG VIÊN',
    title: 'Đăng nhập Giảng viên',
    desc: 'Đọc báo cáo, ghi chú theo trang, duyệt bản sửa và tải tệp đã chấm.',
    cardDesc: 'Đọc báo cáo, ghi chú theo trang và duyệt bản sửa.',
    sampleEmail: 'gvhd.dacn@gmail.com'
  },
  {
    id: 'admin',
    label: 'Quản trị viên',
    badge: 'CỔNG QUẢN TRỊ VIÊN',
    title: 'Đăng nhập Quản trị viên',
    desc: 'Quản lý tài khoản, đợt nộp, phân công GV, cấu hình Drive và nhật ký.',
    cardDesc: 'Phân quyền, quản lý đợt nộp và nhật ký Drive.',
    sampleEmail: 'admin.dacn@gmail.com'
  }
];

export default function LoginPortal() {
  const { login } = useAuth();
  const [role, setRole] = useState('student');
  const [email, setEmail] = useState('mancf779@gmail.com');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');

  const activeRole = ROLES.find((r) => r.id === role) || ROLES[0];

  const handleSelectRole = (nextRole) => {
    setRole(nextRole);
    const found = ROLES.find((r) => r.id === nextRole);
    if (found) setEmail(found.sampleEmail);
    setError('');
    setInfoNotice('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoNotice('');
    setSubmitting(true);
    try {
      await login({
        email: email.trim(),
        password: password || '123456',
        role
      });
    } catch (err) {
      setError(err.message || 'Đăng nhập không thành công.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheck403 = async () => {
    setError('');
    setInfoNotice('');
    try {
      const res = await portalApi.checkRole(role);
      setInfoNotice(res.message);
    } catch (err) {
      setError(err.message || '403 Forbidden: Không có quyền truy cập.');
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* Cot trai */}
      <div className="lg:col-span-6 bg-[#f4f7fc] border-r border-[#e6edf5] px-8 sm:px-12 py-10 flex flex-col justify-between">
        <div>
          <span className="inline-block px-3 py-1 rounded-full bg-[#e8f1ff] text-[#2563eb] text-[10.5px] font-bold tracking-wider">
            CỔNG NỘP TRỰC TUYẾN
          </span>
          <h1 className="mt-5 text-[28px] sm:text-[32px] font-extrabold text-slate-900 leading-tight max-w-lg">
            Một nơi đáng tin cậy để đọc và lưu trữ đồ án.
          </h1>
          <p className="mt-3 text-[13.5px] text-slate-600 max-w-md leading-relaxed">
            Gửi báo cáo PDF và mã ZIP nguồn, theo dõi phản hồi theo từng trang và đồng bộ vào Google Drive của Khoa.
          </p>

          <div className="mt-8 space-y-3 max-w-md">
            {ROLES.map((item) => {
              const selected = item.id === role;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectRole(item.id)}
                  className={`w-full text-left px-4 py-3.5 rounded-xl border transition-all flex items-center gap-4 cursor-pointer ${
                    selected
                      ? 'bg-[#f0f7ff] border-[#60a5fa] shadow-xs'
                      : 'bg-white border-[#e2e8f0] hover:border-slate-300'
                  }`}
                >
                  <span
                    className={`w-24 shrink-0 text-[13px] font-bold ${
                      selected ? 'text-[#2563eb]' : 'text-slate-900'
                    }`}
                  >
                    {item.label}
                  </span>
                  <span className="text-[12.5px] text-slate-600 leading-snug">{item.cardDesc}</span>
                </button>
              );
            })}
          </div>
        </div>

        <p className="mt-10 text-[11px] text-slate-400 font-medium">
          CỔNG ĐỒ ÁN · Học kỳ 1 · 2026–2027
        </p>
      </div>

      {/* Cot phai */}
      <div className="lg:col-span-6 flex items-center justify-center px-6 py-10 bg-white">
        <div className="w-full max-w-[380px]">
          <span className="inline-block px-2.5 py-1 rounded-full bg-[#e8f1ff] text-[#2563eb] text-[10.5px] font-bold tracking-wide">
            {activeRole.badge}
          </span>
          <h2 className="mt-3 text-[22px] font-bold text-slate-900">{activeRole.title}</h2>
          <p className="mt-1.5 text-[12.5px] text-slate-500 leading-relaxed">{activeRole.desc}</p>

          {error && (
            <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-[12.5px] text-red-700">
              {error}
            </div>
          )}
          {infoNotice && (
            <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-[#eff6ff] border border-[#bfdbfe] text-[12.5px] text-[#1d4ed8]">
              {infoNotice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-[12.5px] font-semibold text-slate-700 mb-1.5">
                Email nhà trường
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@gmail.com"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-[13.5px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-[#2563eb]"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-semibold text-slate-700 mb-1.5">
                Mật khẩu
              </label>
              <div className="flex gap-2">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu (mẫu: 123456)"
                  className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-200 text-[13.5px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-[#2563eb]"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] font-medium text-slate-700 cursor-pointer"
                >
                  {showPass ? 'Ẩn' : 'Hiện'}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#2563eb] hover:bg-blue-700 text-white text-[13.5px] font-semibold transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Đang đăng nhập...' : `→ ${activeRole.title}`}
            </button>
          </form>

          <div className="mt-3.5 flex items-center justify-between text-[12px] font-semibold text-[#2563eb]">
            <button
              type="button"
              onClick={() => setInfoNotice('Vui lòng liên hệ Quản trị viên Khoa CNTT (admin.dacn@gmail.com) để cấp lại mật khẩu.')}
              className="hover:underline cursor-pointer"
            >
              Quên mật khẩu?
            </button>
            <button type="button" onClick={handleCheck403} className="hover:underline cursor-pointer">
              Kiểm tra quyền (403)
            </button>
          </div>

          <div className="mt-6 p-4 rounded-xl border border-slate-200 bg-white">
            <p className="text-[12px] font-semibold text-slate-700 mb-2.5">
              Chuyển sang cổng đăng nhập khác
            </p>
            <div className="flex items-center gap-2">
              {ROLES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectRole(item.id)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold border transition-colors cursor-pointer ${
                    item.id === role
                      ? 'bg-[#2563eb] text-white border-[#2563eb]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-slate-500 leading-relaxed">
              Tài khoản mẫu: <strong className="text-slate-700">mancf779@gmail.com</strong> ·{' '}
              <strong className="text-slate-700">gvhd.dacn@gmail.com</strong> ·{' '}
              <strong className="text-slate-700">admin.dacn@gmail.com</strong> (mật khẩu:{' '}
              <strong className="text-slate-700">123456</strong>)
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}