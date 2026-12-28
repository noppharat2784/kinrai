# KINRAI AI — Google AI Studio Prototype Refactor

**National Final V6 Revised · Reservation-first Edition**  
**Revision:** V6.1 / 14 December 2026  
**Audience:** Developer team — Min & Guy / Product & Pitch Lead  
**Purpose:** ปรับ Prototype เดิมให้ตรงกับ Pitch P01–P10 และ Appendix A01–A08 โดยเฉพาะ P03–P06  
**Status:** Implementation specification and staged prompts; not a claim of completed implementation.

---

## 1. Executive direction — สิ่งที่เปลี่ยน

KINRAI AI เริ่มจากระบบรับจองอาหารที่ร้านค้าใช้งานได้โดยยังขายหน้าร้านตามเดิม นักศึกษาจองอาหารและช่วงเวลารับล่วงหน้า ร้านได้ยอดสรุปที่ต้องเตรียม และ AI ช่วยลดขั้นตอนการใช้งานและอธิบายข้อมูลการจอง เมื่อธุรกิจและข้อมูลพร้อมจึงพัฒนาการพยากรณ์และการจัดสรรทรัพยากรต่อไป

**Reservation → Demand Data → Intelligence**

| เรื่อง | แนวทางเดิม | ข้อกำหนดใหม่ |
|---|---|---|
| Product | ระบบโรงอาหาร + จัดคิว + สต็อก | ระบบรับจองเป็นแกนหลัก |
| Vendor | จัดการสต็อก/ยอดขายหลายส่วน | เปิดรับจองเมนู ราคา จำนวน ช่วงเวลารับ |
| Student | สั่งอาหารและติดตามคิว | ค้นหา จอง รับอาหารตามช่วงเวลาที่ร้านเปิด |
| AI ระยะแรก | Forecast และ Capacity Planner | Gemini Vendor Assistant + Student Assistant |
| Data | สมมติว่ารู้ยอดขายและสต็อกทั้งหมด | รู้เฉพาะเหตุการณ์ที่ผ่าน KINRAI |
| AI ระยะถัดไป | ทำนายและจัดสรรทันที | Analytics + LLM Business Insight ก่อน |
| ML/Optimization | Demo หลัก | Future Roadmap; แยกจากผลิตภัณฑ์ที่ใช้งานจริง |
| Human control | AI เสนอแผน | ร้านอนุมัติและควบคุมโควตา นักศึกษาเลือกเอง |

**Demo ใหม่:** AI-assisted Setup → Student Reservation → Live Quota Update → Vendor Summary. หากทำทัน แสดง Waitlist → AI Business Insight เพิ่มเติม

### ข้อกำหนดที่แทนแนวทางเก่า

- `reservationQuota` คือจำนวนที่ร้านสมัครใจเปิดให้จอง ไม่ใช่ stock ทั้งร้าน และไม่ใช่กำลังผลิตจริงทั้งหมด
- ร้านเลือกแบ่งอาหารส่วนหนึ่งสำหรับจอง หรือกำหนดโควตาจากแผนเตรียมอาหารของตนเอง ระบบยังไม่ทราบยอดขาย Walk-in
- ไม่บังคับ POS, ระบบวัตถุดิบ, QR payment, wallet, loyalty หรือ delivery เพื่อยืนยันการจองใน MVP
- ไม่ให้ LLM ตัดสินจำนวนคงเหลือ ราคา ยอดเงิน สถานะออเดอร์ หรือเขียนข้อมูลธุรกิจโดยตรง
- ไม่อ้าง Forecast Accuracy, ยอดขายเพิ่ม, อาหารเหลือลดลง หรือกำไรเพิ่มจากตัวเลขจำลอง
- การจองล่วงหน้าช่วยเพิ่มความแน่นอนตามเงื่อนไขที่ร้านยืนยัน แต่ยังต้องวัดการส่งมอบตรงเวลาจริง

## 2. บันทึกการตรวจ Source Code เดิม (static snapshot)

ตรวจจาก ZIP ที่มีอยู่ในบทสนทนา `remix-remix_-vu-canteen-&-qr-pay.zip` ไม่ใช่การยืนยันสถานะล่าสุดของแอปที่เพื่อนกำลังแก้ใน AI Studio

| ตำแหน่ง | สิ่งที่พบ | แนวทาง Refactor |
|---|---|---|
| `package.json` | React 19, TypeScript, Vite, Express, Firebase, @google/genai | รักษา stack เดิม |
| `src/App.tsx` | Firestore listeners, transactions, checkout, simulated payment, stock updates, voting | แยก reservation service ออกจาก legacy checkout และ payment |
| `src/types.ts` | MenuItem มี stock/maxStock; Order มี paymentStatus แต่ยังไม่มี pickup slot ใน type ที่ตรวจ | เพิ่ม offer/slot/reservation types แยกจาก stock |
| `src/components/VendorView.tsx` | หน้าร้านขนาดใหญ่ มี stock management, forecast, promotions | ทำ Reservation Dashboard เป็นหน้าแรก; เก็บ legacy แยก |
| `src/components/AiMealAssistant.tsx` | มี student meal assistant อยู่แล้ว | ปรับให้ค้นจาก offer และ slot ที่จองได้จริง |
| `src/utils/aiClient.ts`, `server.ts` | มี `/api/ai/recommend-or-order`, `/api/ai/next-day-forecast`, promo/translation/specials | ใช้ integration เดิม เพิ่ม endpoint draft + grounded insight; แยก forecast เดิมเป็น experimental |
| `src/firebase.ts`, `firestore.rules`, `firestore.rules.test.ts` | มี Firebase และ rules สำหรับ schema เดิม | ตรวจสิทธิ์ร้านรายร้านและเพิ่ม rules/tests สำหรับ schema ใหม่ |
| `src/components/OrderTracker.tsx`, `ChefConsole.tsx` | มี order status และ kitchen workflow | reuse เฉพาะส่วนที่เข้ากับ reservation lifecycle |

