# Security and release checklist
- [x] Dependency-free runtime, local-only binding, loopback Host allowlist, cross-origin denial and CSP.
- [x] Request size, audio duration/format, language, text length and consent validated server-side.
- [x] Server-only key, no request content logging, no retry or top-up, quota/payment errors disable.
- [x] Mock provider shape and failure tests, actual local HTTP endpoint tests.
- [ ] Verify organizer free credit and key before any real request. Confirm that no overages can be charged.
- [ ] Test actual microphone/file entry points in a browser with an installed compatible Chromium.
- [ ] Validate two directions on consented synthetic recordings, manually check times/names and output.
- [ ] Only when release is authorized: public source sans credentials/audio, reviewer-friendly demo evidence, live link if zero-cost and properly secured.
- [ ] Follow final official contest rules and submission form. No final submission yet.

The optional speech endpoint shares request limits and fail-closed behavior; target language is allowlisted, reviewed text capped at 300 characters, and base64 audio bounded and RIFF/WAVE header-checked. No auto-upload, audio persistence, or user-voice cloning. Editing or clearing the output discards prior generated speech.
