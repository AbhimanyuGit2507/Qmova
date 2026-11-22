# Operations Page Alternate UI: Full-Canvas In-Page Editor & Global AI Copilot

> **Comprehensive Architectural Audit, Relocation Blueprint, and Implementation Specification**  
> *Module: Settings → Operations (`/dashboard/settings/operations`)*

---

## 1. Executive Summary & Problem Diagnosis

### 1.1 The Problems With the Drawer-Based UX
In the current implementation (`frontend/src/components/modals/ServiceModal.tsx` and `LocationModal.tsx`), editing a service or location triggers a slide-over drawer on the right edge of the viewport with a blurred background backdrop (`bg-zinc-950/40 dark:bg-black/60 backdrop-blur-sm`).

This pattern causes three fundamental usability failures:
1. **Severe Horizontal & Vertical Cramping**:
   - `ServiceModal` is restricted to `max-w-xl` (~576px) or `max-w-2xl` (~672px). Inside this narrow drawer, 9 distinct configuration groups are stacked vertically under a binary `Simple | Advanced` toggle.
   - When viewing the **Item Catalog** (e.g. 14 burger items with prices, descriptions, categories, and inventory toggles) or **Custom Booking Questions**, titles are truncated, table rows break awkwardly, and users must scroll through thousands of vertical pixels.
2. **Context Blindness & Modality Trap**:
   - The blurred backdrop disconnects the merchant from their workspace. They cannot reference other services, locations, or queues while editing.
   - Secondary actions inside the drawer (such as clicking `+ Add Product / Item`) either spawn nested modals or nested sub-drawers, causing modal collision and high cognitive load.
3. **Right-Edge Slot Collision with Global AI Copilot**:
   - An intelligent assistant (Qmova Copilot) requires a dedicated, persistent right sidebar (`360px`–`380px`). If editors also occupy the right edge as drawers, the user cannot view their form and chat with the AI simultaneously.

### 1.2 The In-Page Full-Canvas Solution
By converting `Edit Service` and `Edit Location` into **in-page full-canvas editors**:
- **Zero Right Drawers**: The entire center canvas (`max-w-7xl` or fluid flex) becomes a spacious, multi-column workstation.
- **Dedicated Right Slot for Copilot**: The right edge remains permanently unobstructed for the Global AI Copilot Sidebar.
- **Visual Co-Editing**: The admin can type or speak to the Copilot (*"Raise burger prices by R10 and add ID Number as a required question"*), preview the proposed diff in the sidebar, click **`[ Apply to Form ]`**, watch the form inputs illuminate in blue across tabs, and save in one transaction.

---

## 2. Page State & Routing Architecture

### 2.1 URL-Driven State Machine
Rather than maintaining ephemeral React modal state (`isOpen`, `selectedServiceForEdit`), the Operations page manages state directly through the URL query string:

| Mode | URL Example | View Rendered |
| :--- | :--- | :--- |
| **List Mode (Locations)** | `/dashboard/settings/operations?tab=locations` | Locations cards grid + "+ Create Location" |
| **List Mode (Services)** | `/dashboard/settings/operations?tab=services` | Services cards grid with metadata pills + filter bar |
| **Editor Mode (Edit Service)** | `/dashboard/settings/operations?tab=services&edit=svc_abc123&section=overview` | Full-page 4-tab Service Editor |
| **Editor Mode (New Service)** | `/dashboard/settings/operations?tab=services&edit=new&section=overview` | Full-page 4-tab Service Editor (blank) |
| **Editor Mode (Edit Location)** | `/dashboard/settings/operations?tab=locations&edit=loc_xyz789&section=profile` | Full-page 3-tab Location Editor |
| **Editor Mode (New Location)** | `/dashboard/settings/operations?tab=locations&edit=new&section=profile` | Full-page 3-tab Location Editor (blank) |

### 2.2 Dynamic Shell Behavior (What Stays vs. What Swaps)

