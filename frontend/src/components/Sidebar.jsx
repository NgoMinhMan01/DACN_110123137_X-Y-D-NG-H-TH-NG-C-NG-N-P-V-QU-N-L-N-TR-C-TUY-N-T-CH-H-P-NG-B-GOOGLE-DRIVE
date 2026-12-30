import React, { useState } from 'react';
import { portalApi } from '../api/portalApi';

const ROLE_LABELS = {
  admin: 'Quản trị viên',
  teacher: 'Giảng viên',
  student: 'Sinh viên'
};

function MenuIcon({ icon, className = 'w-4 h-4' }) {
  const k = String(icon || '').toLowerCase();
  if (k.includes('home') || k.includes('overview')) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <polyline points="9 22 9 12 15 12 15 22" />
      </svg>
    );
  }
  if (k.includes('folder') || k.includes('period') || k.includes('doc')) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
      </svg>
    );
  }
  if (k.includes('upload') || k.includes('submit')) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="17 8 12 3 7 8" />
        <line x1="12" y1="3" x2="12" y2="15" />
      </svg>
    );
  }
  if (k.includes('list') || k.includes('history') || k.includes('submission')) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="8" y1="13" x2="16" y2="13" />
        <line x1="8" y1="17" x2="13" y2="17" />
      </svg>
    );
  }
  if (k.includes('note') || k.includes('feedback')) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    );
  }
  if (k.includes('user')) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    );
  }
  if (k.includes('drive') || k.includes('cloud')) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
      </svg>
    );
  }
  if (k.includes('log') || k.includes('system')) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
      </svg>
    );
  }
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
    </svg>
  );
}