**ความเสี่ยงที่เห็นจาก snapshot:** legacy flow มีการหัก `stock` แยกตามรายการในบางเส้นทาง และบางจุดใช้ค่า default stock เมื่อข้อมูลไม่มี การจองใหม่ต้องใช้ธุรกรรมเดียวที่ตรวจโควตาจริงและสร้าง reservation อย่าง atomic ห้ามนำค่า stock default มาเป็น quota อัตโนมัติ นอกจากนี้ rules เดิมตรวจ field allowlist จึงต้องเปลี่ยนพร้อม schema และทดสอบสิทธิ์จริง

**ข้อจำกัด:** ยังไม่ได้ run build, Firebase emulator, live Gemini หรือทดสอบแอปของทีม การตรวจนี้ใช้กำหนดงานเท่านั้น หากไฟล์ ZIP ใหม่กว่าต่างจาก snapshot ให้ยึดผล audit ของ code ปัจจุบันก่อนลงมือ

## 3. Scope freeze & priorities

| Priority | Deliverable | Phase ตาม Pitch |
|---|---|---|
| P0 | Manual vendor offer publishing, pickup slot quota, student reservation, atomic confirmation, live vendor summary | Product foundation |
| P0 | Gemini Vendor Assistant: natural language → validated editable draft → human confirmation | Phase 1 ASSIST |
| P1 | Gemini Student Assistant: constraints → actual available offers → user selects | Phase 1 ASSIST |
| P1 | Waitlist + deterministic aggregate + grounded Gemini Business Insight | Phase 2 UNDERSTAND |
| P1 | Demo setup, security, test checklist, UI polish and recording | Competition readiness |
| P2 / defer | Forecast, capacity policies, statistical/ML comparison, planning | Phase 3 PREDICT |
| P2 / defer | Multi-objective optimization, full stock/POS integration, paid plans | Phase 4 OPTIMIZE / later business |

หากเวลาไม่พอ ให้ทำ P0 จบก่อน แล้ว P1 ตามลำดับความสำคัญ ห้ามเพิ่ม feature ใหม่จนกระทบการจองจริงหรือความปลอดภัย หาก Student Assistant หรือ Insight ยังไม่พร้อม ให้แสดงเป็น Proposed Use Case ในสไลด์และปรับ Demo ให้ตรงกับสิ่งที่ทำได้

## 4. Product flows

### Vendor

1. เข้าหน้าร้าน → เห็นยอดเปิดจอง ยอดจองแล้ว ยอดเหลือ และยอดต้องเตรียมตามช่วงเวลา
2. เปิดรายการด้วยแบบฟอร์มปกติหรือพิมพ์ภาษาไทยให้ AI สร้าง draft
3. ตรวจ/แก้เมนู ราคา จำนวน วัน และช่วงเวลารับ ก่อนกดเผยแพร่
4. นักศึกษาจอง → dashboard อัปเดตจากข้อมูลจริง
5. ร้านดูสรุปจำนวนตามเมนู/ช่วงเวลา และเปลี่ยนสถานะ ready / collected
6. หากจองเต็มและมี waitlist → อ่านข้อมูล/คำแนะนำ → เลือกเปิดเพิ่มหรือคงเดิม

### Student

1. เลือกเมนูจากรายการเปิดจองวันนี้ หรือถาม AI ด้วยงบ เวลา และความชอบ
2. เลือกเมนูและช่วงเวลาที่จองได้จริง
3. ตรวจราคาและจำนวน → ยืนยันจอง → รับเลขอ้างอิงและสถานะ
4. ดูการจองของตน ยกเลิกตามนโยบาย และไปรับตามช่วงเวลา
5. หากช่วงเวลาเต็ม → กดแจ้งเตือนเมื่อเปิดเพิ่ม (แสดงความสนใจ ไม่ใช่การจอง)

### University (defer)

ข้อมูลภาพรวมแบบรวมกลุ่มในอนาคต ไม่ต้องสร้าง admin dashboard ใหม่สำหรับการแข่งขัน และไม่ต้องติดตามพฤติกรรมนักศึกษารายบุคคล

## 5. Suggested data contract (adjust names to audited code)

ใช้ entity แยกเพื่อไม่ทำให้ legacy `menuItems.stock` มีความหมายสองแบบ อาจใช้ Firestore collections ตามตัวอย่างด้านล่างหรือ equivalent ที่รักษา invariant เดียวกัน

