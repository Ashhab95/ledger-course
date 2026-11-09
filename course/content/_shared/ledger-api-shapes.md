# Ledger API — JSON shapes (shared contract between backend and frontend lessons)

All paths under `/api`. Money is a JSON **string** with two decimals (`"100.00"`) from lesson 11 onward (numbers before that; the
frontend is written against the string form). Timestamps are ISO-8601 UTC strings (`"2026-01-15T10:00:00Z"`). Ids are numbers.
Errors are RFC 9457 `application/problem+json`: `{ type, title, status, detail, instance, ...extensions }`.

| Method & path | Request body | Response |
|---|---|---|
| `GET /api/bank` | — | `200 { bankName: string, currency: string, dailyTransferLimit: string }` |
| `GET /api/accounts` | — | `200 AccountResponse[]` |
| `GET /api/accounts/{id}` | — | `200 AccountResponse` · `404 Problem{ type: ".../account-not-found", accountId }` |
| `POST /api/accounts` | `{ ownerName: string, openingBalance: string }` | `201 AccountResponse` + `Location` · `400 Problem{ type: ".../validation-failed", errors: [{ field, message }] }` |
| `POST /api/accounts/{id}/deposits` | `{ amount: string }` | `201 TransactionResponse` · `400` validation · `404` |
| `GET /api/accounts/{id}/transactions?page=0&size=20&from=&to=` | — | `200 PageResponse<TransactionResponse>` · `404` |
| `POST /api/transfers` | `{ fromAccountId: number, toAccountId: number, amount: string }` | `201 TransferResponse` · `422 Problem{ type: ".../insufficient-funds", accountId, shortfall }` · `400 Problem{ type: ".../same-account" }` · `404` |
| `POST /api/auth/login` (L29) | `{ username, password }` | `200 { accessToken: string, expiresAt: string }` · `401 Problem` |
| `GET /api/admin/accounts` (L31) | — | `200 AccountResponse[]` (ROLE_ADMIN) |

```ts
interface AccountResponse { id: number; ownerName: string; balance: string; openedAt: string; }
interface TransactionResponse { id: number; accountId: number; type: 'DEPOSIT' | 'TRANSFER_IN' | 'TRANSFER_OUT'; amount: string; balanceAfter: string; occurredAt: string; reference: string; }
interface TransferResponse { reference: string; fromAccountId: number; toAccountId: number; amount: string; occurredAt: string; fromBalanceAfter: string; toBalanceAfter: string; }
interface PageResponse<T> { content: T[]; page: { number: number; size: number; totalElements: number; totalPages: number; }; }
interface ProblemDetail { type: string; title: string; status: number; detail?: string; instance?: string; errors?: { field: string; message: string }[]; }
```
Demo data: account 1 = Alice (100.00), account 2 = Bob (50.00). Users (L28): alice / bob, passwords `password` (dev only).
