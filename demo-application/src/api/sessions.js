import { request } from "./client";

export const getHistory = (token) => request("/api/sessions/history", {token});
export const getAdminStats = (token) => request("/api/admin/sessions/stats", {token});