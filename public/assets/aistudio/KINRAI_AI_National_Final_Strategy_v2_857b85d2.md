# KINRAI AI — National Final Strategy & Product Redesign Specification

**Version:** 2.0 | 10 ธันวาคม 2569 (2026)  
**Competition:** AI for Future Workforce — Track 1: Education, Campus Life & Productivity  
**Final:** 21 ธันวาคม 2569 (ตามกำหนดที่ทีมได้รับแจ้ง)  
**Owner:** Product / Pitch Lead  
**Status:** Working strategy + static source audit + proposed product specification — ไม่ใช่การยืนยันว่า implementation ใหม่เสร็จแล้ว

## 0. Decision update from prototype audit

ตรวจ ZIP `remix-remix_-vu-canteen-&-qr-pay.zip` แบบ static source review เมื่อ 10 ธ.ค. 2569 (ไม่ได้เรียก Firebase/Gemini ของทีม ไม่ได้ติดตั้ง dependencies หรือ run/build; ไม่มีผล integration test) พบว่า V1 มี React/Firebase และ Gemini-backed functions หลายตัวแล้ว แต่ next-day forecast เป็น LLM-generated estimate/plan ไม่ใช่โมเดล supervised forecasting ที่ฝึกและวัดผลย้อนหลัง; ไม่พบ slot allocator ที่ enforce capacity. แนวทาง v2 จึง **reuse + refactor ไม่ rewrite**. ส่วน 1–12 เก็บกลยุทธ์เดิม; ส่วน 13–22 เป็น implementation specification ที่มีอำนาจเหนือข้อเสนอเดิมเมื่อขัดกัน.

- Product thesis: Forecast + operational constraints + feasible action.
- P0: data correctness, deterministic numerical forecast baseline, capacity allocation, recorded end-to-end demo, honest comparison.
- Gemini ยังเป็นส่วนหนึ่งของผลิตภัณฑ์จริง (explanation, context extraction, recommendation/translation) แต่ไม่ใช่แหล่งความจริงของตัวเลข stock/payment/capacity.
- ถ้าข้อมูลจริงไม่พอสำหรับ ML ให้แสดง baseline + Gemini-assisted decision support พร้อม labeled synthetic model demo หากมี ไม่อ้างว่า ML ชนะ baseline หรือประหยัดเวลาจริง.
- ผู้ใช้ไม่ต้องให้ทีมทำ SaaS billing, POS integration หรือระบบ payment production ก่อน Final.

## 1. Executive decision

- ใช้ VU เป็น testbed เพื่อพิสูจน์ product value และ AI incremental value ไม่จำเป็นต้องบังคับให้เป็นลูกค้าที่จ่ายเงินรายแรก
- เปลี่ยนจาก Concept Pitch เป็น Evidence-led Product Pitch: Real Problems. Working Intelligence. Measurable Impact.
- รักษาแก่น Less Waiting. More Living. และโฟกัสคุณภาพชีวิตนักศึกษา ไม่ใช่ surveillance หรือการบังคับให้คนทำงานมากขึ้น
- ทีมพัฒนา 2 คนดูแล prototype; Pitch Lead รับผิดชอบ positioning, evidence, narrative, visual design, demo specification, script, Q&A และประสาน claim กับ developer
- ไม่เพิ่ม feature เพียงเพื่อให้ดูเป็น AI; prioritise end-to-end workflow ที่พิสูจน์ได้

## 2. Positioning

**KINRAI AI — AI-powered Demand & Capacity Coordination for Campus Dining**

Predict demand. Plan within capacity. Give students their time back.

แพลตฟอร์มที่เชื่อมความต้องการอาหารล่วงหน้ากับกำลังการเตรียมและการให้บริการของร้านในโรงอาหารหลายร้าน เพื่อช่วยให้นักศึกษาได้รับอาหารสะดวกขึ้นโดยไม่เพิ่มภาระร้านค้าอย่างไม่จำเป็น

**Differentiation hypothesis:** การรวม pre-order, context-aware forecast, capacity-aware decision support และ feedback loop ที่เหมาะกับร้านรายย่อยในโรงอาหารไทย โดยมีต้นทุนและภาระการใช้งานต่ำ ไม่อ้างว่าเป็นระบบแรกของโลกหรือไม่มีคู่แข่ง

## 3. Review of advisor deck (KINRAI AI.pdf, 11 pages)

| เดิม | การตัดสินใจ | เหตุผล |
|---|---|---|
| P01 Opening | เก็บ hook ลดการตกแต่ง | เปิดด้วยเวลาของนักศึกษา |
| P02 Problem | ตรวจ raw evidence แล้วออกแบบใหม่ | ตัวเลข 18.4 นาที / 62% / 15% / 184 คน / 8 ร้าน ยังไม่ได้ตรวจหลักฐาน; ช่วงสำรวจ 1–15 ธ.ค. ยังไม่สิ้นสุด ณ วันที่จัดทำ |
| P03 Guessing–Knowing–Predicting | เก็บและเพิ่ม Planning | อธิบาย incremental value |
| P04 AI engine | เขียนใหม่ตามโมเดลจริง | แยก ML, business rules, human approval |
| P05 Product UI | รวมกับ demo | ใช้ UI จริงหรือระบุ mockup |
| P06 Demo | เก็บ 40–45 วินาที | แสดง AI เปลี่ยนการตัดสินใจอย่างไร |
| P07 Impact | แยกผลจริงกับ scenario | 1,000 ชั่วโมง-คนเป็น projection |
| P08 Roadmap | ย่อ/ย้าย appendix | ไม่ขยาย scope ก่อนพิสูจน์ MVP |
| P09 Business / Sustainability | ทำใหม่ | เพิ่ม validation, unit economics, buyer, privacy |
| P10 Growth | ย่อ | campus-first; CP เป็น potential use case ไม่ใช่ partner |
| P11 Thank you / Team | รวม closing | รูปและชื่อทีมจริง 3 คน |

ไฟล์ที่ตรวจเป็นภาพสไลด์ ไม่พบสคริปต์ฉบับอาจารย์แยกต่างหาก จึงยังไม่ได้ประเมินสคริปต์นั้น

## 4. Design system

