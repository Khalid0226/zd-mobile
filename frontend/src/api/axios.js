import axios from "axios";

let memoryAuthToken = "";

export const setStoredAuthToken = (token) => {
  memoryAuthToken = typeof token === "string" ? token.trim() : "";
};

export const getStoredAuthToken = () => memoryAuthToken;

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  const token = getStoredAuthToken();
  if (token && !config.headers?.Authorization) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;