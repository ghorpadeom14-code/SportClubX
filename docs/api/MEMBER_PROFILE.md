# Member self-service profile

Use `GET /api/v1/member/profile/` to read the current authenticated Member profile. Use `PATCH /api/v1/member/profile/` with a JSON object containing only the fields to edit. Both return the same profile object with status 200. Django uses the authenticated user for lookup. Bearer JWT and Django session authentication follow the existing rules, including CSRF for session-based PATCH.

| Response field | JSON type | Writable |
| --- | --- | --- |
| `id`, `memberNo`, `userId` | string | |
| `firstName`, `lastName` | string | Yes. Trimmed, nonempty when sent, up to 150 characters each. Legacy accounts can return empty names. |
| `displayName` | string | Yes. Trimmed, nonempty, up to 120 characters. |
| `email` | string | |
| `phone` | string | Yes. Empty to clear, otherwise 7–15 digits with optional leading plus and formatting spaces, dashes, or parentheses. Up to 32 characters overall. |
| `dateOfBirth` | date string `YYYY-MM-DD` or null | Yes. No future dates. |
| `gender`, `address` | string | Yes. Optional, up to 40 and 300 characters respectively. Empty to clear. |
| `status`, `isActive` | Member status string, boolean | |
| `dateJoined`, `lastLogin` | ISO 8601 strings, `lastLogin` can be null | |
| `roles` | array of `"member"` and optionally `"admin"` | |
| `googleLinked` | boolean | |
| `pictureUrl` | trusted HTTPS URL or null | |
| `currentMembership` | object or null | |

The membership object includes `id`, `planVersionId`, `planCode`, `planName`, `effectiveStatus`, `startsAt`, `endsAt`, and `includedBenefits` (array of strings). A term must cover the current time and have active or scheduled status. The resulting effective status is `ACTIVE`. Where terms overlap, the latest start takes precedence.

Use initials when `pictureUrl` is null or loading the image fails. Verified Google claims can fill missing first and last names and an empty picture reference. Accepted picture references are limited to `https://lh3.googleusercontent.com`. The server does not fetch the image. Profile uploads are deferred.

Read-only keys are ignored on PATCH for compatibility. Validation failures use the existing 422 field-error envelope. Guests receive 401, and authenticated accounts that fail the existing Member permission receive 403. The Admin member directory keeps its existing summary response.
