import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import User from "../models/User.js";
import { mail, ownerEmail } from "../services/email.js";

const fail = (res, status, message) => res.status(status).json({ message });
const invalid = (res) =>
  fail(res, 400, "Invalid or expired code. Request a new code if needed.");
const dummy = bcrypt.hashSync("unused-credential", 12);
const digest = (id, code) =>
  createHmac("sha256", process.env.JWT_SECRET)
    .update("otp:" + id + ":" + code)
    .digest("hex");

const limits = new Map();
export function throttle(req, res, next) {
  res.set("Cache-Control", "no-store");
  const email = req.body?.email;
  if (typeof email !== "string" || email.length > 254 || !email.trim())
    return fail(res, 400, "Enter your account email.");
  req.email = email.trim().toLowerCase();
  if (req.email !== ownerEmail) {
    if (req.path === "/forgot")
      return res
        .status(202)
        .json({
          challenge: randomBytes(24).toString("hex"),
          purpose: "forgot",
        });
    return fail(res, 401, "Check your email and password.");
  }
  const now = Date.now();
  for (const [k, v] of limits) if (now >= v.until) limits.delete(k);
  const verify = req.path === "/verify";
  for (const [key, max] of [
    ["ip:" + req.ip, 150],
    [req.path + ":" + req.email, verify ? 25 : 12],
  ]) {
    const bucket = limits.get(key) || { count: 0, until: now + 900000 };
    if (++bucket.count > max || limits.size > 5000)
      return fail(
        res,
        429,
        "Too many attempts. Please try again in 15 minutes.",
      );
    limits.set(key, bucket);
  }
  next();
}

export async function start(req, res) {
  const purpose = req.path.slice(1);
  const email = req.email;
  if (!mail.ready())
    return fail(
      res,
      503,
      "Email verification is not configured. Contact the CRM administrator.",
    );
  const u = await User.findOne({ email });
  if (purpose !== "forgot") {
    const password = req.body.password;
    if (
      typeof password !== "string" ||
      !password ||
      Buffer.byteLength(password) > 72 ||
      !(await bcrypt.compare(password, u?.passwordHash || dummy)) ||
      !u
    )
      return fail(res, 401, "Check your email and current password.");
  }
  const id = randomBytes(24).toString("hex");
  const code = String(randomInt(100000, 1000000));
  const challenge = {
    id,
    digest: digest(id, code),
    expires: new Date(Date.now() + 600000),
    attempts: 0,
  };
  const filter = {
    email,
    passwordHash: u?.passwordHash,
    ["otp." + purpose + ".expires"]: {
      $not: { $gt: new Date(Date.now() + 540000) },
    },
  };
  const saved =
    u &&
    (await User.updateOne(filter, { $set: { ["otp." + purpose]: challenge } }));
  const reply = () => res.status(202).json({ challenge: id, purpose });
  if (purpose === "forgot") reply();
  if (!saved?.matchedCount) {
    if (!res.headersSent)
      return fail(res, 429, "Wait one minute before requesting another code.");
    return;
  }
  try {
    await mail.send(code, purpose);
  } catch {
    await User.updateOne(
      { email, ["otp." + purpose + ".id"]: id },
      { $unset: { ["otp." + purpose]: 1 } },
    );
    console.error("CRM email delivery failed.");
    if (!res.headersSent)
      return fail(
        res,
        503,
        "Unable to send verification email. Check your email settings.",
      );
    return;
  }
  if (!res.headersSent) reply();
}

export async function verify(req, res) {
  const { challenge: id, code, purpose, newPassword } = req.body;
  if (
    !["login", "forgot", "change"].includes(purpose) ||
    typeof id !== "string" ||
    !/^[a-f0-9]{48}$/.test(id) ||
    typeof code !== "string" ||
    !/^\d{6}$/.test(code)
  )
    return invalid(res);
  if (
    purpose !== "login" &&
    (typeof newPassword !== "string" ||
      newPassword.trim().length < 15 ||
      Buffer.byteLength(newPassword) > 72)
  )
    return fail(
      res,
      400,
      "Use at least 15 characters and at most 72 UTF-8 bytes.",
    );
  const path = "otp." + purpose;
  const filter = {
    email: req.email,
    [path + ".id"]: id,
    [path + ".expires"]: { $gt: new Date() },
  };
  const u = await User.findOneAndUpdate(
    { ...filter, [path + ".attempts"]: { $lt: 5 } },
    { $inc: { [path + ".attempts"]: 1 } },
    { new: true },
  );
  if (
    !u ||
    !timingSafeEqual(
      Buffer.from(u.otp[purpose].digest),
      Buffer.from(digest(id, code)),
    )
  )
    return invalid(res);
  // Consume the challenge atomically, even for two simultaneous submissions.
  if (purpose === "login") {
    const session = randomBytes(32).toString("hex");
    const account = await User.findOneAndUpdate(
      filter,
      {
        $unset: { [path]: 1 },
        $set: { sessionDigest: digest("session", session), version: u.version ?? 0 },
      },
      { new: true },
    );
    if (!account) return invalid(res);
    const token = jwt.sign(
      { id: account.id, role: account.role, version: account.version, session },
      process.env.JWT_SECRET,
      { expiresIn: "12h" },
    );
    return res.json({ token });
  }
  if (await bcrypt.compare(newPassword, u.passwordHash))
    return fail(res, 400, "Choose a different password.");
  const passwordHash = await bcrypt.hash(newPassword, 12);
  const result = await User.updateOne(
    { ...filter, [path + ".expires"]: { $gt: new Date() } },
    {
      $set: { passwordHash },
      $inc: { version: 1 },
      $unset: { otp: 1, sessionDigest: 1 },
    },
  );
  if (!result.matchedCount) return invalid(res);
  res.json({ message: "Password updated. Sign in with your new password." });
}
