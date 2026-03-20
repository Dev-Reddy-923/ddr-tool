# Supabase DDR Reviews Setup

This project stores review history in Supabase (Postgres) table: `public.ddr_reviews`.

## Required Vercel/Runtime env vars
- `SUPABASE_URL` (string) - your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` (string) - service role key for server-side writes/reads

Optional:
- `OPENAI_API_KEY` - if set, the `/api/ddr/generate-email` route will use OpenAI; otherwise it falls back to template-only email.
- `OPENAI_MODEL` - optional model name for OpenAI chat completion (defaults to `gpt-5.2` in code).

## SQL
Run the SQL from `./supabase-ddr-reviews.sql` in the Supabase SQL editor.

