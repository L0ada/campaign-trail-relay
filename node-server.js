/* Generic Node relay for any host that runs Node (Render, Railway, Fly.io, your own PC).
   Start:  npm start   (listens on process.env.PORT, default 8787) */
import http from "node:http";
import { WebSocketServer } from "ws";
import { randomUUID } from "node:crypto";
import { RoomCore, LIMITS } from "./core.js";

const rooms = new Map();
const server = http.createServer((req, res) => { res.writeHead(200, { "content-type": "text/plain" }); res.end("Campaign Trail relay is running\n"); });
const wss = new WebSocketServer({ server, maxPayload: LIMITS.maxMsg });
wss.on("connection", (ws, req) => {
  const code = decodeURIComponent((req.url || "/").split("?")[0].split("/").filter(Boolean).pop() || "").toLowerCase().replace(/[^a-z0-9_.-]/g, "").slice(0, 32) || "main";
  let room = rooms.get(code);
  if (!room) { room = new RoomCore(); rooms.set(code, room); }
  const id = randomUUID().slice(0, 12);
  const conn = { send: (s) => ws.readyState === 1 && ws.send(s), close: () => ws.close() };
  if (!room.join(conn, id)) return;
  ws.on("message", (d) => room.message(id, d.toString()));
  ws.on("close", () => { room.leave(id); if (!room.peers.size) rooms.delete(code); });
  ws.on("error", () => {});
});
setInterval(() => { for (const c of wss.clients) { if (c.isAlive === false) { c.terminate(); continue; } c.isAlive = false; c.ping(); } }, 30000);
wss.on("connection", (ws) => { ws.isAlive = true; ws.on("pong", () => { ws.isAlive = true; }); });
server.listen(+process.env.PORT || 8787, () => console.log("relay on :" + (+process.env.PORT || 8787)));
