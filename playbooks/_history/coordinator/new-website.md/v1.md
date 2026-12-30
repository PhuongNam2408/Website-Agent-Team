# Build a new website

Use when: the user wants a website that is not in projects/ yet.

1. **Ask at most 4 questions**, only ones that change the result: who visits, what they need to do, what must be saved, who reads the data. Do not ask about technology.
2. Write `brief.md`: the original request, the answers, in scope, out of scope, and one "Done when" sentence.
   **Stop 1:** show the user this brief.
3. Send the job to `designer`. Send the mockup to `judge`. Show it to the user only after it passes.
   **Stop 2:** the user looks at the mockup in a browser.
4. Write `contract.json` **before** calling frontend and backend. Every field has a name, a label, a good example, and a bad example where one exists.
5. Send `frontend` and `backend` in parallel, then `tester`, then `judge`.
6. On FAIL, send only the FAIL rows to the agent that owns them. After 3 rounds without a PASS, stop and tell the user.
7. Send `infra` to deploy to staging.
   **Stop 3:** the user tries staging. Production only after they agree.

Skip `backend` when the website saves nothing.
