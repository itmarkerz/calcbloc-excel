import { describe, expect, it } from "vitest";
import * as core from "../src/lib/core";
import type { CalcResponse } from "../src/lib/types";
import { countriesFixture, fixtureFetch, jsonResponse, loadFixture, makeDeps } from "./helpers";

// API 1.11: /countries lists calculation_years, the tax years the calculators can use (2027 and 2026 from 1 January 2027).
function fetch111() {
  const countries = countriesFixture();
  for (const c of countries.countries) if (c.code === "us") c.calculation_years = ["2027", "2026"];
  const usNet = loadFixture<CalcResponse>("calc/net-salary_country-us_region-ca_salary-60000.json")!;
  return fixtureFetch((u) => {
    if (u.pathname.endsWith("/countries")) return jsonResponse(200, countries);
    if (u.pathname.endsWith("/net-salary")) return jsonResponse(200, { ...usNet, year: u.searchParams.get("year") ?? "2027" });
    return undefined;
  });
}

describe("calculation years (API 1.11)", () => {
  it("calculates any year in calculation_years and sends it to the API", async () => {
    const { deps, fetch } = makeDeps({ fetch: fetch111() });
    expect(await core.net(deps, "us", 60000, "ca", 2027)).toBe(47806.56);
    expect(await core.net(deps, "us", 60000, "ca", "2026")).toBe(47806.56);
    const urls = fetch.calls.map((c) => c.url).filter((u) => u.includes("net-salary"));
    expect(urls).toEqual([
      "https://calcbloc.com/api/v1/net-salary?country=us&region=ca&salary=60000&year=2027",
      "https://calcbloc.com/api/v1/net-salary?country=us&region=ca&salary=60000&year=2026",
    ]);
  });

  it("leaves the year out when none is given, so the API uses the newest year that has started", async () => {
    const { deps, fetch } = makeDeps({ fetch: fetch111() });
    await core.net(deps, "us", 60000, "ca");
    expect(fetch.calls.map((c) => c.url).filter((u) => u.includes("net-salary"))).toEqual(["https://calcbloc.com/api/v1/net-salary?country=us&region=ca&salary=60000"]);
  });

  it("names the calculation years when another year is asked for", async () => {
    const { deps } = makeDeps({ fetch: fetch111() });
    await expect(core.net(deps, "us", 60000, "ca", 2025)).rejects.toMatchObject({ code: "unsupported_year", message: expect.stringContaining("2027, 2026") });
  });

  it("keeps to the current year with an API that has no calculation_years", async () => {
    const { deps } = makeDeps();
    await expect(core.net(deps, "us", 60000, "ca", 2027)).rejects.toMatchObject({ code: "unsupported_year", message: expect.stringContaining("2026 only") });
  });
});
