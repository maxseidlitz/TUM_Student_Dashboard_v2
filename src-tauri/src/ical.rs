/// Lädt eine iCalendar-Datei von einer URL. Läuft in Rust, damit CORS
/// (TUMonline setzt keine CORS-Header) die Webview nicht blockiert.
#[tauri::command]
pub async fn fetch_ical(url: String) -> Result<String, String> {
    let url = if let Some(rest) = url.strip_prefix("webcal://") {
        format!("https://{rest}")
    } else {
        url
    };
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err("Die Adresse ist keine gültige http(s)- oder webcal-URL.".into());
    }

    let client = reqwest::Client::builder()
        .user_agent("TUM-Study-Portal/0.1")
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Kalender nicht erreichbar: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!(
            "Der Kalender-Server antwortete mit Status {}. Prüfe, ob der Link noch gültig ist.",
            resp.status().as_u16()
        ));
    }

    let text = resp
        .text()
        .await
        .map_err(|e| format!("Antwort konnte nicht gelesen werden: {e}"))?;

    if !text.contains("BEGIN:VCALENDAR") {
        return Err("Die Antwort ist keine iCalendar-Datei (BEGIN:VCALENDAR fehlt).".into());
    }
    Ok(text)
}
