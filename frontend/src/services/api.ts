import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const BASE_URL = process.env.EXPO_PUBLIC_API_URL
  ?? (__DEV__ ? 'http://localhost:3000' : 'https://api.parkpal.app');

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('parkpal_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  response => response,
  error => {
    const message = error.response?.data?.message || 'Something went wrong';
    return Promise.reject(new Error(message));
  }
);

// Parking APIs
export const parkingApi = {
  getAll: () => api.get('/parkings'),
  getNearby: (lat: number, lng: number) => api.get('/parkings/nearby', { params: { lat, lng } }),
  search: (params: Record<string, any>) => api.get('/parkings/search', { params }),
  getById: (id: string) => api.get(`/parkings/${id}`),
  getSuggestions: (q: string) => api.get('/parkings/suggestions', { params: { q } }),
};

// Reservation APIs
export const reservationApi = {
  create: (data: {
    parkingLocationId: string;
    reservationType: 'ONE_TIME' | 'LONG_TERM';
    startTime: string;
    endTime: string;
    cardBrand?: string;
    cardLast4?: string;
  }) => api.post('/reservations', data),
  getMine: () => api.get('/reservations/me'),
  getById: (id: string) => api.get(`/reservations/${id}`),
  cancel: (id: string) => api.patch(`/reservations/${id}/cancel`),
  validateEntry: (id: string) => api.patch(`/reservations/${id}/validate-entry`),
  validateExit: (id: string) => api.patch(`/reservations/${id}/validate-exit`),
};

// Owner APIs
export const ownerApi = {
  createParking: (data: any) => api.post('/owner/parkings', data),
  getParkings: () => api.get('/owner/parkings'),
  updateParking: (id: string, data: any) => api.patch(`/owner/parkings/${id}`, data),
  toggleActive: (id: string) => api.patch(`/owner/parkings/${id}/toggle-active`),
  getReservations: () => api.get('/owner/reservations'),
  approveReservation: (id: string) => api.patch(`/owner/reservations/${id}/approve`),
  rejectReservation: (id: string) => api.patch(`/owner/reservations/${id}/reject`),
  getStats: () => api.get('/owner/stats'),
};

// Admin APIs
export const adminApi = {
  getUsers: () => api.get('/admin/users'),
  updateUserStatus: (id: string, status: 'ACTIVE' | 'SUSPENDED') => api.patch(`/admin/users/${id}/status`, { status }),
  getParkings: () => api.get('/admin/parkings'),
  approveParking: (id: string) => api.patch(`/admin/parkings/${id}/approve`),
  rejectParking: (id: string, rejectionReason: string, rejectionReasonKey?: string) =>
    api.patch(`/admin/parkings/${id}/reject`, { rejectionReason, rejectionReasonKey }),
  getStats: () => api.get('/admin/stats'),
};

// Review APIs
export const reviewApi = {
  create: (data: { reservationId: string; rating: number; comment?: string }) =>
    api.post('/reviews', data),
  getByParking: (parkingId: string) => api.get(`/parkings/${parkingId}/reviews`),
  getOwnerReviews: () => api.get('/owner/reviews'),
};

// Notification APIs
export const notificationApi = {
  getAll: () => api.get('/notifications'),
  markRead: (id: string) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.patch('/notifications/read-all'),
  remove: (id: string) => api.delete(`/notifications/${id}`),
  paymentFailed: () => api.post('/notifications/payment-failed'),
};

// IoT simulation
export const iotApi = {
  simulateEntry: (reservationId: string, ticketCode: string) =>
    api.post('/iot/entry', { reservationId, ticketCode }),
  simulateExit: (reservationId: string) =>
    api.post('/iot/exit', { reservationId }),
  checkAvailability: (parkingId: string) =>
    api.post('/iot/simulate-availability', { parkingId }),
  openEntryGate: (ticketCode: string) =>
    api.post('/api/iot/open-entry-gate', { ticketCode }),
  openExitGate: (ticketCode: string) =>
    api.post('/api/iot/open-exit-gate', { ticketCode }),
};
