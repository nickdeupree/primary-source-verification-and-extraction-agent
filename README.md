# Primary Source Verification and Extraction Agent (Next.js + Watsonx)

An AI agent that accepts a topic or technology input and tries to find and extract a primary source answer with evidence. This app demonstrates a flow for validating claims against source text, marking verified results with `Primary Source Verified:`, and surfacing details from the LLM.

> This project’s API path targets IBM watsonx via environment-backed IAM credentials. It uses a simple inference pipeline, plus client-side markdown rendering and sanitization.

## Features

- User query input for topic/technology primary source extraction
- Chat UI with message history and reset support
- Response source detection and normalized assistant output (`Primary Source Verified:`)
- Client rendering with `react-markdown`, `remark-gfm`, and `rehype-sanitize`
- Backend Watsonx interaction in `app/api/chat/route.ts`
- Robust response parsing (JSON + SSE fallback for varying watsonx payloads)

## Tech stack

- Next.js 16 (App Router)
- React 19, TypeScript
- shadcn/ui components (Card, Input, Button, ScrollArea)
- Tailwind CSS
- IBM watsonx + IAM token retrieval flow

## Requirements

- Node.js 20+ (recommended)
- npm (or yarn/pnpm)
- IBM Cloud Watsonx API key

## Environment variables

Create a `.env.local` in project root with:

```bash
WATSONX_API_KEY="ApiKey-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
```

Supported env var names:
- `WATSONX_API_KEY`
- `WATSONX_APIKEY`
- `API_KEY`

## Quick start

```bash
cd primary-source-verification-and-extraction-agent
npm install
npm run dev
```

Open http://localhost:3000 and start chatting.

## App behavior

- User enters a message and submits; the conversation is posted to `/api/chat`.
- API route obtains IBM IAM token, then calls watsonx deployment endpoint in `SCORING_URL`.
- It attempts to parse JSON and fallback to SSE-format parsing.
- The first assistant output is extracted and returned as `message`.
- Client formats assistant text with optional source detection (`Primary Source Verified:`) and adds `**About:**` prefix.

## Build / lint / typecheck

```bash
npm run build
npm run lint
npm run typecheck
npm run format
```

## Customization

- Change deployment endpoint in `app/api/chat/route.ts` (`SCORING_URL`).
- Add domain-specific system prompt handling in `POST` body before sending to watsonx.
- Connect to TMDB metadata by replacing/augmenting `messages` with cached TMDB vector search results in future.

## Troubleshooting

- `Missing WATSONX_API_KEY`: set env var correctly and restart server
- IBM IAM `BXNIM0415E`: invalid/revoked key, use another key or region
- JSON parse error: check `SCORING_URL` and watsonx deployment config

## Notes

This repository is intended as a foundation for building a semantic agent; for production use, add:

- authentication
- usage limits and request validation
- error-level telemetry
- robust prompt engineering and histories
- ingest + vector store (TMDB metadata / embeddings)

