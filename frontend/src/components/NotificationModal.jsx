import React, { useEffect, useState } from 'react';
import { portalApi } from '../api/portalApi';

function formatNotifTime(str) {
  if (!str) return '';
  const parts = String(str).split(' ');
  if (parts.length !== 2) return str;
  const [datePart, timePart] = parts;
  const [y, m, d] = datePart.split('-');
  if (!y || !m || !d) return str;
  return `${timePart} ${d}/${m}/${y}`;
}

export default function NotificationModal({ open, onClose, onUnreadChange, onOpenRelated }) {
  const [tab, setTab] = useState('all');
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const loadNotifications = async (selectedTab = tab) => {
    setLoading(true);
    try {
      const res = await portalApi.getNotifications(selectedTab);
      setItems(res.data || []);
      setUnreadCount(res.unreadCount ?? 0);
      if (onUnreadChange) onUnreadChange(res.unreadCount ?? 0);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      loadNotifications(tab);
    }
  }, [open, tab]);

  if (!open) return null;

  const handleMarkRead = async (id) => {
    try {
      const res = await portalApi.markNotificationRead(id);
      setUnreadCount(res.unreadCount ?? 0);
      if (onUnreadChange) onUnreadChange(res.unreadCount ?? 0);
      loadNotifications(tab);
    } catch (err) {
      console.error(err);
    }
  };

  const handleMarkAll = async () => {
    try {
      await portalApi.markAllNotificationsRead();
      setUnreadCount(0);
      if (onUnreadChange) onUnreadChange(0);
      loadNotifications(tab);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[540px] max-h-[85vh] bg-white rounded-2xl shadow-xl border border-slate-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-bold text-slate-900">Thông báo</h2>
            <p className="text-[12px] text-slate-500 mt-0.5">Chưa đọc: {unreadCount}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleMarkAll}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12px] font-medium text-slate-700 cursor-pointer"
            >
              ✓ Đánh dấu tất cả đã đọc
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12px] font-medium text-slate-700 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>

        <div className="px-5 border-b border-slate-200 flex items-center gap-5 text-[13px]">
          <button
            type="button"
            onClick={() => setTab('all')}
            className={`pb-2.5 font-semibold border-b-2 transition-colors cursor-pointer ${
              tab === 'all'
                ? 'border-[#2563eb] text-[#2563eb]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Tất cả
          </button>
          <button
            type="button"
            onClick={() => setTab('unread')}
            className={`pb-2.5 font-semibold border-b-2 transition-colors cursor-pointer ${
              tab === 'unread'
                ? 'border-[#2563eb] text-[#2563eb]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Chưa đọc ({unreadCount})
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-2.5 flex-1">
          {loading ? (
            <p className="text-[13px] text-slate-500 py-6 text-center">Đang tải thông báo...</p>
          ) : items.length === 0 ? (
            <p className="text-[13px] text-slate-500 py-4">Không có thông báo phù hợp.</p>
          ) : (
            items.map((item) => {
              const unread = item.is_read === 0;
              return (
                <div
                  key={item.id}
                  className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                    unread
                      ? 'bg-[#eff6ff] border-[#bfdbfe]'
                      : 'bg-white border-transparent hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className={`text-[13px] font-semibold ${unread ? 'text-[#1d4ed8]' : 'text-slate-900'}`}>
                      {item.title}
                    </p>
                    <p className="text-[12px] text-slate-600 mt-0.5 truncate">{item.subtitle}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{formatNotifTime(item.created_at)}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (unread) handleMarkRead(item.id);
                        if (onOpenRelated) onOpenRelated(item);
                        onClose();
                      }}
                      className="text-[12px] font-semibold text-[#2563eb] hover:underline cursor-pointer"
                    >
                      → Mở mục liên quan
                    </button>
                    {unread && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(item.id)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11.5px] font-medium text-slate-700 cursor-pointer"
                      >
                        Đã đọc
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}