```ts
type OfferStatus = 'draft' | 'published' | 'closed';
type ReservationStatus = 'confirmed' | 'ready' | 'collected' | 'cancelled' | 'no_show';
interface ReservationOffer {
  id: string;
  stallId: string;
  menuItemId: string;
  menuName: string;
  priceSatang: number;
  serviceDate: string; // YYYY-MM-DD, Asia/Bangkok
  status: OfferStatus;
}
interface PickupSlot {
  id: string;
  offerId: string;
  stallId: string;
  startAt: unknown; // Firestore Timestamp or equivalent, not an ambiguous local string
  endAt: unknown;
  quota: number;
  bookedQty: number; // allocated, including collected; excludes valid cancelled releases
  status: 'open' | 'closed';
}
interface Reservation {
  id: string;
  userId: string;
  stallId: string;
  offerId: string;
  slotId: string;
  menuNameSnapshot: string;
  priceSatangSnapshot: number;
  quantity: number;
  totalSatang: number;
  status: ReservationStatus;
  paymentMode: 'pay_at_pickup';
  createdAt: unknown;
  clientRequestId: string;
}
interface DemandInterest {
  id: string; // deterministic from authenticated userId and slotId
  userId: string;
  stallId: string;
  offerId: string;
  slotId: string;
  status: 'active' | 'withdrawn' | 'converted';
  createdAt: unknown;
}
```

**Design choices:** MVP ใช้จองทีละเมนู/slot; multi-item cart ทำภายหลังหรือ reuse เฉพาะเมื่อ atomic ทั้งตะกร้าได้จริง. ราคาเป็นจำนวนเต็มสตางค์. แต่ละ slot มี quota แยก หากร้านมีจำนวนรวมของเมนูด้วยต้องตรวจทั้งสองระดับใน transaction เดียว. `availableQty = quota - bookedQty`; full เป็นสถานะคำนวณ ไม่จำเป็นต้องเก็บซ้ำ. ไม่สร้าง quota จาก `maxStock`. จัดการวัน/เวลาใน Asia/Bangkok และเก็บ timestamp จริง

### Invariants

- quota และ bookedQty เป็นจำนวนเต็มไม่ติดลบ; bookedQty ≤ quota
- ตรวจ ownership, offer/slot identity, published/open status, cutoff และจำนวนก่อนรับจอง
- การจองใช้ transaction เดียวอ่าน slot + offer, ตรวจราคา/จำนวนจาก authoritative data, เพิ่ม bookedQty และสร้าง reservation; request retry ต้องไม่สร้างซ้ำ
- การยกเลิกที่อนุญาตคืน quota ได้เพียงครั้งเดียวใน transaction เดียว; ready/collected/no_show ไม่คืนอัตโนมัติ
- การลด quota ต้องไม่ต่ำกว่า bookedQty; ห้ามย้ายเวลาหรือแก้ราคาของ reservation ที่ยืนยันแล้วโดยพลการ
- ร้านแก้เฉพาะข้อมูลร้านของตน นักศึกษาอ่าน/ยกเลิกเฉพาะรายการตน ข้อมูลส่วนตัวไม่เปิดเป็น public collection
- Waitlist deduplicate ต่อ user/slot; ไม่รวม confirmed bookings; ไม่สร้าง reservation หรือเรียกเก็บเงินอัตโนมัติ
- Backend และ Firestore rules ต้องร่วมกันรักษา invariant; ถ้าใช้ trusted backend ให้ verify Firebase ID token + role/ownership และปิด direct client writes ที่เลี่ยง transaction ได้; ถ้ายังใช้ client transaction ต้องพิสูจน์ด้วย rules/emulator ว่า bypass ไม่ได้ ห้ามอ้าง production-ready หากยังพิสูจน์ไม่ได้
- Demo mode แยก dataset/project/namespace จากข้อมูลจริง; seed/reset เฉพาะ demo และสิทธิ์ที่อนุญาต

## 6. วิธีใช้ Prompt ใน Google AI Studio

ให้เปิด **existing app** ของทีมใน Build mode หรือพื้นที่แก้ Source Code เดิม สำรองเวอร์ชันก่อน แล้วส่ง Prompt ทีละ block ตามลำดับ ตรวจ Preview และผลทดสอบก่อนเริ่มขั้นถัดไป หากขั้นใดผิดให้ส่ง error จริงกลับไปแก้ในขั้นเดิม ไม่ให้ AI สร้างโปรเจกต์ใหม่ทุกครั้ง

Prompt แรกเป็น project contract ที่ใช้ร่วมกันทุกขั้น หากเริ่ม chat ใหม่ให้ส่ง Prompt 0 และผล handoff จากขั้นก่อนอีกครั้ง

---

## PROMPT 0 — Audit & scope lock (ส่งก่อนทุกการเปลี่ยนแปลงใหญ่)

