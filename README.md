# RECLAIM – AI Campus Lost & Found Recovery System

RECLAIM is a campus lost-and-found recovery platform built for **The Lost & Found Detective**. It combines server-side Gemini visual feature extraction, explainable lost/found matching, zero-leak private ownership verification, and campus administrator claim review backed by Firebase Firestore.

## Core Capabilities

- **Campus Recovery Dashboard**: Live counters for Total Lost Items, Total Found Items, Potential Matches, and Recovered Items, plus a searchable, filterable campus registry.
- **Report Lost & Report Found Forms**: Photo upload with automatic server-side Gemini (`gemini-4-hydrogen`) vision analysis extracting category, color, brand, and distinguishing features. If Gemini is unavailable, manual reporting continues seamlessly.
- **Automated Match Scoring**: Pairs lost and found items with transparent match percentages and explicit matching reasons across category, color, brand, visual traits, campus zone, and date.
- **Private Ownership Verification**: Owners store secret proof-of-ownership details in a strictly isolated Firestore subcollection (`items/{itemId}/private/ownership`) that claimants can never read. Claimants only see the verification questions.
- **Admin Claim Review**: Authorized campus admins compare claimant answers side-by-side against sealed owner records with a keyword alignment helper, and move items through `Pending → Verification → Approved → Recovered` (or `Rejected`, returning the item to `Pending`).
- **Preloaded Demo Dataset**: Includes matching black Hydro Flask water bottles and matching sets of Yale campus keys with navy lanyards and blue RFID fobs.

## Architecture & Security

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide icons.
- **Backend**: Express (`server.ts`) hosting Vite in development, `/api/analyze-image` (server-side `@google/genai`), and `/api/uploads` with MIME/magic-byte validation and path-confinement checks.
- **Persistence & Auth**: Firebase Authentication (Google Sign-In) and Cloud Firestore with hardened security rules (`firestore.rules`) validated via `@firebase/eslint-plugin-security-rules`.
- **No Secret Leakage**: `GEMINI_API_KEY` stays strictly server-side; private ownership answers are isolated behind Firestore owner/admin rules.

## Commands

```bash
# Development server (Express + Vite on port 3000)
npm run dev

# Production build
npm run build

# Run unit, API, and security-rules tests
npm test

# Type-check codebase
npm run lint

# Lint Firestore security rules
npm run lint:rules
```
