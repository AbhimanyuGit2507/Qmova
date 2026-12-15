---
name: qmova-security-check
description: Audit NestJS controllers, guards, payment routes, and public customer endpoints for RBAC, tenant isolation, and auth gaps. Use whenever editing backend controllers, payments, appointments, or public visit routes.
---
Whenever modifying or reviewing NestJS controllers or services:
1. Verify every protected route has BOTH authentication (`JwtAuthGuard`) AND explicit authorization (`@Roles(...)` + `RolesGuard`, `@RequirePermissions(...)`, or `@RequirePagePermission(...)`).
2. Verify multi-tenant isolation (`tenantId` scoped from JWT, never trusted solely from request body/params) and `@BranchScoped` where applicable.
3. Verify public customer endpoints require `accessToken` (never raw `Visit.id`) and never leak tokens in URL query params (`?tokens=`).
4. Flag any payment, refund, or OTP bypass risk before applying changes.