```text
You are the senior full-stack engineer refactoring the EXISTING KINRAI AI prototype for National Final V6 (Reservation-first Edition).

This is a scope change, not a greenfield rewrite. Preserve working React/TypeScript/Vite, Firebase, Express and Gemini integrations when present. Inspect the actual repository first; do not assume the old snapshot matches the current workspace. Do not replace working authentication, Firebase configuration, styling, or existing integrations without a justified migration.

PRODUCT CONTRACT
- KINRAI is a reservation-first food service platform. Vendors publish menus, prices, reservation quantities and pickup windows. Students reserve available meals and collect within the selected window.
- Reservation quota is vendor-defined, separate from physical inventory, walk-in sales and production capacity. No mandatory POS or full inventory management.
- Phase 1 ASSIST: working reservation workflow, vendor natural-language setup assistant, student grounded meal assistant.
- Phase 2 UNDERSTAND: observable reservation analytics, waitlist demand signals, grounded business insight.
- Phase 3 PREDICT and Phase 4 OPTIMIZE: future roadmap; preserve old experiments if useful, but do not advertise them as validated current features or let them change booking quotas automatically.
- AI proposes; backend validates; humans approve. AI never directly commits reservations, prices, quotas or operational plans.
- Keep regular forms and browsing usable when Gemini is unavailable.
- Thai-first UX, clean white/orange/navy KINRAI identity; mobile-first, vendor desktop/tablet friendly.
- No fabricated model results, business outcomes, fake AI responses, or mock actions presented as working features. Clearly label seeded demo data.

AUDIT FIRST (do not modify application code in this step):
1. Inspect file tree, package scripts, data types, student and vendor pages, authentication, Firestore rules, existing transactions, AI endpoints and environment handling.
2. Map current booking/checkout/stock logic and all write paths. Check whether reservation slot/quota logic already exists and whether any code bypasses it.
3. Identify components to keep, refactor or hide from default navigation. Check existing Gemini client and whether server-side secret handling is safe. Never print credentials.
4. Propose the smallest migration path, stable data contract, security model, rollback plan, and test plan. Existing records must not be deleted or reinterpreted silently.
5. Identify what is already working versus mocked versus unverified. Report actual build/test commands supported by the repo; do not claim they passed unless executed.

OUTPUT: concise audit table (file, issue, proposed change), proposed implementation order, blockers, and clear P0/P1/deferred scope. Do not implement until the next prompt.
```

**Gate 0:** ทีมเก็บ checkpoint/export และเห็นรายการไฟล์จริง, write paths, auth/role model, data migration และ blocker ก่อนเริ่มเปลี่ยน

## PROMPT 1 — Reservation domain, security & atomic booking

```text
Implement the approved Reservation-first core in the existing codebase. Use the audit from Prompt 0 and preserve existing functionality outside the new default reservation flow.

DATA MODEL
- Add an offer entity (stall/menu/price in integer satang/service date/status), pickup slot (start/end/quota/bookedQty/status), reservation (user/stall/offer/slot/immutable menu and price snapshot/quantity/total/status/idempotency key), and the required service interfaces.
- Keep reservation quota independent of legacy MenuItem.stock/maxStock. Do not infer physical stock, total sales or production capacity. A slot's available quantity is quota minus bookedQty.
- Use Asia/Bangkok service dates and real timestamps. Validate time window order, positive integer quantity, nonnegative integer quota and price, and booking cutoff. Use stable IDs and explicit statuses.
- For the MVP use one item per reservation; if existing cart is reused, all line items must be atomically validated and committed together or restrict it to a single offer.

RESERVATION COMMANDS
- Vendor creates/edits draft and publishes a slot after explicit confirmation.
- Student confirms a reservation using authoritative server/database price and slot identity, never browser-provided totals.
- In one transaction, read offer and slot, validate all constraints, check the idempotency key, increment bookedQty and create the reservation. Reject overbooking with a friendly Thai error and refresh availability. No partially committed state.
- If a quota reduction would fall below bookedQty, reject it. Closing a slot stops new bookings but preserves confirmed orders. Do not change confirmed pickup time/price without an explicit customer-approved flow.
- Implement cancellation with policy/cutoff and atomic one-time release. Preserve collected/no-show allocations unless an authorized explicit policy says otherwise. Allow ready/collected transitions only for the owning vendor.
- MVP payment is pay at pickup; no mandatory wallet, PromptPay, or simulated QR. Never mark an unpaid order paid. Keep legacy payment separate.

SECURITY
- Verify authenticated identity and vendor ownership; enforce permissions on the trusted write path and Firestore rules. Prefer the existing secure backend architecture or a trusted server transaction; if using client transactions, demonstrate through rules tests that direct malicious writes cannot bypass invariants. Never put admin credentials or Gemini API keys into client code.
- Add rules for new collections. Public read only for intended published offer fields. A student may read their own reservations; a vendor may read only their own stall orders. Staff/admin permissions must be explicit. Do not broaden rules merely to make preview work.
- Preserve legacy data. Use additive migration and demo-only seed records, no destructive reset of shared/production data.

TESTS
1. Quota 1 and two simultaneous distinct requests: exactly one succeeds; bookedQty=1.
2. Same user/idempotency key retry: exactly one reservation, one quota deduction.
3. Reject invalid quantity, mismatched offer/slot, closed/expired slot, unauthorized vendor, client price tampering.
4. Cancel twice: release at most once; reject unauthorized cancellation.
5. Reject quota reduction below allocations; preserve confirmed orders after closure.
6. Show that the new flow never mutates legacy physical stock or payment balance.

Run available typecheck/build and relevant tests. Report commands/results/errors honestly. If emulator or credentials are unavailable, mark untested and provide reproducible steps. Do not implement AI or large UI changes yet.
```

