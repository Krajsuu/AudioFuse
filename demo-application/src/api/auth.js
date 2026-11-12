import { request } from "./client";

export const login = (email, password) => 
    request("/api/identity/login", { method: "POST", body: {email, password}});

export const register = (email, password) =>
    request("/api/identity/register", { method: "POST", body:{email, password}});

export const verify = (token) =>
    request(`/api/identity/verify?token=${encodeURIComponent(token)}`);