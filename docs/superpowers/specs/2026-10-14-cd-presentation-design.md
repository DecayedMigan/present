# CD Presentation Design

## Intent

Build a polished, runnable narrative presentation around a persistent 3D jewel case. The three discs are chapters rather than slide decks: changing a disc changes the editorial story, and each chapter has independently navigable sections.

## Experience

The visual direction is a nocturnal record archive: warm paper typography floats over a charcoal room, while a transparent jewel case sits under soft gallery lighting. Each disc has original, replaceable placeholder artwork with a distinct palette: botanical violet for 兰花草, harbor orange for 鹿港小镇, and rain-washed blue for 乡愁.

Desktop uses a two-column composition with the 3D object fixed on the right and narrative content on the left. Small screens stack the scene above the readable content. The selector remains available at the bottom. WebGL is decorative and all titles, descriptions, sections, navigation and controls remain standard HTML.

## Interaction

Selecting a different disc runs one GSAP sequence: open the lid, lift and move the current disc, bring the requested disc into position, seat it on the spindle, then close the lid. The requested chapter becomes active during insertion so the content change feels tied to the physical exchange. Selection is locked until the sequence completes.

Arrow Left and Arrow Right move through chapter sections. Arrow Up and Arrow Down move between discs. Number keys 1–3 select a disc, F toggles fullscreen, and Escape exits fullscreen through the browser. Reduced-motion users receive an immediate disc change with stable scene poses and no long transitions.

## Architecture

`src/content` owns typed chapter data and replaceable artwork paths. `src/store` owns disc, section, animation and requested-disc state. `src/scene` owns React Three Fiber objects and the GSAP transition choreography. `src/components` owns semantic presentation controls and narrative content. The scene reads state but content never depends on WebGL.

## Constraints

- React, TypeScript, Vite, React Three Fiber, Drei, GSAP, Zustand and Tailwind CSS.
- Procedural jewel case and discs; no external 3D model.
- Original local SVG placeholder artwork with stable file paths.
- Three chapters with at least four sections each.
- Responsive, keyboard operable, fullscreen capable, and reduced-motion aware.
- No broken assets or runtime console errors.

## Builder Calls

- Use local system fonts plus serif display fallbacks to avoid remote font dependency.
- Keep the camera fixed enough for presentation use; subtle pointer parallax adds depth without orbit controls.
- Use mesh transmission only on the case shell and simpler transparent physical materials for smaller plastic parts to balance realism and runtime cost.
