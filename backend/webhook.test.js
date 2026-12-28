import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import express from "express";
import routes from "./src/routes/whatsappRoutes.js";
import jwt from "jsonwebtoken";
import axios from "axios";
import Customer from "./src/models/Customer.js";
import Message from "./src/models/Message.js";
import User from "./src/models/User.js";

test("authenticated replies and live events with simulated Meta", async (t) => {
  Object.assign(process.env, {
    WHATSAPP_MODE: "cloud",
    WHATSAPP_API_VERSION: "v25.0",
    WHATSAPP_ACCESS_TOKEN: "fake",
    WHATSAPP_PHONE_NUMBER_ID: "123",
    JWT_SECRET: "test",
  });
  const app = express();
  app.use(routes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  await new Promise((r) => server.once("listening", r));
  const url = "http://127.0.0.1:" + server.address().port;
  t.mock.method(User, "exists", async()=>true);
  const headers = {
    "Content-Type": "application/json",
    Authorization:
      "Bearer " + jwt.sign({ id: "a".repeat(24), version:0,session:'test' }, "test", { expiresIn: 60 }),
  };
  const body = JSON.stringify({
    to: "919999999999",
    text: "hello",
    requestId: "a".repeat(24),
  });
  const send = async () =>
    (await fetch(url + "/reply", { method: "POST", headers, body })).status;
  assert.equal((await fetch(url + "/reply", { method: "POST" })).status, 401);
  const events = await fetch(url + "/events", { headers });
  const reader = events.body.getReader();
  await reader.read();
  let timestamp = Date.now() / 1000 - 90000,
    optedOut = false,
    saved = false;
  t.mock.method(Message, "findOne", () => ({
    sort: async () => ({ metadata: { timestamp } }),
  }));
  t.mock.method(Customer, "findOne", async () => ({ optedOut }));
  t.mock.method(Message, "create", async (doc) => {
    if (saved) throw Object.assign(new Error(), { code: 11000 });
    return {
      ...doc,
      save: async () => {
        saved = true;
      },
    };
  });
  const post = t.mock.method(axios, "post", async () => ({
    data: { messages: [{ id: "wamid.test" }] },
  }));
  assert.equal(await send(), 409);
  timestamp = Date.now() / 1000 - 1;
  optedOut = true;
  assert.equal(await send(), 409);
  optedOut = false;
  assert.equal(await send(), 201);
  assert.match(
    new TextDecoder().decode((await reader.read()).value),
    /refresh/,
  );
  await reader.cancel();
  assert.equal(await send(), 409);
  assert.equal(post.mock.callCount(), 1);
  assert.equal(post.mock.calls[0].arguments[1].text.body, "hello");
});

test("WhatsApp webhook verifies the exact request bytes", async (t) => {
  process.env.META_APP_SECRET = "test-only";
  process.env.WHATSAPP_VERIFY_TOKEN = "test-challenge";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "123";
  const app = express();
  app.use("/api/whatsapp", routes);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await new Promise((resolve) => server.once("listening", resolve));
  const url =
    "http://127.0.0.1:" + server.address().port + "/api/whatsapp/webhook";
  const data = '{"object": "whatsapp_business_account","entry":[]}';
  const sign = (body) =>
    "sha256=" + createHmac("sha256", "test-only").update(body).digest("hex");
  const post = async (body, signature) =>
    (
      await fetch(url, {
        method: "POST",
        body,
        headers: {
          "content-type": "application/json",
          ...(signature ? { "x-hub-signature-256": signature } : {}),
        },
      })
    ).status;
  assert.equal(await post(data, sign(data)), 200);
  assert.equal(await post(data + " ", sign(data)), 403);
  assert.equal(await post(data), 403);
  assert.equal(await post(data, "sha256=bad"), 403);
  assert.equal(
    await (
      await fetch(
        url +
          "?hub.mode=subscribe&hub.verify_token=test-challenge&hub.challenge=42",
      )
    ).text(),
    "42",
  );
  delete process.env.META_APP_SECRET;
  assert.equal(await post(data, sign(data)), 503);
});
