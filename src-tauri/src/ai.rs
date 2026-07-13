use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashSet;
use std::sync::Mutex;
use tauri::{Emitter, State, Window};

/// Request-IDs, deren Streams abgebrochen werden sollen.
#[derive(Default)]
pub struct ChatCancel(pub Mutex<HashSet<String>>);

#[derive(Deserialize, Clone)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

#[derive(Clone, Serialize)]
struct DeltaEvent {
    request_id: String,
    delta: String,
}

#[derive(Clone, Serialize)]
struct DoneEvent {
    request_id: String,
    error: Option<String>,
    cancelled: bool,
}

fn emit_delta(window: &Window, request_id: &str, delta: &str) {
    let _ = window.emit(
        "chat-delta",
        DeltaEvent {
            request_id: request_id.to_string(),
            delta: delta.to_string(),
        },
    );
}

fn emit_done(window: &Window, request_id: &str, error: Option<String>, cancelled: bool) {
    let _ = window.emit(
        "chat-done",
        DoneEvent {
            request_id: request_id.to_string(),
            error,
            cancelled,
        },
    );
}

fn http_error(status: u16, body: &str) -> String {
    let detail: String = body.chars().take(300).collect();
    match status {
        401 | 403 => "Authentifizierung fehlgeschlagen – bitte den API-Key in den Einstellungen prüfen.".into(),
        404 => "Modell oder Endpunkt nicht gefunden – bitte den Modellnamen prüfen.".into(),
        429 => "Rate-Limit erreicht – bitte kurz warten und erneut versuchen.".into(),
        _ => format!("Der KI-Anbieter antwortete mit Status {status}: {detail}"),
    }
}

/// Zieht aus einer geparsten Stream-Zeile den Text-Delta, das Done-Flag
/// und ggf. eine Fehlermeldung – je nach Anbieter-Format.
fn extract(provider: &str, v: &Value) -> (Option<String>, bool, Option<String>) {
    match provider {
        "ollama" => {
            if let Some(err) = v["error"].as_str() {
                return (None, true, Some(err.to_string()));
            }
            let delta = v["message"]["content"].as_str().map(String::from);
            let done = v["done"].as_bool().unwrap_or(false);
            (delta, done, None)
        }
        "claude" => match v["type"].as_str() {
            Some("content_block_delta") => {
                (v["delta"]["text"].as_str().map(String::from), false, None)
            }
            Some("message_stop") => (None, true, None),
            Some("error") => (
                None,
                true,
                Some(
                    v["error"]["message"]
                        .as_str()
                        .unwrap_or("Unbekannter Fehler")
                        .to_string(),
                ),
            ),
            _ => (None, false, None),
        },
        // Groq spricht das OpenAI-kompatible Format
        _ => {
            if let Some(err) = v["error"]["message"].as_str() {
                return (None, true, Some(err.to_string()));
            }
            let choice = &v["choices"][0];
            let delta = choice["delta"]["content"].as_str().map(String::from);
            let done = !choice["finish_reason"].is_null();
            (delta, done, None)
        }
    }
}

