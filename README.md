# Klung Stock (PWA)

หน้าบ้านมือถือแบบง่ายสำหรับหน้างาน: **รับเข้า · เบิกออก · ดูยอดคงเหลือ** — ใช้ API เดียวกับ `klang-client` (backend `klang-server-v1`)

Next.js 16 (App Router) + shadcn/ui (base-lyra, `@base-ui/react` — component และ theme คัดลอกจาก `klang-client`) + Tailwind 4 + TanStack Query + Zustand

```bash
bun install
bun run dev          # http://localhost:3002  (rewrite /api → BACKEND_URL, ค่าเริ่มต้น http://localhost:9002)
bun run lint
bun run typecheck
bun run build        # output: standalone
bun run api:types    # สร้าง src/lib/api/schema.d.ts ใหม่จาก backend /doc
```

## Docker

ต้องรัน stack ของ `klang-server-v1` ก่อน (container `klung-backend` อยู่ใน network `local-net`)

```bash
docker compose up -d --build     # http://localhost:3002
```

- `BACKEND_URL` ถูกฝังใน rewrite ตอน **build** (build arg, ค่าเริ่มต้น `http://klung-backend:8000`) — เปลี่ยน backend ต้อง build ใหม่
- `PWA_EX_PORT` = พอร์ตบน host (ค่าเริ่มต้น 3002)

## การทำงาน

- **Login ผ่านระบบคลัง (`klang-client`) เท่านั้น** — แอปนี้ไม่มีฟอร์ม login: login ที่ client บนมือถือ (หรือกดปุ่ม "เข้าสู่ระบบที่ระบบคลัง" → `<client>/login?handoff=1`) แล้ว client ขอรหัสใช้ครั้งเดียว (`POST /auth/handoff`, 60 วินาที) และ redirect มา `/auth/callback#code=…` → แอปแลกเป็น session ของตัวเอง (`POST /auth/handoff/exchange`, ตั้ง refresh cookie บน origin นี้) ดู `src/lib/handoff.ts` · ต้องตั้ง `NEXT_PUBLIC_CLIENT_URL` (และ `NEXT_PUBLIC_PWA_URL` ฝั่ง client) ตอน build
- access token อยู่ใน memory (Zustand), refresh ด้วย httpOnly cookie (`/api/v1/auth/refresh`) ทุกครั้งที่เปิดแอป · ลิงก์ "ใช้เว็บเต็ม" → `<client>/login?desktop=1` (เลิกส่งมือถือเครื่องนั้นมาที่ PWA)
- **เวิร์คสเปซ**: มีอันเดียวเปิดเลย, หลายอันให้เลือก และจำไว้ในเครื่อง (`localStorage`) · request ธุรกิจไปที่ `/api/v1/workspaces/<ref>/...`
- **รับเข้า (`IN`) / เบิกออก (`OUT`)**: สร้างแล้วยืนยันในครั้งเดียว (`POST /stock-movements` `confirm: true`, มี `Idempotency-Key`) — ต้องมีสิทธิ์ `stock_in.create` / `stock_out.create`
  - เลือกที่เก็บ (จำค่าล่าสุดไว้; เบิกออกแสดงเฉพาะที่นับเป็นพร้อมใช้), รับจาก / ผู้เบิก, วัตถุประสงค์ (เบิก), เลขอ้างอิง, หมายเหตุ
  - เพิ่มสินค้าด้วยปุ่ม "ค้นหาสินค้า": พิมพ์ค้นหา, เครื่องสแกนบาร์โค้ด (พิมพ์แล้ว Enter) หรือปุ่มกล้องในหน้าค้นหา (`BarcodeDetector` ของเบราว์เซอร์ ถ้าไม่มีใช้ ponyfill `barcode-detector` / ZXing wasm — ใช้ได้ทั้ง Android และ iOS, ต้อง https)
  - แนบรูป (ไม่บังคับ, ไม่เกิน 10 รูป): แถบ "ถ่ายรูป" (เปิดกล้อง) / "รูปภาพ" (เลือกจากเครื่อง) อัปโหลดผ่าน tus (`module: documents`) ทันทีที่เลือก แล้วส่ง `attachment_asset_ids` ตอนบันทึก
  - เบิกออก: แสดงยอด ณ ที่เก็บนั้น เตือนเมื่อเกิน และแสดงยอดไม่พอจาก `INSUFFICIENT_STOCK` / error รายบรรทัดจาก `MOVEMENT_INVALID`
- **ดูยอด**: `GET /stock-balances/summary` (ค้นหา/สแกน) → แตะดูยอดแยกตามที่เก็บ (`GET /stock-balances?item_id=`)
- **PWA**: `src/app/manifest.ts` + `public/sw.js` (เขียนเอง, register เฉพาะ production) — หน้าเว็บ network-first (offline เปิดแอปได้ / `offline.html`), `/_next/static` cache-first, **`/api` ไม่ cache** · มีเวอร์ชันใหม่ขึ้นปุ่ม "อัปเดต" (เปลี่ยน `VERSION` ใน `sw.js` เมื่อแก้ไฟล์นั้น)

## Deploy

ต้องเป็น **HTTPS** (ติดตั้ง PWA และใช้กล้องได้เฉพาะ secure context) และให้ `/api/*` ผ่าน Next.js rewrite (หรือ reverse proxy ตัวเดียวกัน) เพื่อให้ cookie refresh เป็น first-party

## ยังไม่ทำ

- ทำงาน offline แล้วส่งทีหลัง (คิวใน IndexedDB + idempotency key)
- เลือก lot (Phase 1 backend ยังไม่รับ `lot_id`) / โอนย้าย / ปรับยอด
