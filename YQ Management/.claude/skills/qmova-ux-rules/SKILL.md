---
name: qmova-ux-rules
description: Enforce Qmova's 4-surface UX abstraction and Waitwhile-level simplicity rules when designing or modifying any dashboard, settings, journey, service desk, my-desk, customer portal, or landing page UI.
---
When building or refactoring Qmova UI:
1. Preserve Qmova's existing visual theme/tokens unless explicitly asked to restyle.
2. Hide backend plumbing (`Queues`, `Outbox`, `OP_01–OP_16`, `Baileys/SES` raw jargon) behind smart defaults, plain-English labels, and progressive disclosure ("Advanced" drawers).
3. Keep primary operations minimal: 7-item primary nav, Branch vs Workspace Searchable Settings Hub, unified Offering Studio (Service + Journey + Catalog with 1 save action), and 1 unified Visit/Customer slide-over drawer.
4. Customer-side UI must be mobile-first (`390x844` thumb-zone, `16px+` inputs to prevent iOS zoom, `>=44px` tap targets, OKLab WCAG AA `>=4.5:1` contrast for any tenant brand color).
5. Never touch production infrastructure or run prod deploys.
