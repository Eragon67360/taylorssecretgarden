import { describe, expect, it } from "vitest";

import { deployEnv, isProductionDeployment } from "@/lib/deploy-env";
import { isIndexable } from "@/lib/indexing";

describe("deployEnv", () => {
  it("is undefined for a local run and CI", () => {
    expect(deployEnv({})).toBeUndefined();
    expect(isProductionDeployment({})).toBe(false);
  });

  it("reads VERCEL_ENV on Vercel and APP_ENV when self-hosted", () => {
    expect(deployEnv({ VERCEL_ENV: "preview" })).toBe("preview");
    expect(deployEnv({ APP_ENV: "production" })).toBe("production");
  });

  it("lets APP_ENV win when both are set", () => {
    expect(deployEnv({ APP_ENV: "preview", VERCEL_ENV: "production" })).toBe("preview");
  });

  it("ignores values it does not know, and blank ones", () => {
    expect(deployEnv({ APP_ENV: "prod" })).toBeUndefined();
    expect(deployEnv({ APP_ENV: " ", VERCEL_ENV: "production" })).toBe("production");
  });
});

describe("isIndexable", () => {
  it("lets production be indexed, on Vercel or self-hosted, and nothing else", () => {
    expect(isIndexable({ VERCEL_ENV: "production" })).toBe(true);
    expect(isIndexable({ APP_ENV: "production" })).toBe(true);
    expect(isIndexable({ APP_ENV: "preview" })).toBe(false);
    expect(isIndexable({})).toBe(false);
  });
});
