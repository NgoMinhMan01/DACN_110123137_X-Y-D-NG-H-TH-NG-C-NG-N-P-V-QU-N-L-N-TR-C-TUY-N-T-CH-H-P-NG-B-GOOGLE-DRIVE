import axiosClient from './axiosClient';

export const CATEGORY_LABELS = {
  DoAnCoSo: 'CoSoNganh (Cơ sở ngành)',
  DoAnChuyenNganh: 'ChuyenNganh (Chuyên ngành)',
  KhoaLuanTotNghiep: 'TotNghiep (Tốt nghiệp)'
};

export const CATEGORY_SHORT_CODES = {
  DoAnCoSo: 'CoSoNganh',
  DoAnChuyenNganh: 'ChuyenNganh',
  KhoaLuanTotNghiep: 'TotNghiep'
};

export const COHORT_OPTIONS = [
  { id: 'NienKhoa_26-27', label: 'NienKhoa_26-27 (Năm học 2026–2027)', classes: ['DA23TTA', 'DA23TTB', 'DA23TTC', 'DA23TTD'] },
  { id: 'NienKhoa_25-26', label: 'NienKhoa_25-26 (Năm học 2025–2026)', classes: ['DA23TTA', 'DA23TTB', 'DA23TTC', 'DA23TTD'] },
  { id: 'NienKhoa_24-25', label: 'NienKhoa_24-25 (Năm học 2024–2025)', classes: ['DA22TTA', 'DA22TTB', 'DA22TTC', 'DA22TTD'] },
  { id: 'NienKhoa_27-28', label: 'NienKhoa_27-28 (Năm học 2027–2028)', classes: ['DA24TTA', 'DA24TTB', 'DA24TTC', 'DA24TTD'] }
];

export const STATUS_META = {
  draft: { label: 'Bản nháp', className: 'bg-slate-100 text-slate-700' },
  pending_review: { label: 'Chờ nhận xét', className: 'bg-[#fef3c7] text-[#92400e]' },
  needs_revision: { label: 'Cần chỉnh sửa', className: 'bg-orange-100 text-orange-800' },
  approved: { label: 'Đã duyệt', className: 'bg-[#dcfce7] text-[#166534]' }
};

export const portalApi = {
  login: (payload) => axiosClient.post('/auth/login', payload),
  me: () => axiosClient.get('/auth/me'),
  changePassword: (payload) => axiosClient.post('/auth/change-password', payload),
  checkRole: (targetRole) => axiosClient.get('/auth/check-role', { params: { targetRole } }),

  getTeachers: () => axiosClient.get('/users/teachers'),
  getUsers: (params) => axiosClient.get('/users', { params }),
  createUser: (payload) => axiosClient.post('/users', payload),
  updateUser: (id, payload) => axiosClient.put(`/users/${id}`, payload),
  toggleUserStatus: (id, status) => axiosClient.patch(`/users/${id}/status`, { status }),
  deleteUser: (id) => axiosClient.delete(`/users/${id}`),

  getPeriods: (params) => axiosClient.get('/periods', { params }),
  getPeriodDetail: (id) => axiosClient.get(`/periods/${id}`),
  createPeriod: (payload) => axiosClient.post('/periods', payload),
  updatePeriod: (id, payload) => axiosClient.put(`/periods/${id}`, payload),
  deletePeriod: (id) => axiosClient.delete(`/periods/${id}`),

  getStats: () => axiosClient.get('/submissions/stats'),
  getSubmissions: (params) => axiosClient.get('/submissions', { params }),
  getSubmissionDetail: (id) => axiosClient.get(`/submissions/${id}`),
  createSubmission: (formData, onUploadProgress) =>
    axiosClient.post('/submissions', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress
    }),
  updateSubmission: (id, formData, onUploadProgress) =>
    axiosClient.put(`/submissions/${id}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress
    }),
  deleteSubmission: (id) => axiosClient.delete(`/submissions/${id}`),

  getMyNotes: (params) => axiosClient.get('/reviews/my-notes', { params }),
  getStudentNotes: () => axiosClient.get('/reviews/student-notes'),
  addReviewNote: (submissionId, payload) =>
    axiosClient.post(`/reviews/submissions/${submissionId}/notes`, payload),
  updateReviewNote: (noteId, payload) => axiosClient.put(`/reviews/notes/${noteId}`, payload),
  markNoteRead: (noteId) => axiosClient.patch(`/reviews/notes/${noteId}/read`),
  deleteReviewNote: (noteId) => axiosClient.delete(`/reviews/notes/${noteId}`),
  submitDecision: (submissionId, payload) =>
    axiosClient.post(`/reviews/submissions/${submissionId}/decision`, payload),

  getDocuments: (params) => axiosClient.get('/documents', { params }),
  uploadDocument: (formData) =>
    axiosClient.post('/documents', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
  deleteDocument: (id) => axiosClient.delete(`/documents/${id}`),

  getDriveConfig: () => axiosClient.get('/drive/config'),
  updateDriveConfig: (config) => axiosClient.put('/drive/config', { config }),
  testDriveConnection: () => axiosClient.post('/drive/test'),
  syncDrivePeriods: () => axiosClient.post('/drive/sync-periods'),
  pruneDrive: () => axiosClient.post('/drive/prune'),

  getNotifications: (filter = 'all') => axiosClient.get('/notifications', { params: { filter } }),
  markNotificationRead: (id) => axiosClient.patch(`/notifications/${id}/read`),
  markAllNotificationsRead: () => axiosClient.patch('/notifications/read-all'),

  getLogs: (params) => axiosClient.get('/logs', { params }),
  retryLog: (id) => axiosClient.post(`/logs/${id}/retry`)
};