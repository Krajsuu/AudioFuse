const API_URL = import.meta.env.VITE_API_URL || "";

let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

function apiError(status, data) {
    const message = (data && typeof data === "object" && (data.message || data.error)) || `Błąd ${status}`;
    const error = new Error(message);
    error.status = status;
    error.data = data;
    return error;
}

export async function request(path, { method = "GET", body, token, headers: extra } = {}) {
    const headers = { ...extra };
    const isForm = body instanceof FormData;
    if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(API_URL + path, {
        method,
        headers,
        body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });

    const text = await response.text();
    let data;
    try {
        data = text ? JSON.parse(text) : null;
    } catch { data = text; }

    if (!response.ok) {
        if (response.status === 401 && token && onUnauthorized) onUnauthorized();
        throw apiError(response.status, data);
    }
    return data;
}

export function upload(path, formData, { token, onProgress } = {}) {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", API_URL + path);
        if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
        xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
        xhr.onload = () => {
            let data;
            try { data = JSON.parse(xhr.responseText); } catch { data = xhr.responseText; }
            if (xhr.status >= 200 && xhr.status < 300) resolve(data);
            else {
                if (xhr.status === 401 && onUnauthorized) onUnauthorized();
                reject(apiError(xhr.status, data));
            }
        };
        xhr.onerror = () => reject(apiError(0, { message: "Brak połączenia z serwerem" }));
        xhr.send(formData);
    });
}

export async function fetchBlob(path, { token } = {}) {
    const response = await fetch(API_URL + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!response.ok) {
        if (response.status === 401 && token && onUnauthorized) onUnauthorized();
        throw apiError(response.status, null);
    }
    return response.blob();
}
