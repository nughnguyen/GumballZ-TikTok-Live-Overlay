const express = require("express");
const { settings } = require("../models");

const SETTINGS_KEY = "likeboard_config";

// The leaderboard itself stays free of any database import so it can be run and
// simulated on its own; persistence lives here, at the edge.
function loadConfig() {
  const raw = settings.get(SETTINGS_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function createLikeboardRouter(likeLeaderboard) {
  const router = express.Router();

  router.get("/", (_req, res) => {
    res.json(likeLeaderboard.getState());
  });

  router.post("/config", (req, res) => {
    const config = likeLeaderboard.setConfig(req.body || {});
    settings.set(SETTINGS_KEY, JSON.stringify(config));
    res.json(config);
  });

  router.post("/reset", (_req, res) => {
    likeLeaderboard.reset();
    res.json({ ok: true });
  });

  return router;
}

module.exports = { createLikeboardRouter, loadConfig };
