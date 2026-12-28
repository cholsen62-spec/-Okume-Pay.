"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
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