- 16:9; Premium Minimal × AI Product × Human-centered Design; one slide = one claim + one visual + one takeaway
- White #FFFFFF, Navy #0F172A, Orange #F97316, Soft Orange #FFF3E8, Slate #64748B
- English headline / Thai supporting copy; พูดไทยตามกติกาที่ผู้จัดกำหนด ไม่ใช้สองภาษาเต็มทุกประโยค
- ใช้ภาพจริง VU / ร้านจริง / UI จริง / กราฟจริง; ลด gradient, shadow, icons, repetitive footers และโลโก้ที่ไม่จำเป็น (ตามข้อกำหนดผู้จัด)
- ระบุ DEMO DATA / SIMULATION / PROPOSED / MEASURED ให้ชัด; ไม่ใช้ภาพบุคคลจำลองแทนทีมจริง

## 5. National Final deck — 9 main slides + appendix

| Slide | Headline | Main claim / evidence | Time |
|---|---|---|---:|
| 01 | Lunch Shouldn't Cost Students Their Time | ปัญหาที่ผู้ฟังเข้าใจได้ทันที | 15s |
| 02 | A Measurable Campus Problem | ผลสำรวจจริงพร้อม methodology | 30s |
| 03 | The Invisible Demand Gap | Demand uncertainty + capacity mismatch | 25s |
| 04 | From Guessing to Predicting | จองบอกสิ่งที่ยืนยัน; AI ประมาณส่วนที่ยังไม่ยืนยัน | 35s |
| 05 | See KINRAI AI in Action | Demo ตั้งแต่จอง → forecast → recommendation → pickup | 45s |
| 06 | Prediction Is Only the Beginning | Model, constraints, human approval, feedback, baseline | 35s |
| 07 | Every Minute Matters | Actual metrics / projected person-hours | 30s |
| 08 | Built to Work. Built to Last. | Pilot, payer, ROI, costs, responsible AI | 35s |
| 09 | Start at VU. Grow with Every Campus | campus-first vision, team, next step, closing | 25s |
| | Total | 25s buffer in 5-minute pitch | 275s |

**Appendix:** A01 survey methodology; A02 competitor research; A03 model/features/data; A04 model benchmark; A05 capacity/queue simulation; A06 BMC; A07 unit economics and WTP; A08 responsible AI/privacy; A09 roadmap and deployment.

## 6. AI Differentiation — strategic weakness and remedy

### 6.1 Why weak

- Mobile ordering and capacity throttling already exist (Transact).
- AI food demand forecasting and preparation recommendations already exist (Winnow Foresight, Mitakus, academic studies).
- Model choice (e.g. XGBoost) is not a moat; no evidence yet that model beats simple alternatives.
- Forecast accuracy is not equivalent to queue reduction; physical throughput remains a bottleneck.
- Integration can be differentiating for a specific segment but does not establish worldwide novelty.

### 6.2 Proposed core workflow

1. Freeze forecast at a known cutoff t (e.g. 09:00). Known confirmed orders C(t) in portions.
2. Forecast remaining demand R(t) including future orders / walk-ins not confirmed at cutoff, with no double counting. If separately modeling walk-ins, model later reservations separately or update total consistently.
3. Estimate total demand = C(t) + predicted R(t). Update as new confirmed orders arrive.
4. Suggest preparation quantity using demand distribution, inventory, food waste / shortage costs, menu batch sizes, food safety and staff capacity. If uncertainty is not validated, state it rather than claiming calibrated intervals.
5. Cap pickup reservations per time slot using measured service capacity; reserve room for walk-ins and safety buffer. Rules/optimization are decision support, not ML.
6. Vendor approves plan; students see available slots. Collect sales, stockouts, unmet requests, actual pickup times and waste for later evaluation.

**Demo scenario (illustrative, not real):** 35 confirmed + 57 predicted remaining = 92 portions. If total service capacity is 20 portions/10 min (one completion per 30s across the whole shop), 8 pre-order slots + 10 expected walk-in portions + 2 buffer fit that interval. Do not promise every walk-in gets served if actual arrivals exceed plan. Confirm capacity, shared resources and fairness in pilot. The 92 is a demand estimate, not automatically the optimal production quantity.

### 6.3 Evaluation: separate forecast quality from decision quality

| Comparison | Purpose |
|---|---|
| A Traditional vendor plan | Existing process |
| B Pre-order only / usual planning | Value of digitization |
| C Pre-order + simple historical baseline + same capacity rules | Strong non-ML baseline |
| D Pre-order + ML + same capacity rules | Isolate incremental ML value vs C |

- Forecast target at fixed cutoff; only features available at prediction time; chronological train/test split or rolling backtest; MAE (portions), WAPE if denominator positive; compare per menu and per day where feasible.
- Real sales can be censored by stockouts: collect unmet demand and report measured sales vs estimated demand separately. Avoid treating zero sales from a closed shop as zero demand.
- Operational evaluation: meal acquisition time (incl. advance ordering effort), wait time median/P90, fulfillment, stockout, waste, vendor effort; consider both pre-order and walk-in users.
- Same rules / similar demand and capacity when comparing C/D; simulation is useful for feasibility but is not a real-world causal result.
- If no real data: working model on labeled synthetic data is a functional demo only; no claim of real-world accuracy. Use simple baseline if insufficient data or ML does not improve performance.

### 6.4 Scope and longer-term defensibility

- P0 before final: forecast endpoint, baseline, one recommendation, capacity-capped pickup, real screenshots or recorded functional demo.
- P1 after final: actual vendor pilot, context features, uncertainty estimation, onboarding workflow, POS optional integration, robust evaluation.
- P2: campus-wide demand redistribution and multi-vendor coordination after proof.
- Potential moat (not established): longitudinal operational data with permission, vendor relationships, low-friction onboarding, validated planning policies, deployment playbook. Algorithms alone are replicable; data access and privacy are constraints, not entitlement.

## 7. Business Sustainability — strategic weakness and remedy

### 7.1 Why weak

- Value recipient (student) differs from payer (vendor/venue); student time saved is impact, not cash revenue.
- Small vendors may have low willingness to pay; an AI dashboard alone is not a sufficient economic proposition.
- Venue license alone creates customer concentration and procurement risk; campus welfare goals may constrain pricing.
- Free usage does not guarantee free operations: infrastructure, support, onboarding, data capture, model monitoring, payment fees if used.
- Two-sided adoption: students want many shops; shops want real orders and useful data. Cold start needs a limited pilot.

### 7.2 Business architecture

