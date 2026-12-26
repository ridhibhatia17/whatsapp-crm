import { EventEmitter } from "node:events";
import axios from "axios";
import Message from "../models/Message.js";
import Customer from "../models/Customer.js";

const changes = new EventEmitter();
export const refreshInbox = () => changes.emit("change");

// Push only a refresh signal. Message contents stay behind the authenticated API.
export function stream(req, res) {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    "X-Accel-Buffering": "no",
  });
  const signal = () => res.write("data: refresh\n\n");
  changes.on("change", signal);
  signal();
  const timer = setInterval(() => {
    if (Date.now() >= req.user.exp * 1000) return res.end();
    res.write(": ping\n\n");
  }, 20000);
  res.on("close", () => {
    changes.off("change", signal);
    clearInterval(timer);
  });
}

export async function reply(req, res) {
  const { to, text, requestId } = req.body || {};
  const reject = (status, message) => res.status(status).json({ message });
  if (
    typeof to !== "string" ||
    !/^\d{8,15}$/.test(to) ||
    typeof text !== "string" ||
    !text.trim() ||
    text.length > 4096 ||
    typeof requestId !== "string" ||
    !/^[a-f0-9]{24}$/.test(requestId)
  )
    return reject(400, "Check the recipient and message.");
  const env = process.env;
  if (
    env.WHATSAPP_MODE !== "cloud" ||
    !env.WHATSAPP_ACCESS_TOKEN ||
    !env.WHATSAPP_PHONE_NUMBER_ID ||
    !env.WHATSAPP_API_VERSION
  )
    return reject(503, "Live WhatsApp sending is unavailable.");
  const last = await Message.findOne({
    to,
    direction: "INBOUND",
    status: "RECEIVED",
  }).sort({ createdAt: -1 });
  const received = Number(last?.metadata?.timestamp) * 1000;
  if (!received || received > Date.now() || Date.now() - received >= 86400000)
    return reject(
      409,
      "Wait for a new customer message or use an approved template.",
    );
  const customer = await Customer.findOne({ phone: to });
  if (
    customer?.optedOut ||
    /^(stop|unsubscribe|cancel|end|quit)$/i.test(last.body?.trim())
  )
    return reject(409, "This customer has opted out.");

  let msg;
  try {
    msg = await Message.create({
      _id: requestId,
      customer: customer?._id,
      to,
      body: text.trim(),
      direction: "OUTBOUND",
      status: "QUEUED",
    });
  } catch (err) {
    if (err.code === 11000)
      return reject(409, "Already submitted. Check the conversation.");
    throw err;
  }
  try {
    const { data } = await axios.post(
      "https://graph.facebook.com/" +
        env.WHATSAPP_API_VERSION +
        "/" +
        env.WHATSAPP_PHONE_NUMBER_ID +
        "/messages",
      {
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { body: msg.body },
      },
      {
        headers: { Authorization: "Bearer " + env.WHATSAPP_ACCESS_TOKEN },
        timeout: 20000,
      },
    );
    const id = data?.messages?.[0]?.id;
    if (!id) throw new Error("Missing message ID");
    msg.providerMessageId = id;
    msg.status = "SENT";
    await msg.save();
    return res.status(201).json({ id: msg.id, status: msg.status });
  } catch (err) {
    if (!err.response)
      return reject(502, "Delivery uncertain. Check WhatsApp before retrying.");
    const code = err.response.data?.error?.code;
    msg.status = "FAILED";
    msg.error = code ? "Meta error " + code : "WhatsApp request failed";
    await msg.save();
    return reject(
      502,
      msg.error + ". Check the WhatsApp account and reply window.",
    );
  } finally {
    refreshInbox();
  }
}
