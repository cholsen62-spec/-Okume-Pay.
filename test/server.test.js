"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { createApp } = require("../server");

async function withServer(run) {
  const app = createApp({ databasePath: ":memory:" });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await run(baseUrl);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    app.locals.db.close();
  }
}

async function register(baseUrl, email = "merchant@example.test") {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Marchand Test", email, password: "LongPassword!2026" })
  });
  const cookie = response.headers.get("set-cookie").split(";")[0];
  return { response, cookie };
}

async function withEnvironment(name, value, run) {
  const previous = process.env[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
  try {
    await run();
  } finally {
    if (previous === undefined) delete process.env[name];
    else process.env[name] = previous;
  }
}

test("health endpoint reports payment rails are not configured", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/health`);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.paymentProcessing, "not_configured");
  });
});

test("current-user endpoint returns an anonymous state without an HTTP error", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/me`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { user: null });
  });
});

test("register, authenticate, create request, and refuse to imply payment processing", async () => {
  await withServer(async (baseUrl) => {
    const { response, cookie } = await register(baseUrl);
    assert.equal(response.status, 201);
    const dashboard = await fetch(`${baseUrl}/api/dashboard`, { headers: { cookie } });
    const dashboardBody = await dashboard.json();
    assert.equal(dashboard.status, 200);
    assert.equal(dashboardBody.capabilities.paymentProcessing, false);

    const created = await fetch(`${baseUrl}/api/payment-requests`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ description: "Facture commande 12", amountMinor: 12500, currency: "XAF" })
    });
    const createdBody = await created.json();
    assert.equal(created.status, 201);
    assert.equal(createdBody.paymentRequest.status, "draft");

    const publicPage = await fetch(`${baseUrl}/api/payment-requests/${createdBody.paymentRequest.url.split("/").pop()}`);
    const publicBody = await publicPage.json();
    assert.equal(publicPage.status, 200);
    assert.equal(publicBody.status, "not_payable");
    const sharedPage = await fetch(createdBody.paymentRequest.url);
    assert.equal(sharedPage.status, 200);
    assert.match(await sharedPage.text(), /Cette référence n’accepte pas encore de paiement/);
  });
});

test("payment requests require a session and validate money values", async () => {
  await withServer(async (baseUrl) => {
    const unauthorized = await fetch(`${baseUrl}/api/payment-requests`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ description: "Not authorized", amountMinor: 100, currency: "XAF" })
    });
    assert.equal(unauthorized.status, 401);

    const { cookie } = await register(baseUrl);
    const invalid = await fetch(`${baseUrl}/api/payment-requests`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ description: "Invalid amount", amountMinor: 1.2, currency: "XAF" })
    });
    assert.equal(invalid.status, 400);
  });
});

test("payment requests remain private to their owner", async () => {
  await withServer(async (baseUrl) => {
    const first = await register(baseUrl, "first@example.test");
    const second = await register(baseUrl, "second@example.test");
    await fetch(`${baseUrl}/api/payment-requests`, {
      method: "POST",
      headers: { cookie: first.cookie, "content-type": "application/json" },
      body: JSON.stringify({ description: "Private request", amountMinor: 100, currency: "XAF" })
    });
    const list = await fetch(`${baseUrl}/api/payment-requests`, { headers: { cookie: second.cookie } });
    assert.deepEqual((await list.json()).paymentRequests, []);
  });
});

test("checkout-link endpoint only creates a non-payable reference", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/checkout-link`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ description: "Test", amount: 125.5, currency: "EUR", provider: "untrusted provider" })
    });
    const body = await response.json();
    assert.equal(response.status, 201);
    assert.match(body.ref, /^PAY_[A-F0-9]{16}$/);
    assert.equal(body.amountMinor, 12550);
    assert.equal(body.currency, "EUR");
    assert.equal(body.checkoutUrl, null);
    assert.equal(body.paymentProcessing, false);

    const invalid = await fetch(`${baseUrl}/api/checkout-link`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ description: "Bad amount", amount: -1, currency: "XAF" })
    });
    assert.equal(invalid.status, 400);
  });
});

test("webhook endpoint requires a configured secret and verifies the raw-body signature", async () => {
  await withEnvironment("OKP_WEBHOOK_SECRET", undefined, async () => {
    await withServer(async (baseUrl) => {
      const missingSecret = await fetch(`${baseUrl}/api/webhooks/psp`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "payment.succeeded" })
      });
      assert.equal(missingSecret.status, 503);
    });
  });

  await withEnvironment("OKP_WEBHOOK_SECRET", "test-secret-for-signature", async () => {
    await withServer(async (baseUrl) => {
      const payload = JSON.stringify({ type: "payment.succeeded", ref: "PAY_TEST" });
      const signature = crypto.createHmac("sha256", process.env.OKP_WEBHOOK_SECRET).update(payload).digest("hex");
      const accepted = await fetch(`${baseUrl}/api/webhooks/psp`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-signature-256": `sha256=${signature}` },
        body: payload
      });
      const acceptedBody = await accepted.json();
      assert.equal(accepted.status, 200);
      assert.equal(acceptedBody.received, true);
      assert.equal(acceptedBody.processed, false);

      const rejected = await fetch(`${baseUrl}/api/webhooks/psp`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-signature-256": "sha256=deadbeef" },
        body: payload
      });
      assert.equal(rejected.status, 401);
    });
  });
});

test("CORS preflight only permits the configured public site origin", async () => {
  await withEnvironment("ALLOWED_ORIGIN", "https://cholsen62-spec.github.io", async () => {
    await withServer(async (baseUrl) => {
      const allowed = await fetch(`${baseUrl}/api/checkout-link`, {
        method: "OPTIONS",
        headers: { origin: "https://cholsen62-spec.github.io", "access-control-request-method": "POST" }
      });
      assert.equal(allowed.status, 204);
      assert.equal(allowed.headers.get("access-control-allow-origin"), "https://cholsen62-spec.github.io");

      const rejected = await fetch(`${baseUrl}/api/checkout-link`, {
        method: "OPTIONS",
        headers: { origin: "https://attacker.example", "access-control-request-method": "POST" }
      });
      assert.equal(rejected.status, 403);
    });
  });
});