- Student basic usage free; no mandatory fee on student meals.
- Vendor basic menu/order workflow free or institution-funded during pilot. Optional Pro sells actionable production planning, not just AI branding. Proposed price test: 199 / 399 / 599 THB/month — not validated pricing.
- Venue license: sell shared food-service coordination, aggregate reporting, onboarding and support to budget owner (campus canteen manager/student affairs/venue operator depending on governance). Price after cost and WTP validation. Do not double charge the same benefit; allow institutional sponsorship of vendor tools.
- VU testbed → evidence → pilot commercial venue/office campus or another university with identified budget owner → repeat. For Track 1 main deck keep campus impact central, commercial expansion secondary.

### 7.3 Vendor ROI example (all assumptions)

Avoid 3 genuinely unsellable portions/day × 25 THB avoidable cost/portion × 20 service days = 1,500 THB/month gross avoidable cost. At 399 THB/month, before added labor or other costs, potential net benefit 1,101 THB/month; gross benefit/fee ~3.76x. This is not verified savings. If only 1 portion/day avoided, gross benefit 500 THB/month; net 101 before extra labor. Do not value waste at menu retail price or double count recovered sales and saved production cost. Measure time for data entry and changes in stockouts.

**Vendor benefit = avoided variable waste cost + incremental contribution margin on genuinely additional sales + realizable labor cost saved − added operational costs − subscription.** Student minutes saved should be reported separately; cannot monetize as direct venue cash saving without evidence.

### 7.4 Sustainability gates / buyer validation

1. Interview 2–3 vendors (more if feasible) and 1–2 actual venue budget owners: current losses, present tools, operational burden, purchasing authority, budget source, pilot agreement. Do not confuse enthusiastic users with buyers.
2. Test pricing with explicit offers (199/399/599 as examples), ask for conditional paid pilot/LOI or budget approval pathway; stated WTP ≠ actual paid customer.
3. Record vendor onboarding time, weekly support time, hosting/inference/monitoring cost and pilot cost. Include developer/support labor even if temporarily unpaid.
4. Calculate contribution per venue = venue license + incremental vendor subscriptions − direct recurring delivery costs (avoid double counting bundled subscriptions). Break-even requires positive contribution and sufficient venue count to cover fixed cost. Illustrative: 2,500 venue license + 5 × 399 = 4,495 THB/month; direct cost 3,000 → 1,495 contribution before fixed costs, taxes, CAC. These figures are not quotes or validated costs; use actual numbers when available. Avoid artificial revenue if venue already covers Pro.
5. Use pilot to measure retention, vendor adoption, repeat orders, support burden, operational improvement and willingness to pay.

### 7.5 Pitch-ready answer

AI: “เราไม่ได้อ้างว่าเป็นผู้คิดค้น Demand Forecasting เป็นครั้งแรก เรากำลังเชื่อมข้อมูลจองกับการคาดการณ์และข้อจำกัดของร้านรายย่อย เพื่อเปลี่ยนผลทำนายให้เป็นแผนเตรียมอาหารและเวลารับที่ปฏิบัติได้ และจะพิสูจน์คุณค่าของ ML เทียบกับ baseline ที่ใช้กฎการจัดคิวเดียวกัน”

Business: “นักศึกษาเป็นผู้รับประโยชน์หลัก ไม่จำเป็นต้องเป็นผู้จ่าย ร้านค้าจะพิจารณาจ่ายเมื่อผลประโยชน์สุทธิมากกว่าค่าบริการ ส่วนผู้บริหารพื้นที่อาจจ่ายเพื่อปรับปรุงบริการ เราใช้ VU พิสูจน์ผลและทดสอบ willingness to pay ก่อนกำหนดราคาจริง”

## 8. Claim–Evidence Matrix / handoff to developers

| Claim | Evidence | Status before final |
|---|---|---|
| Problem is real | Survey raw data, dates, method, sample | Verify with advisor |
| Pre-orders integrated | Working flow and screenshot | Check with dev |
| ML produces forecast | Model name, dataset, cutoff, endpoint | Check with dev |
| ML improves forecast | Chronological test vs strong baseline | Do not claim until measured |
| Recommendation respects capacity | Test scenario and constraints | Proposed / implement |
| Students save time | Pilot measurement vs baseline | Unverified, projection only |
| Vendor value / WTP | Cost data, interviews, conditional offer | Hypothesis until validated |
| Business covers cost | Cost estimates / actuals, positive unit economics | Hypothesis |
| Privacy by design | Data map, access controls, aggregate reporting, retention | Verify implementation |

## 9. Metrics and scenario

North Star: Meal Acquisition Time, including advance ordering effort where relevant. Supporting: median and P90 waiting time, stockout rate, unmet demand, food waste (portion/weight and cost), forecast MAE/WAPE, vendor burden, repeat usage. Projection: 300 students/day × 20 days × minutes saved ÷ 60; 3 min = 300, 5 min = 500, 10 min = 1,000 person-hours/month. Scenario only; never label achieved.

## 10. Timeline and responsible AI

| Date Dec 2026 | Pitch lead output |
|---|---|
| 10–12 | Strategy, confirm survey, competitor research, align P0 with dev |
| 13–15 | 9-slide deck draft, appendix, vendor/venue interviews, cost hypotheses |
| 16–17 | Integrate actual UI, model benchmark, record demo; verify claims |
| 18 | Content freeze, backup demo/screenshots, Q&A |
| 19–20 | Rehearsal and mock judging, timing, check file format and venue requirements |
| 21 | National Final |

90-day pilot proposed, not committed: days 1–30 baseline data; 31–60 train/evaluate; 61–90 pilot with 2–3 shops, subject to data sufficiency and permission. Human approval, minimal data, aggregate campus analytics, access control, no personal surveillance, disclose uncertainty. Confirm actual organizer conditions, sponsor logo rules, and ownership/license of pre-existing IP and submitted work in writing before commercial use; handbook has broad rights clause.

## 11. Narrative

Opening: “นักศึกษาจะมี Productivity ที่ดีได้อย่างไร ถ้าเวลาที่ควรได้พักยังหมดไปกับการหาและรออาหาร?”

Innovation: “Pre-order tells us what is confirmed. AI estimates what is still unknown. Decision support turns that estimate into a feasible plan.”

Closing: “เราไม่ได้พยายามทำให้มนุษย์ทำงานมากขึ้นตลอดเวลา แต่ปรับปรุงระบบรอบตัวเขา เพื่อให้เขามีเวลาใช้ชีวิตมากขึ้น — Less Waiting. More Living.”

## 12. References and status (inherited from v1; external links not re-verified in this audit)

