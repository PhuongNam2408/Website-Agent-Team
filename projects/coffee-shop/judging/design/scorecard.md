# FAIL: 9/10

Rubric: `playbooks/judge/design-mockup.md` (v1). Needs 8 points and every required row. The score is high enough, but one required row fails.

Work judged: `projects/coffee-shop/design/mockup.html`, opened in headless Chrome. The designer's `design.md` was not read.

| Result | Criterion | Points | Required | Evidence |
| --- | --- | --- | --- | --- |
| PASS | Five seconds at the top tells you whose it is and what it is for | 2/2 | Yes | Name, "quán cà phê nhỏ", address, hours and "Đặt bàn" are all on the first screen. [360](360-top.png), [1200](1200-top.png) |
| PASS | The main action is visible without hunting | 2/2 | Yes | "Đặt bàn" button is on the first screen: y 445 of 740 at 360 px, y 544 of 800 at 1200 px. Clicking it lands on the form section. [360](360-after-hero-button.png), [1200](1200-after-hero-button.png) |
| PASS | No sideways scrolling, body text at least 16 px at 360 px | 2/2 | Yes | Page width is 360 in a 360 px window and it cannot be scrolled sideways. Body text is 17 px; no visible text is under 16 px. [360](360-full.png) |
| PASS | Something only fits this subject | 2/2 | No | The starfruit tree seen from above, its star-shaped fruit, the six veranda tables and a "Khế" drinks group belong to this shop. [1200](1200-full.png) |
| PASS | No invented numbers, achievements or testimonials | 1/1 | Yes | All prices, hours, table counts, address and phone match `brief.md`. No reviews, awards or photos. The sample-site line has the exact wording and appears at the top and right above the form. |
| **FAIL** | Text contrast is at least 4.5:1 | 0/1 | Yes | In windows from 900 px to about 1080 px, the end of the intro sentence sits on top of the tree. Text `#17402D` on the leaf greens measures 1.80, 2.65 and 4.06 to 1. [900](900-top.png), [1024](1024-top.png) |

## How to reproduce the failure

Open the mockup in a window 1024 px wide (or 900 px, where it is worst) and read the first line under the headline. "nhà cũ, ở" runs over the leaves. Share of the sentence over leaves, by window width: 900 px 22%, 960 px 16%, 1000 px 11%, 1024 px 8%, 1080 px 2%, 1100 px and wider 0%. Below 900 px there is no overlap.

At exactly 360 px and 1200 px the row would pass: the lowest text contrast is 7.11:1, error messages included. The row does not limit itself to those widths, and 1024 px is a common tablet and small laptop width, so it is marked FAIL.

## Form states tried

| State | Result | Screenshots |
| --- | --- | --- |
| Submit empty | Five messages, each under its field; focus goes to the first one | [360](360-errors.png), [1200](1200-errors.png) |
| No network | Message under the button, entries kept | [360](360-offline.png), [1200](1200-offline.png) |
| Filled in | All values fit their fields | [360](360-filled.png), [1200](1200-filled.png) |
| Booked | Confirmation repeats name, guests, time, date and phone | [360](360-booked.png), [1200](1200-booked.png) |

Name, phone and note were typed and the buttons really clicked. Date, time and guests were set by script, so the pickers themselves were not tried.

## Observations that do not change the verdict

- The display typeface has only capital shapes, so prices read "25.000Đ" while the brief writes "25.000đ".
- Headline line spacing is tight: the accents on "NGẮM" and "KHẾ" nearly touch the line above. Still readable.
- At 360 px the top menu shows only "Đặt bàn"; drinks and hours are reached by scrolling.
- Between 600 px and 899 px the tree sits below the text and leaves a large empty area on its left.
- The date field shows `mm/dd/yyyy` here. The test browser runs in English; a Vietnamese browser was not tried.
