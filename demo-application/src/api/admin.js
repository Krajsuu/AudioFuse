import { request } from "./client";

export const getAdminStats = (token) => request("/api/admin/stats", { token });

export const getAdminTimeline = (token, days = 30) => request(`/api/admin/stats/timeline?days=${days}`, { token });

export const getAdminDistributions = (token) => request("/api/admin/stats/distributions", { token });

export const getSystemStatus = (token) => request("/api/admin/system", { token });
