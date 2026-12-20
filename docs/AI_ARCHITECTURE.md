# OrnaOS AI Architecture

## Current Implementation

- Next.js API routes authenticate through `getActiveSession` and call server-side Prisma helpers.
- The assistant selects from `APPROVED_AI_TOOLS`; raw SQL and arbitrary shell execution are not intentionally exposed through the tool registry.
- Tool functions use a company ID from the session context. Current Phase 1 work adds server-side module/user checks before tool execution and AI endpoints.
- AI routes now check signed module and AI-feature entitlements on reviewed assistant, voice, vision/OCR and automation paths. A missing license denies these features in production; development without a license uses a non-production bypass.
- Server-side layouts guard direct URLs for the AI Center and licensed business sections; API checks remain the security boundary for operations/data.
- Ollama supplies local text/vision operations when configured; deterministic code provides fallbacks for some tasks.
- Whisper.cpp handles local speech recognition; Tesseract.js handles local OCR.
- Gemini integration is present for voice/TTS. If configured, this is external processing and is not zero-cloud by default.
- CAD concept code generates deterministic/parametric mesh and SVG previews; it is not an unrestricted image-to-CAD or validated manufacturing system.

## Required Execution Boundary

Future AI operations should follow:

1. Authenticate user and active company membership.
2. Validate company, branch, license and per-user feature entitlements.
3. Validate tool schema, request size, and role/action permission.
4. Retrieve only authorized database records.
5. Produce a typed execution plan with evidence IDs and risk classification.
6. Run deterministic business validation.
7. Require explicit approval for gold, financial, inventory, customer-message, security and destructive operations.
8. Execute through domain services/transactions with idempotency.
9. Audit the request, evidence, approval and resulting record IDs.
10. Return verified facts separately from estimates and recommendations.

## Security Requirements / Open Work

- Treat model output, transcripts, uploaded documents and retrieved notes as untrusted input.
- Keep provider keys server-side; encrypt credentials at rest and add opt-in, cost/usage budgets and emergency pause before cloud providers are enabled.
- Add per-user permissions to the tool context; company flags alone are not authorization.
- Require feature-level licensing for text, voice, vision, automation, analytics and CAD.
- Add limits, timeouts, retry policies, request-size controls and prompt-injection evaluations.
- Avoid recording voice history unless the owner explicitly enables it; display microphone state and support deletion/retention settings.
- Never infer verified weight, purity, hallmark, gemstone authenticity, worker misconduct or legally significant financial facts from images/AI.

## Learning and Vision

The product currently uses pretrained/integrated models and deterministic logic. It does not train an LLM or a Roboflow vision model. See [MODEL_TRAINING.md](MODEL_TRAINING.md) for a data-governed future pipeline.
