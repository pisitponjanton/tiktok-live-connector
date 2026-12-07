# TikTok WSS Connector

![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)
![Node.js](https://img.shields.io/badge/Node.js-24%2B-green.svg)
![Version](https://img.shields.io/badge/version-0.1.0-blue.svg)

เครื่องมือ Standalone สำหรับรับข้อมูล TikTok LIVE Webcast ผ่าน Chrome DevTools Protocol (CDP) ถอดรหัสข้อมูล WebSocket และส่งต่อเป็น JSON ผ่าน Local WebSocket เพื่อให้ระบบภายนอกนำไปประมวลผลได้โดยไม่ต้องติดตั้ง SDK เพิ่ม

โครงการนี้เป็นซอฟต์แวร์ทดลองอิสระ ไม่ใช่ API หรือผลิตภัณฑ์ทางการของ TikTok

## คุณสมบัติ

- รับ Comment, Gift, Like, Member, Follow, Share และข้อมูลสถานะ LIVE
- รองรับ JSON Event Contract v2 และ v1 สำหรับระบบเดิม
- Terminal Dashboard แยก Comment, Event, System Log และสถิติ
- ตรวจสอบ Browser อัตโนมัติ ใช้ Profile แยกและปิดเสียง
- ตรวจสถานะการเชื่อมต่อและจัดการ Chrome Process
- บันทึก Log แบบ NDJSON และตรวจความพร้อมด้วย Doctor
- ไม่ต้องใช้ฐานข้อมูล, API Key, Docker หรือไฟล์ .env

## สถาปัตยกรรม

```text
TikTok LIVE (WSS)
       |
Chrome / Chromium (CDP)
       |
Decoder -> Normalizer
       |
Local WebSocket Relay (JSON)
       |
External Applications
```

## ความต้องการของระบบ

| รายการ | ข้อกำหนด |
| --- | --- |
| Node.js | 24 ขึ้นไป พร้อม npm |
| Browser | Google Chrome หรือ Chromium ที่เข้ากันได้ |
| Network | อินเทอร์เน็ตสำหรับ TikTok และการติดตั้ง |
| Ports | 8766 (Relay), 9223 (CDP) |
| Storage | สิทธิ์เขียน .runtime/ และ logs/ |

| Platform | สถานะ |
| --- | --- |
| macOS ARM64 | ตรวจสอบบนเครื่องพัฒนาแล้ว |
| macOS Intel | มี Setup Script; ยังไม่ทดสอบจริง |
| Windows x64 / ARM64 | มี Setup Script; ขึ้นกับ Browser และ WinGet; ยังไม่ทดสอบจริง |
| Linux x64 / ARM64 | มี Setup Script สำหรับ APT, DNF, Pacman; ยังไม่ทดสอบจริง |

## การติดตั้ง

หลัง Clone หรือแตกไฟล์โครงการ ให้เปิด Terminal ในโฟลเดอร์โครงการ

**macOS / Linux**

```bash
bash setup.sh
```

**Windows (PowerShell)**

```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

Script ตรวจ Node.js และ Browser ที่มีอยู่ ติดตั้งส่วนที่ขาด รัน npm ci และ Doctor โดยไม่เปิด LIVE อัตโนมัติ อาจต้องใช้สิทธิ์ Administrator หรือ sudo และ Windows ต้องมี WinGet หากยังไม่มี Node.js

หากมี Node.js และ Browser อยู่แล้ว สามารถติดตั้งเองได้:

```bash
npm ci
npm run doctor
```

## การใช้งาน

รองรับ Username ทั้งแบบมีและไม่มี @ รวมถึง URL เดิม:

```bash
npm run start -- USERNAME
npm run start -- @USERNAME
npm run start -- https://www.tiktok.com/@USERNAME/live
```

โหมดการแสดงผล:

```bash
npm run start -- USERNAME --plain
npm run start -- USERNAME --silent
```

| ปุ่ม | การทำงาน |
| --- | --- |
| Q / Ctrl+C | ปิด Connector |
| Tab | เลือก Panel |
| ↑ / ↓ | เลื่อนย้อนหลัง |
| F | กรอง Event |
| C | ล้าง Panel โดยไม่กระทบ Relay |
| 1–4 | Dashboard / Comment / Event / System |
| H | แสดงวิธีใช้ |

## การเชื่อมต่อระบบภายนอก

Endpoint เริ่มต้น: `ws://127.0.0.1:8766` (JSON v2)

```javascript
const socket = new WebSocket("ws://127.0.0.1:8766");

socket.addEventListener("message", ({ data }) => {
  const event = JSON.parse(data);
  if (event.type === "comment") {
    console.log(event.user?.nickname, event.data.comment);
  }
});
```

ระบบเดิมสามารถใช้ `ws://127.0.0.1:8766?version=1` ได้ หรือใช้ `npm run listen` เพื่อดู JSON จาก Relay

รายละเอียด Schema และ Event Type: [EVENT_CONTRACT.md](EVENT_CONTRACT.md)

Relay รับการเชื่อมต่อเฉพาะ Loopback ไม่มี Replay และไม่รับประกันการส่งครบทุก Event

## การตั้งค่า

แก้ไข Source Code ที่ `src/config/settings.mjs`

| ค่า | Default | รายละเอียด |
| --- | --- | --- |
| CONNECTOR_PORT | 8766 | Local WebSocket |
| CHROME_CDP_PORT | 9223 | Chrome Debugging |
| CHROME_EXECUTABLE | null | ค้นหา Browser อัตโนมัติ |
| CHROME_HEADLESS | true | ไม่แสดงหน้าต่าง Browser |
| MAX_CLIENTS | 25 | จำนวน Client สูงสุด |
| WSS_WAIT_TIMEOUT_MS | 60000 | เวลารอ WSS |

ค่าเริ่มต้น CHROME_HEADLESS เป็น true เสมอ หากต้องการแสดงหน้าต่าง Browser ให้แก้เป็น false ในไฟล์ Config ด้วยตนเอง

การตั้งค่า Log อยู่ที่ `src/config/logging.mjs` เวลา Terminal ใช้ UTC+7 ส่วน JSON และไฟล์ Log ใช้ UTC

## คำสั่งตรวจสอบและ Log

| คำสั่ง | รายละเอียด |
| --- | --- |
| npm run doctor | ตรวจ Node, Browser, Dependency, Port และสิทธิ์เขียน |
| npm run listen | รับ JSON จาก Relay |
| npm run logs:list | แสดงรายการ Session |
| npm run logs:latest | ดู Session ล่าสุด |
| npm run logs:summary | ดูสรุป |
| npm run logs:errors | ดูข้อผิดพลาด |
| npm run logs:inspect | ตรวจรายละเอียด Log |

## การแก้ไขปัญหา

| สถานะ | แนวทาง |
| --- | --- |
| ACCESS_DENIED (401/403) | หยุดลองซ้ำและตรวจการเข้าถึง TikTok ผ่าน Browser ปกติ |
| RATE_LIMITED (429) | รอตามข้อจำกัดของบริการก่อนลองใหม่ |
| LIVE_OFFLINE / LIVE_ENDED | ตรวจสถานะ LIVE |
| WSS_TIMEOUT | ตรวจ PAGE_DIAGNOSTICS, WSS_DETECTED และ WSS_IGNORED |
| EADDRINUSE | ตรวจ Port และปิด Connector เดิมก่อนเริ่มใหม่ |

## โครงสร้างโครงการ

```text
tiktok-wss-connector/
├── src/
│   ├── capture/
│   ├── config/
│   ├── events/
│   ├── logging/
│   ├── platform/
│   ├── transport/
│   └── tui/
├── scripts/
├── examples/
├── setup.sh
├── setup.ps1
├── package.json
├── package-lock.json
├── EVENT_CONTRACT.md
├── LICENSE
└── README.md
```

ไม่ควรเผยแพร่ node_modules/, .runtime/ หรือ logs/ เนื่องจากมีข้อมูลเฉพาะเครื่องและ Session

## ข้อจำกัดและการใช้งานอย่างรับผิดชอบ

Decoder ยังอยู่ในสถานะทดลอง ข้อมูลอาจไม่ครบหรือคลาดเคลื่อนเมื่อ TikTok เปลี่ยน Protocol ไม่ควรใช้เป็นหลักฐานการชำระเงินหรือธุรกรรม ผู้ใช้งานต้องปฏิบัติตามข้อกำหนดของ TikTok และกฎหมายเกี่ยวกับข้อมูลส่วนบุคคล

## License

เผยแพร่ภายใต้ MIT License ดูรายละเอียดใน [LICENSE](LICENSE) สิทธิ์ดังกล่าวครอบคลุมโค้ดของโครงการ ไม่ได้ให้สิทธิ์เหนือบริการ เครื่องหมายการค้า หรือข้อมูลของ TikTok และ Dependency ภายนอกยังอยู่ภายใต้ License ของแต่ละโครงการ

### การตรวจสอบ Headless

หาก HTTP 200 แต่ไม่มี Webcast WSS ให้ตรวจ BROWSER_DIAGNOSTICS, PAGE_DIAGNOSTICS (สถานะวิดีโอ), NETWORK_REQUEST_FAILED, NETWORK_HTTP_ERROR และ classification ใน WSS_TIMEOUT ระบบไม่สลับ Headless อัตโนมัติ และไม่เปลี่ยน WSS Filter การเปรียบเทียบควรใช้ห้องเดียวกันโดยไม่ลองซ้ำถี่เกินไป

### Known limitations — v0.1.0

TikTok อาจตอบ HTTP 403 ในโหมด Headless แม้หน้า LIVE โหลดสำเร็จ ค่าเริ่มต้นยังเป็น true และไม่มีการสลับโหมดอัตโนมัติ Windows/Linux และการติดตั้งจากเครื่องเปล่ายังไม่ผ่านการทดสอบจริง

### Ubuntu 24.04: Chrome CDP startup

หากพบ Chrome CDP not reachable ให้ตรวจ CHROME_STDERR และ Chrome exit code ก่อน ค่า CHROME_STARTUP_TIMEOUT_MS เริ่มต้น 30000 ms. Doctor ตรวจ executable และ missing libraries แต่ไม่ได้เปิด browser จริง. Ubuntu อาจจำกัด user namespace ผ่าน AppArmor; ใช้ Chrome ที่ระบบรองรับหรือให้ผู้ดูแลกำหนด AppArmor profile ที่เหมาะสม ไม่ปิด sandbox หรือ AppArmor ทั้งระบบ. Setup บน Debian/Ubuntu ตรวจ dependencies ของ Chromium เพิ่มเติมแม้พบ browser แล้ว.

Ubuntu/Debian x64: `bash setup.sh` ติดตั้ง Google Chrome Stable จากแพ็กเกจทางการเมื่อยังไม่มี system Chrome และไม่ได้กำหนด CHROME_EXECUTABLE เอง (ต้องใช้ sudo). ระบบเลือก Chrome Stable ก่อน Playwright Chromium. หาก AppArmor ยังปฏิเสธ ให้ผู้ดูแลตรวจ profile ของ Chrome โดยไม่ปิด sandbox. Doctor จะแจ้ง FAIL แบบเชิงป้องกันเมื่อเลือก Playwright Chromium บน Linux ที่จำกัด user namespace; ไม่ใช่ผลทดสอบการเปิด browser จริง.

Navigation: timeout 60 วินาที (NAVIGATION_TIMEOUT_MS), retry สูงสุด 2 ครั้งเฉพาะ HTTP/2 protocol error, timeout และ connection reset/closed/changed โดยรอ 5 และ 10 วินาที. ไม่ retry HTTP 4xx/5xx, DNS หรือ TLS errors. ไม่เปลี่ยน HTTP protocol หรือ sandbox.

Network diagnostics: ERR_ABORTED ของ subresource นับแยกเป็น abortedRequests (ไม่ใช่หลักฐานว่า network เสีย); document failures ยังแจ้งเตือนเสมอ. WSS_STATS และ session summary เก็บ counters รวมทั้ง navigationRetries และ scriptErrors. JavaScript error จากหน้า TikTok ยังรายงานตามจริง ไม่แก้ script ของเว็บไซต์.