```text
┌──────────┬──────────────────────────────────────────────────┬─────────────────────────┐
│ Left Nav │ Top Bar: ← Operations / All-American Burger Co.  │ [✨ Copilot]   [🌙]     │
│ (64px    ├──────────────────────────────────────────────────┼─────────────────────────┤
│ icons    │ STICKY EDITOR HEADER                             │ ✨ Qmova Copilot        │
│ when     │ All-American Burger Co.  [Uniworld 1]            │ Context: Editing Service│
│ Copilot  │                               [Cancel] [Save]    │                         │
│ is open) ├──────────────────────────────────────────────────┤ "Raise burger prices by │
│          │ EDITOR TABS                                      │  R10 and add ID Number  │
│  [🍽]    │ [Overview & Pay] [Booking & SLA] [Catalog (14)]  │  to booking questions"  │
│  [🖥]    │ [Booking Questions (0)]                          │                         │
│  [📱]    ├──────────────────────────────────────────────────┤ ┌─────────────────────┐ │
│  [💬]    │                                                  │ │ AI Drafted 2 Edits  │ │
│  [📅]    │  ┌────────────────────┐ ┌─────────────────────┐  │ │ • 6 Burgers (+R10)  │ │
│  [🔀]    │  │ Card A: Identity   │ │ Card B: Pricing &   │  │ │ • +1 Question (ID)  │ │
│  [📊]    │  │ & Timing           │ │ Payment Rules       │  │ │ [Apply to Form]     │ │
│          │  └────────────────────┘ └─────────────────────┘  │ └─────────────────────┘ │
│  [⚙]     │                                                  │ [ Ask Copilot...   🎤 ] │
└──────────┴──────────────────────────────────────────────────┴─────────────────────────┘
```

1. **Persistent App Shell**:
   - Left Navigation Sidebar stays active. When Copilot opens on screens `<1280px`, the sidebar smoothly collapses from `240px` to a `64px` icon rail (`isSidebarCollapsed`).
   - Top utility bar remains persistent. It features breadcrumb context (`← Dashboard / Settings / Operations`), the dark-mode toggle, and a new high-visibility **`✨ Copilot`** button with an active indicator badge.
2. **Hidden Double-Stacked Tabs in Editor Mode**:
   - The settings sub-nav (`Personal | Workspace | ... | Operations`) and the operations tab-bar (`Locations | Services | Resources | Providers`) are temporarily suppressed while editing.
   - Replaced by a single **Sticky Editor Header** with:
     - `← Back to Services / Locations` (with unsaved changes dirty guard)
     - Entity Title & Parent Location Badge
     - Unsaved changes indicator (amber pulsing dot)
     - Primary `Save Changes` & `Cancel` buttons
     - `More (⋮)` actions dropdown (Duplicate, Archive, Delete)

---

## 3. Field-by-Field Relocation Plan: `Edit Service`

The legacy `Simple | Advanced` pill toggle is retired. In its place, the full-canvas editor presents **4 focused horizontal tabs**:

```
[ Tab 1: Overview & Payments ]   [ Tab 2: Booking, Hours & SLA ]   [ Tab 3: Item Catalog (14) ]   [ Tab 4: Booking Questions (0) ]
```

### Tab 1: Overview & Payments (2-Column Grid: 55% / 45%)
*Fits 100% of primary operational configuration above the fold with zero vertical scrolling.*

```
┌──────────────────────────────────────────┬──────────────────────────────────────────┐
│ LEFT COLUMN (55%): IDENTITY & TIMING     │ RIGHT COLUMN (45%): PRICING & CHECKOUT   │
├──────────────────────────────────────────┼──────────────────────────────────────────┤
│ Card 1: Service Identity                 │ Card 3: Pricing & Checkout Rules         │
│ • Parent Location Dropdown               │ • Base Service Price (e.g., ZAR 80.00)   │
│ • Service Name (e.g. Smash Burger Mess)  │ • Currency Selector (ZAR, USD, EUR, GBP) │
│ • Public Booking Slug & Live URL Preview │ • Payment Timing:                        │
│ • Description (Rich textarea)            │   [None] [At Booking] [At Checkin]       │
│                                          │   [At Checkout]                          │
│ Card 2: Service Timing                   │ • How to Collect:                        │
│ • Expected Service Duration (mins)       │   [Online Only] [Counter Only] [Hybrid]  │
│ • Maximum Duration / Overdue Limit (mins)│ • Allow Pay-at-Counter Fallback (Switch) │
│                                          │ • Allow Unpaid Checkout (Switch)         │
│                                          │ • Auto-Send Invoice via Email/WhatsApp   │
└──────────────────────────────────────────┴──────────────────────────────────────────┘
```

