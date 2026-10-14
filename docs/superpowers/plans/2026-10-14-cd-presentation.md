# CD Presentation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a complete interactive 3D CD presentation with three data-driven chapters and a physically coherent animated jewel-case swap.

**Architecture:** Typed content data and a guarded Zustand store drive independent HTML presentation and WebGL scene layers. React Three Fiber builds all geometry procedurally, while a single GSAP timeline owns transition poses and releases the store lock on completion.

**Tech Stack:** React, TypeScript, Vite, React Three Fiber, Drei, Three.js, GSAP, Zustand, Tailwind CSS, Vitest, Testing Library

**Spec:** `docs/superpowers/specs/2026-10-14-cd-presentation-design.md`

## Global Constraints

- Use the exact requested frontend stack and local replaceable assets.
- Keep all narrative content readable without WebGL.
- Animate one swap at a time and honor reduced motion.
- Support pointer, keyboard and fullscreen interaction.
- Keep the result responsive and free of runtime errors.

## Review Focus

- Repeated selections during an active swap remain ignored.
- Section navigation wraps at both ends for every chapter.
- Reduced motion changes discs without delayed content or stale animation state.
- WebGL failure leaves chapter content and controls usable.
- Narrow screens keep primary controls visible and text readable.

---

### Task 1: Content Model and Interaction State

**Files:** Create `src/content/chapters.ts`, `src/store/presentationStore.ts`, `src/lib/navigation.ts`, and their tests.

**Interfaces:** Produces `chapters`, `usePresentationStore`, `wrapIndex`, and `keyboardIntent` for later UI and scene tasks.

- [ ] Write tests for three complete chapters, wrapped navigation, selection locking, transition completion and reduced-motion changes.
- [ ] Run tests and confirm they fail because modules are absent.
- [ ] Implement the typed data, helpers and Zustand actions.
- [ ] Run the focused tests and full suite.

### Task 2: Semantic Presentation Interface

**Files:** Create `src/App.tsx`, `src/components/*`, `src/hooks/*`, `src/styles.css`, and SVG artwork under `public/artwork`.

**Interfaces:** Consumes the Task 1 store and data; produces semantic controls, chapter content and the `SceneStage` host boundary.

- [ ] Write integration tests for visible chapter content, disc/section controls and keyboard navigation with the scene mocked.
- [ ] Run them and confirm failure from missing UI.
- [ ] Implement the editorial responsive interface, fullscreen control and reduced-motion hook.
- [ ] Run the focused tests and full suite.

### Task 3: Procedural 3D Case and Disc Swap

**Files:** Create `src/scene/SceneStage.tsx`, `JewelCase.tsx`, `Disc.tsx`, `SceneRig.tsx`, and `useDiscTransition.ts`.

**Interfaces:** Consumes Task 1 state and chapter artwork; provides the persistent 3D scene used by Task 2.

- [ ] Write tests for deterministic transition phase calculation and reduced-motion duration.
- [ ] Run them and confirm failure from missing choreography helpers.
- [ ] Build the transparent case, hinge, tray, spindle, reflective discs, lighting and GSAP timeline.
- [ ] Run the focused tests, full suite and production build.

### Task 4: Browser Acceptance and Polish

**Files:** Modify the smallest relevant UI or scene files if browser checks reveal defects.

**Interfaces:** Validates the integrated application at desktop and mobile widths.

- [ ] Start the development server and inspect the rendered page in a browser.
- [ ] Exercise disc selection, keyboard navigation, fullscreen control, responsive layout and reduced-motion behavior.
- [ ] Fix observed defects through a failing regression test where programmatic; otherwise verify visually.
- [ ] Run tests, type checking and production build as the final gate.