Internal: KINRAI AI.pdf (advisor deck, 11 slides); AI for Future Workforce Competition Handbook (competition structure and judging, previously discussed); prior project discussions. Advisor's separate script and survey raw data not yet available. Final date from team; verify organizer logistics. All proposed technical scope, financial amounts and pilot commitments remain subject to team confirmation.

External references checked 10 Dec 2026 (capabilities, not exhaustive market comparison):
- Transact Campus, Mobile Ordering: https://transactpulse.transactcampus.com/solutions/campus-commerce/transact-mobile-ordering
- University of Oklahoma, Mobile Ordering: https://www.ou.edu/housingandfood/dining/restaurants-and-catering/mobile-ordering
- Winnow Foresight: https://www.winnowsolutions.com/winnow-foresight
- EU CAP Network, LOWINFOOD / Mitakus: https://eu-cap-network.ec.europa.eu/projects/lowinfood-multi-actor-design-low-waste-food-value-chains-through-demonstration-innovative_en?prefLang=da
- Campus dining demand prediction research: https://www.mdpi.com/2071-1050/17/2/379
- Food catering short-term forecasting research: https://www.sciencedirect.com/science/article/pii/S0959652623044232



---

# Product Redesign Specification — from current AI Studio prototype to National Final

## 13. Source audit (as-is)

Source: ZIP supplied by team. Evidence below is source-code evidence, not runtime proof. Do not run writes against the existing Firebase project without authorization; use emulator or isolated demo project. No dependencies installed in archive, no credentials requested, no cloud connection tested. Model ID appears in code; API availability/quota and actual deployed rules are unverified. Source line references refer to original ZIP snapshot.

| Area | Observed implementation | Evidence |
|---|---|---|
| Stack | React 19, TypeScript, Vite, Tailwind, Express/Node, Firebase, @google/genai | `package.json`, `src/firebase.ts`, `server.ts` |
| Student | Menu/stall search, cart/customization, pickup/delivery choice, tracker, login, notification, tomorrow specials vote, virtual wallet/points, coupons, gacha | `src/App.tsx`, `components/CartDrawer.tsx`, `OrderTracker.tsx`, `TomorrowSpecialsVote.tsx`, `FoodSlotMachine.tsx` |
| Vendor | Overview, menu, orders, analytics, settings; stock, simulated incoming orders, promotions, next-day forecast and special suggestions | `src/components/VendorView.tsx` (94–135, 324–387) |
| Realtime | Firestore onSnapshot for menu, promos, votes, orders; static seed data if DB empty/admin | `src/App.tsx` (299–430), `src/data.ts` |
| Gemini | 5 server POST routes: translate-note, recommend-or-order, promo-copy, next-day-forecast, suggest-tomorrow-specials; code uses `gemini-4-hydrogen` | `server.ts` (132,209,360,428,587); `src/utils/aiClient.ts` |
| Forecast | One call to Gemini generates suggested quantities, narrative, ingredient plan, revenue, qualitative confidence | `server.ts:428–585`; `VendorView.tsx:324–387` |
| Pre-order | Tomorrow-special vote option creates a paid virtual-wallet order; no structured service date/slot in Order | `App.tsx:1365–1497`, `src/types.ts` |
| Queue | Random display queue number; tracker uses sum of prepTime × quantity as estimate in one display; no time-slot allocator | `App.tsx:706–808`, `OrderTracker.tsx:424`, `types.ts` |
| Payment | QR and simulated approval, client-side status change; not confirmed bank/payment gateway settlement | `App.tsx:809–895`, `OrderTracker.tsx:235–255`, `src/utils/promptpay.ts` |
| Security | Firebase auth, ownership rules, default deny, admin rule; security test file exports scenario names rather than executable emulator assertions | `firestore.rules`, `security_spec.md`, `firestore.rules.test.ts` |
| Architecture debt | App.tsx 2,315 lines; VendorView.tsx 1,719; server.ts 725; broad state/orchestration concentrated | file line counts |

### 13.1 Strengths to keep

- Existing student and vendor UX, Thai/English/Chinese support, Google sign-in, Firestore realtime, menu customizations, voting signal, order status workflow and server-side Gemini API key handling. These reduce implementation time.
- Multiple AI functions are already integrated at code level; do not present all as novel core technology. Translation can help international users; keep behind relevant entry point.
- Existing stock and order management provide a starting point for collecting useful operational data.
- Prototype is a web app, not a verified native app or production deployment. Reuse responsive UI; no native rewrite.

### 13.2 Findings / risks prioritized

| ID | Priority | Finding | Consequence / remediation |
|---|---|---|---|
| F01 | P0 | `handleRunNextDayForecast` filters stall + noncancelled only, not actual date, paid/completed, simulation or channel. `todayOrders` label may include other dates, future reservations and unpaid orders. | Wrong data -> wrong forecast; use explicit service date, channel, fulfilled state, source; aggregate server-side. |
| F02 | P0 | Forecast input truncates orders to 40, stock to 30, votes to 15; total revenue/count uses broader unfiltered inputs. | Inconsistent model context; aggregate every eligible event by menu and cutoff before calling Gemini. |
| F03 | P0 | `maxStock - stock` is treated as sales proxy; fallback 10/20 stocks; no replenishment/adjustment history. | Stock depletion is not necessarily sales; log stock events and distinguish unknown from 0. |
| F04 | P0 | Forecast quantities, revenue, ingredient amounts and high/medium/low confidence produced by generative LLM; no training/backtest, numerical reconciliation or calibrated uncertainty found. | Label existing AI as Gemini-assisted heuristic/planning; calculate forecast and revenue deterministically; validate schemas, model output, and recipe inputs; omit ingredient quantity if no recipe. |
| F05 | P0 | Tomorrow special order has createdAt but no structured serviceDate/pickupSlot, separate aggregate preOrdersCount, order uses dummy menu item; demand can be counted twice or routed to wrong day. | Introduce canonical menu ID and service date, reservation state, transaction and idempotency. Votes are interest, not orders. |
| F06 | P0 | No persisted per-slot capacity, reservations or allocation in Order; pickup/delivery != scheduled pickup. | Implement slot limit with walk-in reserve, safety buffer and server transaction; show available slot before confirm. |
| F07 | P0 (demo isolation), P1 (real money) | Checkout, stock decrement and coupon/points/wallet/preorder updates occur across separate operations; simulated payment can set paid; stock uses max(0,current-qty) not rejection for insufficient stock. | Partial failure, oversell and inconsistent financial state possible. Use atomic authoritative transactions; demo only, no real money. |
| F08 | P0 (demo isolation), P1 (pilot) | AI endpoints accept client-provided payloads; no auth/rate-limit middleware seen in `server.ts`. | Verify Firebase ID token, vendor scope, request size/schema, rate/quota and error sanitization. Never expose API key or privileged endpoints. |
| F09 | P1 (before pilot) | Rules allow owner updates to balance/points/role/coupons; order owner can create paid or update items broadly; stock decrement and preOrdersCount increment not tied to authoritative order. Admin model not per-stall scoped. | Not production payment integrity/tenant isolation. Move privileged writes to trusted server; role/tenant rules + emulator tests. Treat existing wallet as demo only. |
| F10 | P0 | Simulated incoming orders write into same orders/stock collections, and forecast doesn't exclude them. | Use dedicated demo tenant/database and datasetMode; never mix with real measurements. |
| F11 | P1 | No historical training data, actual served/pickup timestamps, waste/stockout event schema or forecast-run history found. | Add daily observations and audit trail; collect pilot data; distinguish sales from unmet demand. |
| F12 | P0 UX | Gacha, loyalty, promo, delivery, chat, vote all compete for navigation. | De-emphasize in demo; don't delete stable code unnecessarily. Focus Plan Lunch + Kitchen Plan. |
| F13 | P1 | Large components and coupled state; `firestore.rules.test.ts` is a checklist, not assertions. | Extract pure domain functions and unit tests first, split UI incrementally; do not undertake massive refactor in 11 days. |

