const express = require("express");
const pool = require("../db/pool");

const router = express.Router();

router.get("/login", (req, res) => res.render("login", { error: null }));

router.post("/login", async (req, res) => {
  try {
    const username = (req.body.username || "").trim();
    if (!username)
      return res.render("login", { error: "Username wajib diisi" });

    const { rows } = await pool.query(
      "SELECT id, name, username, preferred_timezone FROM users WHERE username = $1",
      [username]
    );

    const user = rows[0];
    if (!user)
      return res.render("login", { error: "Username tidak ditemukan" });

    req.session.userId = user.id;
    return res.redirect("/appointments");
  } catch (err) {
    console.error("LOGIN ERROR:", err);
    return res.status(500).send("Login error. Cek log di terminal.");
  }
});

router.post("/logout", (req, res) => {
  req.session.destroy(() => res.redirect("/login"));
});

module.exports = router;
