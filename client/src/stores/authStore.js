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

      // Update user (safe merge - never lose existing user fields)
      updateUser: (userData) => {
        const current = get().user || {};
        const next = { ...current, ...userData };
        if (userData.resources && typeof userData.resources === 'object') {
          next.resources = { ...(current.resources || {}), ...userData.resources };
        }
        set({ user: next });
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
      },

      // Claim country (first claim). Arg: countryName string or { countryName, provinceName }
      claimCountry: async (arg) => {
        const payload = typeof arg === 'object' && arg !== null
          ? { countryName: arg.countryName, provinceName: arg.provinceName }
          : { countryName: arg };
        try {
          const response = await axios.post(`${API_BASE_URL}/game/claim-country`, payload, {
            headers: { Authorization: `Bearer ${get().token}` }
          });
          const data = response.data;
          if (data.success !== false) {
            const current = get().user || {};
            set({
              user: {
                ...current,
                country: data.country || payload.countryName,
                currentTerritoryId: data.provinceId ?? current.currentTerritoryId
              }
            });
            return { success: true, data };
          }
          set({ error: data.message || 'Failed to claim country' });
          return { success: false, error: data.message };
        } catch (error) {
          const message = error.response?.data?.message || 'Failed to claim country';
          set({ error: message });
          return { success: false, error: message };
        }
      },

      // Gather resources
      gatherResources: async () => {
        try {
          const response = await axios.post(`${API_BASE_URL}/game/gather-resources`, {}, {
            headers: { Authorization: `Bearer ${get().token}` }
          });
          const data = response.data;
          if (data.resources) get().updateUser({ resources: data.resources });
          return { success: true, data };
        } catch (error) {
          const message = error.response?.data?.message || 'Failed to gather resources';
          set({ error: message });
          return { success: false, error: message };
        }
      },

      // Claim additional province (for a fee). Arg: countryName string or { countryName, provinceName }
      claimProvince: async (arg) => {
        const payload = typeof arg === 'object' && arg !== null
          ? { countryName: arg.countryName, provinceName: arg.provinceName, adm1Code: arg.adm1Code }
          : { countryName: arg };
        try {
          const response = await axios.post(`${API_BASE_URL}/game/claim-province`, payload, {
            headers: { Authorization: `Bearer ${get().token}` }
          });
          const data = response.data;
          if (data.success === true) {
            if (data.resources) get().updateUser({ resources: data.resources });
            else if (data.creditsLeft != null) get().updateUser({ resources: { credits: data.creditsLeft } });
            return { success: true, data };
          }
          const message = data.message || 'Failed to claim province';
          set({ error: message });
          return { success: false, error: message };
        } catch (error) {
          const message = error.response?.data?.message || error.response?.data?.error || 'Failed to claim province';
          set({ error: message });
          return { success: false, error: message };
        }
      },
    }),
    {
      name: 'auth-storage',
      partialize: (state) => ({ token: state.token, user: state.user })
    }
  )
);

export { useAuthStore }; 