## 14. To-be product architecture

Keep current stack. Add deterministic core and a Gemini explanation/context layer. All business-authoritative outputs validated by code.

```mermaid
flowchart LR
  A[Student: menu and preferred slot] --> B[Reservation service]
  B --> C[Known orders at cutoff]
  H[Historical daily observations] --> F[Forecast engine: baseline or trained model]
  C --> F
  X[Campus calendar / vote context] --> F
  F --> P[Decision engine: prepare and allocate]
  K[Stock / capacity / vendor constraints] --> P
  P --> V[Vendor review and approval]
  V --> B
  B --> S[Pickup and order tracker]
  S --> H
  P --> G[Gemini explanation: read-only numerical inputs]
  G --> V
```

### 14.1 AI architecture decision

- Existing `/api/ai/next-day-forecast`: keep as legacy/reference or rename to AI planning suggestion; do not label as trained ML.
- New `/api/planning/forecast`: baseline first; numerical forecast R(t) in portions (remaining demand after cutoff). Known C(t) retrieved from authoritative reservations. Use same cutoff and target for train/test. Model type `historical_baseline` or actual trained model ID; optionally record a separate `gemini_estimate` comparator, not claimed accurate.
- If historical data sufficient, train simple regression/tree model offline, export versioned coefficients/model artifact or serve small isolated inference endpoint; avoid adding Python microservice unless required. For final, TypeScript implementation of baseline is enough to demonstrate workflow; model on synthetic dataset is demo-only. If ML fails to outperform baseline, use baseline honestly.
- Gemini stays in product: explain reasons and tradeoffs from supplied validated forecast/capacity numbers; extract structured campus context from vendor note with review; meal assistance or translation optional. Never allow LLM to mutate quantity, slot, prices, payment or orders. Validate context enum and schema. Use configured supported model ID in runtime; no assumption that current model ID works in all environments.
- Strong AI story if no trained model: “Gemini-assisted planning over a deterministic forecasting baseline” and demonstrate actual Gemini output grounded in structured data. Avoid presenting baseline as ML, or Gemini text as calibrated statistical confidence. If Gemini unavailable, show deterministic plan with explicit AI unavailable, optionally prerecorded labeled successful demo if available.

### 14.2 Numerical forecast and capacity contracts

At cutoff t for each menu/date: `C = sum(confirmed quantities at t)`; `R = predicted remaining requests after t`, including later reservations + walk-ins only once; `D = C + R`. When new bookings arrive recompute from new cutoff rather than adding to stale R. For slot allocation, model expected walk-in workload separately from all remaining demand (R is not automatically walk-ins). Use simple baseline per same weekday and cutoff from eligible prior days; if sparse fall back to broader comparable group and label insufficient history. Use nonnegative values, enforce C floor on demand estimate, use consistent units. Production decision separate from demand; stock and confirmed obligations first, do not silently override constraints.

For P0 use fixed 10-minute pickup slots, capacity configured as total safe service portions per interval (measured or explicitly demo assumption). For each slot: `preorderLimit = max(0, floor(capacity - expectedWalkin - safetyBuffer))`; `available = max(0, preorderLimit - reserved)`. For multiple dishes with different preparation times, use workload seconds/weighted portions for shared service resources; do not treat 20 portions as 20 orders. Vendor can reduce availability, never silently invalidate accepted orders; overflow flagged and vendor notified. If capacity is zero or insufficient, show next slot; no infinite wait or guaranteed no queue. Separate prep/cooking throughput from handoff throughput in pilot; P0 simplified measured/assumed bottleneck capacity.

Example demo (all synthetic): 35 confirmed + 57 estimated remaining = 92 total portions for service day. For 12:00 slot, capacity 20, walk-in reserve 10, buffer 2 => cap 8; 8 reserved => full. 12:10 capacity 20, walk-in reserve 6, buffer 2 => cap 12; 5 reserved => 7 open. Student selects 12:10, quantity 1; atomic booking updates available to 6 and vendor sees order. Daily totals and slot subset must reconcile to same seeded dataset (other slots hold remaining confirmed orders). Vendor sees shortages/leftovers as estimates, not actual savings. Safety buffer and reserves policy reviewed by vendor. Real payment disabled.

## 15. New UX / Information Architecture

Goal: from feature-rich campus food marketplace to task-oriented campus dining coordination. Responsive Thai-first, bilingual labels only when useful, keep current branding orange/navy/white, contrast and readable numbers. Avoid AI decorative animations. Use existing components where possible. Do not fake partner logos, university photos, actual survey data or forecast accuracy.

