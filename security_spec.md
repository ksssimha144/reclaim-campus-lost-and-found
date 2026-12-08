# RECLAIM Firestore Security Specification

## 1. Data Invariants

1. **Private Ownership Isolation**: Private ownership details (`items/{itemId}/private/ownership`) are strictly isolated in a subcollection. Only the reporting owner (`ownerUid == request.auth.uid`) or a verified campus admin may read (`get`) them. `list` is permanently denied.
2. **Master Gate Integrity**: A private ownership document can only be created when the parent `items/{itemId}` document exists (or is created atomically in the same batch) and belongs to `request.auth.uid`.
3. **Public Catalog Scoping**: `items/{itemId}` and `matches/{matchId}` carry `visibility == 'campus'` and contain zero private answers or PII. All `list` rules explicitly enforce `resource.data.visibility == 'campus'`.
4. **Claim Isolation**: `claims/{claimId}` documents are readable (`get` and `list`) only by the submitting `claimantUid` or a verified campus admin.
5. **Lifecycle State Enforcement**:
   - Items and matches begin in `Pending` (or matches transition `Pending -> Verification` when a claimant starts verification).
   - Only a verified campus admin may transition claims or items to `Approved`, `Rejected`, or `Recovered`.
   - Once an item or match reaches terminal status `Recovered`, non-admin updates are strictly blocked.
6. **Temporal & Identity Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time` on write, and creator UID fields (`reporterUid`, `ownerUid`, `createdByUid`, `claimantUid`) must match `request.auth.uid` on create and remain immutable on update.
7. **Admin Anti-Spoofing**: Admin verification checks `request.auth.token.email_verified == true` alongside either the bootstrapped admin email or existence in `/admins/{uid}`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Private Answer Snooping**: Non-owner authenticated claimant attempts `get` on `/items/demo-lost-bottle/private/ownership` -> **DENIED**.
2. **Private Subcollection Listing**: Any user attempts `list` on `/items/demo-lost-bottle/private` -> **DENIED**.
3. **Shadow Field Injection on Item**: Authenticated user creates an item with an extra ghost field `{ isVerifiedAdmin: true }` -> **DENIED** (`hasOnly` check).
4. **Identity Spoofing on Item Create**: User A submits an item with `reporterUid: "user-B"` -> **DENIED**.
5. **State Shortcutting on Item Create**: User creates a new lost item directly with `status: "Recovered"` -> **DENIED** (must start at `Pending`).
6. **Self-Approving a Claim**: Claimant updates their own `/claims/{claimId}` from `Verification` to `Approved` -> **DENIED** (admin-only).
7. **Orphaned Claim Injection**: User submits a claim referencing a non-existent `matchId: "fake-match-999"` -> **DENIED** (`exists()` check).
8. **ID Poisoning**: User attempts to create `/items/<200-char-invalid-id>` -> **DENIED** (`isValidId` check).
9. **Resource Exhaustion (Value Poisoning)**: User submits a 5,000-character string in `title` or 15 elements in `features` -> **DENIED** (`.size()` checks).
10. **Email Spoofing Admin Bypass**: Unverified token (`email_verified: false`) matching admin email attempts to approve a claim -> **DENIED**.
11. **Backdated Timestamp Tampering**: User creates a claim with a forged past `createdAt` instead of server `request.time` -> **DENIED**.
12. **Terminal State Overwrite**: Non-admin user attempts to modify an item whose status is already `Recovered` -> **DENIED**.
