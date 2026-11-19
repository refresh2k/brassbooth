/**
 * Offline gazetteer tests: search finds the required places with
 * correct coordinates, and the bundled counts hold.
 */
import { describe, expect, it } from "vitest";
import meta from "./geo-data/build-meta.json";
import { loadGeo, searchGeo } from "./geo";

describe("gazetteer", () => {
  it("bundles full city/ZIP counts", () => {
    expect(meta.counts.usCities).toBeGreaterThan(37000);
    expect(meta.counts.worldCities).toBeGreaterThan(30000);
    expect(meta.counts.usZips).toBeGreaterThan(40000);
    expect(meta.totalGzip).toBeLessThan(2048 * 1024);
  });

  it("finds the small town Carencro, LA", async () => {
    const index = await loadGeo();
    const hits = searchGeo(index, "Carencro");
    const first = hits[0];
    expect(first.name).toBe("Carencro");
    expect(first.sub).toBe("Louisiana");
    expect(first.latitude).toBeCloseTo(30.3115, 3);
    expect(first.longitude).toBeCloseTo(-92.0385, 3);
    expect(first.tz).toBe("America/Chicago");
  });

  it("finds Tokyo with its timezone", async () => {
    const index = await loadGeo();
    const hits = searchGeo(index, "Tokyo");
    const tokyo = hits.find(
      (h) => h.name === "Tokyo" && h.sub === "Japan",
    );
    expect(tokyo).toBeDefined();
    expect(tokyo!.latitude).toBeCloseTo(35.6895, 3);
    expect(tokyo!.longitude).toBeCloseTo(139.6917, 3);
    expect(tokyo!.tz).toBe("Asia/Tokyo");
  });

  it("finds US ZIP codes with coordinates", async () => {
    const index = await loadGeo();
    const hits = searchGeo(index, "70520");
    expect(hits[0].kind).toBe("zip");
    expect(hits[0].sub).toBe("Carencro, LA");
    expect(hits[0].latitude).toBeCloseTo(30.3244, 3);
    expect(hits[0].longitude).toBeCloseTo(-92.0423, 3);
    expect(hits[0].tz).toBe("America/Chicago");
  });

  it("disambiguates same-name cities by region", async () => {
    const index = await loadGeo();
    const hits = searchGeo(index, "Portland, Maine");
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].name).toBe("Portland");
    expect(hits[0].sub).toBe("Maine");
  });
});
