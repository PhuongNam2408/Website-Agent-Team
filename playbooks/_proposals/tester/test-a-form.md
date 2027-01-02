---
target: tester/test-a-form.md
reason: v1 had nothing on dates, hourly limits or the page itself, so bugs that only show near midnight, on long names or during a scroll had no test; the new version adds those and a check that each test can really fail
---
# Test a form

Use when: the website has a form and needs tests before it goes to the judge.

## 1. Form and list, against the real server on a free port

Start it with `scripts/lib/run-site.mjs` and a temporary data directory. Write one test per row:

| Send | Expect |
| --- | --- |
| Valid data | 201, and it appears in the list |
| Each required field empty, only spaces, or missing | 422, error on that field only |
| A value that is not a string (number, null, list) | 422, error on that field only |
| `bad_example` from the contract | 422 |
| The exact limits and one past them (2 and 80 characters pass, 1 and 81 do not) | 201 or 422 |
| Every option in the contract, and one that is not there | 201 or 422 |
| A phone number with spaces | 201 |
| A name starting with `=` | 201, and the CSV cell has a leading quote |
| A note with quotes, commas and line breaks | Stays in one CSV cell |
| A body that is not JSON, or one byte over the limit | 400, server still running |
| 30 submissions at the same moment | All of them are in the list |
| The list without a password, or with no password configured | 401 |
| A submission, then a restart | Still in the list |
| A submission while the data directory is gone | 500, never a false success |

## 2. Rules that depend on time

- Compute every date, in the time zone the contract names. For ordinary tests use today+2, so midnight cannot break them.
- Test the limits on a clock you control: start the server with `NODE_OPTIONS=--import=data:text/javascript;base64,...`, where the code replaces `Date` with one that reads the moment from a file.
- Try just before and after midnight, the exact hour, the end of a month and a year, and 29 February. Give the server another `TZ`.

## 3. Limits per address

- Give each test its own address, or its submissions use up the limit of the next one. Browser submissions all come from 127.0.0.1, so give a test that repeats them its own server.
- Send more than the limit at once and count exactly how many are saved. Check that it opens again after the window.

## 4. The page, at 360 px in a real browser

Use `scripts/lib/browser.mjs`. Skip with a clear reason when no browser is installed. Give the group a time limit and stop leftover servers in a final `after`: otherwise a browser that dies hangs the run. Kill the browser once to check.

- After `goto`, wait for something the page's own script sets. `goto` can return before the form exists.
- Success stays hidden until the server answers. Replace `window.fetch` in the page to control when and what it answers.
- Each server error lands on its field. A network problem shows a message and keeps what was typed.
- Submit the longest allowed name without spaces: the page must not become wider than the screen.
- When waiting for a new message, do not accept an empty one: the page clears the old message first.
- Reuse one tab in loops. Every open tab costs memory.

## 5. Bugs that come and go

1. Find what triggers it on a scratch copy of the site that still has the bug. Repeating the normal steps may never show it.
2. Vary the timing in fixed steps (for example submit 60, 70, 80... ms into a smooth scroll) instead of hoping to hit it.
3. Keep the test only if it fails on the copy every time and passes on the fixed site every time.

## 6. Before handing in

- Break a copy of the site on purpose, one rule at a time. A break that no test notices needs a test or an explanation.
- Run the whole file several times. Say what was skipped and which systems were not tried.
- Keep a test that fails because of a real bug. For every bug, write down how to reproduce it. Do not fix the code.
- Stop only the servers and browsers you started, including those left over after a script crashed.
