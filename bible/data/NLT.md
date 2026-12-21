# New Living Translation access

The New Living Translation stays out of the translation picker until its licensed text source is ready. The code-protected endpoint keeps NLT content out of the public app bundle and offline cache. NLT sharing opens behind the same access code.

## Configure on the server

- Apply `supabase/migrations/20261215010000_bible_nlt_access.sql` in the Supabase project used for NLT. The migration provides the server-only code-attempt counter.
- Upload the authorized text as `nlt.json` in the **private** `bible-licensed` Supabase Storage bucket. Use the same book → chapter → verse-number → text structure as [WEB](web.json). Keep the publisher's text, verse numbering, and attribution.
- Set `BIBLE_NLT_SUPABASE_URL` to the Supabase project URL and `BIBLE_NLT_SUPABASE_KEY` to its server-only Supabase secret or legacy service-role key.
- Set `BIBLE_NLT_ACCESS_CODE` to the four digits shared with authorized readers. Leading zeros are supported. Set `BIBLE_NLT_SESSION_SECRET` to an independent random secret of at least 32 characters. Keep all values in server environment settings.
- After verifying that the licensed endpoint serves the correct text behind the code, set `nltAvailable` in [scripture.mjs](../scripture.mjs) to `true` and increment the service worker cache version.

The reader asks for a code when it lacks a valid session. Sessions expire after eight hours, and changing the code or session secret invalidates issued sessions.
