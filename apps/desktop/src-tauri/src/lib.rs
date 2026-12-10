//! Desktop-Hülle für Voss AI Procurement.
//!
//! Die App bringt die Web-Oberfläche mit. Beim Start wählt man den Server des Unternehmens
//! (z. B. https://voss.firma.ch) oder die Offline-Demo. Mit Server lädt das Fenster die gehostete
//! App direkt; Anmeldung, Rechte und Daten bleiben damit vollständig auf dem Server.
//! Fremde Seiten bekommen keinen Zugriff auf Tauri-Funktionen (keine Capabilities für entfernte URLs).

use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::webview::DownloadEvent;
use tauri::{Manager, Url, WebviewUrl, WebviewWindowBuilder};

struct Start(Mutex<Option<Url>>);

pub fn run() {
    tauri::Builder::default()
        .manage(Start(Mutex::new(None)))
        .setup(|app| {
            let fenster = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Voss AI Procurement")
                .inner_size(1440.0, 900.0)
                .min_inner_size(1024.0, 680.0)
                .on_download(|webview, ereignis| {
                    // Exporte (CSV, JSON) landen im Ordner Downloads
                    if let DownloadEvent::Requested { destination, .. } = ereignis {
                        if let Ok(ordner) = webview.app_handle().path().download_dir() {
                            let name = destination.file_name().map(|n| n.to_owned()).unwrap_or_else(|| "voss-export".into());
                            *destination = ordner.join(name);
                        }
                    }
                    true
                })
                .build()?;
            *app.state::<Start>().0.lock().unwrap() = fenster.url().ok();

            let server = MenuItem::with_id(app, "server", "Server wechseln …", true, None::<&str>)?;
            let neu = MenuItem::with_id(app, "neu", "Neu laden", true, Some("CmdOrCtrl+R"))?;
            let drucken = MenuItem::with_id(app, "drucken", "Drucken …", true, Some("CmdOrCtrl+P"))?;
            // Eigener Eintrag statt des vordefinierten, der unter Linux nicht verfügbar ist
            let beenden = MenuItem::with_id(app, "beenden", "Beenden", true, Some("CmdOrCtrl+Q"))?;
            let app_menu = Submenu::with_items(app, "Voss", true, &[
                &server, &neu, &drucken,
                &PredefinedMenuItem::separator(app)?,
                &beenden,
            ])?;
            let bearbeiten = Submenu::with_items(app, "Bearbeiten", true, &[
                &PredefinedMenuItem::undo(app, Some("Widerrufen"))?,
                &PredefinedMenuItem::redo(app, Some("Wiederholen"))?,
                &PredefinedMenuItem::separator(app)?,
                &PredefinedMenuItem::cut(app, Some("Ausschneiden"))?,
                &PredefinedMenuItem::copy(app, Some("Kopieren"))?,
                &PredefinedMenuItem::paste(app, Some("Einsetzen"))?,
                &PredefinedMenuItem::select_all(app, Some("Alles auswählen"))?,
            ])?;
            app.set_menu(Menu::with_items(app, &[&app_menu, &bearbeiten])?)?;
            Ok(())
        })
        .on_menu_event(|app, ereignis| {
            let Some(w) = app.get_webview_window("main") else { return };
            match ereignis.id().as_ref() {
                "server" => {
                    // Zurück zur mitgelieferten Startseite mit Serverauswahl
                    if let Some(mut url) = app.state::<Start>().0.lock().unwrap().clone() {
                        url.set_query(Some("wahl=1"));
                        let _ = w.navigate(url);
                    }
                }
                "neu" => { let _ = w.reload(); }
                "drucken" => { let _ = w.print(); }
                "beenden" => app.exit(0),
                _ => {}
            }
        })
        .run(tauri::generate_context!())
        .expect("Voss AI Procurement konnte nicht starten");
}
