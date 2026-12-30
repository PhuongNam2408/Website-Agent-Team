# Test a form

Use when: the website has a form and needs tests before it goes to the judge.

Write one test per row, against the real server on a free port:

| Send | Expect |
| --- | --- |
| Valid data | 201, and it appears in the list |
| Each field left empty | 422, error on that field only |
| `bad_example` from the contract | 422 |
| A phone number with spaces | 201 |
| A name starting with `=` | 201, and the CSV cell has a leading quote |
| A body that is not JSON | 400, server still running |
| The list without a password | 401 |

For every bug, write down how to reproduce it. Do not fix the code.
