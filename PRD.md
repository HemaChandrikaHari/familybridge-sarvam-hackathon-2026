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
