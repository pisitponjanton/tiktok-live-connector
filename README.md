# TikTok WSS Connector

![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)
![Node.js](https://img.shields.io/badge/Node.js-24%2B-green.svg)
![Version](https://img.shields.io/badge/version-0.1.0-blue.svg)

เครื่องมือ Standalone สำหรับรับข้อมูล TikTok LIVE Webcast ผ่าน Chrome DevTools Protocol (CDP) ถอดรหัสข้อมูล WebSocket และส่งต่อเป็น JSON ผ่าน Local WebSocket เพื่อให้ระบบภายนอกนำไปประมวลผลได้โดยไม่ต้องติดตั้ง SDK เพิ่ม

โครงการนี้เป็นซอฟต์แวร์ทดลองอิสระ ไม่ใช่ API หรือผลิตภัณฑ์ทางการของ TikTok

## ภาพรวมและคุณสมบัติ

- รับ Comment, Gift, Like, Member, Follow, Share และข้อมูลสถานะ LIVE
- รองรับ JSON Event Contract v2 และ v1 สำหรับระบบเดิม
- Terminal Dashboard แยก Comment, Event, System Log และสถิติ
- ตรวจสอบ Browser อัตโนมัติ ใช้ Temporary Profile ใหม่ทุกครั้งและปิดเสียง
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
| macOS ARM64 | ยืนยันการรับ WSS บนเครื่องพัฒนาแล้ว |
| macOS Intel | มี Setup Script; ยังไม่ทดสอบจริง |
| Windows x64 / ARM64 | มี Setup Script; ขึ้นกับ Browser และ WinGet; ยังไม่ทดสอบจริง |
| Ubuntu 24.04 x64 | ยืนยัน Chrome Stable, Headless, CDP, WSS และ Navigation Retry แล้ว |
| Linux ARM64 / Distribution อื่น | มี Setup Script; ยังไม่ยืนยัน Runtime |

## การติดตั้ง

Clone Repository และเข้าสู่โฟลเดอร์โครงการ:

```bash
git clone https://github.com/pisitponjanton/tiktok-live-connector.git
cd tiktok-live-connector
```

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

## การใช้งาน CLI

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

## Gift Catalog

มี Seed Catalog จากข้อมูลเดิม 836 records (832 Gift IDs หลังตัดรายการซ้ำ) ซึ่งไม่ใช่รายการที่รับรองว่าครบหรือเป็นราคาปัจจุบัน ระบบเติมชื่อ ราคา Combo รูปและ Effect ID เมื่อจับคู่ได้โดยไม่ขัดกับ WSS และส่ง Gift ที่ไม่พบต่อโดยไม่เดาราคา

| คำสั่ง | รายละเอียด |
| --- | --- |
| npm run gift:list | แสดงรายการ JSON |
| npm run gift:search -- Scream | ค้นชื่อหรือ ID |
| npm run gift:summary | สรุปจำนวน |
| npm run gift:import -- /path/catalog.json | นำเข้า Catalog |

ระบบอ่าน HTTP JSON Gift Response ที่หน้า LIVE ได้รับตามปกติเมื่อ is_full_gift_data เป็น true โดยไม่สร้าง HTTP Request เพิ่ม และบันทึกเฉพาะ metadata ที่จำเป็นใน data/gifts/catalog.json (ไม่ขึ้น Git) Seed อยู่ใน data/gifts/seed.json ไม่ใช่ Browser Session และไม่ถูกลบเมื่อหยุด Connector ควรหยุด Connector ก่อน import เพื่อหลีกเลี่ยงการเขียนทับพร้อมกัน

catalogStatus มีค่า matched, missing หรือ ambiguous-or-mismatch; matched ไม่ใช่การยืนยันธุรกรรม รูปเป็น URL ไม่ใช่ไฟล์ภาพและอาจหมดอายุ

## การตั้งค่า

แก้ไข Source Code ที่ `src/config/settings.mjs`

| ค่า | Default | รายละเอียด |
| --- | --- | --- |
| CONNECTOR_PORT | 8766 | Local WebSocket |
| CHROME_CDP_PORT | 9223 | Chrome Debugging |
| CHROME_EXECUTABLE | null | ค้นหา Browser อัตโนมัติ |
| CHROME_HEADLESS | true | ไม่แสดงหน้าต่าง Browser |
| CHROME_STARTUP_TIMEOUT_MS | 30000 | เวลารอ CDP พร้อมใช้งาน |
| NAVIGATION_TIMEOUT_MS | 60000 | เวลารอโหลดหน้าแต่ละครั้ง |
| MAX_CLIENTS | 25 | จำนวน Client สูงสุด |
| WSS_WAIT_TIMEOUT_MS | 60000 | เวลารอ WSS |

ค่าเริ่มต้น `CHROME_HEADLESS: true` ไม่จำเป็นต้องเปิดหน้าต่าง Chrome ด้วยตนเอง หากต้องการแสดงหน้าต่างเพื่อวิเคราะห์ปัญหา ให้แก้เป็น `false` ในไฟล์ Config ระบบไม่สลับโหมดโดยอัตโนมัติ

การตั้งค่า Log อยู่ที่ `src/config/logging.mjs` เวลา Terminal ใช้ UTC+7 ส่วน JSON และไฟล์ Log ใช้ UTC

## วงจรชีวิต Browser Profile และ Process

Connector ใช้ Temporary Chrome Profile เท่านั้น ทั้งโหมด Headless และ Headed โดยไม่ใช้ Profile ส่วนตัวของผู้ใช้หรือ Session จากการรันครั้งก่อน

| ขั้นตอน | พฤติกรรม |
| --- | --- |
| เริ่มต้น | เปิด Relay ตรวจ CDP และสร้าง `.runtime/chrome-temp-<pid>-<random>/` ใหม่ |
| ระหว่างทำงาน | Chrome ใช้ Profile เฉพาะรอบนั้นและปิดเสียง |
| หยุดตามปกติ | Q ใน Dashboard หรือ Ctrl+C รวมถึง LIVE จบและข้อผิดพลาดที่เข้าสู่ขั้นตอน Cleanup |
| Cleanup | พยายามปิด Chrome ที่ Connector เปิดขึ้น ตรวจ Process แล้วลบ Profile ก่อนปิด Relay |
| เริ่มครั้งถัดไป | ตรวจ Profile ตกค้างและ Profile แบบเดิม `.runtime/chrome-profile` ก่อนสร้างใหม่ |

ระบบจะไม่ลบ Profile ที่ตรวจพบว่ามี Process ใช้งานอยู่ หรือ Temporary Profile ที่ PID เจ้าของยังมีชีวิตอยู่ การหยุดแบบบังคับหรือเครื่องดับอาจทำให้ไฟล์ตกค้างได้ การลบไม่ใช่การรับประกันการลบข้อมูลแบบกู้คืนไม่ได้

| Log | ความหมาย |
| --- | --- |
| PROFILE_CREATED | สร้าง Temporary Profile แล้ว |
| PROFILE_REMOVED | ลบ Profile สำเร็จ |
| PROFILE_CLEANUP_DEFERRED | เลื่อนการลบเพราะพบ Browser ใช้งาน |
| PROFILE_CLEANUP_FAILED | ลบ Profile ไม่สำเร็จ ต้องตรวจ Process และสิทธิ์เขียน |

ไม่มีตัวเลือกเก็บ Profile ข้ามรอบ และการ Cleanup ไม่ลบ Logs

## คำสั่งตรวจสอบและ Log

| คำสั่ง | รายละเอียด |
| --- | --- |
| npm run doctor | ตรวจ Node, Browser, Dependency, Port และสิทธิ์เขียน |
| npm run listen | รับ JSON จาก Relay |
| npm run status | ตรวจสถานะ Relay และ TikTok WSS แล้วออกทันที |
| npm run logs:list | แสดงรายการ Session |
| npm run logs:latest | ดู Session ล่าสุด |
| npm run logs:summary | ดูสรุป |
| npm run logs:errors | ดูข้อผิดพลาด |
| npm run logs:inspect | ตรวจรายละเอียด Log |

### ตรวจสถานะ Connector ในโหมด Silent

เปิด Terminal อีกหน้าหนึ่งในโฟลเดอร์โครงการ แล้วรัน:

```bash
npm run status
npm --silent run status -- --json
```

คำสั่งเชื่อมต่อ Relay ตาม Config เพื่ออ่าน connectorStatus ภายใน 5 วินาที แล้วปิดเฉพาะ Client ตรวจสอบ ไม่เปิดหรือหยุด Connector หลัก

| Exit code | สถานะ |
| --- | --- |
| 0 | CONNECTED — Relay ตอบและ TikTok WSS เชื่อมต่อ |
| 2 | DISCONNECTED — Relay ตอบแต่ TikTok WSS ยังไม่เชื่อมต่อ |
| 1 | UNAVAILABLE — ไม่สามารถรับสถานะจาก Relay |

ค่า clients รวม Client ที่ใช้ตรวจสถานะด้วย สถานะเป็น snapshot ไม่ใช่การรับรองว่าข้อมูลยังไหลต่อเนื่อง

## การแก้ไขปัญหา

| สถานะ | แนวทาง |
| --- | --- |
| ACCESS_DENIED (401/403 จากหน้า LIVE) | หยุดลองซ้ำและตรวจการเข้าถึง TikTok ผ่าน Browser ปกติ |
| NETWORK_HTTP_ERROR (Webcast HTTP 403/429) | ตรวจ Log และสิทธิ์เข้าถึง หยุดลองซ้ำถี่เกินไป ไม่ถือว่าเป็น WSS handshake error โดยอัตโนมัติ |
| PROFILE_CLEANUP_FAILED | ตรวจ Process ที่ใช้ Profile และสิทธิ์เขียนก่อนลบ |
| RATE_LIMITED (429) | รอตามข้อจำกัดของบริการก่อนลองใหม่ |
| LIVE_OFFLINE / LIVE_ENDED | ตรวจสถานะ LIVE |
| WSS_TIMEOUT | ตรวจ PAGE_DIAGNOSTICS, WSS_DETECTED และ WSS_IGNORED |
| EADDRINUSE | ตรวจ Port และปิด Connector เดิมก่อนเริ่มใหม่ |

### การกู้คืนจากข้อผิดพลาดในการเชื่อมต่อ

ระบบลองโหลดหน้าใหม่สูงสุด 2 ครั้งเมื่อพบ HTTP/2 protocol error, timeout หรือ connection reset/closed/changed โดยเว้นระยะ 5 และ 10 วินาที ไม่ลองซ้ำเมื่อพบ HTTP 4xx/5xx, DNS หรือ TLS error และไม่เปลี่ยน HTTP protocol หรือ Sandbox

### Ubuntu 24.04

สำหรับ Ubuntu/Debian x64 สคริปต์ติดตั้ง Google Chrome Stable จากแพ็กเกจทางการเมื่อยังไม่มี System Chrome และไม่ได้ระบุ Browser เอง โดยอาจต้องใช้ sudo ระบบให้ความสำคัญกับ Chrome Stable ก่อน Playwright Chromium

หาก Chrome หยุดด้วย SIGABRT หรือ CDP ไม่พร้อม ให้ตรวจ CHROME_STDERR และ AppArmor policy โดยไม่ปิด Sandbox หรือ AppArmor ทั้งระบบ Doctor ตรวจความพร้อมเบื้องต้น แต่ไม่ได้เปิด Browser จริง และอาจแจ้ง FAIL เชิงป้องกันเมื่อพบ Playwright Chromium ภายใต้ข้อจำกัด user namespace

### การวิเคราะห์ Logs

| Counter | ความหมาย |
| --- | --- |
| frames / events | จำนวน WSS frames และ events ที่ระบบประมวลผล |
| dropped | จำนวนที่ตัวนับของ Connector รายงานว่าถูกทิ้ง |
| networkFailures | Request failures ที่ไม่เข้ากลุ่ม aborted subresource |
| abortedRequests | Subresource ที่ถูกยกเลิกด้วย ERR_ABORTED |
| httpFailures | HTTP responses ที่มีสถานะตั้งแต่ 400 |
| navigationRetries | จำนวนครั้งที่เริ่ม Navigation Retry |
| scriptErrors / frameErrors | ข้อผิดพลาดจากหน้าเว็บ / WSS frame |

WSS_STATS และ Session Summary เก็บตัวนับ Diagnostics ส่วน PAGE_SCRIPT_ERROR เป็นข้อผิดพลาดจากหน้าเว็บ ไม่ได้ยืนยันว่า Connector ล้มเหลว

## สถานะการตรวจสอบ Runtime

ณ วันที่ 7 ธันวาคม 2026 บน Ubuntu 24.04 x64 ยืนยันการเปิด Chrome Stable 158 ในโหมด Headless, CDP, การกู้คืน HTTP/2 error และการรับ WSS สำเร็จ ตัวอย่างรอบตรวจสอบล่าสุดมี 30 frames, 31 events, dropped 0 และ retry 1 ครั้ง ภายใน uptime 73 วินาที

หลังเปลี่ยนเป็น Temporary Profile ผู้ใช้งานรายงานว่าสามารถเชื่อมต่อได้จริง อย่างไรก็ตาม ยังไม่มีหลักฐาน Log ของรอบดังกล่าวในเอกสารนี้ จึงไม่ระบุจำนวน Event, OS หรือผล Cleanup เพิ่มเติม และไม่สรุปว่า Profile เดิมเป็นสาเหตุของ HTTP 403 อย่างแน่นอน

ผลดังกล่าวเป็นการตรวจสอบเฉพาะรอบ ไม่ใช่การรับรองความเสถียรระยะยาว ความครบถ้วนของข้อมูล หรือการส่งข้อมูลถึง External Client ซึ่งยังไม่ได้ตรวจสอบในรอบนี้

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

## ความปลอดภัยและความเป็นส่วนตัว

Relay และ CDP จำกัดการเข้าถึงบน Loopback ไม่ควรเปิด Port เหล่านี้สู่เครือข่ายสาธารณะโดยตรง Temporary Profile ไม่ถูกนำกลับมาใช้ในรอบถัดไป แต่ Logs อาจมีข้อมูลผู้ชมและข้อมูลการทำงาน จึงควรจำกัดสิทธิ์เข้าถึงและไม่เผยแพร่ไฟล์ Runtime หรือ Logs โดยไม่ตรวจสอบ

## ข้อจำกัดและการใช้งานอย่างรับผิดชอบ

TikTok อาจปฏิเสธการเข้าถึงหรือไม่เปิด Webcast WSS แม้หน้าเว็บตอบ HTTP 200 ระบบไม่สลับ Headless อัตโนมัติ หากเกิดปัญหาให้ตรวจ PAGE_DIAGNOSTICS และ WSS_TIMEOUT โดยไม่ลองซ้ำถี่เกินไป

Decoder ยังอยู่ในสถานะทดลอง ข้อมูลอาจไม่ครบหรือคลาดเคลื่อนเมื่อ TikTok เปลี่ยน Protocol ไม่ควรใช้เป็นหลักฐานการชำระเงินหรือธุรกรรม ผู้ใช้งานต้องปฏิบัติตามข้อกำหนดของ TikTok และกฎหมายเกี่ยวกับข้อมูลส่วนบุคคล

## สัญญาอนุญาต (License)

เผยแพร่ภายใต้ MIT License ดูรายละเอียดใน [LICENSE](LICENSE) สิทธิ์ดังกล่าวครอบคลุมโค้ดของโครงการ ไม่ได้ให้สิทธิ์เหนือบริการ เครื่องหมายการค้า หรือข้อมูลของ TikTok และ Dependency ภายนอกยังอยู่ภายใต้ License ของแต่ละโครงการ
