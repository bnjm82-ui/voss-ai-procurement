/**
 * Stellt die globalen Objekte bereit, die die Cockpit-Ansichten (src/legacy) erwarten.
 * Muss vor den Ansichten geladen werden (siehe main.ts).
 */
import * as THREE from "three";
import { REFERENZSZENARIO } from "@voss/core";
import { createEngine } from "./bridge/engine";
import { createStore } from "./bridge/store";

const w = window as unknown as Record<string, unknown>;
const VD = structuredClone(REFERENZSZENARIO);
const store = createStore();
w.THREE = THREE;
w.VD = VD;
w.VSTORE = store;
w.VE = createEngine(VD, store);
