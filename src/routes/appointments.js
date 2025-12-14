const express = require("express");
const requireAuth = require("../middleware/requireAuth");
const pool = require("../db/pool");
const { DateTime } = require("luxon");

const router = express.Router();

router.get("/appointments", requireAuth, async (req, res) => {
  const meRes = await pool.query(
    "SELECT id, name, username, preferred_timezone FROM users WHERE id = $1",
    [req.session.userId]
  );
  const me = meRes.rows[0];

  const apptRes = await pool.query(
    `
    SELECT DISTINCT
      a.id,
      a.title,
      a.start_utc,
      a.end_utc,
      u.name AS creator_name
    FROM appointments a
    JOIN users u ON u.id = a.creator_id
    LEFT JOIN appointment_participants ap ON ap.appointment_id = a.id
    WHERE (a.creator_id = $1 OR ap.user_id = $1)
      AND a.end_utc >= NOW()
    ORDER BY a.start_utc ASC
    `,
    [me.id]
  );

  const items = apptRes.rows.map((r) => {
    const startLocal = DateTime.fromJSDate(r.start_utc).setZone(
      me.preferred_timezone
    );
    const endLocal = DateTime.fromJSDate(r.end_utc).setZone(
      me.preferred_timezone
    );

    return {
      id: r.id,
      title: r.title,
      creator_name: r.creator_name,
      startLabel: startLocal.toFormat("ccc, dd LLL yyyy HH:mm"),
      endLabel: endLocal.toFormat("HH:mm"),
      tz: me.preferred_timezone,
    };
  });

  res.render("appointments", { me, items });
});

router.get("/appointments/new", requireAuth, async (req, res) => {
  const meRes = await pool.query(
    "SELECT id, name, username, preferred_timezone FROM users WHERE id = $1",
    [req.session.userId]
  );
  const me = meRes.rows[0];

  const usersRes = await pool.query(
    "SELECT id, name, username, preferred_timezone FROM users WHERE id <> $1 ORDER BY name ASC",
    [me.id]
  );

  res.render("appointment-new", {
    me,
    users: usersRes.rows,
    error: null,
    form: {},
  });
});

router.post("/appointments", requireAuth, async (req, res) => {
  const meRes = await pool.query(
    "SELECT id, name, username, preferred_timezone FROM users WHERE id = $1",
    [req.session.userId]
  );
  const me = meRes.rows[0];

  const title = (req.body.title || "").trim();

  const date = req.body.date; // "YYYY-MM-DD"
  const startTime = req.body.start_time; // "HH:mm"
  const endTime = req.body.end_time; // "HH:mm"

  const startLocalStr = date && startTime ? `${date}T${startTime}` : null;
  const endLocalStr = date && endTime ? `${date}T${endTime}` : null;

  let participants = req.body.participants || [];
  if (!Array.isArray(participants)) participants = [participants];
  participants = participants.filter(Boolean).map((v) => Number(v));

  if (!participants.includes(me.id)) participants.push(me.id);

  async function renderError(message) {
    const usersRes = await pool.query(
      "SELECT id, name, username, preferred_timezone FROM users WHERE id <> $1 ORDER BY name ASC",
      [me.id]
    );

    return res.status(400).render("appointment-new", {
      me,
      users: usersRes.rows,
      error: message,
      form: {
        title,
        date: date || "",
        start_time: startTime || "",
        end_time: endTime || "",
        participants: participants.map(String),
      },
    });
  }

  if (!title) return renderError("Title wajib diisi.");
  if (!date || !startTime || !endTime)
    return renderError("Date/Start/End wajib diisi.");

  const startLocal = DateTime.fromISO(startLocalStr, {
    zone: me.preferred_timezone,
  });
  const endLocal = DateTime.fromISO(endLocalStr, {
    zone: me.preferred_timezone,
  });

  if (!startLocal.isValid || !endLocal.isValid)
    return renderError("Format tanggal/jam tidak valid.");
  if (endLocal <= startLocal)
    return renderError("End time harus setelah start time.");

  const startUtc = startLocal.toUTC();
  const endUtc = endLocal.toUTC();

  const tzRes = await pool.query(
    "SELECT id, preferred_timezone FROM users WHERE id = ANY($1::int[])",
    [participants]
  );

  if (tzRes.rows.length !== participants.length)
    return renderError("Ada participant yang tidak valid.");

  const timezones = tzRes.rows.map((r) => r.preferred_timezone);

  const WORK_START = 8 * 60; // 08:00
  const WORK_END = 17 * 60; // 17:00

  for (const tz of timezones) {
    const s = startUtc.setZone(tz);
    const e = endUtc.setZone(tz);

    if (s.toISODate() !== e.toISODate()) {
      return renderError(
        `Meeting melewati hari berbeda untuk timezone ${tz}: ${s.toFormat(
          "ccc, dd LLL yyyy HH:mm"
        )} – ${e.toFormat("ccc, dd LLL yyyy HH:mm")}`
      );
    }

    const sMin = s.hour * 60 + s.minute;
    const eMin = e.hour * 60 + e.minute;

    if (sMin < WORK_START || eMin > WORK_END) {
      return renderError(
        `Di timezone ${tz}, waktu ${s.toFormat("HH:mm")}–${e.toFormat(
          "HH:mm"
        )} di luar jam kerja (08:00–17:00).`
      );
    }
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const ins = await client.query(
      `
      INSERT INTO appointments (title, creator_id, start_utc, end_utc)
      VALUES ($1, $2, $3, $4)
      RETURNING id
      `,
      [title, me.id, startUtc.toISO(), endUtc.toISO()]
    );

    const appointmentId = ins.rows[0].id;

    for (const uid of participants) {
      await client.query(
        `
        INSERT INTO appointment_participants (appointment_id, user_id)
        VALUES ($1, $2)
        ON CONFLICT DO NOTHING
        `,
        [appointmentId, uid]
      );
    }

    await client.query("COMMIT");
    return res.redirect("/appointments");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("CREATE APPOINTMENT ERROR:", err);
    return res.status(500).send("Create appointment error. Cek log terminal.");
  } finally {
    client.release();
  }
});

module.exports = router;
