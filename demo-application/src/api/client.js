const API_URL = import.meta.env.VITE_API_URL;

export async function request(path, { method = "GET", body, token} = {}){
    const headers = {"Content-Type": "application/json"}
    if (token) headers.Authorization = `Bearer ${token}`

    const response = await fetch(
        API_URL + path, {
            method,
            headers,
            body: body ? JSON.stringify(body) : undefined
        }
    );

    const text = await response.text();
    let data = text;
    try{
        data = JSON.parse(text);
    } catch { /* odpowiedź to zwykły tekst */}

    if(!response.ok){
        const error = new Error(`Błąd ${response.status}`);
        error.status = response.status;
        error.data = data;
        throw error;
    }
    return data
}