### Tab 2: Booking, Hours & SLA (2-Column Grid: 55% / 45%)

```
┌──────────────────────────────────────────┬──────────────────────────────────────────┐
│ LEFT COLUMN (55%): BOOKING & SCHEDULE    │ RIGHT COLUMN (45%): ROUTING & SLA        │
├──────────────────────────────────────────┼──────────────────────────────────────────┤
│ Card 1: Appointment & Check-In Rules     │ Card 3: Intelligent Routing & SLA        │
│ • Allow Scheduled Appointments (Switch)  │ • Required Staff Skills / Tags           │
│ • Allow Provider Selection by Customer   │ • SLA Mode:                              │
│ • Require Manual Check-In on Arrival     │   [Disabled] [Standard] [Custom]         │
│ • 3-Column Slot Matrix:                  │ • Warning Threshold (mins)               │
│   - Slot Length (e.g. 15 mins)           │ • Breach Threshold (mins)                │
│   - Date Selection (Full / Next Avail)   │ • Escalation Alert Phone Numbers         │
│   - Max Days in Advance (e.g. 30 days)   │                                          │
│                                          │                                          │
│ Card 2: Operating Hours & Overrides      │                                          │
│ • Inherit Location Hours Toggle (Switch) │                                          │
│ • If Inherited: Compact read-only view   │                                          │
│ • If Custom: 7-day schedule matrix with  │                                          │
│   break intervals + holiday closures     │                                          │
└──────────────────────────────────────────┴──────────────────────────────────────────┘
```

### Tab 3: Item Catalog (100% Full-Width Workspace)
- **Header Actions**:
  - Master `Enable Item Catalog` toggle switch.
  - Category filter pills (`All Items`, `Burgers`, `Beverages`, `Sides`, `Combos`).
  - Search input with instant client-side filtering.
  - Action buttons: `+ Add Product / Item`, `Import CSV`, and the new **`✨ Scan Menu / Price List`** trigger.
- **Spacious Data Grid / Product Table**:
  - Full product names (`Classic Double Cheeseburger`), rich descriptions, category tags, formatted currency prices (`ZAR 85.00`), and real-time **`In Stock` toggle switches**.
  - **No Right Drawer Collisions**: Clicking `+ Add Product / Item` or a row's edit pencil opens a clean **centered modal dialog**, keeping the right-hand edge exclusively free for the Copilot.

### Tab 4: Custom Booking Questions (60% / 40% Interactive Split)

```
┌──────────────────────────────────────────┬──────────────────────────────────────────┐
│ LEFT COLUMN (60%): QUESTIONS BUILDER     │ RIGHT COLUMN (40%): LIVE PHONE PREVIEW   │
├──────────────────────────────────────────┼──────────────────────────────────────────┤
│ • Quick-Add Template Chips:              │ 📱 Real-time Mobile Preview Frame:       │
│   [+ Date of Birth] [+ Email Address]    │ ┌──────────────────────────────────────┐ │
│   [+ Vehicle Plate] [+ ID Number]        │ │ 9:41                   📶 🔋         │
│ • Active Custom Questions List:          │ │ All-American Burger Co.              │
│   - Drag-to-reorder handle               │ │ Complete Your Booking                │
│   - Field Label & Type                   │ │                                      │
│   - Required vs. Optional toggle         │ │ Full Name *                          │
│   - Dropdown options editor (if select)  │ │ [ John Doe                         ] │
│   - Delete field button                  │ │                                      │
│ • "+ Add Custom Question" button         │ │ South African ID Number *            │
│                                          │ │ [ 9204125089087                    ] │
│                                          │ └──────────────────────────────────────┘ │
└──────────────────────────────────────────┴──────────────────────────────────────────┘
```

---

## 4. Field-by-Field Relocation Plan: `Edit Location`

The same design language applies to **`Locations`**, giving administrators a single mental model across all of Operations:

