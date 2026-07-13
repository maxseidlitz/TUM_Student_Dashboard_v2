use serde_json::{json, Value};
use std::time::Duration;
use tauri_plugin_shell::ShellExt;

/// Wandelt eine Folien-Datei (PDF/PPTX) in Markdown/Text.
/// Bevorzugt den gebündelten markitdown-Sidecar; im Dev-Betrieb (Sidecar noch
/// nicht gebaut) fällt es auf ein `markitdown` im PATH zurück.
#[tauri::command]
pub async fn convert_to_markdown(app: tauri::AppHandle, path: String) -> Result<String, String> {
    // 1) Gebündelter Sidecar
    if let Ok(cmd) = app.shell().sidecar("markitdown") {
        match cmd.arg(&path).output().await {
            Ok(out) if out.status.success() => {
                return Ok(String::from_utf8_lossy(&out.stdout).to_string());
            }
            Ok(out) => {
                let err = String::from_utf8_lossy(&out.stderr);
                // Sidecar da, aber Konvertierung schlug fehl → echten Fehler zeigen
                if !err.trim().is_empty() {
                    return Err(format!("markitdown: {}", err.chars().take(400).collect::<String>()));
                }
            }
            Err(_) => { /* Sidecar nicht vorhanden → Fallback */ }
        }
    }

    // 2) Dev-Fallback: markitdown aus dem PATH
    let path_clone = path.clone();
    let result = tokio::task::spawn_blocking(move || {
        std::process::Command::new("markitdown")
            .arg(&path_clone)
            .output()
    })
    .await
    .map_err(|e| e.to_string())?;

    match result {
        Ok(out) if out.status.success() => Ok(String::from_utf8_lossy(&out.stdout).to_string()),
        Ok(out) => Err(format!(
            "markitdown-Konvertierung fehlgeschlagen: {}",
            String::from_utf8_lossy(&out.stderr).chars().take(400).collect::<String>()
        )),
        Err(_) => Err(
            "markitdown ist nicht verfügbar. Der gebündelte Konverter fehlt und es ist kein 'markitdown' im PATH installiert."
                .into(),
        ),
    }
}

/// Erzeugt Embeddings über die lokale Ollama-Instanz (`/api/embed`, Batch).
/// Läuft immer lokal – Folieninhalte verlassen das Gerät nicht.
#[tauri::command]
pub async fn embed_texts(
    base_url: Option<String>,
    model: String,
    texts: Vec<String>,
) -> Result<Vec<Vec<f32>>, String> {
    if texts.is_empty() {
        return Ok(vec![]);
    }
    let base = base_url
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "http://localhost:11434".into());

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(120))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .post(format!("{}/api/embed", base.trim_end_matches('/')))
        .json(&json!({ "model": model, "input": texts }))
        .send()
        .await
        .map_err(|e| format!("Embedding-Anfrage fehlgeschlagen: {e}. Läuft Ollama?"))?;

    if !resp.status().is_success() {
        let status = resp.status().as_u16();
        let body = resp.text().await.unwrap_or_default();
        if status == 404 {
            return Err(format!(
                "Embedding-Modell '{model}' nicht gefunden. Bitte in den Einstellungen laden (ollama pull {model})."
            ));
        }
        return Err(format!("Ollama-Embeddings antworteten mit Status {status}: {}", body.chars().take(200).collect::<String>()));
    }

    let v: Value = resp.json().await.map_err(|e| e.to_string())?;
    let arr = v["embeddings"]
        .as_array()
        .ok_or("Antwort ohne 'embeddings'-Feld")?;
    let mut out = Vec::with_capacity(arr.len());
    for row in arr {
        let vec: Vec<f32> = row
            .as_array()
            .ok_or("Embedding ist kein Array")?
            .iter()
            .filter_map(|n| n.as_f64().map(|f| f as f32))
            .collect();
        out.push(vec);
    }
    Ok(out)
}
