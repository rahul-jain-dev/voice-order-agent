import assert from "node:assert/strict";
import test from "node:test";
import { isAllowedLiveTokenOrigin } from "../src/app/api/live-token/origin.ts";

function withEnvironment<T>(
  values: Record<string, string | undefined>,
  run: () => T,
) {
  const previous: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(values)) {
    previous[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }

  try {
    return run();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

function request(origin: string, host: string) {
  return new Request("https://example.test/api/live-token", {
    method: "POST",
    headers: { origin, host },
  });
}

test("allows an exact origin from ALLOWED_ORIGINS", () => {
  const allowed = withEnvironment(
    {
      ALLOWED_ORIGINS: "https://other.example, https://voice-order-agent-nu.vercel.app",
      NODE_ENV: "production",
    },
    () =>
      isAllowedLiveTokenOrigin(
        request("https://voice-order-agent-nu.vercel.app", "voice-order-agent-nu.vercel.app"),
      ),
  );

  assert.equal(allowed, true);
});

test("rejects an origin not listed in ALLOWED_ORIGINS", () => {
  const allowed = withEnvironment(
    {
      ALLOWED_ORIGINS: "https://voice-order-agent-nu.vercel.app",
      NODE_ENV: "production",
    },
    () =>
      isAllowedLiveTokenOrigin(
        request("https://voice-order-agent-nu.vercel.app.attacker.test", "attacker.test"),
      ),
  );

  assert.equal(allowed, false);
});

test("allows same-origin localhost requests during development", () => {
  const allowed = withEnvironment(
    {
      ALLOWED_ORIGINS: undefined,
      NODE_ENV: "development",
    },
    () => isAllowedLiveTokenOrigin(request("http://localhost:3000", "localhost:3000")),
  );

  assert.equal(allowed, true);
});

test("does not allow localhost requests in production without an explicit origin", () => {
  const allowed = withEnvironment(
    {
      ALLOWED_ORIGINS: undefined,
      NODE_ENV: "production",
    },
    () => isAllowedLiveTokenOrigin(request("http://localhost:3000", "localhost:3000")),
  );

  assert.equal(allowed, false);
});
