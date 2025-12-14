require("dotenv").config();
const path = require("path");
const express = require("express");
const session = require("express-session");

const authRoutes = require("./routes/auth");
const appointmentRoutes = require("./routes/appointments");
const availabilityRoutes = require("./routes/availability");

const app = express();

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

app.use(
  session({
    secret: process.env.SESSION_SECRET || "secret",
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: Number(process.env.SESSION_TTL_MS || 3600000) },
  })
);

app.use(authRoutes);
app.use(appointmentRoutes);
app.use(availabilityRoutes);

app.get("/", (req, res) => {
  if (!req.session.userId) return res.redirect("/login");
  return res.redirect("/appointments");
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`http://localhost:${port}`));