### Tab 1: Profile & Operating Hours (2-Column Grid: 50% / 50%)
- **Left Card: Branch Identity**:
  - Location Name (`Uniworld 1`)
  - Street Address, City, Postal Code
  - Building Total Floors & Desk Count
  - Regional Timezone Selector (with system default detection)
  - Branch Phone / WhatsApp contact number
  - Operational Status (`Active` vs. `Temporarily Closed`)
- **Right Card: Master Operating Hours**:
  - Clean 7-day Monday–Sunday time-range scheduler with multi-interval support (e.g. morning shift + evening shift).
  - One-click industry presets (`Standard Office`, `Hospital / Clinic with Lunch Break`, `Extended Retail`).
  - Special holiday closure dates picker.

### Tab 2: Lobby, Kiosk & Smart TV (2-Column Grid: 50% / 50%)
- **Left Card: Walk-In & QR Check-In**:
  - Live downloadable high-res QR code poster preview for the branch entrance.
  - Daily walk-in registration cutoff time (e.g. 16:30).
  - Maximum waiting room physical capacity limiter.
- **Right Card: Smart TV Display & Digital Signage**:
  - Paired Waiting Room TV URL and 6-digit pairing code.
  - Voice Announcement Language and Accent selector (`English (UK)`, `English (US)`, `Afrikaans`, `Zulu`).
  - Audio chime frequency & sound profile selector.
  - Custom lobby announcement banner text.

### Tab 3: Linked Services & Staff (100% Full-Width Directory)
- Displays all Services and Providers associated with this branch.
- Inline status toggles (`Active at this branch`).
- 1-click jump button (`Edit Service →`) that immediately transitions the in-page editor to that service without losing place in Settings.

---

## 5. Global AI Copilot Sidebar & Visual Co-Editing Loop

### 5.1 Docking & Responsive Layout Rules
- **Docked Position**: Fixed or sticky on the right edge, `w-[360px]` to `w-[380px]`.
- **Top Utility Bar Toggle**: An eye-catching `✨ Copilot` button sits in the top bar right next to the dark-mode moon icon:
  ```tsx
  <button 
    onClick={() => setCopilotOpen(!copilotOpen)}
    className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 hover:bg-primary/20 text-primary font-medium text-xs transition-all shadow-sm"
  >
    <Sparkles className="w-3.5 h-3.5" />
    <span>Copilot</span>
  </button>
  ```
- **Responsive Screen Adaptation**:
  - On viewports `<1280px`: Opening Copilot automatically toggles `isSidebarCollapsed = true` on the left navigation (collapsing `240px` to `64px`), preserving minimum `600px` for the center form canvas.
  - On viewports `<900px`: Copilot renders as an overlay sheet with a close button.

### 5.2 Auto-Scoped Context & Visual Co-Editing Sequence
1. **Context Badge**: Copilot inspects the URL query (`?tab=services&edit=svc_123`) and displays a persistent badge at the top of the chat:
   `Context: Editing Service "All-American Burger Co." (Uniworld 1)`.
2. **User Command**: The admin types or clicks a preset:
   *"Increase burger prices by R10, add ID Number to booking questions, and set max advance booking to 45 days."*
3. **AI Proposes Changes (Diff Card)**: The Copilot does *not* write directly to the database. Instead, it generates a structured change payload displayed in a clean Diff Card inside the right sidebar:
   ```
   ┌──────────────────────────────────────────────┐
   │ ✨ AI Proposed 3 Modifications               │
   ├──────────────────────────────────────────────┤
   │ • Pricing: Base Price R80.00 → R90.00        │
   │ • Booking: Max advance days 30 → 45          │
   │ • Questions: +1 Required field "ID Number"   │
   ├──────────────────────────────────────────────┤
   │ [ Apply to Form ]        [ Discard ]         │
   └──────────────────────────────────────────────┘
   ```
4. **`[ Apply to Form ]` Execution**:
   - The proposed values update the active form state immediately.
   - **Cross-Tab Notification Badges**: Affected tab headers illuminate with soft badges:
     - `Overview & Payments` `[1 edit]`
     - `Booking, Hours & SLA` `[1 edit]`
     - `Booking Questions` `[+1 new]`
   - **Field Glow**: Updated inputs receive a soft blue outline with a small `AI updated` label.
   - The sticky header's dirty indicator dot turns amber (`Unsaved changes`).
