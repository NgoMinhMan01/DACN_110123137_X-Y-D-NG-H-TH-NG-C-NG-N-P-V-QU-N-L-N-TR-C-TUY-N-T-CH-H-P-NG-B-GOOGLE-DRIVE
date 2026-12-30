import React from 'react';
import { useAuth } from './context/AuthContext';
import LoginPortal from './LoginPortal';
import StudentPortal from './StudentPortal';
import TeacherPortal from './TeacherPortal';
import AdminPortal from './AdminPortal';

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f4f7fb] text-[13.5px] text-slate-500">
        Đang khởi tạo Cổng Quản Lý Đồ Án...
      </div>
    );
  }

  if (!user) return <LoginPortal />;
  if (user.role === 'student') return <StudentPortal />;
  if (user.role === 'teacher') return <TeacherPortal />;
  if (user.role === 'admin') return <AdminPortal />;

  return <LoginPortal />;
}