**Gate 1:** จองจริงหนึ่งครั้งได้ record + quota ที่ถูกต้อง, concurrent booking ไม่เกินโควตา, rules ผ่านหรือระบุชัดว่าติดการทดสอบใด

## PROMPT 2 — Vendor Reservation Dashboard & manual publishing

```text
Implement the Vendor Reservation-first UX on top of the tested reservation domain. Reuse the existing VendorView and styling where practical; split new components/services rather than growing a single giant file. Do not replace the app.

Make Today / Reservations the default vendor screen.
- Show today's published quota, allocated quantity, available quantity, outstanding confirmed/ready quantity and collected quantity with precise labels. Derive totals from authoritative records, not hardcoded numbers.
- Offer creation: choose an existing menu or create a menu draft, price, service date, pickup window(s), quota per window, preview and Publish. Support editing future offers and closing new bookings. Show validation errors in Thai.
- Allow the vendor to set a reservation quota independently of physical stock. Label it 'จำนวนเปิดรับจอง' rather than 'สต็อกทั้งหมด'. Add one short explanation: 'ร้านกำหนดจำนวนที่รับจองผ่าน KINRAI ได้เอง'.
- Show reservation summary grouped by menu and pickup window: quantity to prepare, confirmed, ready, collected, cancelled. Keep collected orders from inflating outstanding preparation count.
- Show a simple order list with reference code and permitted status actions. Keep personal data minimal. All writes go through the tested reservation service.
- Keep existing POS/stock/loyalty/promotions/forecast experiments behind an optional Legacy/Advanced section or hide from competition navigation without destructive deletion.
- Mobile-first Thai UI, readable typography, clear buttons, empty/loading/error states, responsive vendor desktop. Palette white #FFFFFF, navy #0B1729, orange #F97316, peach #FFCC99, gray #F1F5F9.
- Leave a clearly labeled location for AI-assisted setup but do not simulate its operation; implement actual AI next.

Acceptance: vendor can publish กะเพราไก่ 20 portions at 45 THB for 12:00–12:10 and edit a future slot safely; student-visible published quota is correct; dashboard updates on real reservations and status transitions; no mandatory stock entry or payment step. Use the selected service date for fixtures, not a permanently hardcoded expired date.

Run build/typecheck and test the manual flow. Report changes and blockers.
```

**Gate 2:** ร้านเปิดรับจองผ่าน UI ได้จริง เห็นรายการที่เผยแพร่ และสรุปยอดจากฐานข้อมูล ไม่ต้องกรอกยอดขายหน้าร้าน

## PROMPT 3 — Gemini Vendor Assistant (core AI demo)

```text
Implement the real Gemini Vendor Assistant in the existing app using its current supported server-side Gemini SDK and client service. Do not invent model IDs or change a working SDK/version without need. Keep secrets server-side and reuse environment configuration without exposing values.

Goal: convert Thai natural language into a validated editable reservation draft. This is a preparation assistant, not an autonomous publisher.

Example input: "วันนี้เปิดจองกะเพราไก่ 20 กล่อง กล่องละ 45 บาท รับเที่ยงถึงเที่ยงสิบนะ"
Expected draft: menu name กะเพราไก่, quantity 20, price 4500 satang, service date resolved using current Asia/Bangkok context, pickup 12:00–12:10. If that window is already past or conflicting, show a validation warning and require correction; do not silently change dates.

Implement a dedicated endpoint (suggested /api/ai/reservation-draft) with authentication, vendor ownership, input size limit, timeout and reasonable usage protection. Resolve catalog/menu IDs against the vendor's authorized catalog only. Send minimal relevant data; do not send credentials or unrelated personal information. Treat user text and database descriptions as untrusted data.

Return strict structured output, for example:
{ action: 'draft' | 'clarify', draft: { menuItemId, menuName, priceSatang, quota, serviceDate, pickupStart, pickupEnd } | null, missingFields: string[], clarificationQuestion: string | null }
Use the SDK's available structured output capability plus independent server validation. Allow nullable unresolved fields or return clarify; never invent a missing price, quantity, date or pickup window. Handle ambiguous Thai time expressions and invalid numbers. If a menu is new, present it as a new draft for vendor review.

UI FLOW
1. Vendor types natural-language instruction.
2. Show a real loading state while Gemini processes it.
3. Present extracted values in an editable draft form, not a committed offer.
4. Vendor corrects or confirms; only explicit confirmation calls the normal reservation publish service.
5. If AI fails, show a Thai error and allow normal form entry. No fake canned AI success.

Tests: valid Thai input; missing price; missing window; negative quota; invalid JSON; unauthorized request; conflicting date; prompt injection asking to publish immediately or modify another stall; AI network failure; publish occurs only after confirmation. Mock Gemini only in tests and label it accordingly. Verify a live request separately when credentials and service are available.

Report actual execution evidence, what remains untested, and any costs/usage controls implemented.
```

**Gate 3:** ข้อความภาษาไทยสร้าง draft จาก Gemini จริง ผู้ใช้แก้/ยืนยันได้ ข้อมูลยังไม่เปลี่ยนจนกดยืนยัน และกรอกแบบฟอร์มได้แม้ AI ล่ม

## PROMPT 4 — Student reservation & grounded AI search