5. **Commit**: The merchant reviews the changes across the tabs and clicks the master **`Save Changes`** button.

---

## 6. Implementation Architecture & File Structure

To honor the constraint **"dont push to prod or repo, comment out the existing code fully, or create new file whatever is best way to implement this layout"**, we will build modular, independent components that seamlessly integrate into the existing `operations.tsx` without breaking existing modals or hooks:

```
frontend/src/
├── components/
│   └── settings/
│       └── operations/
│           ├── ServiceInPageEditor.tsx       # Full-canvas 4-tab editor for Services
│           ├── LocationInPageEditor.tsx      # Full-canvas 3-tab editor for Locations
│           ├── BookingQuestionsEditor.tsx    # 60/40 custom questions + phone preview
│           ├── GlobalCopilotSidebar.tsx      # 360px AI assistant panel with diff runner
│           └── ServiceCardWithMetrics.tsx    # Service card with status pills
├── pages/
│   └── dashboard/
│       └── settings/
│           └── operations.tsx                # Master page controller with in-page mode swap
```

### 6.1 State Controller Pattern in `operations.tsx`
```tsx
// Pseudocode of the routing / state controller
export default function ResourcesSettingsPage() {
  const router = useRouter();
  const { tab = 'services', edit, section } = router.query;
  const [copilotOpen, setCopilotOpen] = useState(false);

  // If edit param exists, render full-canvas editor mode!
  if (edit && tab === 'services') {
    return (
      <ServiceInPageEditor
        serviceId={edit === 'new' ? undefined : (edit as string)}
        activeSection={(section as string) || 'overview'}
        onBack={() => router.push('/dashboard/settings/operations?tab=services')}
        copilotOpen={copilotOpen}
        onToggleCopilot={() => setCopilotOpen(!copilotOpen)}
      />
    );
  }

  if (edit && tab === 'locations') {
    return (
      <LocationInPageEditor
        locationId={edit === 'new' ? undefined : (edit as string)}
        activeSection={(section as string) || 'profile'}
        onBack={() => router.push('/dashboard/settings/operations?tab=locations')}
        copilotOpen={copilotOpen}
        onToggleCopilot={() => setCopilotOpen(!copilotOpen)}
      />
    );
  }

  // Otherwise, render standard List Mode with enhanced status badges!
  return <StandardOperationsList tab={tab} ... />;
}
```

---

## 7. Step-by-Step Implementation Protocol

1. **Step 1: Build `BookingQuestionsEditor.tsx`**
   - Create the 60% builder / 40% live phone preview component with quick-add chips (`Date of Birth`, `Email`, `ID Number`, `License Plate`), drag/reorder, and required switches.
2. **Step 2: Build `GlobalCopilotSidebar.tsx`**
   - Implement the 360px–380px sidebar with context badge, prompt presets, file upload trigger for scanning menus, and structured diff card applicator (`[Apply to Form]`).
3. **Step 3: Build `ServiceInPageEditor.tsx`**
   - Construct the 4-tab full-canvas editor with sticky header, 55%/45% grids on Tabs 1 & 2, full-width `ServiceCatalogManager` on Tab 3 with side-by-side scan triggers, Tab 4 questions editor, and AI visual diff hooks.
4. **Step 4: Build `LocationInPageEditor.tsx`**
   - Construct the 3-tab full-canvas editor for Locations (Profile & Hours, Lobby & TV, Linked Services & Staff).
5. **Step 5: Enhance `ServicesSettings.tsx` & `LocationsSettings.tsx`**
   - Add inline status metadata pills on cards (`Uniworld 1` • `R8.00` • `14 Catalog Items` • `Appointments On`).
   - Wire edit buttons to set router query `?tab=services&edit=...` instead of opening the slide-over drawer.
6. **Step 6: Update `operations.tsx`**
   - Integrate the in-page editor switch, sticky header, dirty-form confirmation guard, and top utility bar Copilot button.
7. **Step 7: Local Verification**
   - Test service creation, catalog management, question adding, AI diff application, and location editing locally.

