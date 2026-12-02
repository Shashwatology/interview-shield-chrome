import http from "node:http";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { fresh, updateGate, MAX_RUN_MS } from "./gate.ts";

const extensionOrigin = "chrome-extension://ghdobfekknpcfipemlinhihkpmgkafki";
const question =
  "Describe a technical decision you made. What evidence changed your mind?";

export function demoServer(clock = Date.now) {
  const rooms = new Map();
  const server = http.createServer(async (req, res) => {
    const send = (status, data) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(JSON.stringify(data));
    };
    if (
      req.headers.host !== "127.0.0.1:" + server.address().port ||
      req.headers.origin !== extensionOrigin
    )
      return send(403, { error: "Use the Interview Shield extension." });
    try {
      let text = "";
      for await (const chunk of req) {
        if (text.length + chunk.length > 4096)
          return send(413, { error: "Request is too large." });
        text += chunk;
      }
      const now = clock();
      for (const [key, room] of rooms)
        if (now >= room.expires) rooms.delete(key);
      if (req.url === "/demo" && req.method === "POST") {
        if (rooms.size >= 32)
          return send(429, { error: "The local demo is at capacity." });
        const key = randomBytes(32).toString("hex");
        const id = randomBytes(10).toString("hex");
        rooms.set(id, { key, expires: now + MAX_RUN_MS });
        return send(201, { id, key });
      }
      const id = /^\/api\/shield\/([a-zA-Z0-9]{20})$/.exec(req.url)?.[1];
      const room = rooms.get(id);
      if (!room || req.headers["x-tayo-invite"] !== room.key)
        return send(404, { error: "Room unavailable or expired." });
      if (req.method !== "PATCH")
        return send(405, { error: "Use a session action." });
      const action = JSON.parse(text);
      if (action.type === "demo-question") {
        if (!fresh(room.gate, now))
          return send(409, {
            error: "This interview is on hold. Complete three fresh checks.",
          });
        return send(200, { question });
      }
      room.gate = updateGate(room.gate, action, now);
      if (action.type === "shield-stop") rooms.delete(id);
      send(200, {
        room: {
          gate: room.gate,
          mode: "extension",
          stage: fresh(room.gate, now) ? "ready" : "invited",
        },
      });
    } catch (err) {
      send(409, { error: err.message || "Invalid request." });
    }
  });
  const purge = setInterval(() => {
    for (const [id, r] of rooms) if (clock() >= r.expires) rooms.delete(id);
  }, 10_000);
  purge.unref();
  server.on("close", () => clearInterval(purge));
  return server;
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const server = demoServer();
  server.on("error", (e) => {
    console.error(
      e.code === "EADDRINUSE"
        ? "Port 43187 is already in use. Close the earlier demo before starting another."
        : e.message,
    );
    process.exitCode = 1;
  });
  server.listen(43187, "127.0.0.1", () =>
    console.log(
      "Interview Shield reference API is listening on 127.0.0.1:43187. The standalone Chrome extension runs independently. Press Ctrl+C to stop.",
    ),
  );
}