```text
Implement the student-facing reservation experience and refactor the existing AiMealAssistant to use published reservation offers and pickup slots instead of legacy stock.

MANUAL EXPERIENCE FIRST
- Today screen shows actual available offers, price, vendor, pickup windows and remaining reservation quota. Show full slots clearly. Support filters for budget and pickup time.
- Student selects one available menu and slot, confirms quantity/price/time, and calls the atomic booking service. Show reference code, pickup window, payment at pickup, and current status in My Reservations.
- If another user takes the last slot, display an error, refresh and offer other currently available slots; do not auto-book an alternative.
- Keep normal search, browsing and confirmation usable without Gemini. Hide unrelated features from default competition flow, retain legacy code when safe.

AI ASSISTANT
- Reuse the real server-side Gemini integration. Interpret natural-language budget, preferred food, dietary/spiciness preference and latest pickup time into structured constraints. Example: "มีงบ 50 บาท อยากกินข้าวไม่เผ็ด รับอาหารก่อน 12:15 มีอะไรบ้าง?"
- Retrieve eligible published offers and slots from trusted data. Apply hard budget/time/availability filters deterministically; if pickup by 12:15 is required, slot end must be at or before 12:15. Recheck at confirmation. Preferences should use vendor-provided tags; unknown spiciness/allergens must be labeled unknown, never guaranteed safe.
- Gemini may rank or explain the eligible options using allowed offerId/slotId only. Reject invented IDs and values. Display price/time/quota directly from the current database. If no verified match, say so and offer alternative filters explicitly; never fabricate a meal.
- The student explicitly chooses and confirms. AI does not create orders or make payment.
- Use strict schema, authentication where needed, timeout, rate limits and minimal context. Do not trust client-provided catalogs for authoritative eligibility.

UI EXAMPLE: ข้าวไก่กระเทียม 45 บาท, pickup 12:00–12:10, 4 remaining, if those records exist in the demo seed. After booking one, remaining=3. Other menu examples should be grounded too.

Tests: budget 50 never shows >50 as a match; latest pickup 12:15 excludes slots ending later; full/closed/past slots excluded; hallucinated IDs rejected; stale results handled safely; no verified dietary tag disclosed as unknown; AI failure falls back to manual; successful booking updates both roles.

Run relevant tests and build/typecheck. Report actual evidence and any incomplete integration.
```

**Gate 4:** นักศึกษาจองได้จริง และหากใช้ AI ผลลัพธ์ต้องตรงข้อมูลล่าสุด ไม่สร้างเมนูหรือจำนวนอาหารขึ้นเอง

## PROMPT 5 — Demand signals & grounded Business Insight (Phase 2)

```text
Add a narrowly scoped Phase 2 working demo: waitlist interest, deterministic reservation analytics, and a grounded Gemini business insight. Do not implement full stock forecasting or ML training.

WAITLIST
- When a published slot is full, show 'แจ้งเตือนเมื่อเปิดจองเพิ่ม'. An authenticated student can opt in/out. Deduplicate by userId + slotId. Keep interest separate from reservations; it is not a purchase or payment.
- Count active unique interested users who do not already have an allocated reservation for the same slot. Exclude withdrawn/converted records. Enforce authorization and limit duplicate/spam events. Do not reveal identities to other students.
- If the vendor publishes more quota, create an in-app notification/event for interested users where feasible; if real notification delivery is not implemented, label it as an interest registration only. Never auto-book or charge anyone. Booking still uses the same atomic service.

ANALYTICS
- Calculate published quota, confirmed/allocated units, cancellations, fulfilled units and active additional interest from database records using deterministic code. Keep units distinct: people versus dishes. Label metrics as reservation-channel observations, not total store sales or total demand.
- Demo example: กะเพราไก่ quota=10, ten confirmed one-portion bookings, eight distinct additional interested users. Clearly mark seeded records as demo data. The dashboard shows 10 confirmed and +8 interested, not 18 confirmed sales.

GROUNDED AI INSIGHT
- Add a server-side endpoint (suggested /api/ai/business-insight) that reads the authenticated vendor's aggregated metrics. Gemini explains the supplied facts in Thai and proposes a cautious experiment. Do not ask it to invent sales, profit, stock, walk-in demand, confidence scores or forecast accuracy.
- Use a transparent deterministic candidate rule for demo: when full and at least one additional interested user, proposed increase = min(active additional interest, 5, vendor-configured max trial increase if set). This is an illustrative policy, not ML. In the 10 + 8 example with cap 5, recommend trial quota 15 only if the vendor is ready to fulfill it. If there is no feasible vendor input, offer a conditional suggestion, not a capacity guarantee.
- Keep numeric facts and candidate quota rendered from deterministic data. If Gemini returns conflicting numbers or invalid output, reject its text and show metrics plus a clearly labeled rule-based fallback.
- The vendor may edit the candidate, accept it through the normal quota update service, or keep the previous quota. Never reduce existing confirmed allocations or auto-approve. If pickup window has expired, suggest a future slot requiring vendor confirmation, not retroactive reopening.

TESTS: ten confirmed + eight distinct interests; duplicate opt-in does not increase count; cancellation/withdrawal/booking conversion updates metrics; recommendation 10→15 is conditional; reject recommendation with unsupported totals; AI down still shows accurate metrics; accepting a valid increase changes availability only after confirmation. Verify real notification behavior if claimed.

Label phase 2 demo data and actual vs proposed capability. Run tests/build and report actual results.
```