| Screen | Core job | Key elements / actions | Status |
|---|---|---|---|
| S01 Plan Lunch (Home) | Find meal that fits time and budget | Service date, next available pickup, menu price/availability, stall, time preference (optional), filter by ready time; no unsupported exact wait | Refactor App/menu cards |
| S02 Menu + choose pickup | Choose options and feasible slot | Menu details, quantity, 10-min slot availability, alternative slots, demo-payment notice, confirm | Extend CustomizerModal/CartDrawer |
| S03 My Order | Know what to do next | confirmed pickup time/window, order code, status, cancel/reschedule policy, ready notification, show delay if needed | Extend OrderTracker |
| S04 Tomorrow Demand | Send interest signal | vote for menu; clearly distinguish vote vs confirmed reservation; date | Keep TomorrowSpecialsVote |
| V01 Today / Kitchen Queue | Execute orders with minimum input | per-slot workload, ready/cooking, walk-in quick entry, current capacity, mark ready/fulfilled | Refactor VendorView/ChefConsole |
| V02 Plan Tomorrow (Hero) | Turn forecast into action | date/cutoff/dataset mode, confirmed + predicted remaining = total, baseline/model info, confidence not calibrated if absent, per-menu suggested prep, stock/capacity, overflow flags, Gemini grounded explanation, approve/edit | New focused component |
| V03 Capacity Setup | Define constraints | safe portions per slot / workload, walk-in reserve, buffer, service schedule, current stock; preview limits | New compact panel |
| V04 Close Day | Record evidence without burden | actual sales by channel, unsold waste, stockout time/unmet requests, optional notes; quick batch totals | New form / pilot |
| V05 Insights & Value | See economic/operational effect | measured vs illustrative, forecast MAE vs baseline if available, waste cost input, estimated/actual savings separate, time burden | P1 unless demo simple |
| U01 Venue Overview | Aggregate campus operations | total demand, load, stockouts, service times; no individual surveillance | Future/pilot; not required for final |

Navigation: Student = Home / Tomorrow / Orders / Profile; optional existing AI meal assistant contextual button. Vendor = Today / Plan / Menu & Capacity / Insights. Hide gacha, promotions, coupons, delivery, full wallet in competition demo (feature flags; preserve code). No need to redesign every page. For real use, reduce vendor taps, large touch targets and fast manual override; don't require recording every walk-in if batch tally is sufficient for pilot.

## 16. Data model and integrity (proposed additive migration)

Use existing Firebase environment only with team permission; implement demo in isolated project or local deterministic repository. Add stable identifiers and versioned schema. Example collections under `venues/{venueId}/...` for later tenant isolation; P0 may use scoped demo collections with documented mapping. Do not migrate/delete real data in-place. Update Firestore rules for new schema; existing hasOnly validation rejects extra fields unless explicitly updated.

| Entity | Minimum fields |
|---|---|
| stalls | venueId, stallId, name, serviceTimezone=Asia/Bangkok, staff/service capacity settings |
| menus | stable menuId, stallId, priceSatang, active, prep/load unit, stock reference |
| serviceDays | venueId, serviceDate (local YYYY-MM-DD), context enum, open/closed, calendar flags |
| demandSignals | signalId, menuId, serviceDate, signalType=vote/preference, timestamp, user pseudonym where necessary; dedup |
| reservations | reservationId, ownerUid, venueId, stallId, menu lines/qty, serviceDate, slotId, status, confirmedAt, idempotencyKey, datasetMode |
| pickupSlots | slotId, stallId, serviceDate, start/end, capacity, walkInReserve, buffer, reservedWorkload, version |
| orderEvents | eventId, reservation/orderId, created/confirmed/arrived/ready/fulfilled/cancelled, server timestamp, channel, datasetMode |
| stockEvents | menuId, serviceDate, opening, production/restock, sold, adjustment, waste; source/measurement |
| dailyObservations | menuId/stallId/date, cutoff, known orders, fulfilled walk-ins, later orders, stockout, unmet requests, waste, measurement provenance |
| forecastRuns | runId, cutoff, targetDate, datasetMode, method/modelVersion, feature snapshot, C/R/D, baseline error metadata (when available), generatedAt |
| plans | planId, forecastRunId, suggestedQty, capacity and slot allocation, acceptedQty/overrides, approvedBy, approvedAt, rationale |
| pilotEconomics | stall/date, avoidable cost per portion, actual waste, incremental sales contribution, onboarding/support time, consent and source |

Use server-generated timestamps, integer portions, satang for money where possible; enforce tenant ownership, role claims and state transitions. Reserve/cancel/expire in transaction; recompute stock/slot and validate menu price server-side; retry idempotently; disallow duplicate slot reservations across retries. Preserve already-confirmed orders when capacity reduced, flag overflow. Avoid publishing PII in AI calls; aggregation by menu/day/slot only. Vote count is distinct from reservations; derive aggregates from authoritative records. No future-day reservation in today's completed sales. No simulated data in real reports. Store raw events and calculate aggregates reproducibly. Set retention with university and data minimization, not personal surveillance. Production payment requires trusted settlement and reconciliation; no simulated paid flag in real mode.

## 17. API contracts and module boundaries (proposed)

Reuse Express and Firebase where feasible. Suggested pure modules: `src/domain/forecast.ts`, `src/domain/capacity.ts`, `src/domain/metrics.ts`; server service modules `server/services/{forecast,planning,reservations}.ts`, `server/middleware/auth.ts` (paths adjustable to existing build). Do not import browser-only Firebase SDK into trusted server authorization; use Firebase Admin SDK or authorized server route and proper credentials configured by team; if no trusted server ready, use isolated demo repository, no real claims. No broad rewrite of App.tsx.

| API | Purpose | Acceptance |
|---|---|---|
| GET /api/planning/slots?stallId&serviceDate | Fetch published capacity | authoritative remaining availability, scoped |
| POST /api/planning/forecast | Create run for stall/date/cutoff | typed result, provenance, no fake confidence, same input deterministic for baseline/model |
| POST /api/planning/recommend | Derive plan from forecast and capacity | numeric invariants, warnings, no Gemini override |
| POST /api/planning/explain | Gemini explanation for validated plan | response schema, allowlisted IDs and read-only quantities, graceful failure |
| POST /api/planning/approve | Vendor confirms/edits plan | scope + version check, audit record |
| POST /api/reservations | Confirm chosen slot | atomic check/cap/stock, idempotency, server-defined price, reject overflow |
| POST /api/reservations/:id/cancel | Cancel permitted order | release capacity exactly once, correct transition |
| POST /api/observations/close-day | Capture actuals | validate dates, units, provenance, no demo/live mixing |

Illustrative forecast response:

