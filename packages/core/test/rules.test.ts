import { describe, expect, it } from "vitest";
import { freigabestufe, regelwerk, type Paket } from "../src/index.js";

const basis: Paket = { k: "281", n: "Test", q: "1", a: "L", b: 20000, o: 20000, kr: "Routine", nw: false, lz: 2, mk: 20, src: "", sp: "" };
const rw = () => regelwerk({ A: 25000, B: 150000 });

describe("Freigabestufen", () => {
  it("Wertgrenzen bestimmen die Grundstufe", () => {
    expect(freigabestufe({ ...basis, o: 25000, b: 25000 }, rw()).l).toBe(0);
    expect(freigabestufe({ ...basis, o: 25001, b: 25001 }, rw()).l).toBe(1);
    expect(freigabestufe({ ...basis, o: 150001, b: 150001 }, rw()).l).toBe(2);
  });
  it("jede Eskalationsregel hebt Stufe A auf mindestens B", () => {
    expect(freigabestufe({ ...basis, o: 22001 }, rw())).toEqual({ l: 1, f: ["budget"] });
    expect(freigabestufe({ ...basis, nw: true }, rw())).toEqual({ l: 1, f: ["neu"] });
    expect(freigabestufe({ ...basis, kr: "Engpass" }, rw())).toEqual({ l: 1, f: ["kraljic"] });
    expect(freigabestufe({ ...basis, a: "W" }, rw())).toEqual({ l: 1, f: ["werk"] });
  });
  it("Regeln senken Stufe C nie", () => {
    expect(freigabestufe({ ...basis, o: 200000, b: 100000, a: "W" }, rw())).toEqual({ l: 2, f: ["budget", "werk"] });
  });
  it("abgeschaltete Regeln greifen nicht", () => {
    const r = rw(); r.regeln.werk = false;
    expect(freigabestufe({ ...basis, a: "W" }, r)).toEqual({ l: 0, f: [] });
  });
});
