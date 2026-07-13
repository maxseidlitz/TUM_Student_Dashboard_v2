use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;

/// Hält einen von uns selbst gespawnten `ollama serve`-Prozess. Nur dieser
/// wird beim Beenden der App wieder gestoppt – eine bereits laufende, vom
/// Nutzer selbst gestartete Instanz bleibt unberührt.
#[derive(Default)]
pub struct ManagedOllamaProcess(pub Mutex<Option<Child>>);

fn is_local(base: &str) -> bool {
    base.contains("localhost") || base.contains("127.0.0.1")
}

async fn is_healthy(base: &str) -> bool {
    let client = match reqwest::Client::builder().timeout(Duration::from_millis(800)).build() {
        Ok(c) => c,
        Err(_) => return false,
    };
    client
        .get(format!("{}/api/tags", base.trim_end_matches('/')))
        .send()
        .await
        .map(|r| r.status().is_success())
        .unwrap_or(false)
}

async fn poll_until_healthy(base: &str, timeout: Duration) -> bool {
    let start = std::time::Instant::now();
    while start.elapsed() < timeout {
        if is_healthy(base).await {
            return true;
        }
        tokio::time::sleep(Duration::from_millis(300)).await;
    }
    false
}

/// Startet nur den `ollama`-Server (API), nie die grafische Ollama.app/Menüleiste.
/// Erst über PATH, dann über bekannte Installationspfade. Der Child-Prozess
/// wird in `state` abgelegt, damit wir ihn beim App-Beenden sauber killen können.
fn try_spawn_ollama_serve(state: &ManagedOllamaProcess) -> bool {
    let candidates = [
        "ollama",
        "/usr/local/bin/ollama",
        "/opt/homebrew/bin/ollama",
        "/Applications/Ollama.app/Contents/Resources/ollama",
    ];
    for bin in candidates {
        match Command::new(bin)
            .arg("serve")
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
        {
            Ok(child) => {
                *state.0.lock().unwrap() = Some(child);
                return true;
            }
            Err(_) => continue,
        }
    }
    false
}

/// Stellt sicher, dass die Ollama-API erreichbar ist – startet bei Bedarf
/// automatisch nur den Server-Prozess (`ollama serve`), nie die GUI-App.
/// Gibt einen Status zurück: already_running | started_process | start_failed
/// | not_found | remote (bei nicht-lokaler base_url).
#[tauri::command]
pub async fn ensure_ollama_running(
    state: tauri::State<'_, ManagedOllamaProcess>,
    base_url: Option<String>,
) -> Result<String, String> {
    let base = base_url
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "http://localhost:11434".into());

    if !is_local(&base) {
        return Ok("remote".into());
    }

    if is_healthy(&base).await {
        return Ok("already_running".into());
    }

    if try_spawn_ollama_serve(&state) {
        if poll_until_healthy(&base, Duration::from_secs(10)).await {
            return Ok("started_process".into());
        }
        // Kam nicht hoch – Kindprozess wieder aufräumen, keinen Zombie hinterlassen.
        if let Some(mut child) = state.0.lock().unwrap().take() {
            let _ = child.kill();
        }
        return Ok("start_failed".into());
    }

    Ok("not_found".into())
}

/// Beendet beim App-Exit den von uns selbst gespawnten `ollama serve`-Prozess.
/// Eine vom Nutzer selbst gestartete Instanz wird nicht angerührt.
pub fn shutdown_if_started(state: &ManagedOllamaProcess) {
    if let Some(mut child) = state.0.lock().unwrap().take() {
        let _ = child.kill();
    }
}
