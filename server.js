require("dotenv").config();

const path = require("path");
const express = require("express");
const helmet = require("helmet");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("./db");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET;
const categories = ["Tablet", "Syrup", "Injection", "Ointment", "Capsule"];
const medicineFields = [
  "name", "batch_no", "category", "quantity", "price", "mfg_date",
  "expiry_date", "supplier", "description", "dosage", "how_to_use", "side_effects"
];

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET must be set to a random value of at least 32 characters.");
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public")));

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function authenticate(req, res, next) {
  const authorization = req.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";

  if (!token) {
    return res.status(401).json({ error: "Please log in to continue." });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    return next();
  } catch (error) {
    return res.status(401).json({ error: "Your session has expired. Please log in again." });
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) {
      return res.status(403).json({ error: "You do not have permission to do that." });
    }
    return next();
  };
}

function validEmail(email) {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validateMedicine(data) {
  if (!data || typeof data !== "object") return "Medicine details are required.";
  if (typeof data.name !== "string" || !data.name.trim() || data.name.length > 150) {
    return "Enter a medicine name (up to 150 characters).";
  }
  if (typeof data.batch_no !== "string" || !data.batch_no.trim() || data.batch_no.length > 80) {
    return "Enter a batch number (up to 80 characters).";
  }
  if (!categories.includes(data.category)) return "Choose a valid medicine category.";

  const quantity = Number(data.quantity);
  const price = Number(data.price);
  if (!Number.isInteger(quantity) || quantity < 0) return "Quantity must be a whole number of 0 or more.";
  if (!Number.isFinite(price) || price < 0) return "Price must be a valid amount of 0 or more.";

  if (!validDate(data.mfg_date) || !validDate(data.expiry_date)) {
    return "Enter valid manufacturing and expiry dates.";
  }
  if (data.expiry_date < data.mfg_date) return "Expiry date cannot be before the manufacturing date.";

  for (const field of ["supplier", "description", "dosage", "how_to_use", "side_effects"]) {
    if (data[field] != null && typeof data[field] !== "string") {
      return `The ${field.replace("_", " ")} field must be text.`;
    }
  }
  return null;
}

app.post("/api/register", asyncRoute(async (req, res) => {
  const { name, email, password, phone, role } = req.body || {};
  if (typeof name !== "string" || !name.trim() || name.trim().length > 120) {
    return res.status(400).json({ error: "Enter your name (up to 120 characters)." });
  }
  if (!validEmail(email)) return res.status(400).json({ error: "Enter a valid email address." });
  if (typeof password !== "string" || password.length < 8 || password.length > 72) {
    return res.status(400).json({ error: "Password must be between 8 and 72 characters." });
  }
  if (!["shopkeeper", "customer"].includes(role)) {
    return res.status(400).json({ error: "Choose Shopkeeper or Customer." });
  }
  if (phone != null && (typeof phone !== "string" || phone.length > 30)) {
    return res.status(400).json({ error: "Phone number must be 30 characters or fewer." });
  }

  const passwordHashed = await bcrypt.hash(password, 12);
  try {
    const [result] = await pool.execute(
      "INSERT INTO users (name, email, password_hashed, role, phone) VALUES (?, ?, ?, ?, ?)",
      [name.trim(), email.trim().toLowerCase(), passwordHashed, role, phone ? phone.trim() : null]
    );
    return res.status(201).json({ message: "Account created successfully.", userId: result.insertId });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ error: "An account with that email already exists." });
    }
    throw error;
  }
}));

app.post("/api/login", asyncRoute(async (req, res) => {
  const { email, password, role } = req.body || {};
  if (!validEmail(email) || typeof password !== "string" || !["shopkeeper", "customer"].includes(role)) {
    return res.status(400).json({ error: "Enter your email, password, and account role." });
  }

  const [rows] = await pool.execute(
    "SELECT id, name, email, password_hashed, role FROM users WHERE email = ? LIMIT 1",
    [email.trim().toLowerCase()]
  );
  const user = rows[0];
  if (!user || user.role !== role || !(await bcrypt.compare(password, user.password_hashed))) {
    return res.status(401).json({ error: "Incorrect email, password, or account type." });
  }

  const token = jwt.sign(
    { id: user.id, name: user.name, role: user.role },
    JWT_SECRET,
    { expiresIn: "12h" }
  );
  return res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role }
  });
}));