```json
{
  "datasetMode": "synthetic_demo",
  "serviceDate": "2026-12-21",
  "cutoff": "2026-12-21T09:00:00+07:00",
  "method": "historical_baseline",
  "modelVersion": "baseline-v1",
  "confirmedPortions": 35,
  "predictedRemainingPortions": 57,
  "estimatedTotalPortions": 92,
  "uncertaintyStatus": "not_calibrated",
  "warnings": ["Demo data only"]
}
```

All quantities illustrative, not actual run results. If historical rows insufficient, return explicit insufficient_data and known confirmed demand; do not substitute random forecast while labeling it trained. Avoid fake exact ingredient amounts without verified recipe/yield. Use server-side request validation, auth scope, bounded payloads, rate limits and redacted logs; don't send order notes/email/student ID to planner.

## 18. Delivery backlog and scope lock

| ID | Priority | Owner | Definition of done |
|---|---|---|---|
| NF-01 | P0 | Developer A | Dedicated demo fixtures/reset, label demo/simulation throughout, no real money writes |
| NF-02 | P0 | Developer A | serviceDate, stable IDs, confirmed/reservation vs walk-in vs vote separation, correctly filtered data |
| NF-03 | P0 | Developer A | reproducible baseline + forecast-run result; optional ML only with data/holdout; same numerical interface |
| NF-04 | P0 | Developer A | deterministic slot limit and prep recommendation; conflict/overflow handling, atomic demo booking |
| NF-05 | P0 | Developer B | focused student slot checkout and tracker, preserve existing UI/functional flow |
| NF-06 | P0 | Developer B | vendor plan page, capacity inputs, approve/override, Gemini grounded explanation with fallback |
| NF-07 | P0 | Both | end-to-end demo with 2 roles and deterministic fixtures; build/typecheck/unit tests, screenshot/video evidence |
| NF-08 | P0 | Pitch Lead | verify survey, claims, UI and actual model details; demo narration, appendix, timing |
| NF-09 | P1 | Pitch Lead | vendor interviews, cost/WTP, unit economics and venue buyer pathway |
| NF-10 | P1 before real pilot | Both | auth/rules/tenant scope, emulator integration tests, monitoring, event capture, privacy, deployment |
| NF-11 | Deferred | Both | production payment, loyalty expansion, delivery, full SaaS billing, multi-campus optimization, ERP/POS, elaborate AI assistants |

Critical path: NF-01/02 -> NF-03/04 -> NF-05/06 -> NF-07. Build small vertical slice first (one stall, 2–3 menus, one service day). Keep app running between edits, commit each accepted increment. Pitch Lead does not need to implement these but should lock demo requirements immediately. Use dates in §10; if time limited prioritize functioning slice over breadth. Deadline 18 Dec content freeze proposed, subject to organizer submission date. No production release merely because demo works.

## 19. Verification plan (not yet executed)

- `npm install` or use repo lock-compatible package manager, `npm run lint` (tsc), `npm run build`, `npm run dev` in isolated authorized environment. Existing README says GEMINI_API_KEY in `.env.local`; server imports dotenv/config (default `.env` unless configured); verify environment loading locally and in AI Studio. `npm start` uses `node server.ts`; verify runtime supports TS / production startup. Do not paste key into prompts. Capture actual commands/results. Current audit did not run them.
- Pure tests: C+R=D, no negative/nonfinite quantities, no duplicated bookings, missing data status, fixed-date/timezone boundary, synthetic rows excluded from real, future pre-orders excluded from today's fulfilled sales, vote not counted as order, stockout flag, no use of future features; fixed seed scenario.
- Capacity: 20-10-2=8, after 8 booked next reject; simultaneous last slot requests only one succeeds; cancel once releases; quantity 2 uses 2 units; cross-stall isolation; reduce capacity below committed -> overflow warning, not silent cancellation; zero capacity no reservation; no negative stock. Validate daily and slot totals reconcile.
- Gemini: invalid JSON/error/429/timeouts; numeric output cannot override plan; no PII passed; feature graceful without AI; supported model ID confirmed in deployment. Do not imply model is calibrated based on LLM's confidence string.
- Auth/firestore emulator: anonymous rejected, student cannot modify authoritative price/paid/points/stock/slot/other users, vendor only own stall/venue, admin scoped, cross-tenant denied, demo separate. Existing scenario list is not proof of passing tests; add assertions and run them. Real payment not tested or enabled.
- Forecast benchmark: fixed chronological cutoff, same eligible dataset and target; historical weekday baseline vs actual ML/Gemini numeric candidate if implemented; MAE/WAPE (WAPE undefined with zero denominator), record sample size, data provenance, test period. Synthetic results only demonstrate code path, not real accuracy. Compare capacity policies in simulation separately from forecast test. Never claim field impact without measurements.
- Usability: student finds and books slot without assistance, vendor approves plan and marks ready with few taps, no duplicate order, mobile/desktop rendering, Thai readable, failure message. Verify on two sessions/accounts in demo tenant where possible.

## 20. Google AI Studio implementation prompts (copy in sequence)

Use the ZIP/remix as starting point, create a backup/remix or Git branch, never paste secrets. Each prompt is an independent task; review diff and run tests before proceeding. Do not paste all phases as one broad instruction. These prompts are requirements, not executed changes. Tell AI Studio not to invent test results or credentials.

### Prompt 0 — audit and freeze

```text
You are maintaining the existing KINRAI AI React/TypeScript + Express + Firebase app. Inspect the source and report current student/vendor flows, data sources and AI endpoints. Do not rewrite the app, change live Firebase data, or invent results. Preserve the current orange/navy identity, bilingual UI, Firebase auth and existing stable flows. Work on a separate remix/branch and isolated synthetic demo dataset; disable real payments. Propose minimal file changes for the following phases and identify build/runtime blockers. Run available typecheck/build only in a safe environment and report exact results.
```

### Prompt 1 — data foundation and demo mode

```text
Implement an additive domain/data layer for an isolated deterministic demo: stable stall/menu IDs, serviceDate in Asia/Bangkok, cutoff, confirmed reservation versus vote versus fulfilled walk-in, datasetMode and synthetic fixtures. Do not treat all noncancelled orders as today's sales or stock depletion as sales. Exclude synthetic orders from real metrics and future reservations from today's sales. Provide resettable demo scenario; do not overwrite live collections. Update relevant types/rules or use isolated demo repository. Preserve old UI. Add unit tests for date/cutoff and signal separation. Show files changed and actual test status.
```

