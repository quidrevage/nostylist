# NoStylist — AI personal stylist & digital wardrobe

*Your wardrobe. Your style. Infinite combinations.*

NoStylist digitises the clothes you own and composes outfits from **only those pieces** — for the weather, the occasion and your style. Plan looks on a calendar, track what you wear, and chat with a stylist that knows your closet.

## Stack

- Next.js 16 (App Router, `src/proxy.ts` for auth session refresh), React 19, TypeScript
- Tailwind CSS v4 + shadcn/ui (Base UI primitives), Lucide icons, Inter + Instrument Serif
- Supabase: Auth, Postgres with Row Level Security, private Storage bucket
- AI via server-side routes and a provider abstraction (`src/lib/ai/provider.ts`) — Gemini by default, any OpenAI-compatible API supported
- Weather: Open-Meteo (no key required)
- React Hook Form + Zod

## Setup

1. `npm install`
2. Copy `.env.example` → `.env.local` and fill in the values.
3. Apply the database schema: run `supabase/migrations/0001_init.sql` in the Supabase SQL editor (or `supabase db push`). It creates all tables, indexes, RLS policies, the private `wardrobe` storage bucket and helper functions.
4. Supabase Auth settings (Dashboard → Authentication):
   - **URL configuration**: add `http://localhost:3000/auth/callback` (and your production URL) to the redirect allow-list.
   - **Email confirmation** is on by default. The built-in mailer is rate-limited (a few emails per hour) — for real use configure custom SMTP, or disable "Confirm email" while developing.
   - **Google sign-in** (optional): enable the Google provider, then set `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH=true`.
5. `npm run dev` → http://localhost:3000

If the Supabase variables are missing the app shows a `/setup` page instead of failing.

## Core flow

Sign up → onboarding (city, language, styles, occasions, colours — all optional) → upload clothing photos → AI recognises category, colours, pattern, season, formality → review & save → **Outfit Studio** generates outfits from your real items → save → plan on the **Calendar** → mark as worn (updates wear counts for every piece).

## Architecture notes

| Area | Where |
| --- | --- |
| AI provider abstraction, retries, model fallback, JSON repair | `src/lib/ai/provider.ts` |
| AI services (analysis, generation, replace, adjust, style advice, insights, chat) | `src/lib/ai/services.ts` |
| Prompt templates | `src/lib/ai/prompts.ts` |
| Compact wardrobe context + ID validation | `src/lib/ai/context.ts` |
| API routes (auth + rate limit + friendly errors) | `src/app/api/**` |
| Data queries with signed image URLs | `src/lib/data/queries.ts`, `src/lib/images.ts` |

**ID safety.** Items are sent to the model under short aliases (`i1`, `i2`…) instead of UUIDs. Every returned reference is mapped back and validated against the user's actual inventory; unknown references are dropped, and outfits that end up incomplete are discarded. If nothing valid remains, the user sees an honest message — never a fabricated outfit.

**Images.** Photos are compressed client-side to WebP (1400px + 480px thumbnail) and stored in a private bucket under `<user-id>/…`. Pages use short-lived signed URLs.

**Security.** All AI and weather calls run server-side; keys never reach the browser. RLS on every table restricts rows to their owner; storage policies restrict objects to the owner's folder. AI endpoints are rate-limited per user (`ai_usage` table). Account deletion removes photos and calls `delete_my_account()` (security-definer, only ever deletes the caller).

## Scripts

- `npm run dev` — development server
- `npm run build` — production build
- `npm run lint` — ESLint