app.get("/api/medicines", authenticate, asyncRoute(async (req, res) => {
  let query = "SELECT * FROM medicines";
  let params = [];
  if (req.user.role === "shopkeeper") {
    query += " WHERE added_by = ?";
    params = [req.user.id];
  } else {
    query += " WHERE quantity > 0 AND expiry_date >= CURDATE()";
  }
  query += " ORDER BY expiry_date ASC, name ASC";
  const [rows] = await pool.execute(query, params);
  return res.json(rows);
}));

app.post("/api/medicines", authenticate, requireRole("shopkeeper"), asyncRoute(async (req, res) => {
  const error = validateMedicine(req.body);
  if (error) return res.status(400).json({ error });

  const values = medicineFields.map((field) => {
    const value = req.body[field];
    if (field === "quantity") return Number(value);
    if (field === "price") return Number(value);
    return value == null ? null : typeof value === "string" ? value.trim() : value;
  });
  const placeholders = medicineFields.map(() => "?").join(", ");
  const [result] = await pool.execute(
    `INSERT INTO medicines (${medicineFields.join(", ")}, added_by) VALUES (${placeholders}, ?)`,
    [...values, req.user.id]
  );
  return res.status(201).json({ message: "Medicine added successfully.", id: result.insertId });
}));

app.put("/api/medicines/:id", authenticate, requireRole("shopkeeper"), asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "Invalid medicine ID." });
  const error = validateMedicine(req.body);
  if (error) return res.status(400).json({ error });

  const values = medicineFields.map((field) => {
    const value = req.body[field];
    if (field === "quantity") return Number(value);
    if (field === "price") return Number(value);
    return value == null ? null : typeof value === "string" ? value.trim() : value;
  });
  const assignments = medicineFields.map((field) => `${field} = ?`).join(", ");
  const [result] = await pool.execute(
    `UPDATE medicines SET ${assignments} WHERE id = ? AND added_by = ?`,
    [...values, id, req.user.id]
  );
  if (!result.affectedRows) return res.status(404).json({ error: "Medicine not found." });
  return res.json({ message: "Medicine updated successfully." });
}));

app.delete("/api/medicines/:id", authenticate, requireRole("shopkeeper"), asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "Invalid medicine ID." });
  const [result] = await pool.execute(
    "DELETE FROM medicines WHERE id = ? AND added_by = ?",
    [id, req.user.id]
  );
  if (!result.affectedRows) return res.status(404).json({ error: "Medicine not found." });
  return res.json({ message: "Medicine deleted successfully." });
}));

app.get("/api/medicines/expiring-soon", authenticate, requireRole("shopkeeper"), asyncRoute(async (req, res) => {
  const [rows] = await pool.execute(
    `SELECT * FROM medicines
     WHERE added_by = ? AND expiry_date >= CURDATE()
       AND expiry_date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
     ORDER BY expiry_date ASC, name ASC`,
    [req.user.id]
  );
  return res.json(rows);
}));

app.get("/api/medicines/:id", authenticate, asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "Invalid medicine ID." });

  let query = "SELECT * FROM medicines WHERE id = ?";
  const params = [id];
  if (req.user.role === "shopkeeper") {
    query += " AND added_by = ?";
    params.push(req.user.id);
  } else {
    query += " AND quantity > 0 AND expiry_date >= CURDATE()";
  }
  const [rows] = await pool.execute(query, params);
  if (!rows.length) return res.status(404).json({ error: "Medicine not found or unavailable." });
  return res.json(rows[0]);
}));

app.post("/api/medicines/:id/reminder", authenticate, requireRole("shopkeeper"), asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "Invalid medicine ID." });
  const [rows] = await pool.execute(
    "SELECT id, name, expiry_date FROM medicines WHERE id = ? AND added_by = ?",
    [id, req.user.id]
  );
  if (!rows.length) return res.status(404).json({ error: "Medicine not found." });

  const medicine = rows[0];
  const message = `${medicine.name} (expires ${medicine.expiry_date}) is expiring soon.`;
  await pool.execute(
    "INSERT INTO reminders (medicine_id, message, reminder_date, status) VALUES (?, ?, CURDATE(), 'pending')",
    [id, message]
  );
  return res.status(201).json({ message: "Reminder recorded successfully." });
}));

app.get("/", (req, res) => res.redirect("/login.html"));

app.use((req, res) => res.status(404).json({ error: "Page or API route not found." }));
app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  return res.status(500).json({ error: "Something went wrong. Check the server logs." });
});

async function start() {
  await pool.query("SELECT 1");
  app.listen(PORT, () => {
    console.log(`MediAlert is running at http://localhost:${PORT}`);
  });
}

start().catch((error) => {
  console.error("Could not start MediAlert. Check MySQL settings and database availability.", error);
  process.exitCode = 1;
});
