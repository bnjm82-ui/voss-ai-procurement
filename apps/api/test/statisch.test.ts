import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { baueApp } from "../src/app.js";
import { connect, migrate } from "../src/db/index.js";

describe("Auslieferung der Web-App", () => {
  let app: Awaited<ReturnType<typeof baueApp>>;
  beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), "voss-web-"));
    mkdirSync(join(dir, "assets"));
    writeFileSync(join(dir, "index.html"), "<!doctype html><title>Voss</title>");
    writeFileSync(join(dir, "assets", "index-abc123.js"), "console.log(1)");
    writeFileSync(join(dir, "manifest.webmanifest"), "{}");
    writeFileSync(join(dir, "sw.js"), "");
    mkdirSync(join(dir, "icons"));
    writeFileSync(join(dir, "icons", "icon-192.png"), "");
    const db = await connect("memory://"); await migrate(db);
    app = await baueApp({ db, sicheresCookie: false, webDir: dir });
  }, 60_000);
  afterAll(async () => { await app.close(); });

  it("index.html, Service Worker und Manifest werden nie zwischengespeichert, gehashte Assets dauerhaft", async () => {
    expect((await app.inject({ url: "/" })).headers["cache-control"]).toBe("no-cache");
    expect((await app.inject({ url: "/irgendwas" })).headers["cache-control"]).toBe("no-cache");
    expect((await app.inject({ url: "/assets/index-abc123.js" })).headers["cache-control"]).toBe("public, max-age=31536000, immutable");
    // Handy-App: Service Worker und Manifest immer frisch, damit Updates sofort ankommen
    expect((await app.inject({ url: "/sw.js" })).headers["cache-control"]).toBe("no-cache");
    expect((await app.inject({ url: "/manifest.webmanifest" })).headers["cache-control"]).toBe("no-cache");
    expect((await app.inject({ url: "/icons/icon-192.png" })).headers["cache-control"]).toBe("public, max-age=3600");
  });
});
