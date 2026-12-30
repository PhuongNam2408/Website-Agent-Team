# PASS: 10/10

Rubric: Website with a form that saves data. Needs 9 points and every required item.

| Result | Criterion | Points | Evidence |
| --- | --- | --- | --- |
| PASS | The home page opens | 1/1 | The home page returned 200. |
| PASS | No JavaScript errors | 1/1 | No errors. |
| PASS | Form field names match the contract | 1/1 | All 4 field names match. |
| PASS | Fill in the form, submit it, and find it in the list | 3/3 | The page confirmed it and the list contains the row just sent. [screenshot](form-result.png) |
| PASS | Bad input is rejected with an error message | 1/1 | Rejected, with an error message. [screenshot](form-bad-input.png) |
| PASS | Data survives a restart | 1/1 | The row is still there after a server restart. |
| PASS | The submission list needs a password | 1/1 | Without a password the list returns 401. |
| PASS | No sideways scrolling on a 360 px screen | 1/1 | Fits 360 px. [screenshot](phone.png) |
| PASS | Every field has a label and text of at least 16 px (optional) | 1/1 | Every field has a label and text of at least 16 px. |
