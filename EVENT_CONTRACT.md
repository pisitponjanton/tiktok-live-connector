# Event Contract v2 (default)

เชื่อมต่อ ws://127.0.0.1:8766 ด้วย Native WebSocket
ระบบเดิมใช้ ws://127.0.0.1:8766?version=1 ได้

ทุก event ใช้ version, type, timestamp (UTC), roomId, data
Decoded event มี id, sessionId, initial, experimental, verified, actionable และ user เมื่อมีข้อมูล
user: id, username, nickname (อาจไม่มีบาง field)
ID เป็น string; จำนวนเป็น number เมื่อแปลงได้อย่างปลอดภัย; field ที่ไม่ทราบจะไม่ส่ง
gift.repeatCount เป็นยอดสะสม combo ไม่ใช่จำนวนเพิ่ม; repeatEnd เป็น boolean เมื่อทราบ
follow/share แยก type จาก social; social ที่ไม่รู้ action ยังใช้ social
connectorStatus ส่งสถานะเดิมใน data; rawFrame ส่ง encoding และ payload ใน data
comment: data.comment
gift: data.giftId, giftName, repeatCount, repeatEnd, groupId, diamondCount, combo, giftImage, giftIcon, resourceId, primaryEffectId, catalogStatus
like: data.count, total
member: data.memberCount
viewerCount: data.count
subscribe, follow, share, liveIntro, giftPanelUpdate, aiSummary: data เป็น object
unknown: data.method, fieldLayout
ไม่มี replay หรือการรับประกันส่งครบ; decoder ยังทดลอง ไม่ใช่หลักฐานชำระเงิน

---

# Event Contract v1 (legacy) 

## Transport

- Ingress: **TikTok Webcast WSS binary frames observed via Chrome CDP**.
- Egress: WebSocket JSON objects on `ws://127.0.0.1:8766` by default. One serialized JSON object per outgoing frame.
- All subscriber connections are local loopback. Consumers are passive; sending commands to the relay does not control TikTok.
- Ordering follows CDP frame receipt order and is best-effort. No replay guarantee, persistence guarantee, or authoritative verification.
- TikTok WSS frames can contain multiple Webcast messages; they are published individually.
- Each event has `verified:false`, `actionable:false`, `experimental:true`.

## Connector status message

```json
{
  "schemaVersion": 1,
  "type": "connectorStatus",
  "at": "2026-12-07T02:00:00.000Z",
  "webcastConnected": false,
  "roomId": null,
  "frames": 0,
  "events": 0,
  "dropped": 0,
  "clients": 1,
  "uptimeSeconds": 0
}
```

A subscriber receives status when it connects. Subscribers also receive status when Webcast connectivity changes. `webcastConnected` refers to the TikTok **WSS handshake**, not only the local relay.

## Decoded event

```json
{
  "schemaVersion": 1,
  "source": "tiktok-webcast-cdp",
  "sessionId": "generated UUID",
  "roomId": "TikTok room ID when available",
  "at": "2026-12-07T02:00:00.000Z",
  "type": "gift",
  "method": "WebcastGiftMessage",
  "messageId": "12345",
  "initial": false,
  "experimental": true,
  "verified": false,
  "actionable": false,
  "payload": {
    "type": "gift",
    "method": "WebcastGiftMessage",
    "messageId": "12345",
    "userId": "100",
    "nickname": "ExampleViewer",
    "giftId": "5655",
    "repeatCount": "1"
  }
}
```

The above example is synthetic. The `payload` shape varies by Webcast method. Present decoder branches:

| TikTok Webcast method | `type` | Example payload fields |
|---|---|---|
| `WebcastChatMessage` | `comment` | userId, nickname, username, comment |
| `WebcastLikeMessage` | `like` | userId, likeCount, totalLikeCount |
| `WebcastGiftMessage` | `gift` | giftId, repeatCount, repeatEnd, groupId, giftName, diamondCount |
| `WebcastMemberMessage` | `member` | memberCount |
| `WebcastRoomUserSeqMessage` | `viewerCount` | viewerCount |
| `WebcastSocialMessage` | `social` | action, socialType |
| `WebcastSubscribeMessage` | `subscribe` | user data |
| Other supported system messages | method-specific | method-dependent |

The decoder can omit fields that aren't present in a given WSS frame. Numeric Protobuf values are commonly represented as decimal **strings**, not guaranteed JavaScript numbers. Gift metadata may be enriched from the local seed/imported catalog and passive full HTTP gift responses. Fields may still be absent. Exact message structures are experimental and may change. Catalog status is matched, missing, or ambiguous-or-mismatch; matching preserves supplied WSS name and price and does not verify payment. Image/icon are optional HTTPS URLs. Combo is boolean; resourceId and primaryEffectId are optional safe integers in v2.

## Raw WSS frame (optional)

Enable `EMIT_RAW_FRAMES: true` in `src/config/settings.mjs` to receive additional messages like:

```json
{
  "schemaVersion": 1,
  "type": "rawFrame",
  "source": "tiktok-webcast-cdp",
  "roomId": "example",
  "at": "2026-12-07T02:00:00.000Z",
  "encoding": "base64",
  "payload": "AAEC",
  "experimental": true,
  "verified": false,
  "actionable": false
}
```

This is for protocol research only. These frames may contain participant data. The default is **off**.

## Duplicates, history and failure modes

Deduplication uses `roomId + method + messageId` in a bounded in-memory cache. Messages without an ID or ID `0` are not published as decoded events. The early connection window is identified by `initial:true`, allowing consumers to suppress credit for stale/history events. On reconnection a different TikTok room ID is treated separately. Slow local clients can lose messages due to backpressure; the `dropped` counter tracks outbound drops and oversized inbound frames.

Consumers must implement any business decisions (such as gift counting, moderation, game actions) **outside** this connector. Do not treat `verified:false` messages as authenticated payments or official confirmation.