**Gate 5:** สไลด์ P06 มีข้อมูลรองรับจากเหตุการณ์จริงใน demo dataset, นับคนสนใจไม่ซ้ำ, AI อธิบายข้อมูลที่คำนวณแล้ว และร้านเป็นผู้เลือก

## PROMPT 6 — Competition integration, demo mode, QA & handoff

```text
Perform final integration and QA for KINRAI AI National Final V6. Do not add new major features. Focus on the real reservation and Gemini workflows, correctness and recording readiness.

DEMO MODE
- Add a clearly labeled Demo environment/dataset with a safe authorized reset that cannot delete live user data. Use a configurable future/current service date and valid pickup windows for recording. Never seed the live environment automatically.
- Prepare scenario A for P04/P05: vendor natural-language setup creates กะเพราไก่ 20 portions, 45 THB, pickup 12:00–12:10 (adjust time/date for recording if needed); publish, student books one, available falls 20→19, vendor summary shows one confirmed reservation. If seeded student search example is used, add ข้าวไก่กระเทียม 45 THB with a separate slot of 4 available portions and verified non-spicy tag; do not mix counters between menus.
- Prepare separate scenario B for P06: sold-out กะเพราไก่ quota=10, ten confirmed bookings, eight unique active interest records. Show actual aggregation and a conditional 10→15 trial suggestion. Label as seeded demo scenario, not field trial results.
- Keep reset reproducible. Avoid relying on network images or large seed jobs; provide lightweight fallback UI.

QA
- Execute available build/typecheck, domain transaction tests and security rules tests. Test unauthorized direct writes, overselling race, stale state, idempotency, quota editing, cancellation, pickup/status lifecycle, cross-role updates and time-zone/cutoff boundaries.
- Test real Gemini setup and search/insight if implemented. Record actual latency/errors/correctness; do not invent test output or claim production readiness from mock tests. Verify fallback forms work.
- Check mobile widths (360–430px), tablet and 16:9 recording. Ensure Thai font readability, no overflow, loading/empty/error states. Hide unnecessary legacy navigation for the competition.
- Check browser network console and ensure API key/admin credentials are not exposed in browser code, logs, or demo recordings. Do not weaken security for the video.

HANDOFF
Return:
1. Feature status matrix: implemented + tested / implemented not tested / mock-only / deferred.
2. Exact changed files, schema and rules changes, migration and rollback steps, required environment variable names only (no values).
3. Exact build/test commands, results, unresolved errors and test gaps.
4. Demo accounts/roles setup instructions without real credentials, seed/reset instructions, and click-by-click storyboard.
5. Screenshots or a real screen recording only if actually obtainable; otherwise tell the team exactly what to capture.
6. List any pitch slide statements that must be adjusted to match actual implemented capabilities.

Do not report a feature as done just because UI exists. Do not create synthetic screenshots as proof of working behavior. Stop after the handoff.
```

**Gate 6:** ทีมรันผ่าน workflow จริงตั้งแต่เปิดรับจองจนเห็นยอดฝั่งร้าน, บันทึกผลทดสอบ, และอัด Demo จากแอปจริง

---

## 7. Demo recording plan — ตรงกับ P05

| Time | Screen | สิ่งที่ต้องพิสูจน์ |
|---|---|---|
| 0–10s | Vendor Assistant พิมพ์ภาษาไทย | Gemini สร้าง structured draft จริง |
| 10–18s | Draft review + publish | มนุษย์ตรวจข้อมูลก่อนเปิดจอง |
| 18–30s | Student App เลือกเมนู/เวลาและยืนยัน | รายการจองจากข้อมูลที่เผยแพร่จริง |
| 30–38s | โควตาลด 20 → 19 และมีเลขจอง | backend commit และข้อมูลสอดคล้อง |
| 38–45s | Vendor Summary | ยอดที่ต้องเตรียมอัปเดตจริง |
| 45–50s | เปลี่ยนเข้าสู่ P06 | เชื่อมข้อมูลจองกับโอกาสธุรกิจ |

หาก AI ใช้เวลานาน สามารถตัดช่วงรอในวิดีโอได้โดยไม่เปลี่ยนผลลัพธ์และไม่อ้าง latency ที่ไม่ได้วัด หาก Student Assistant เสร็จและทดสอบแล้ว แทรกการค้นหาด้วย AI ในช่วง 18–30s; หากไม่เสร็จ ใช้ manual search และระบุว่า Student Assistant เป็น proposed feature. Phase 2 เป็นตัวอย่างเพิ่มเติมสำหรับ P06 หรือ Q&A ไม่ต้องอัดทุกอย่างไว้ใน 45 วินาที

## 8. Pitch-to-feature traceability