### Prompt 2 — forecast and decision engine

```text
Add pure TypeScript forecast and capacity modules plus a planning service. At a fixed cutoff estimate remaining demand R, sum confirmed C, return D=C+R with provenance and model version; implement reproducible historical weekday/cutoff baseline and insufficient-data fallback. Do not call Gemini to invent numeric forecast, revenue, confidence or ingredients. If real labeled history is unavailable, label fixtures synthetic and do not claim trained ML or accuracy. Add capacity constraints per stall and 10-minute slot: safe capacity minus expected walk-in reserve minus buffer minus reserved workload. Enforce nonnegative available slots, reject overbooking, support vendor approval/override with warnings and preserve existing confirmed orders. Prepare a synthetic scenario with C=35,R=57,D=92, full 12:00 (20 total,10 walk-in,2 buffer,8 reserved), available 12:10 (20,6,2,5 reserved => 7 free); reconcile total via other slots. Implement booking atomically or explicitly use isolated demo transaction repository; no real money. Add tests for last slot, simultaneous bookings, cancellation/idempotency and overflow. No new UI redesign yet.
```

### Prompt 3 — student experience

```text
Refactor existing student Home/CustomizerModal/CartDrawer/OrderTracker minimally to surface Plan Lunch: service date, current menu and availability, estimated next pickup slot, selection and confirmation. Make full slots disabled and offer next available slots; quantity must consume workload. Confirm through authoritative reservation service, show clear error and refresh if race. Display pickup window and order status. Keep tomorrow voting separate from confirmed reservation. De-emphasize gacha/promos/wallet/delivery in demo navigation; do not delete stable features. Label DEMO DATA and payment simulation. Mobile first; no unnecessary animation. Use existing styling. Verify complete flow and state after reload.
```

### Prompt 4 — vendor decision intelligence and Gemini

```text
Build a focused Plan Tomorrow / Service-Day Plan screen inside existing VendorView. Show selected date/cutoff, C + predicted R = D, forecast method, dataset label, per-menu recommended prep, slot capacity/reserve/remaining, alerts, and approve/edit actions. Show today's live queue separately. Reuse existing Gemini server integration only to explain validated numbers and optionally extract allowlisted context; it must not change authoritative plan values. Validate response schema, handle timeout/quota and fallback to deterministic explanation. Configure API model via environment; do not expose key or send student PII. Add scoped auth/rate limit or use isolated demo mode only. Make it possible to demonstrate vendor changing capacity and student seeing updated availability. Report implemented versus proposed features and exact test results.
```

### Prompt 5 — evidence and release gate

```text
Do not add new features. Verify build/typecheck/tests in isolated environment and document commands and outputs. Produce deterministic demo flow: student selects 12:10, vendor sees confirmed reservation, forecast/baseline and feasible plan, approve, slot availability decreases, pickup status updates. Add clear demo/synthetic labels. Export sanitized screenshots and a short screen recording if available; no fake charts/results or invented dataset. Include model name/method, actual dataset source, limitations, tested vs untested checklist and fallback plan if Gemini/network fails. Check privacy/security and disable real payment. Preserve prior stable version for rollback.
```

## 21. Pitch handoff / evidence matrix update

| Slide | Must show | Do not claim yet |
|---|---|---|
| P01–03 | actual survey/observed pain, demand + capacity mismatch | unverified survey results (advisor deck dates/numbers need checking) |
| P04 | KNOW → PREDICT → PLAN; distinguish Gemini, baseline, actual ML if implemented | trained ML already exists, first in world |
| P05 | real UI from current working demo; full-slot rejection, plan and updated reservation | production payment, measured queue reduction |
| P06 | architecture: source -> numerical forecast -> constraints -> vendor approval -> Gemini explanation -> feedback; tested model/baseline status | fake confidence or benchmark, real deployment |
| P07 | measured evidence separately from projections, North Star time including ordering effort | 1,000 hours already achieved |
| P08 | pilot, buyer/ROI, privacy and limitations | actual paying customers unless documented |
| P09 | VU first, repeatable campus workflow, team, next step | sponsor partnership or guaranteed rollout |

Demo ~45s: 0–8 student chooses menu and sees full 12:00; 8–15 selects 12:10 and confirms; 15–25 vendor sees actual demo order / forecast provenance; 25–35 show capacity-aware recommendation and approve, Gemini explanation if verified; 35–45 slot updated and order tracking. Sequence may be adjusted to chronological pre-order then plan then published availability; keep demo consistent (preexisting published slots, new order updates plan). Record video after code freeze; show real UI in demo, not generated UI. If network unavailable use prerecorded output and screenshots marked recorded demo; no live claims. For judges: “ในต้นแบบเดิม Gemini ช่วยเสนอแผนอาหาร เราพัฒนาต่อให้ตัวเลขมาจากกลไกที่ตรวจสอบได้ แล้วนำไปใช้กับข้อจำกัดของร้านจริง ส่วน ML จะประเมินเทียบ baseline เมื่อข้อมูลเพียงพอ” — adapt wording to what actually ships.

## 22. Product-level business sustainability and post-final pilot

Tie vendor Pro to one repeated job: Plan Tomorrow, close day, see avoided waste/stockouts. Do not gate basic pickup safety behind Pro; keep student access and capacity enforcement core. Venue may sponsor all shops; no double billing. Keep no mandatory student fee. In pilot use optional plan service at 199/399/599 THB price hypotheses or venue sponsorship; interview 3–5 vendors and actual budget holder. Show measurable net value with waste cost and realized additional margin, subtract labor/data-entry burden. Track support minutes per shop, onboarding effort, infrastructure/Gemini costs and recurring contribution; avoid selling raw personal data. No billing build before buyer validation.

P0 screen: vendor sees operational plan, not invented savings. Optional Insights shows input-based scenario only. P1 actual pilot captures daily forecast, plan approval, actual demand/sales, waste, waiting, data-entry time. Test adoption and WTP. 90-day plan in §10. Data moat and integration are hypotheses. Before commercial launch review competition IP clause, data protection, payment requirements, real vendor contracts, tenant isolation and support costs.

**Definition of success before National Final:** a reliable, labeled demo showing student reservation -> numerical forecast and capacity-constrained decision -> vendor approval -> updated pickup slot/order. Clear distinction between working code, synthetic data, unverified field impact and future plans. A good pitch does not require a full production SaaS, and the product must not claim unsupported ML accuracy.
