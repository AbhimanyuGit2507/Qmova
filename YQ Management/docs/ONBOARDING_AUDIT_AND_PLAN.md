# Onboarding Deep Audit & 10/10 Upgrade Plan

## Root-Cause Audit (Current Issues)
1. **AI Visit Stage `400 Bad Request` (`PAYMENT` stage bug):**
   - `backend/src/ai-setup/ai-setup.service.ts` instructs Gemini/Groq to emit `"type": "PAYMENT"` even though `backend/src/service-flow/service-flow.service.ts:500` explicitly rejects `PAYMENT` steps with HTTP 400 (`"Payment is configured at check-in or check-out on the flow, not as a separate stage."`).
   - `frontend/src/components/onboarding/AiSetupCard.tsx` forwards `PAYMENT` straight to `POST /service-flows/:id/steps`.
2. **Next.js `<Image>` aspect-ratio console warning:**
   - `frontend/src/components/Logo.tsx` uses `width`/`height` mismatched to `qmova-dark-logo.webp` (`800×127`) with `width: auto; height: auto` in an inline wrapper.
3. **Dark jarring background & cramped split "Live preview":**
   - Onboarding uses a heavy `#06141D` dark canvas with an always-visible right preview panel that feels noisy, clips text, and fights the light form card.
4. **Missing critical business-setup decisions:**
   - No explicit **branch count** selector in Step 1.
   - No dedicated **first branch (location)** step (address, timezone, check-in style, optional extra branch names).
   - No **plan-fit preview** step before creating the workspace (`GET /onboarding/check-plan-fit`).
   - No inline **invite teammates** action (email invite + shareable invite link/code) before landing in the dashboard.

## 10/10 Upgraded Onboarding Flow (Light Editorial Mode)
**Visual Direction:** Clean moon/paper light canvas (`#F3F6F8`), single centered elevated white card (`max-w-[740px]`), subtle borders (`#D3DDE4`), **Instrument Serif** step titles, **Plus Jakarta Sans** body, crisp `#06141D` ink & marigold `#F5A623` primary accents. **Live preview sidebar removed completely.**

1. **Step 1 — Your business** (`StepBusiness.tsx`)
   - Owner name, business name (with live subdomain availability pill), phone + country code, timezone
   - Industry pack icon grid → exact sub-business type cards
   - **Number of branches** tactile selector (`1`, `2`, `3`, `4–5`, `6+` with exact numeric state)
2. **Step 2 — First branch** (`StepLocation.tsx`)
   - Branch name (pre-filled from business name), street address/area (optional), timezone
   - Check-in style cards (`Walk-ins + Online booking`, `Online booking only`, `Walk-in QR only`)
   - Optional extra branch names when `branchCount > 1`
3. **Step 3 — First service** (`StepOffering.tsx`)
   - Industry-specific quick-pick pills (name, duration, optional price in detected regional currency)
   - Online booking / walk-in toggles synced from Step 2 + add up to 4 extra services
4. **Step 4 — Your plan** (`StepPlan.tsx`)
   - Live `GET /onboarding/check-plan-fit?locations=N&services=M` comparison
   - Recommends **14-day Free Trial** (`no card required`) by default; owners can also select an intended paid plan (`signupPlan` saved for later checkout — never marks unpaid plans active)
   - Atomically runs `POST /onboarding/provision-multi` to create workspace, locations, services, queues, and flow templates
5. **Step 5 — Invite team & go live** (`StepShare.tsx`)
   - Live booking link + downloadable QR poster
   - **Invite teammates inline:** send email invites (`POST /invitations/send-email`) OR generate/copy a shareable join code & link (`POST /invitations/join-code`) + WhatsApp share link
   - **Fixed AI visit-stage drafter** (`AiSetupCard.tsx` — strips `PAYMENT` stages, shows flow-level payment timing hint instead of crashing)
   - **Launch kit** (Service Desk, Station, Lobby TV, WhatsApp, Payments, Team) + confetti finish → `/dashboard`

## Backend Fixes
- `backend/src/ai-setup/ai-setup.service.ts`: remove `PAYMENT` from LLM schema, instruct model to output `suggestedPaymentTiming` (`CHECK_IN` | `CHECK_OUT` | `NONE`) instead, and sanitize returned steps (`type !== 'PAYMENT'`, `type !== 'CHECK_IN'`, `type !== 'CHECK_OUT'`).
- Add unit tests covering `PAYMENT` step sanitization in `backend/src/ai-setup/`.

