import axios from "axios";

export const api = axios.create({ baseURL: "/backend-api", headers: { "Content-Type": "application/json" }, timeout: 20000 });
export const authApi = axios.create({ baseURL: "/api/auth", headers: { "Content-Type": "application/json" }, timeout: 20000 });

api.interceptors.response.use((response) => response, (error) => {
  if (error.response?.status === 401 && typeof window !== "undefined") {
    if (!window.location.pathname.startsWith("/login") && !window.location.pathname.startsWith("/register")) window.dispatchEvent(new Event("fraudshield:unauthorized"));
  }
  return Promise.reject(error);
});

export function apiError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const message = error.response?.data?.message;
    const backendMessage = Array.isArray(message) ? message.join(" ") : typeof message === "string" ? message : undefined;
    if (status === 401) return backendMessage || "Your session has expired. Sign in again.";
    if (status === 403) return backendMessage || "Your account does not have permission to do that.";
    if (status === 404) return backendMessage || "The requested FraudShield record was not found.";
    if (status === 429) return "Too many requests. Wait a moment, then try again.";
    if (status === 502 && backendMessage === "FraudShield API is unavailable") return "The frontend server could not connect to the configured FraudShield API. Check NEXT_PUBLIC_API_URL and try again.";
    if (status === 504) return "The FraudShield API did not respond in time. Try again shortly.";
    if (status && status >= 500) return `FraudShield returned a server error (${status}). Try again shortly.`;
    if (backendMessage) return backendMessage;
    if (error.code === "ECONNABORTED") return "The API took too long to respond. Try again.";
    if (!error.response) return "Could not reach the FraudShield frontend. Check your connection and try again.";
  }
  return "Something went wrong. Please try again.";
}
