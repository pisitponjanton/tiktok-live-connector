import zlib from "node:zlib";
export const stats = { framesReceived: 0, eventCounts: {}, decodeErrors: 0 };
function readVarint(b, initial) {
  let n = 0n,
    shift = 0n,
    pos = initial;
  while (pos < b.length && pos - initial < 10) {
    const byte = b[pos++];
    n |= BigInt(byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return [n, pos];
    shift += 7n;
  }
  throw Error("truncated varint");
}
function parseFields(b, limit = 200) {
  let pos = 0,
    arr = [];
  while (pos < b.length && arr.length < limit) {
    let key;
    [key, pos] = readVarint(b, pos);
    const id = Number(key >> 3n),
      wire = Number(key & 7n);
    if (!id || id > 100000) throw Error("invalid field");
    if (wire === 0) {
      let v;
      [v, pos] = readVarint(b, pos);
      arr.push({ id, wire, value: v.toString() });
    } else if (wire === 2) {
      let l;
      [l, pos] = readVarint(b, pos);
      let len = Number(l);
      if (len > b.length - pos) throw Error("truncated bytes");
      arr.push({ id, wire, data: b.subarray(pos, pos + len) });
      pos += len;
    } else if (wire === 1 || wire === 5) {
      let len = wire === 1 ? 8 : 4;
      if (len > b.length - pos) throw Error("truncated fixed");
      pos += len;
    } else throw Error("unsupported wire type");
  }
  return arr;
}
const field = (arr, id) => arr.find((x) => x.id === id);
function text(f) {
  if (!f?.data) return "";
  return f.data.toString("utf8");
}
function inflate(payload, encoding) {
  if (encoding === "gzip")
    return zlib.gunzipSync(payload, { maxOutputLength: 16777216 });
  if (encoding === "zlib")
    return zlib.inflateSync(payload, { maxOutputLength: 16777216 });
  return payload;
}
function details(method, buf) {
  if (!buf) return {};
  const a = parseFields(buf, 2000),
    f = (n) => field(a, n),
    str = (n) => text(f(n)),
    num = (n) => f(n)?.value;
  const nested = (n) => {
    try {
      return parseFields(f(n)?.data || Buffer.alloc(0), 2000);
    } catch {
      return [];
    }
  };
  const user = (n) => {
    try {
      const u = parseFields(f(n)?.data || Buffer.alloc(0), 2000);
      return {
        userId: field(u, 1)?.value,
        nickname: text(field(u, 3)) || undefined,
        username: text(field(u, 38)) || undefined,
      };
    } catch {
      return {};
    }
  };
  switch (method) {
    case "WebcastChatMessage":
      return { type: "comment", ...user(2), comment: str(3) };
    case "WebcastLikeMessage":
      return {
        type: "like",
        ...user(5),
        likeCount: num(2),
        totalLikeCount: num(3),
      };
    case "WebcastGiftMessage":
      return {
        type: "gift",
        ...user(7),
        giftId: num(2),
        repeatCount: num(5),
        repeatEnd: num(9),
        groupId: num(11),
        giftName: text(field(nested(15), 16)) || undefined,
        diamondCount: field(nested(15), 12)?.value,
      };
    case "WebcastMemberMessage":
      return { type: "member", ...user(2), memberCount: num(3) };
    case "WebcastRoomUserSeqMessage":
      return { type: "viewerCount", viewerCount: num(3) };
    case "WebcastSocialMessage":
      return {
        type: "social",
        ...user(2),
        action: num(4),
        socialType:
          num(4) === "1" ? "follow" : num(4) === "3" ? "share" : undefined,
      };
    case "WebcastSubNotifyMessage":
    case "WebcastSubscribeMessage":
      return { type: "subscribe", ...user(2) };
    case "WebcastLiveIntroMessage":
      return { type: "liveIntro" };
    case "WebcastGiftPanelUpdateMessage":
      return { type: "giftPanelUpdate" };
    case "WebcastAISummaryMessage":
      return { type: "aiSummary" };
    default:
      return {
        type: "unknown",
        fieldLayout: a.map((x) => ({
          id: x.id,
          wire: x.wire,
          bytes: x.data?.length,
        })),
      };
  }
}

function decodeFrame(frame, { maxBytes = 1048576 } = {}) {
  if (typeof frame === "string")
    return { kind: "text", events: [], bytes: Buffer.byteLength(frame) };
  const buf = Buffer.from(frame);
  if (buf.length > maxBytes)
    throw Error("Webcast frame exceeds configured limit");
  const outer = parseFields(buf);
  // Webcast WebSocket Response typically: 1 seqId, 2 logId, 3 service, 4 method, 5 headers, 8 payload
  const payload = field(outer, 8)?.data;
  if (!payload)
    return {
      kind: "binary",
      outerFields: outer.map((x) => x.id),
      bytes: buf.length,
      events: [],
    };
  const headers = outer
    .filter((x) => x.id === 5)
    .map((x) => {
      try {
        const pairs = parseFields(x.data);
        return { name: text(field(pairs, 1)), value: text(field(pairs, 2)) };
      } catch {
        return { name: "", value: "" };
      }
    });
  const compressed = headers.some(
    (h) => h.name === "compress_type" && h.value === "gzip",
  );
  let body = payload;
  if (compressed) body = inflate(payload, "gzip");
  if (body[0] === 0x1f && body[1] === 0x8b) body = inflate(body, "gzip");
  let envelope;
  try {
    envelope = parseFields(body);
  } catch (err) {
    return {
      kind: "binary",
      bytes: buf.length,
      payloadBytes: payload.length,
      compressed,
      outerFields: outer.map((x) => x.id),
      decodeFailure: err.message,
      events: [],
    };
  }
  const msgList = envelope.filter((x) => x.id === 1 && x.wire === 2);
  const events = [];
  const methodHeader = headers.find((h) => h.name === "X-Method")?.value || "";
  for (const msg of msgList) {
    try {
      const pairs = parseFields(msg.data);
      const method = text(field(pairs, 1));
      const bodyField = field(pairs, 2);
      if (method) {
        stats.eventCounts[method] = (stats.eventCounts[method] || 0) + 1;
        let detail = {};
        try {
          detail = details(method, bodyField?.data);
        } catch {
          stats.decodeErrors++;
        }
        events.push({
          method,
          bodyBytes: bodyField?.data?.length || 0,
          messageId: field(pairs, 3)?.value,
          ...detail,
        });
      }
    } catch (e) {
      stats.decodeErrors++;
    }
  }
  return {
    kind: "binary",
    bytes: buf.length,
    compressed,
    methodHeader,
    headers: headers.map((h) => h.name).filter(Boolean),
    messageCount: events.length,
    events,
    envelopeFields: envelope.map((x) => x.id).slice(0, 20),
    envelopePreview: envelope
      .slice(0, 8)
      .map((x) => ({
        field: x.id,
        wire: x.wire,
        value: x.value,
        text: x.data?.toString("utf8").slice(0, 60),
        hex: x.data?.subarray(0, 16).toString("hex"),
      })),
  };
}

export { decodeFrame };
