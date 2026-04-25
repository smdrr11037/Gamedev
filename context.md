# Project Context: "Project NEKOJAM" - GameDev.js Jam 2026 Entry

## 1. Project Overview
You are assisting in the development of a rhythm game built for the GameDev.js Jam 2026 (Theme: "Machine"). The core gameplay revolves around mechanical processing: cat characters pull levers and hydraulic presses slam down to fabricate mechanical parts.

The project aims to complete multiple optional challenges simultaneously, most notably the **YouTube Playables Challenge** (strict size limits, fast loading, no external links) and the **GitHub Open Source Challenge**.

## 2. Tech Stack & Build Pipeline
- **Engine**: Phaser 3 
- **Language**: TypeScript (Strict mode enabled)
- **Bundler**: Vite
- **Plugin**: `vite-plugin-singlefile`
- **Audio**: Native Web Audio API (`AudioContext`)
- **Target Output**: A SINGLE, lightweight `index.html` file containing all code, CSS, and inline assets.

## 3. Strict Development Rules (CRITICAL)
- **NO External Assets**: Do NOT suggest importing `.png`, `.jpg`, `.mp3`, or `.ogg` files unless. All graphic elements are ready—small-sized PNG files in a pixel art style—and are centrally stored in the "src/image" folder. When using these images, avoid interpolation to preserve sharp edges. All audio must be synthesized procedurally using `AudioContext` (Oscillators, GainNodes).
- **Time-Based, NOT Frame-Based**: Rhythm judgment and visual interpolations MUST be driven by `audioCtx.currentTime`. Never rely on Phaser's `update(time, delta)` for rhythm mechanics, as browser frame drops will ruin the sync.
- **Type-Only Imports**: The project uses `verbatimModuleSyntax` (or `isolatedModules`). You MUST use `import type { ... }` when importing TypeScript interfaces or types to prevent Vite build errors (e.g., black screen issues).

## 4. Core Architecture
The game is highly decoupled into three main layers:

### A. Data Layer (`src/types.ts`, `src/data/level1.ts`)
- Defines the `NoteData` and `LevelData` interfaces.
- Beatmaps are stored as JSON-like arrays of notes, containing `beat` (time in beats, not seconds) and `type`.

### B. Logic Layer (`src/core/Conductor.ts`)
- **The Engine Core**. It has NO dependencies on Phaser.
- Uses Web Audio API `currentTime` to calculate `currentBeat`.
- Manages an `unjudgedNotes` queue.
- Handles hit judgments: `PERFECT` (±50ms), `GOOD` (±100ms), `BAD` (±175ms), `MISS` (auto-miss when the note passes), and `EMPTY` (hitting when no note is present, which carries no penalty).
- Enforces strict one-to-one consumption: a successful hit `shift()`s the note from the queue.

### C. Presentation Layer (`src/scenes/GameScene.ts`)
- Handles Phaser rendering and input (`keydown-SPACE`).
- Uses procedural audio synthesis (`playSynthSound`) for hit feedback and background beats.
- Positions visual notes dynamically using `Phaser.Math.Linear` based on the difference between the note's target beat and the Conductor's `currentBeat`.
- Implements "Juice" (Screen Shake, Tween animations, scale drops) based on hit results.

## 5. Current State & Next Steps
- The MVP is functioning. The `Conductor` is properly scheduling beats, the judgment queue is working (including the "empty swing" logic), and basic procedural audio is implemented.
- **Current Focus**: Replace the default visual assets with pixel-style image assets. Enhancing the visual presentation of the judgment results, implementing a procedural 8-bit Web Audio background music track synchronized with the `Conductor`, and expanding the beatmap patterns (e.g., half-beats, holds) in `level1.ts`.

## 6. AI Instructions
When providing code, adhere strictly to the existing architecture. Keep functions small. If proposing visual effects, rely on Phaser `Tweens` and basic shapes. Always prioritize execution speed and minimal bundle size.