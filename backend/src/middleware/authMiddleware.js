import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { createHmac } from "node:crypto";
import { ownerEmail } from "../services/email.js";
export async function auth(req, res, next) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!token)
    return res.status(401).json({ message: "Authentication required" });
  const deny = () =>
    res.status(401).json({ message: "Sign in again to continue." });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch {
    return deny();
  }
  if (typeof req.user.id !== "string" || !/^[0-9a-f]{24}$/i.test(req.user.id))
    return deny();
  if (typeof req.user.session !== "string") return deny();
  const sessionDigest = createHmac("sha256", process.env.JWT_SECRET)
    .update("otp:session:" + req.user.session)
    .digest("hex");
  if (
    !(await User.exists({
      _id: req.user.id,
      email: ownerEmail,
      version: req.user.version,
      sessionDigest,
    }))
  )
    return deny();
  next();
}
