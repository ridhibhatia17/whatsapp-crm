import { Router } from "express";
import { start, verify, throttle } from "../controllers/authController.js";
const r = Router();
for (const path of ["/login", "/change", "/forgot"])
  r.post(path, throttle, start);
r.post("/verify", throttle, verify);
export default r;
