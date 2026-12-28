import Customer from "../models/Customer.js";

function date(v) {
  return v ? new Date(v) : undefined;
}
const missing = (res) =>
  res.status(404).json({ message: "Customer not found. Refresh the list." });
function handleError(res, error) {
  if (error.code === 11000)
    return res
      .status(409)
      .json({ message: "Another customer already uses this WhatsApp number." });
  if (error instanceof TypeError || error.name === "ValidationError")
    return res
      .status(400)
      .json({ message: "Check the name, phone number and dates." });
  throw error;
}

function fields(body) {
  if (!body || Array.isArray(body)) throw new TypeError();
  const values = {};
  for (const key of [
    "name",
    "phone",
    "vehicleModel",
    "registrationNumber",
    "notes",
    "reminderLanguage",
  ]) {
    if (!(key in body)) continue;
    if (typeof body[key] !== "string") throw new TypeError();
    values[key] = body[key].trim();
  }
  if ("phone" in values) {
    let phone = values.phone.replace(/[ +()-]/g, "");
    if (phone.length === 10) phone = "91" + phone;
    if (!/^[1-9]\d{7,14}$/.test(phone)) throw new TypeError();
    values.phone = phone;
  }
  for (const key of ["purchaseDate", "lastServiceDate", "nextServiceDate"]) {
    if (!(key in body)) continue;
    if (body[key] === null || body[key] === "") {
      values[key] = null;
      continue;
    }
    if (
      typeof body[key] !== "string" ||
      !Number.isFinite(Date.parse(body[key]))
    )
      throw new TypeError();
    values[key] = new Date(body[key]);
  }
  for (const key of ["serviceOptIn", "marketingOptIn"]) {
    if (!(key in body)) continue;
    if (typeof body[key] !== "boolean") throw new TypeError();
    values[key] = body[key];
  }
  if (!Object.keys(values).length) throw new TypeError();
  return values;
}
export async function list(req, res) {
  const { search, vehicleModel } = req.query;
  const q = {};
  if (typeof search === "string" && search) {
    const pattern = search.slice(0, 150).replace(/[.*+?^$()|[\]\\{}]/g, "\\$&");
    q.$or = ["name", "phone", "registrationNumber", "vehicleModel"].map(
      (key) => ({ [key]: { $regex: pattern, $options: "i" } }),
    );
  }
  if (typeof vehicleModel === "string" && vehicleModel)
    q.vehicleModel = vehicleModel;
  res.json(await Customer.find(q).sort({ createdAt: -1 }).limit(200));
}
export async function read(req, res) {
  const customer = await Customer.findById(req.params.id);
  return customer ? res.json(customer) : missing(res);
}
export async function create(req, res) {
  try {
    const values = fields(req.body);
    if (req.body.optedOut === true)
      Object.assign(values, {
        optedOut: true,
        serviceOptIn: false,
        marketingOptIn: false,
      });
    res.status(201).json(await Customer.create(values));
  } catch (error) {
    handleError(res, error);
  }
}
export async function update(req, res) {
  try {
    const values = fields(req.body);
    const customer = await Customer.findById(req.params.id);
    if (!customer) return missing(res);
    if (values.phone && values.phone !== customer.phone) {
      values.serviceOptIn = false;
      values.marketingOptIn = false;
    }
    if (customer.optedOut) {
      values.serviceOptIn = false;
      values.marketingOptIn = false;
    }
    const saved = await Customer.findOneAndUpdate(
      { _id: customer._id, updatedAt: customer.updatedAt },
      { $set: values },
      { new: true, runValidators: true },
    );
    if (!saved)
      return res
        .status(409)
        .json({ message: "The customer changed. Reload and try again." });
    res.json(saved);
  } catch (error) {
    handleError(res, error);
  }
}
export async function remove(req, res) {
  const removed = await Customer.findByIdAndDelete(req.params.id);
  if (!removed) return missing(res);
  res.status(204).end();
}

export async function importRows(req, res) {
  try {
    const rows = req.body.rows || [];
    let created = 0,
      updated = 0,
      failed = 0;
    for (const r of rows) {
      if (!r.phone || !r.name) {
        failed++;
        continue;
      }
      const data = {
        ...r,
        purchaseDate: date(r.purchaseDate),
        lastServiceDate: date(r.lastServiceDate),
        nextServiceDate: date(r.nextServiceDate),
      };
      const old = await Customer.findOne({ phone: r.phone });
      if (old) {
        await Customer.updateOne({ _id: old._id }, data);
        updated++;
      } else {
        await Customer.create(data);
        created++;
      }
    }
    res.json({ created, updated, failed });
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
}
export async function stats(req, res) {
  const [total, service, marketing, opted] = await Promise.all([
    Customer.countDocuments(),
    Customer.countDocuments({ serviceOptIn: true, optedOut: false }),
    Customer.countDocuments({ marketingOptIn: true, optedOut: false }),
    Customer.countDocuments({ optedOut: true }),
  ]);
  res.json({ total, service, marketing, opted });
}