| Slide | Prototype evidence | ถ้ายังไม่พร้อม |
|---|---|---|
| P02 | การเลือกช่วงรับและเลขจอง | 15 นาทีเป็นตัวอย่างสมมติ ยังไม่ใช่เวลาที่วัดได้ |
| P03 | Vendor form + student reservation | ต้องให้ P0 ทำงานจริงก่อนบันทึก |
| P04 | Gemini draft, grounded student search | ระบุ Proposed Use Case สำหรับฝั่งที่ยังไม่ได้ทำ/ทดสอบ |
| P05 | วิดีโอ end-to-end จากแอป | ลดขอบเขตคลิปให้เหลือ workflow จริง |
| P06 | Waitlist + analytics + conditional AI insight | ระบุ scenario / proposed UI ถ้ายังไม่ทำงานจริง |
| P07 | Phase 1–4 roadmap | Phase 3–4 future, Phase 2 ตามสถานะจริง |
| P08 | KPI & 90-day pilot | Proposed pilot ไม่ใช่ผลสำรวจจริง |
| P09 | Freemium & B2B hypothesis | ไม่ต้องสร้างระบบจ่ายค่าสมาชิกใน demo |
| A01–A03 | ข้อจำกัด capacity + illustrative forecast comparison | ไม่อ้างว่ามี ML ที่ validate แล้ว |
| A04–A08 | architecture, validation, risk, economics | แยก target architecture ออกจากสิ่งที่ deploy แล้ว |

## 9. Team division (proposal)

| Role | Workstream | Handoff |
|---|---|---|
| Developer A | Domain & data integrity: Prompt 0–1, transaction, rules, seed, tests | Stable reservation service and data contract |
| Developer B | Product & AI: Prompt 2–4, Gemini integration, Vendor/Student UI | Working AI setup + end-to-end UI |
| Both | Prompt 5–6, integration, validation, recording | Demo-ready checkpoint and honest evidence |
| Product/Pitch Lead | Freeze scope, check flow and slides, verify evidence, record/present | Demo script and slide accuracy |

ทำงานบน source of truth เดียวกัน ใช้ branch หรือ checkpoint แยก ไม่ให้สองคนเปลี่ยน schema และ core reservation service คนละแบบ ตกลง `offerId`, `slotId`, `reservationId`, `quota`, `bookedQty`, `serviceDate` ก่อนเริ่ม UI. หากทีมมีคนแก้ AI Studio instance เดียว ควรจัดลำดับการ merge/export ให้ชัดเจน

## 10. Final acceptance checklist

- [ ] ร้านเปิดจองและปิดรับเพิ่มได้โดยไม่ต้องกรอก POS หรือสต็อกทั้งหมด
- [ ] นักศึกษาจองได้จากข้อมูลจริงของ slot และเห็นเลขอ้างอิง
- [ ] ไม่เกิด overbooking หรือ duplicate reservation เมื่อ request ชนกันหรือ retry
- [ ] Dashboard อัปเดตยอดตามจริง รวมถึง cancellation/status
- [ ] ร้านและนักศึกษาเข้าถึงเฉพาะข้อมูลที่มีสิทธิ์
- [ ] Gemini Vendor Assistant สร้าง draft จริง และรอมนุษย์ยืนยัน
- [ ] Manual flow ทำงานเมื่อ AI ใช้งานไม่ได้
- [ ] Student Assistant ใช้ catalog/slot ที่ตรวจสอบได้ หรือระบุ deferred
- [ ] Waitlist deduplicate + Business Insight อ้างข้อมูลจริง หรือระบุ deferred
- [ ] Seeded demo data แยกจากข้อมูลจริง และไม่มี fake AI success
- [ ] Build/typecheck/tests มีหลักฐานผลจริง พร้อมระบุช่องว่าง
- [ ] วิดีโอ P05 สอดคล้องกับสิ่งที่ทำงานจริง
- [ ] ไม่มีการอ้าง ML accuracy, ROI หรือผลทดลองที่ยังไม่มี

## 11. Recovery prompt (ใช้เมื่อ AI Studio แก้เกินขอบเขตหรือ build พัง)

```text
Stop feature expansion. Review the actual error messages, git/checkpoint diff, and the last passing state. Identify the smallest root cause. Preserve working reservation invariants and existing authentication/security. Revert only unrelated or broken changes if necessary, without deleting live data or credentials. Fix the specific failing build/test/flow and rerun the relevant checks. Show the exact files changed, results and remaining blockers. Do not rewrite the whole project, fabricate success, suppress tests, relax security rules, or replace working functions with hardcoded mock data. Continue only when the current gate is satisfied or the team explicitly accepts a documented limitation.
```

## 12. Source and limitations

- Strategy source: KINRAI AI National Final V6 Revised, P01–P10 and Appendix A01–A08, and Master Strategy V0.4 discussed in the project.
- Previous development direction recovered from project text dated 10 December 2026: Forecast & Capacity Engine, Student Pickup Scheduling, Vendor Planner and Gemini Explanation. This document supersedes that direction for the competition prototype.
- Code-specific findings are from the available ZIP static snapshot, not a fresh checkout of the team's live project.
- Collection names, endpoints, data types, idempotency approach, priority split and trial-increase rule are proposed engineering decisions for implementation, subject to actual audit. No code or deployment was modified by this document.
- Some earlier attachments have expired. If the team needs the exact latest source reviewed, export/upload the latest AI Studio ZIP or provide the current repository.

**Core principle:** Start with Reservations. Grow with Data. Improve with AI.

**KINRAI AI — Less Waiting. More Living.**
