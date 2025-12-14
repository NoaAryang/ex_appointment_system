const express = require("express");
const pool = require("../db/pool");
const requireAuth = require("../middleware/requireAuth");
const { DateTime } = require("luxon");

const router = express.Router();

router.get("/api/availability", requireAuth, async (req, res) => {
  const meRes = await pool.query(
    "SELECT id, preferred_timezone FROM users WHERE id = $1",
    [req.session.userId]
  );
  const me = meRes.rows[0];
  const viewerTz = me.preferred_timezone;

  const startISO = req.query.start; // "YYYY-MM-DDTHH:mm" (viewer local)
  const endISO = req.query.end;     // "YYYY-MM-DDTHH:mm"
  const userIds = String(req.query.userIds || "")
    .split(",")
    .map((x) => Number(x))
    .filter(Boolean);

  const meId = req.session.userId;

  if (!userIds.includes(meId)) userIds.push(meId);


  if (!startISO || !endISO || userIds.length === 0) {
    return res.json({ viewerTz, users: [], overlap: null });
  }

  const viewerStart = DateTime.fromISO(startISO, { zone: viewerTz });
  const viewerEnd = DateTime.fromISO(endISO, { zone: viewerTz });

  if (!viewerStart.isValid || !viewerEnd.isValid || viewerEnd <= viewerStart) {
    return res.json({ viewerTz, users: [], overlap: null });
  }

  const usersRes = await pool.query(
    "SELECT id, name, username, preferred_timezone FROM users WHERE id = ANY($1::int[])",
    [userIds]
  );

  const WORK_START = { hour: 8, minute: 0 };
  const WORK_END = { hour: 17, minute: 0 };

  const dateStr = viewerStart.toISODate(); // YYYY-MM-DD

  const users = usersRes.rows.map((u) => {
    const workStartUser = DateTime.fromISO(dateStr, { zone: u.preferred_timezone }).set(WORK_START);
    const workEndUser = DateTime.fromISO(dateStr, { zone: u.preferred_timezone }).set(WORK_END);

    const workStartViewer = workStartUser.setZone(viewerTz);
    const workEndViewer = workEndUser.setZone(viewerTz);

    const selectionOk =
      viewerStart.toISODate() === viewerEnd.toISODate() &&
      viewerStart >= workStartViewer &&
      viewerEnd <= workEndViewer;

    return {
      id: u.id,
      name: u.name,
      username: u.username,
      tz: u.preferred_timezone,
      selectionOk,
      label: `${u.name} (@${u.username}) → ${workStartViewer.toFormat("HH:mm")}–${workEndViewer.toFormat("HH:mm")} (${viewerTz})`,
      workStart: workStartViewer.toFormat("HH:mm"),
      workEnd: workEndViewer.toFormat("HH:mm"),
    };
  });

  let overlapStart = null;
  let overlapEnd = null;

  for (const u of usersRes.rows) {
    const ws = DateTime.fromISO(dateStr, { zone: u.preferred_timezone }).set(WORK_START).setZone(viewerTz);
    const we = DateTime.fromISO(dateStr, { zone: u.preferred_timezone }).set(WORK_END).setZone(viewerTz);

    overlapStart = overlapStart ? (ws > overlapStart ? ws : overlapStart) : ws;
    overlapEnd = overlapEnd ? (we < overlapEnd ? we : overlapEnd) : we;
  }

  const overlap =
    overlapStart && overlapEnd && overlapEnd > overlapStart
      ? { start: overlapStart.toFormat("HH:mm"), end: overlapEnd.toFormat("HH:mm"), tz: viewerTz }
      : null;

  res.json({ viewerTz, users, overlap });
});

module.exports = router;
