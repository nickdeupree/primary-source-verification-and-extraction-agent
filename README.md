# TMDB Semantic Reasoner (Next.js + Watsonx)

A small Next.js + shadcn/ui prototype for a chat UI that forwards user messages to an IBM watsonx deployment and displays assistant responses. It's a semantic reasoning playground for querying text, with built-in markdown formatting and safe HTML sanitization.

> Note: current codebase uses IBM watsonx (API key + deployment URL) as the backend LLM service. The app name references a planned TMDB integration pattern, but this code is a generic semantic chat agent skeleton.

## Features

- Conversational chat UI with message history and new chat reset
- Client-side markdown rendering with `react-markdown` + `remark-gfm` + `rehype-sanitize`
- Watsonx api integration using `app/api/chat/route.ts`
- Progressive assistant response normalization (multiple possible response shapes / streaming handling)
- Shadcn UI components with responsive layout

## Tech stack

- Next.js 16 (App Router)
- React 19, TypeScript
- shadcn/ui (Card, Input, Button, ScrollArea)
- Tailwind CSS + Auto theme support
- IBM watsonx + IAM token flow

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
cd tmdb-semantic-reasoner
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

