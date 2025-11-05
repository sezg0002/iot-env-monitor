const express = require('express');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const { WebSocketServer } = require('ws');
require('dotenv').config();

const PORT = process.env.PORT || 8080;
const TEMP_HIGH = parseFloat(process.env.TEMP_HIGH || "35");
const TEMP_LOW  = parseFloat(process.env.TEMP_LOW  || "5");
const HUM_HIGH  = parseFloat(process.env.HUM_HIGH  || "80");
const PRES_LOW  = parseFloat(process.env.PRES_LOW  || "990");

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// SQLite database
const db = new sqlite3.Database(path.join(__dirname, 'data.db'));
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS measurements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts INTEGER NOT NULL,
    device TEXT,
    temp_c REAL,
    hum_pct REAL,
    pres_hpa REAL
  )`);
});

function insertRow(row) {
  db.run(
    `INSERT INTO measurements(ts,device,temp_c,hum_pct,pres_hpa) VALUES(?,?,?,?,?)`,
    [row.ts, row.device, row.temp_c, row.hum_pct, row.pres_hpa]
  );
}

app.get('/api/data', (req, res) => {
  const limit = parseInt(req.query.limit || '500', 10);
  db.all(`SELECT ts, device, temp_c, hum_pct, pres_hpa FROM measurements ORDER BY id DESC LIMIT ?`, [limit], (err, rows) => {
    if (err) return res.status(500).json({error: err.message});
    res.json(rows.reverse());
  });
});

// HTTP + static
const server = app.listen(PORT, () => {
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
});

// WebSocket server
const wss = new WebSocketServer({ server, path: '/ws' });
const clients = new Set();

wss.on('connection', (ws) => {
  clients.add(ws);
  ws.on('close', () => clients.delete(ws));
});

function broadcast(type, payload) {
  const message = JSON.stringify({ type, ...payload });
  for (const c of clients) {
    try { c.send(message); } catch {}
  }
}

function checkAlerts(row) {
  const alerts = [];
  if (isFinite(row.temp_c)) {
    if (row.temp_c >= TEMP_HIGH) alerts.push(`High temperature: ${row.temp_c.toFixed(1)} °C`);
    if (row.temp_c <= TEMP_LOW)  alerts.push(`Low temperature: ${row.temp_c.toFixed(1)} °C`);
  }
  if (isFinite(row.hum_pct) && row.hum_pct >= HUM_HIGH) alerts.push(`High humidity: ${row.hum_pct.toFixed(1)} %`);
  if (isFinite(row.pres_hpa) && row.pres_hpa <= PRES_LOW) alerts.push(`Low pressure: ${row.pres_hpa.toFixed(1)} hPa`);
  return alerts;
}

// Ingest WebSocket frames from devices
wss.on('connection', (ws) => {
  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data.toString());
      const row = {
        ts: Math.floor(Date.now()/1000),
        device: msg.device || 'device',
        temp_c: Number(msg.temp_c),
        hum_pct: Number(msg.hum_pct),
        pres_hpa: Number(msg.pres_hpa),
      };
      insertRow(row);
      broadcast('measurement', { row });
      const alerts = checkAlerts(row);
      if (alerts.length) broadcast('alert', { alerts, row });
    } catch (e) {
      console.error('Bad payload', e);
    }
  });
});

// Healthcheck
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: Date.now() });
});
