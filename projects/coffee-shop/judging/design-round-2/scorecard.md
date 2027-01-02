# Scorecard: coffee-shop design mockup, round 2

- Work judged: `projects/coffee-shop/design/mockup.html`
- Rubric: `playbooks/judge/design-mockup.md` (needs 8 points and every required row)
- Judged on: 2027-01-02, Google Chrome headless, screenshots at 360 px and 1200 px
- **Verdict: PASS, 10/10.** No FAIL or BLOCKED rows.

| Criterion | Points | Required | Verdict | Evidence |
| --- | --- | --- | --- | --- |
| Five seconds at the top tells you whose it is and what it is for | 2/2 | Yes | PASS | `360-top.png`, `1200-top.png`: name "Quán Hiên", headline, one sentence saying it is a small coffee shop with its address, booking button and opening hours, all without scrolling |
| The main thing to do is visible without hunting | 2/2 | Yes | PASS | The "Đặt bàn" button sits at y 469-523 on a 360x740 screen and y 560-614 on 1200x800. Clicking it lands on the form: `360-after-hero-button.png`, `1200-after-hero-button.png` |
| No sideways scrolling, body text at least 16 px at 360 px | 2/2 | Yes | PASS | `scrollWidth` equals the window width at 320, 360, 390, 599, 600, 768, 899, 900, 1024, 1200, 1440 and 1920 px. Body text is 17 px at 360 px; no text on the page is below 16 px, including the error, offline and booked states |
| Something only fits this subject | 2/2 | No | PASS | `1200-full.png`: starfruit tree seen from above with star-shaped fruit, reaching over a row of exactly six veranda tables; the star marks the "Khế" drinks |
| No invented numbers, achievements or testimonials | 1/1 | Yes | PASS | Every number on the page was compared with `brief.md`: 9 and 6 tables, 7:00-22:00, 7:00-21:00, 15 minutes, six prices, address, phone. No reviews, awards or photos. The required sample-site line is at the top and right above the form |
| Text contrast is at least 4.5:1 | 1/1 | Yes | PASS | Computed from text and background colours. Lowest pair is 7.11:1 (error text on the form panel); the sample-site line is 7.19:1 |

## Problems outside the rubric (they do not change the score)

1. **On a phone, the booked message hides the sample-site line.** At 360 px, fill in the form and press "Đặt bàn". The page settles with the heading "Quán đã nhận yêu cầu đặt bàn" flush against the top edge (y 0) and the line "Trang mẫu..." scrolled out of view (y -91 to -22). See `360-booked-settled.png`. At 1200 px both are visible.
2. **Error messages stay after the field is corrected.** Submit with phone `12345`, then type `0901 234 567`: the red border and message remain until the next submit. See `360-filled.png`, where every field is valid and still marked wrong.
3. **No menu links to drinks or hours below 600 px.** Only "Đặt bàn" is shown, so phone visitors reach those sections by scrolling. See `360-top.png`.
4. **Phone-number links are short to tap.** 33 px high in the hours section and 27 px in the footer at 360 px.

## Also tried

- Empty submit: five messages, focus moves to the first wrong field (`360-errors.png`, `1200-errors.png`).
- Valid submit: confirmation repeats name, guests, time, date and phone (`360-booked.png`, `1200-booked.png`). "Đặt bàn khác" returns an empty form.
- Offline state (`360-offline.png`, `1200-offline.png`).
- Time options 07:00-21:00, guests 1-8 and the 30-day date range match `contract.json`.
- No JavaScript errors at any width.

## Limits of this check

- Date, time and guests were set by script; name, phone and note were entered as text input and buttons were clicked with the mouse.
- The date field shows `mm/dd/yyyy` because the test browser is set to English. Not checked on a browser set to Vietnamese or on a real phone.
- The mockup sends and saves nothing, so this says nothing about real bookings.
