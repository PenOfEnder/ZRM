# Zenith Rating Manager (ZRM) — ERS Specification & Official Brand Alignment

* **Author:** Bryan
* **Date:** 2026-11-19

## Overview

Zenith Rating Manager (ZRM) is a self-hosted academic management and institutional web platform for English Informatics Institute (Apizaco and Puebla campuses). The current repository in `Semestre 3/Praxis/ZRM` is an early prototype with 16 tables, JSONB-only grading rubrics, single-cell draft grade edits, and a warm Notion-inspired stylesheet. This effort transforms the monorepo (`pnpm` + Docker Compose) into a full implementation of the 18-entity relational specification in `ERS_ZRM_AGENT_SPEC.md` and applies the official Swiss architectural brand identity from `brand-zrm`.

Administrators manage campuses, 1:1 specialized user profiles (students, teachers, administrators), academic periods, courses, capacity-checked groups, enrollments, institutional news, and JSONB+IP audit logs. Teachers configure evaluation rubrics whose weights sum to at most 100% and capture grades in batches through a two-step verification workflow. Students check their real-time Kárdex on mobile or desktop with partial and final weighted averages and a configurable three-color academic semaphore.

## Analysis

The seven Goldfish review lenses (`egm-design`, `egm-codebase-details`, `egm-zoom-out`, `egm-comprehension`, `egm-implementation-readiness`, `egm-structural`, `egm-inventive-catalyst`) identified five structural contradictions between the prototype and the target specification and established concrete technical resolutions:

1. **English Scalable Codebase vs. Spanish ERS Contracts (`egm-inventive-catalyst`, `egm-structural`):**
   - *Contradiction:* The user requested scalable English identifiers in the codebase while satisfying the Spanish ERS requirements (`ERS_ZRM_AGENT_SPEC.md`) and keeping existing workflows (`smoke-phase2.ts`, Excel/PDF exports) functional.
   - *Resolution:* Use clean English TypeScript symbols in Drizzle ORM (`roles`, `campuses`, `users`, `students`, `teachers`, `administrators`, `sessions`, `academicPeriods`, `courses`, `groups`, `enrollments`, `evaluationItems`, `grades`, `categories`, `posts`, `postCategories`, `postLikes`, `auditLogs`, plus auxiliary tables `programs`, `gradeCorrections`, `inquiries`). In Fastify, expose both `/api/*` and `/api/v1/*` route aliases returning a unified JSON envelope (`{ ok: true, data, meta: { timestamp } }` merged with top-level keys) so both ERS contract checks and existing frontend/Excel/PDF integrations work without duplication.

2. **18-Entity Relational Schema vs. Prototype JSONB Shortcuts (`egm-codebase-details`):**
   - *Contradiction:* The prototype stores user roles as a single enum column without 1:1 profile tables and stores evaluation rubrics as a JSONB array on courses/groups, bypassing relational integrity.
   - *Resolution:* Add the missing relational tables (`roles`, `students`, `teachers`, `administrators`, `evaluation_items`) and columns (`groups.max_capacity`, `groups.schedule`, `groups.classroom`, `groups.green_threshold`, `enrollments.status`, `sessions.source_ip`, `sessions.active`, `users.last_login_at`, `posts.status`, `posts.view_count`, `posts.image_url`, `audit_logs.source_ip`). Synchronize `evaluation_items` rows with `groups.grading_items` inside database transactions so relational foreign keys and existing Excel/PDF generators stay consistent. When minimal payloads create users without 1:1 profile fields, auto-generate deterministic institutional IDs (`matricula` or `employeeNumber`) and default campus bindings inside the same transaction.

