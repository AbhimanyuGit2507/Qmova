# Customer page translations

The booking, check-in, ticket, lookup, form and kiosk pages are available in English, Afrikaans, isiZulu and Hindi.

**The Afrikaans, isiZulu and Hindi texts are a machine draft. No native speaker has checked them yet.** Have each one read by a native speaker before advertising that language.

| Language | File | Checked by a native speaker |
| --- | --- | --- |
| Afrikaans | `src/lib/i18n/af.ts` | No |
| isiZulu | `src/lib/i18n/zu.ts` | No |
| Hindi | `src/lib/i18n/hi.ts` | No |

## What to check first

- Payment and cancellation messages: a wrong word there can cost someone money or their place.
- The kiosk and the "it is your turn" messages.
- isiZulu noun prefixes next to a name or number, for example `kwa-{name}` and `abangu-{count}`.

## How it works

- The English sentence in the code is the key: `tr('Join the Queue')`. Words in `{braces}` are filled in and must stay exactly as they are.
- A sentence without a translation is shown in English.
- `tests/unit/i18n.spec.ts` fails when a sentence is missing in a language, is no longer used, or has different `{braces}`.
- Staff screens, messages sent by the server and the waiting room TV are in English only.
