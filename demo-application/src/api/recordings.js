import { fetchBlob, request, upload } from "./client";

export const listRecordings = (token, { page = 0, size = 20 } = {}) =>
    request(`/api/recordings?page=${page}&size=${size}&sort=createdAt,desc`, { token });

export const getRecording = (token, id) => request(`/api/recordings/${id}`, { token });

export const getSegments = (token, id) => request(`/api/recordings/${id}/segments`, { token });

export function uploadRecording(token, file, onProgress, fileName) {
    const form = new FormData();
    form.append("file", file, fileName ?? file.name);
    return upload("/api/recordings", form, { token, onProgress });
}

export const deleteRecording = (token, id) => request(`/api/recordings/${id}`, { method: "DELETE", token });

export const reanalyzeRecording = (token, id) => request(`/api/recordings/${id}/reanalyze`, { method: "POST", token });

export const moderateRecording = (token, id) => request(`/api/recordings/${id}/moderate`, { method: "POST", token });

export const updateFlag = (token, flagId, status) =>
    request(`/api/flags/${flagId}`, { method: "PATCH", token, body: { status } });

export const getAudioBlob = (token, id, variant = "original") =>
    fetchBlob(`/api/recordings/${id}/audio?variant=${variant}`, { token });

export const getAdminStats = (token) => request("/api/admin/stats", { token });

export const listAllRecordings = (token, { page = 0, size = 20 } = {}) =>
    request(`/api/admin/recordings?page=${page}&size=${size}&sort=createdAt,desc`, { token });
