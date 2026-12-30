import axios from 'axios';

const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 120000
});

axiosClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('dacn_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

axiosClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const status = error.response?.status;
    const data = error.response?.data;
    const message = data?.message || error.message || 'Không thể kết nối máy chủ.';
    const customErr = new Error(message);
    customErr.status = status;
    customErr.data = data;

    if (status === 401 && !error.config?.url?.includes('/auth/login')) {
      localStorage.removeItem('dacn_token');
      localStorage.removeItem('dacn_user');
      window.dispatchEvent(new Event('dacn:unauthorized'));
    }
    return Promise.reject(customErr);
  }
);

export default axiosClient;