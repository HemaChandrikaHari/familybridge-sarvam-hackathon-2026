# PRD — FamilyBridge
## Problem
Cross-language families may have difficulty interpreting short voice notes. Real-time calls demand simultaneous availability; short asynchronous notes reduce coordination friction.
## Goal
Accept a Telugu or Hindi voice note under 30 seconds, preview locally, request transcription only after consent, allow source review, translate on request to the opposite language, review and copy/download. Two clearly labeled local examples support cost-free demonstrations.
## Acceptance
- Both sample directions show source and translated captions without making external requests.
- Changing source caption invalidates previous translation; no stale text is implicitly shared.
- Live mode is explicitly gated by verified free credit and a server-only key; no request without consent.
- Audio server validates bounded canonical WAV; JSON/text inputs and languages are validated.
- App never sends a message automatically or persists transcripts.
## Out of scope
Real-time phone calls, account sync, voice cloning, long uploads, paid resources, multilingual expansion beyond two tested UI paths.

Dec 25 improvement: optional synthetic spoken playback/download of the reviewed translated caption, separately consented and short-capped. Essential for family members who prefer listening to reading.

## Reviewer stability acceptance (Dec 28 candidate; production unchanged)
- A delayed or malformed provider response must not keep the reviewer waiting indefinitely, retry, or release a reserved request.
- A delayed database reservation or failed/absent quota record must fail closed and make no provider call. Public fictional examples remain usable independently of this quota.
- A slow or oversized incoming request is rejected before quota reservation.
- Reviewer status must reflect the newest unlock/lock attempt. A stale successful status response must never reopen a changed or locked session.
- A timed-out status request disables cloud actions and leaves local interactions usable. Fictional/synthetic sample actions must not refresh unrelated quota status.
- No requirement change to the existing 30 lifetime provider requests, consent gates, source/target checks, or protected review URL.