3. **Real-Time Kárdex vs. Two-Step Verification Safeguards (`egm-inventive-catalyst`, `egm-zoom-out`):**
   - *Contradiction:* Real-time Kárdex updates require grades to become visible immediately after batch capture, whereas accidental typos in a live gradebook risk exposing wrong grades to students.
   - *Resolution:* Implement a two-stage verification workflow:
     - **Stage 1 (Pre-Commit Batch Diff Modal & Verification Check):** The Sábana Digital validates inputs in `[0.00, 10.00]` in real time and previews updated averages and semaphores. Clicking Save opens a confirmation modal listing every new and modified score (`Student | Rubric Item | Previous -> New | New Average`) and requires a two-step verification confirmation before executing `PUT` batch upsert in a single PostgreSQL transaction. Confirmed batch saves immediately update the live Kárdex.
     - **Stage 2 (Post-Lock Official Publication & Admin-Approved Correction):** Once a teacher or administrator locks/publishes a group's final evaluation, direct batch edits are blocked; any subsequent score change requires a reasoned correction request (`grade_corrections`) reviewed and approved by an Administrator in a separate audited transaction.

4. **Partial vs. Final Weighted Kárdex Math & Configurable Semaphore (`egm-comprehension`):**
   - *Contradiction:* The current `average()` helper returns `null` if even one evaluation item is missing, preventing real-time progress tracking during an active term. Furthermore, the ERS defines semaphore thresholds at `8.0 / 6.0` while the brand manual cites `7.0`.
   - *Resolution:* Compute four metrics for every enrollment:
     - `evaluatedPercentage`: sum of weights of captured items (`0` to `100`).
     - `accumulatedPoints`: $\text{round}(\sum v_r \times \frac{w_r}{100}, 2)$.
     - `partialAverage`: normalized weighted average across captured items so far ($\text{round}(\frac{\sum v_r \times w_r}{\sum w_r}, 2)$).
     - `finalAverage`: populated when `evaluatedPercentage === 100` (or equals `accumulatedPoints`).
   - Store configurable semaphore thresholds per course and group (`greenThreshold` defaulting to `8.00`, `passScore` / amber threshold defaulting to `6.00`). Evaluate the semaphore against `finalAverage ?? partialAverage`:
     - **Green (`approved` / `Acreditado`):** score $\ge \text{greenThreshold}$ (`#1C8056` on `#ECFDF5`).
     - **Amber (`at_risk` / `En riesgo`):** $\text{passScore} \le \text{score} < \text{greenThreshold}$ (`#C27812` on `#FFFBEB`).
     - **Red (`failed` / `Reprobado`):** score $< \text{passScore}$ (`#B91C1C` on `#FEF2F2`).

5. **Concurrency, Acid Transactions & Brand Identity Enforcement (`egm-design`, `egm-implementation-readiness`):**
   - *Concurrency risk:* Concurrent enrollment requests can exceed `maxCapacity`, and concurrent rubric inserts can exceed `100%` weight. All enrollment and rubric mutations must lock the parent group row with `SELECT ... FOR UPDATE` inside `db.transaction(...)`.
   - *Brand system enforcement:* Replace the Notion-style `app.css` palette and `Inter` font with official `brand-zrm` tokens (`Midnight Navy #0B1F3A`, `Institutional Blue #144C8E`, `Zenith Teal #0F828C`, `Apex Cyan #1AB2BF` on dark backgrounds, `Ice Surface #F4F7FB`, `Hairline Mist #D6E2F0`, `Libre Franklin`, and `IBM Plex Mono` with `tabular-nums`) and install the vector SVGs from `brand-zrm/vectors/` into `apps/web/static/brand/`.

## Goals vs. Non-Goals

