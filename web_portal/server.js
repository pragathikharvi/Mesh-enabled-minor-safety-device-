const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = 8080;
const HOST = "0.0.0.0";
const MAX_HISTORY = 200;

let history = [];
let latest = null;
const sseClients = new Set();

function broadcastSSE(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

function sendJson(res, statusCode, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(statusCode, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type"
  });
  res.end(body);
}

const indexPath = path.join(__dirname, "public", "index.html");

const server = http.createServer((req, res) => {
  const reqPath = (req.url || "/").split("?")[0];

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    });
    return res.end();
  }

  if (req.method === "GET" && (reqPath === "/" || reqPath === "/index.html")) {
    fs.readFile(indexPath, (err, data) => {
      if (err) {
        res.writeHead(500, { "Content-Type": "text/plain" });
        return res.end("Failed to load dashboard");
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(data);
    });
    return;
  }

  if (req.method === "GET" && reqPath === "/api/stream") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "Access-Control-Allow-Origin": "*"
    });
    res.write(`event: init\ndata: ${JSON.stringify({ latest, history })}\n\n`);
    sseClients.add(res);
    req.on("close", () => sseClients.delete(res));
    return;
  }

  if (req.method === "GET" && reqPath === "/api/telemetry") {
    return sendJson(res, 200, { latest, history, count: history.length });
  }

  if (req.method === "POST" && reqPath === "/api/clear") {
    history = [];
    latest = null;
    broadcastSSE("init", { latest, history });
    return sendJson(res, 200, { status: "cleared" });
  }

  if (req.method === "POST" && reqPath === "/api/telemetry") {
    let rawBody = "";
    req.on("data", (chunk) => {
      rawBody += chunk;
      if (rawBody.length > 16384) req.destroy();
    });
    req.on("end", () => {
      try {
        const parsed = JSON.parse(rawBody || "{}");
        const entry = {
          miner_id: String(parsed.miner_id || "HELMET_01"),
          anchor_id: String(parsed.anchor_id || "ANCHOR_01"),
          rssi: Number.isFinite(Number(parsed.rssi)) ? Number(parsed.rssi) : -60,
          ch4_ppm: Number.isFinite(Number(parsed.ch4_ppm)) ? Number(parsed.ch4_ppm) : 0,
          co_ppm: Number.isFinite(Number(parsed.co_ppm)) ? Number(parsed.co_ppm) : 0,
          fall_detected: Boolean(parsed.fall_detected),
          alert_type: String(parsed.alert_type || "NONE"),
          received_at: new Date().toISOString()
        };

        latest = entry;
        history.push(entry);
        if (history.length > MAX_HISTORY) history.shift();

        console.log(
          `[${entry.received_at}] ${entry.miner_id} -> ${entry.anchor_id} | RSSI:${entry.rssi} dBm | CH4:${entry.ch4_ppm} ppm | CO:${entry.co_ppm} ppm | Fall:${entry.fall_detected} | Alert:${entry.alert_type}`
        );

        broadcastSSE("telemetry", entry);
        return sendJson(res, 200, { status: "ok" });
      } catch {
        return sendJson(res, 400, { error: "Invalid JSON payload" });
      }
    });
    return;
  }

  sendJson(res, 404, { error: "Not found" });
});

server.listen(PORT, HOST, () => {
  console.log("==================================================");
  console.log("Smart Helmet Local Telemetry Portal Running");
  console.log(`Dashboard URL : http://localhost:${PORT}`);
  console.log(`ESP32 POST    : http://192.168.0.103:${PORT}/api/telemetry`);
  console.log("==================================================");
});
