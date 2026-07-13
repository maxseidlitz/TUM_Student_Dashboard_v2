mod ai;
mod ical;
mod ollama;
mod slides;

use tauri::Manager;
use tauri_plugin_sql::{Migration, MigrationKind};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![
        Migration {
            version: 1,
            description: "init",
            sql: include_str!("../migrations/001_init.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "slides",
            sql: include_str!("../migrations/002_slides.sql"),
            kind: MigrationKind::Up,
        },
    ];

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:studyportal.db", migrations)
                .build(),
        )
        .manage(ai::ChatCancel::default())
        .manage(ollama::ManagedOllamaProcess::default())
        .invoke_handler(tauri::generate_handler![
            ical::fetch_ical,
            ai::chat_stream,
            ai::chat_cancel,
            ai::list_ollama_models,
            ollama::ensure_ollama_running,
            slides::convert_to_markdown,
            slides::embed_texts
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|handle, event| {
        if let tauri::RunEvent::Exit = event {
            ollama::shutdown_if_started(&handle.state::<ollama::ManagedOllamaProcess>());
        }
    });
}
