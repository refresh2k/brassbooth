# Run J — Booth Crystals & Herbs: the dropdown always keeps all 20 remedies

Repo: /home/refresh/horoscope (The Brass Booth). Live: https://local-sky-horoscope.web.app
One item from James's Nov 22 night playtest, on top of Run I (which is live: #ch-select has a label above it and a blank first option).

## The change
In the Crystals & Herbs view, typing a situation currently narrows the #ch-select dropdown to only the remedies the Situation feature recommends. James's ruling: the dropdown must ALWAYS contain the full list — the blank first option plus all 20 remedies — whether or not a situation has been typed.

- The Situation suggestions keep working exactly as they do now (typing a situation shows its recommended remedies/cards).
- Suggestions must never add or remove options from #ch-select. Whatever code rebuilds or filters the select's options from the suggestion results is the thing to change: the select's option list becomes constant (blank + 20).
- Picking a remedy from the dropdown works exactly as now, including right after typing a situation. If the current code auto-selects or highlights a suggestion inside the dropdown, keep any harmless highlight, but the full list stays.

## Finish
- Add or update a test proving that after a situation is typed and suggestions are shown, #ch-select still offers the blank option plus all 20 remedies. Run the full suite and report the count.
- Commit with a clear message. Deploy with the project-local Firebase CLI (node_modules/.bin/firebase) from the project dir.
- Verify the live bundle hash matches the local dist build, and report: test count, commit hash, live bundle filename.
- Do NOT create or reschedule any cron jobs or follow-up work.
