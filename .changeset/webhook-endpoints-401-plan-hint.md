---
"@anthonyhagi/kit-node-sdk": patch
---

Soften the generic 401 error message, since Kit also returns 401 when the account's plan lacks a feature, and add a plan hint for `kit.webhookEndpoints` requests, which return 401 on free Kit plans. Status codes, `ApiError` types, and `details` are unchanged. Document the paid-plan requirement for webhook endpoints.
