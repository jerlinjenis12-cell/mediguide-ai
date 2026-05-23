# Security Specification - MediGuide AI

## Data Invariants
1. **User Ownership**: Every medical report, health log, and reminder MUST be explicitly linked to a `userId`. A user is forbidden from reading or writing data belonging to another `userId`.
2. **Analysis Integrity**: Medical analysis results (risk levels, abnormal findings) are sensitive. Users can create reports, but the `analysis` field should ideally be populated by a trusted backend or generated logic. In this client-side demo, we ensure the user is the owner.
3. **Identity Spoofing**: Users are forbidden from creating `User` documents with a `uid` different from their `request.auth.uid`.
4. **Immutable Fields**: `createdAt` and `userId` fields must be immutable after the initial creation.
5. **Data Limits**: String lengths, array sizes, and file URLs must be strictly bounded to prevent resource exhaustion attacks.

## The Dirty Dozen Payloads (Rejection Targets)

1. **Other User's Report**: `{"userId": "victim_uid", "fileName": "stolen_data.pdf"}` - Should be DENIED (Identity violation).
2. **Elevated Health Score**: `{"uid": "my_uid", "healthScore": 1000}` - Should be DENIED if score > 100.
3. **ID Injection**: `{ "projectId": "../../../etc/passwd" }` - Should be DENIED by `isValidId`.
4. **Huge String Attack**: `{"summary": "A".repeat(100000)}` - Should be DENIED by `.size()` check.
5. **Future Timestamp**: `{"uploadedAt": "2099-01-01T00:00:00Z"}` - Should be DENIED because `uploadedAt == request.time`.
6. **Self-Granting Privileges**: `{"isAdmin": true}` in a user profile update.
7. **Orphaned Reminder**: `{"userId": "non_existent_uid", ...}` - Should be DENIED.
8. **Invalid Risk Level**: `{"analysis": {"riskLevel": "super_critical"}}` - Should be DENIED (Invalid Enum).
9. **Modified File URL**: `{"fileUrl": "https://malicious.com/exploit.js"}` in an update.
10. **Shadow Field Injection**: `{"userId": "my_uid", "unknown_field": "hacking"}`.
11. **Spoofed Email Verification**: `{"emailVerified": true}` when `request.auth.token.email_verified` is false.
12. **Recursive List Query**: Querying `reports` without a `userId` filter.

## Test Runner Logic
The `firestore.rules.test.ts` will verify that all the above unauthorized writes return `PERMISSION_DENIED`.
