const FAPI = "https://fapi.binance.com";
const API  = "https://api.binance.com";
const WSS  = "wss://stream.binance.com:9443";

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const path = url.pathname;

  // ===== WSS 反代：Upgrade: websocket 请求 =====
  if ((req.headers.get("upgrade") || "").toLowerCase() === "websocket") {
    const target = WSS + path + url.search;
    const upstream = new WebSocket(target);
    const { socket, response } = Deno.upgradeWebSocket(req);
    upstream.onopen = () => {
      socket.onmessage  = (e) => upstream.send(e.data);
      upstream.onmessage = (e) => socket.send(e.data);
      socket.onclose  = () => upstream.close();
      upstream.onclose = () => socket.close();
      socket.onerror  = () => upstream.close();
      upstream.onerror = () => socket.close();
    };
    return response;
  }

  // ===== REST 反代 =====
  const backend = path.startsWith("/fapi") ? FAPI : API;
  const headers = new Headers(req.headers);
  headers.delete("host");
  headers.delete("connection");
  headers.delete("accept-encoding");
  const resp = await fetch(backend + path + url.search, {
    method: req.method,
    headers,
    body: ["GET", "HEAD"].includes(req.method) ? undefined : await req.arrayBuffer(),
  });
  const out = new Headers(resp.headers);
  out.delete("content-encoding");
  out.delete("transfer-encoding");
  return new Response(resp.body, { status: resp.status, headers: out });
});