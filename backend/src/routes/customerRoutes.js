import { Router } from "express";
import {
  list,
  create,
  read,
  update,
  remove,
  importRows,
  stats,
} from "../controllers/customerController.js";
const r = Router();
r.param("id", (req, res, next, id) => {
  if (!/^[a-f0-9]{24}$/i.test(id))
    return res.status(400).json({ message: "Invalid customer ID." });
  next();
});
r.get("/", list);
r.get("/stats", stats);
r.post("/", create);
r.post("/import", importRows);
r.get("/:id", read);
r.put("/:id", update);
r.delete("/:id", remove);
export default r;
