# GMS Mobile Client Guide (API Readiness)

| Attribute | Value |
| --- | --- |
| **Version** | 0.1 |
| **Status** | Readiness (no native apps in V1) |
| **API** | `/api/v1` — same surface as web portals |

## Goal

Native iOS/Android clients should attach later as **new consumers** of the existing Laravel API — not a backend rewrite (Architecture §20).

## Auth (Bearer, no CSRF)

```http
POST /api/v1/staff/auth/login
X-Tenant: demo
X-Client-Name: gms-staff-ios
X-Client-Version: 1.0.0
X-Client-Platform: ios
Content-Type: application/json

{ "email": "owner@demo.local", "password": "password", "device_name": "iphone-12" }
```

Response includes `token` + `token_type: Bearer`. Send on later calls:

```http
Authorization: Bearer {token}
X-Tenant: {slug}
X-Branch-Id: {branch-uuid}   # staff write/ops context
X-Client-Name / X-Client-Version / X-Client-Platform
```

Customer realm mirrors this under `/api/v1/customer/*`.

Realms are isolated: staff tokens cannot call customer routes (and vice versa).

## Discovery

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/public/mobile-readiness` | Contract manifest, capabilities, recommended surface |
| GET | `/public/tenant` | Tenant profile + `capabilities` (requires `X-Tenant`) |
| GET | `/health` | Liveness |

## Device & token hygiene

| Method | Path | Notes |
| --- | --- | --- |
| GET/POST/DELETE | `/staff/devices` · `/customer/devices` | Register push token stub (delivery off until FCM/APNs) |
| GET/DELETE | `/staff/auth/tokens` · `/customer/auth/tokens` | List / revoke Sanctum tokens |

`push_delivery` remains **false** until a provider is configured (`GMS_PUSH_DELIVERY_ENABLED`).

## Recommended first mobile surfaces

**Staff:** login → me → workflow board → appointments → work orders → dashboard reports  

**Customer:** login → vehicles → book appointment → work orders → invoices  

Full catalog: [GMS-API-Catalog-v1.0.md](./GMS-API-Catalog-v1.0.md).

## Contracts mobile must rely on

1. Versioned path `/api/v1`
2. JSON envelope `{ data }` / `{ error: { code, message, fields? } }`
3. Tenant via `X-Tenant` (not SPA cookies)
4. Branch via `X-Branch-Id` for staff
5. Pagination `meta` where lists paginate
6. Optional min-version gate → HTTP **426** `CLIENT_UPDATE_REQUIRED`

## Out of V1

- Native app binaries / stores
- Offline sync
- Live push fan-out (registration stub only)
- Separate `/api/mobile` tree