export default function Sidebar({
  user,
  items = [],
  activeTab,
  onSelectTab,
  unreadCount = 0,
  onOpenNotifications,
  onOpenHelp,
  onLogout
}) {
  const [openMenu, setOpenMenu] = useState(null);

  // State modal doi mat khau
  const [pwdOpen, setPwdOpen] = useState(false);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [showPwd, setShowPwd] = useState(false);
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdMsg, setPwdMsg] = useState({ type: '', text: '' });

  const handleSelect = (id) => {
    setOpenMenu(null);
    if (onSelectTab) onSelectTab(id);
  };

  const openChangePassword = () => {
    setOpenMenu(null);
    setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setPwdMsg({ type: '', text: '' });
    setShowPwd(false);
    setPwdOpen(true);
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdMsg({ type: '', text: '' });

    if (!pwdForm.currentPassword || !pwdForm.newPassword || !pwdForm.confirmPassword) {
      setPwdMsg({ type: 'error', text: 'Vui lòng nhập đầy đủ cả 3 ô mật khẩu.' });
      return;
    }
    if (pwdForm.newPassword.length < 6) {
      setPwdMsg({ type: 'error', text: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
      return;
    }
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      setPwdMsg({ type: 'error', text: 'Mật khẩu xác nhận không khớp với mật khẩu mới.' });
      return;
    }
    if (pwdForm.currentPassword === pwdForm.newPassword) {
      setPwdMsg({ type: 'error', text: 'Mật khẩu mới phải khác mật khẩu hiện tại.' });
      return;
    }

    setPwdSaving(true);
    try {
      const res = await portalApi.changePassword(pwdForm);
      setPwdMsg({ type: 'success', text: res.message || 'Đổi mật khẩu thành công.' });
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setTimeout(() => setPwdOpen(false), 1200);
    } catch (err) {
      setPwdMsg({ type: 'error', text: err.message || 'Không thể đổi mật khẩu.' });
    } finally {
      setPwdSaving(false);
    }
  };

  return (
    <>
      <header className="tvu-navbar sticky top-0 z-40 w-full select-none">
        <div className="max-w-[1460px] mx-auto px-5 lg:px-8 min-h-[70px] py-2.5 flex items-center justify-between gap-4 flex-wrap">
          {/* Logo & Ten don vi */}
          <button
            type="button"
            onClick={() => handleSelect('overview')}
            className="flex items-center gap-3 text-left group cursor-pointer"
          >
            <div className="w-11 h-11 rounded-full bg-white text-[#1d4ed8] flex items-center justify-center shadow-md ring-2 ring-white/40 shrink-0 transition-transform duration-200 group-hover:scale-105">
              <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                <path d="M6 12v5c3 3 9 3 12 0v-5" />
              </svg>
            </div>
            <div className="leading-tight">
              <p className="text-[14.5px] font-extrabold text-white tracking-wide uppercase">
                KHOA CNTT · CỔNG ĐỒ ÁN
              </p>
              <p className="text-[11.5px] text-blue-100/90 font-medium mt-0.5">
                {ROLE_LABELS[user?.role] || 'Hệ thống'} · Học kỳ 1 (2026–2027)
              </p>
            </div>
          </button>

          {/* Cum dieu huong Pill + Dropdown */}
          <nav className="flex items-center gap-2 flex-wrap">
            {items.map((item) => {
              const hasChildren = Array.isArray(item.children) && item.children.length > 0;
              const isActive = hasChildren
                ? item.children.some((c) => c.id === activeTab)
                : activeTab === item.id;

              if (!hasChildren) {
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`px-4 py-2 rounded-full text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer ${
                      isActive ? 'tvu-nav-pill-active' : 'tvu-nav-pill'
                    }`}
                  >
                    <MenuIcon icon={item.icon || item.id} className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              }

              const isOpen = openMenu === item.id;
              return (
                <div
                  key={item.id}
                  className={`relative tvu-dropdown-group ${isOpen ? 'is-open' : ''}`}
                  onMouseLeave={() => setOpenMenu(null)}
                >
                  <button
                    type="button"
                    onClick={() => setOpenMenu(isOpen ? null : item.id)}
                    className={`px-4 py-2 rounded-full text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer ${
                      isActive ? 'tvu-nav-pill-active' : 'tvu-nav-pill'
                    }`}
                  >
                    <MenuIcon icon={item.icon || item.id} className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                    <svg
                      className="tvu-chevron w-3.5 h-3.5 transition-transform duration-200"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>

                  <div className="tvu-dropdown-panel absolute left-0 top-full pt-2.5 min-w-[235px] z-50">
                    <div className="bg-white rounded-2xl shadow-[0_18px_40px_-10px_rgba(15,23,42,0.22)] border border-slate-100 p-2 space-y-1">
                      {item.children.map((child) => {
                        const childActive = child.id === activeTab;
                        return (
                          <button
                            key={child.id}
                            type="button"
                            onClick={() => handleSelect(child.id)}
                            className={`tvu-dropdown-item w-full px-3.5 py-2.5 rounded-xl text-left text-[13.5px] flex items-center gap-3 cursor-pointer ${
                              childActive
                                ? 'bg-blue-50 text-blue-700 font-bold'
                                : 'text-slate-700 font-medium'
                            }`}
                          >
                            <span
                              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                childActive ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-600'
                              }`}
                            >
                              <MenuIcon icon={child.icon || child.id} className="w-3.5 h-3.5" />
                            </span>
                            <span className="truncate">{child.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}

            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                className="tvu-nav-pill relative px-4 py-2 rounded-full text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                <span>Thông báo</span>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10.5px] font-bold leading-none tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}

            {/* Dropdown Tai khoan (Doi mat khau, Tro giup, Dang xuat) */}
            <div
              className={`relative tvu-dropdown-group ${openMenu === '__user__' ? 'is-open' : ''}`}
              onMouseLeave={() => setOpenMenu(null)}
            >
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === '__user__' ? null : '__user__')}
                className="tvu-nav-pill px-4 py-2 rounded-full text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <span className="w-5 h-5 rounded-full bg-white/25 flex items-center justify-center text-[11px] font-bold">
                  {(user?.full_name || 'U').trim().charAt(0).toUpperCase()}
                </span>
                <span className="max-w-[140px] truncate">{user?.full_name || 'Tài khoản'}</span>
                <svg
                  className="tvu-chevron w-3.5 h-3.5 transition-transform duration-200"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              <div className="tvu-dropdown-panel absolute right-0 top-full pt-2.5 min-w-[245px] z-50">
                <div className="bg-white rounded-2xl shadow-[0_18px_40px_-10px_rgba(15,23,42,0.22)] border border-slate-100 p-2 space-y-1">
                  <div className="px-3.5 py-2.5 border-b border-slate-100 mb-1">
                    <p className="text-[13.5px] font-bold text-slate-900 truncate">{user?.full_name}</p>
                    <p className="text-[11.5px] font-mono text-slate-500 truncate mt-0.5">{user?.code || user?.email}</p>
                  </div>

                  <button
                    type="button"
                    onClick={openChangePassword}
                    className="tvu-dropdown-item w-full px-3.5 py-2.5 rounded-xl text-left text-[13.5px] font-medium text-slate-700 flex items-center gap-3 cursor-pointer"
                  >
                    <span className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                      </svg>
                    </span>
                    <span>Đổi mật khẩu</span>
                  </button>

                  {onOpenHelp && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onOpenHelp();
                      }}
                      className="tvu-dropdown-item w-full px-3.5 py-2.5 rounded-xl text-left text-[13.5px] font-medium text-slate-700 flex items-center gap-3 cursor-pointer"
                    >
                      <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <circle cx="12" cy="12" r="10" />
                          <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                          <line x1="12" y1="17" x2="12.01" y2="17" />
                        </svg>
                      </span>
                      <span>Trung tâm trợ giúp</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onLogout}
                    className="tvu-dropdown-item w-full px-3.5 py-2.5 rounded-xl text-left text-[13.5px] font-semibold text-red-600 hover:!bg-red-50 hover:!text-red-700 flex items-center gap-3 cursor-pointer"
                  >
                    <span className="w-7 h-7 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                        <polyline points="16 17 21 12 16 7" />
                        <line x1="21" y1="12" x2="9" y2="12" />
                      </svg>
                    </span>
                    <span>Đăng xuất</span>
                  </button>
                </div>
              </div>
            </div>
          </nav>
        </div>
      </header>

      {/* Modal Doi mat khau */}
      {pwdOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setPwdOpen(false)}
        >
          <div
            className="w-full max-w-[440px] bg-white rounded-2xl shadow-2xl border border-slate-100 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-[17px] font-extrabold text-[#1e3a8a]">Đổi Mật Khẩu</h3>
                <p className="text-[12.5px] text-slate-500 mt-0.5">
                  Tài khoản: <strong className="text-slate-700">{user?.email || user?.code}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPwdOpen(false)}
                className="px-2.5 py-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 text-[13px] font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            {pwdMsg.text && (
              <div
                className={`mb-4 px-3.5 py-2.5 rounded-xl text-[13px] font-medium border ${
                  pwdMsg.type === 'error'
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                }`}
              >
                {pwdMsg.text}
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-3.5 text-[13.5px]">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mật khẩu hiện tại *</label>
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={pwdForm.currentPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                  placeholder="Nhập mật khẩu hiện tại"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mật khẩu mới (tối thiểu 6 ký tự) *</label>
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={pwdForm.newPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                  placeholder="Nhập mật khẩu mới"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Xác nhận mật khẩu mới *</label>
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={pwdForm.confirmPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
                  placeholder="Nhập lại mật khẩu mới"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-[12.5px] text-slate-600 cursor-pointer select-none pt-0.5">
                <input
                  type="checkbox"
                  checked={showPwd}
                  onChange={(e) => setShowPwd(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Hiển thị mật khẩu
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPwdOpen(false)}
                  className="tvu-btn-ghost px-4 py-2 rounded-full font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={pwdSaving}
                  className="tvu-btn-primary px-5 py-2 rounded-full text-white font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {pwdSaving ? 'Đang lưu...' : 'Cập nhật mật khẩu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}