* **In-Scope Goals:**
  - Upgrade the PostgreSQL/Drizzle schema to cover all 18 ERS entities (including 1:1 `students`, `teachers`, `administrators`, `roles`, and relational `evaluation_items`) while retaining existing operational tables (`programs`, `grade_corrections`, `inquiries`).
  - Enforce transactional JSONB `before`/`after` + `sourceIp` (`inet`) audit logging across user, enrollment, rubric, grade, period, and post mutations.
  - Enforce group capacity limits (`409 Conflict` when active enrollments reach `maxCapacity`) and rubric weight limits (`422 Unprocessable Entity` when total weight exceeds `100%`).
  - Implement real-time partial and final weighted averages and configurable per-course/group semaphore thresholds (defaulting to `>= 8.0` green, `6.0-7.99` amber, `< 6.0` red).
  - Build the batch Sábana Digital editor with live `[0.00, 10.00]` validation, two-step verification modal with diff summary, post-lock correction workflow, and branded Excel/PDF exports.
  - Upgrade the institutional CMS with `draft | published | archived` states, atomic `viewCount` increments, HTML sanitization, M:N categories, and idempotent like toggles.
  - Apply the complete `brand-zrm` visual system (colors, `Libre Franklin` + `IBM Plex Mono` typography, and official SVG logos/favicon) across all public and authenticated views (`360px` mobile-first to desktop).
  - Verify with `pnpm check`, Vitest unit/integration tests, and end-to-end workflow smoke tests under Docker Compose.
* **Out-of-Scope Non-Goals:**
  - Payment processing, tuition billing, or financial invoicing (explicitly excluded by product specification).
  - External OAuth/SSO providers or third-party cloud SaaS dependencies outside self-hosted Docker Compose.

## Alternatives Weighed

* **Keep the 14-table prototype schema and only restyle the CSS:** Rejected by author: violates the ERS data model requirements (missing 1:1 student/teacher/admin profiles, relational rubrics, capacity limits, source IP auditing, and post view counts).
* **Discard existing Excel/PDF exports and post-publication grade correction workflows to match only the minimal ERS tables:** Rejected by author: keeping Excel/PDF exports and admin-reviewed grade corrections alongside real-time batch capture provides stronger academic controls and preserves working features.
* **Hardcode semaphore thresholds (`8.0` and `6.0`) in frontend components:** Rejected by author: thresholds must be configurable per course/group in the database with `8.0` and `6.0` as defaults so backend APIs, PDF/Excel reports, Sábana Digital, and Student Kárdex always agree.
* **Use Spanish identifiers for all internal TypeScript variables and functions:** Rejected by author: using English identifiers in TypeScript code while exposing `/api/v1/*` ERS route aliases keeps the codebase maintainable and scalable without breaking ERS compliance.

## Key Decisions & Staging for Next Steps

1. **Schema & Migration Layer (`apps/api/src/db/`):** Expand `schema.ts` to the full 18+3 entity model with English Drizzle symbols, check constraints, and automatic 1:1 profile synchronization.
2. **Academic Math & Audit Core (`apps/api/src/lib/`):** Upgrade `grading.ts` to return `{ evaluatedPercentage, accumulatedPoints, partialAverage, finalAverage, semaphore }` using per-course/group configurable thresholds (`greenThreshold = 8.0`, `passScore = 6.0`), and add transactional `recordAudit(tx, request, ...)` with client IP capture.
3. **API & Workflow Layer (`apps/api/src/routes/`):** Add batch grade upsert (`PUT /api/groups/:id/grades/batch` & `/api/v1/docente/grupos/:id/calificaciones`), rubric CRUD with $\sum \le 100\%$ validation, capacity-locked enrollment (`409`), 1:1 user profile fields, CMS `status` + `viewCount`, and `/api/v1/*` route aliases.
4. **Brand Identity & UI Layer (`apps/web/`):** Install `brand-zrm` SVGs and CSS tokens (`Libre Franklin`, `IBM Plex Mono`, `#0B1F3A`, `#144C8E`, `#0F828C`, `#1AB2BF`, `#F4F7FB`, `#D6E2F0`), redesign the public site, Kárdex mobile cards with semaphore badges, Sábana Digital with two-step diff confirmation modal, 1:1 user manager, and JSONB diff audit viewer.
