import create from 'zustand';
import { persist } from 'zustand/middleware';
import axios from 'axios';

const DEFAULT_API = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';
const DEMO_API = process.env.REACT_APP_DEMO_API_URL || 'http://localhost:5001/api';

const useAuthStore = create(
  persist(
    (set, get) => ({
      token: null,
      user: null,
      apiBaseUrl: null,
      isLoading: false,
      error: null,
      authInitialized: false,

      getApiBaseUrl: () => get().apiBaseUrl || DEFAULT_API,

      // Validate persisted token on app load; clear if invalid (e.g. server restarted)
      initializeAuth: async () => {
        const token = localStorage.getItem('token');
        const url = localStorage.getItem('apiBaseUrl') || DEFAULT_API;
        if (token) {
          try {
            const response = await axios.get(`${url}/auth/me`, {
              headers: { Authorization: `Bearer ${token}` }
            });
            set({ token, user: response.data.user, apiBaseUrl: url !== DEFAULT_API ? url : null, authInitialized: true });
          } catch (error) {
            localStorage.removeItem('token');
            localStorage.removeItem('apiBaseUrl');
            set({ token: null, user: null, apiBaseUrl: null, authInitialized: true });
          }
        } else {
          set({ authInitialized: true });
        }
      },

      // Enter demo mode (uses demo server on port 5001)
      enterDemoMode: async () => {
        set({ isLoading: true, error: null });
        try {
          const response = await axios.post(`${DEMO_API}/auth/demo-login`, {});
          const { token, user } = response.data;
          localStorage.setItem('token', token);
          localStorage.setItem('apiBaseUrl', DEMO_API);
          set({ token, user, apiBaseUrl: DEMO_API, isLoading: false });
          return { success: true };
        } catch (error) {
          const message = error.response?.data?.message || 'Demo server not running. Start with: npm run demo-server';
          set({ error: message, isLoading: false });
          return { success: false, error: message };
        }
      },

      // Login
      login: async (email, password) => {
        set({ isLoading: true, error: null });
        try {
          const baseUrl = get().apiBaseUrl || DEFAULT_API;
          const response = await axios.post(`${baseUrl}/auth/login`, {
            email,
            password
          });
          
          const { token, user } = response.data;
          localStorage.setItem('token', token);
          localStorage.removeItem('apiBaseUrl');
          set({ token, user, apiBaseUrl: null, isLoading: false });
          return { success: true };
        } catch (error) {
          const message = error.response?.data?.message || 'Login failed';
          set({ error: message, isLoading: false });
          return { success: false, error: message };
        }
      },

      // Register (always uses main server)
      register: async (userData) => {
        set({ isLoading: true, error: null });
        try {
          const baseUrl = DEFAULT_API;
          const response = await axios.post(`${baseUrl}/auth/register`, userData);
          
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
        const wasDemo = get().apiBaseUrl === DEMO_API;
        localStorage.removeItem('token');
        localStorage.removeItem('apiBaseUrl');
        set({ token: null, user: null, apiBaseUrl: null, error: null });
        return { wasDemo };
      },

      // Update user (safe merge - never lose existing user fields)
      updateUser: (userData) => {
        const current = get().user || {};
        const next = { ...current, ...userData };
        if (userData.resources && typeof userData.resources === 'object') {
          next.resources = { ...(current.resources || {}), ...userData.resources };
        }
        if (userData.weapons && typeof userData.weapons === 'object') {
          next.weapons = { ...(current.weapons || {}), ...userData.weapons };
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
          const response = await axios.put(`${get().getApiBaseUrl()}/auth/profile`, profileData, {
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
          await axios.put(`${get().getApiBaseUrl()}/auth/password`, {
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
          const response = await axios.post(`${get().getApiBaseUrl()}/game/claim-country`, payload, {
            headers: { Authorization: `Bearer ${get().token}` }
          });
          const data = response.data;
          if (data.success !== false) {
            const current = get().user || {};
            const next = {
              ...current,
              country: data.country || payload.countryName,
              currentTerritoryId: data.provinceId ?? current.currentTerritoryId
            };
            if (data.achievements) next.achievements = data.achievements;
            set({ user: next });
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
          const response = await axios.post(`${get().getApiBaseUrl()}/game/gather-resources`, {}, {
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
          ? { countryName: arg.countryName, provinceName: arg.provinceName, adm1Code: arg.adm1Code, forAlliance: arg.forAlliance }
          : { countryName: arg };
        try {
          const response = await axios.post(`${get().getApiBaseUrl()}/game/claim-province`, payload, {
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

export const useApiBaseUrl = () => useAuthStore(s => s.apiBaseUrl || DEFAULT_API);
export { useAuthStore, DEFAULT_API }; 