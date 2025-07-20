import create from 'zustand';
import { persist } from 'zustand/middleware';
import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

const useAuthStore = create(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      isLoading: false,
      error: null,

      // Initialize auth from localStorage
      initializeAuth: async () => {
        const token = localStorage.getItem('token');
        if (token) {
          try {
            const response = await axios.get(`${API_BASE_URL}/auth/me`, {
              headers: { Authorization: `Bearer ${token}` }
            });
            set({ token, user: response.data.user });
          } catch (error) {
            localStorage.removeItem('token');
            set({ token: null, user: null });
          }
        }
      },

      // Login
      login: async (email, password) => {
        set({ isLoading: true, error: null });
        try {
          const response = await axios.post(`${API_BASE_URL}/auth/login`, {
            email,
            password
          });
          
          const { token, user } = response.data;
          localStorage.setItem('token', token);
          set({ token, user, isLoading: false });
          return { success: true };
        } catch (error) {
          const message = error.response?.data?.message || 'Login failed';
          set({ error: message, isLoading: false });
          return { success: false, error: message };
        }
      },

      // Register
      register: async (userData) => {
        set({ isLoading: true, error: null });
        try {
          const response = await axios.post(`${API_BASE_URL}/auth/register`, userData);
          
          const { token, user } = response.data;
          localStorage.setItem('token', token);
          set({ token, user, isLoading: false });
          return { success: true };
        } catch (error) {
          const message = error.response?.data?.message || 'Registration failed';
          set({ error: message, isLoading: false });
          return { success: false, error: message };
        }
      },

      // Logout
      logout: () => {
        localStorage.removeItem('token');
        set({ token: null, user: null, error: null });
      },

      // Update user
      updateUser: (userData) => {
        set({ user: { ...get().user, ...userData } });
      },

      // Clear error
      clearError: () => {
        set({ error: null });
      },

      // Update profile
      updateProfile: async (profileData) => {
        try {
          const response = await axios.put(`${API_BASE_URL}/auth/profile`, profileData, {
            headers: { Authorization: `Bearer ${get().token}` }
          });
          set({ user: { ...get().user, ...response.data.user } });
          return { success: true };
        } catch (error) {
          const message = error.response?.data?.message || 'Profile update failed';
          set({ error: message });
          return { success: false, error: message };
        }
      },

      // Change password
      changePassword: async (currentPassword, newPassword) => {
        try {
          await axios.put(`${API_BASE_URL}/auth/password`, {
            currentPassword,
            newPassword
          }, {
            headers: { Authorization: `Bearer ${get().token}` }
          });
          return { success: true };
        } catch (error) {
          const message = error.response?.data?.message || 'Password change failed';
          set({ error: message });
          return { success: false, error: message };
        }
      }
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({ token: state.token, user: state.user })
    }
  )
);

export { useAuthStore }; 