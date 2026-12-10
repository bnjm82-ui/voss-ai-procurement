/**
 * Brücke für die Ansicht „Gebäudemodell“: lädt den IFC-Viewer (mit web-ifc, rund 1,7 MB) erst,
 * wenn jemand den Reiter „Eigenes IFC“ öffnet.
 */
export function installiereIfc() {
  (window as any).VIFC = {
    mount(host: HTMLElement, seite: HTMLElement) {
      host.innerHTML = '<p class="muted" style="padding:20px">IFC-Viewer wird geladen …</p>';
      import("./viewer").then(v => v.mount(host, seite)).catch(e => { host.innerHTML = `<p class="rechte-hinweis" style="margin:20px">IFC-Viewer konnte nicht geladen werden: ${String((e as Error).message).replace(/</g, "&lt;")}</p>`; });
    }
  };
}
