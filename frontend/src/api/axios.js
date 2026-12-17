import axios from "axios";

let memoryAuthToken = "";

export const setStoredAuthToken = (token) => {
  memoryAuthToken = typeof token === "string" ? token.trim() : "";
};

export const getStoredAuthToken = () => memoryAuthToken;

const rawBaseUrl = String(
  import.meta.env.VITE_API_URL || "http://localhost:5000/api"
).trim();
const normalizedBaseUrl = rawBaseUrl
  ? rawBaseUrl.replace(/\/+$/, "")
  : "http://localhost:5000/api";

const api = axios.create({
  baseURL: normalizedBaseUrl,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  const token = getStoredAuthToken();
  if (token) {
    if (typeof config.headers?.set === "function") {
      if (!config.headers.get("Authorization")) {
        config.headers.set("Authorization", `Bearer ${token}`);
      }
    } else {
      config.headers = config.headers || {};
      if (!config.headers.Authorization) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
  }
  return config;
});

export default api;