#[tauri::command]
pub async fn chat_stream(
    window: Window,
    state: State<'_, ChatCancel>,
    request_id: String,
    provider: String,
    base_url: Option<String>,
    api_key: Option<String>,
    model: String,
    system: Option<String>,
    messages: Vec<ChatMessage>,
) -> Result<(), String> {
    let client = reqwest::Client::new();
    let non_empty = |s: &Option<String>| s.clone().filter(|v| !v.trim().is_empty());

    let request = match provider.as_str() {
        "ollama" => {
            let base = non_empty(&base_url).unwrap_or_else(|| "http://localhost:11434".into());
            let mut msgs: Vec<Value> = Vec::new();
            if let Some(sys) = &system {
                msgs.push(json!({"role": "system", "content": sys}));
            }
            msgs.extend(
                messages
                    .iter()
                    .map(|m| json!({"role": m.role, "content": m.content})),
            );
            client
                .post(format!("{}/api/chat", base.trim_end_matches('/')))
                .json(&json!({"model": model, "stream": true, "messages": msgs}))
        }
        "claude" => {
            let key = non_empty(&api_key)
                .ok_or("Kein API-Key für Claude hinterlegt (Einstellungen → KI-Assistent).")?;
            let msgs: Vec<Value> = messages
                .iter()
                .map(|m| json!({"role": m.role, "content": m.content}))
                .collect();
            let mut body = json!({"model": model, "max_tokens": 4096, "stream": true, "messages": msgs});
            if let Some(sys) = &system {
                body["system"] = json!(sys);
            }
            client
                .post("https://api.anthropic.com/v1/messages")
                .header("x-api-key", key)
                .header("anthropic-version", "2023-06-01")
                .json(&body)
        }
        "groq" => {
            let key = non_empty(&api_key)
                .ok_or("Kein API-Key für Groq hinterlegt (Einstellungen → KI-Assistent).")?;
            let mut msgs: Vec<Value> = Vec::new();
            if let Some(sys) = &system {
                msgs.push(json!({"role": "system", "content": sys}));
            }
            msgs.extend(
                messages
                    .iter()
                    .map(|m| json!({"role": m.role, "content": m.content})),
            );
            client
                .post("https://api.groq.com/openai/v1/chat/completions")
                .bearer_auth(key)
                .json(&json!({"model": model, "stream": true, "messages": msgs}))
        }
        other => return Err(format!("Unbekannter KI-Anbieter: {other}")),
    };

    let resp = match request.send().await {
        Ok(r) => r,
        Err(e) => {
            let hint = if provider == "ollama" {
                " Läuft Ollama? (ollama serve)"
            } else {
                ""
            };
            emit_done(
                &window,
                &request_id,
                Some(format!("Verbindung fehlgeschlagen: {e}.{hint}")),
                false,
            );
            return Ok(());
        }
    };

    if !resp.status().is_success() {
        let status = resp.status().as_u16();
        let body = resp.text().await.unwrap_or_default();
        emit_done(&window, &request_id, Some(http_error(status, &body)), false);
        return Ok(());
    }

    let mut stream = resp.bytes_stream();
    let mut buf = String::new();
    let mut cancelled = false;

    'outer: while let Some(chunk) = stream.next().await {
        if state.0.lock().unwrap().contains(&request_id) {
            cancelled = true;
            break;
        }
        let chunk = match chunk {
            Ok(c) => c,
            Err(e) => {
                state.0.lock().unwrap().remove(&request_id);
                emit_done(
                    &window,
                    &request_id,
                    Some(format!("Verbindung abgebrochen: {e}")),
                    false,
                );
                return Ok(());
            }
        };
        buf.push_str(&String::from_utf8_lossy(&chunk));

        while let Some(pos) = buf.find('\n') {
            let line: String = buf[..pos].trim().to_string();
            buf.drain(..=pos);
            if line.is_empty() {
                continue;
            }
            // Ollama streamt NDJSON, Claude/Groq streamen SSE-"data:"-Zeilen
            let payload = if provider == "ollama" {
                line
            } else {
                match line.strip_prefix("data:") {
                    Some(rest) => rest.trim().to_string(),
                    None => continue,
                }
            };
            if payload == "[DONE]" {
                break 'outer;
            }
            let v: Value = match serde_json::from_str(&payload) {
                Ok(v) => v,
                Err(_) => continue,
            };
            let (delta, done, err) = extract(&provider, &v);
            if let Some(e) = err {
                state.0.lock().unwrap().remove(&request_id);
                emit_done(&window, &request_id, Some(e), false);
                return Ok(());
            }
            if let Some(d) = delta {
                if !d.is_empty() {
                    emit_delta(&window, &request_id, &d);
                }
            }
            if done {
                break 'outer;
            }
        }
    }

    state.0.lock().unwrap().remove(&request_id);
    emit_done(&window, &request_id, None, cancelled);
    Ok(())
}

#[tauri::command]
pub fn chat_cancel(state: State<'_, ChatCancel>, request_id: String) {
    state.0.lock().unwrap().insert(request_id);
}

#[tauri::command]
pub async fn list_ollama_models(base_url: Option<String>) -> Result<Vec<String>, String> {
    let base = base_url
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "http://localhost:11434".into());
    let resp = reqwest::get(format!("{}/api/tags", base.trim_end_matches('/')))
        .await
        .map_err(|e| format!("Ollama nicht erreichbar: {e}"))?;
    let v: Value = resp
        .json()
        .await
        .map_err(|e| format!("Antwort von Ollama unlesbar: {e}"))?;
    Ok(v["models"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|m| m["name"].as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default())
}
