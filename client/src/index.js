import React from 'react';
import ReactDOM from 'react-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import './index.css';
import App from './App';

// Show a toast on any API error; avoid spamming on 429 (rate limit)
let last429Toast = 0;
const RATE_LIMIT_TOAST_COOLDOWN_MS = 15000; // only one 429 toast per 15 seconds

axios.interceptors.response.use(
  (res) => res,
  (err) => {
    const message = err.response?.data?.message || err.response?.data?.error || err.message || 'Request failed';
    const status = err.response?.status;
    if (status === 401) {
      toast.error('Session expired. Please log in again.');
    } else if (status === 429) {
      const now = Date.now();
      if (now - last429Toast > RATE_LIMIT_TOAST_COOLDOWN_MS) {
        last429Toast = now;
        toast.error('Too many requests. Please wait a moment before trying again.');
      }
    } else if (status && status >= 400) {
      toast.error(message);
    }
    return Promise.reject(err);
  }
);

ReactDOM.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
  document.getElementById('root')
); 