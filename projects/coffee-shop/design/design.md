# Design: Quán Hiên

**Idea:** you enter the page the way you enter the shop. Seen from above, the top of the page is the yard with the starfruit tree, then comes the veranda with its six tables, then the drinks, hours and booking form. What people remember is the tree, its fruit drawn as the star you see when a starfruit is cut across.

| Element | Choice | Why |
| --- | --- | --- |
| Yard | Yellow-green `#DDE86B` | Sunlight on a yard; used at the top and in the footer |
| Shade and text | Deep leaf `#17402D` | The shaded veranda, all text on light areas, and buttons |
| Fruit | Ripe starfruit `#FFC21F` | The stars, the veranda edge and the sample-site notice |
| Blossom | Purple-pink `#A01F66` | The color of starfruit flowers; only for error messages and focus outlines |
| Room | Near-white `#FBFDF6` | Calm background for the drinks list and the form |
| Headings | Phudu | Based on Vietnamese hand-lettered signs. It has only capital shapes, so never use it for body text. The "đ" in prices uses the body typeface to stay lowercase |
| Body | Be Vietnam Pro | Made for Vietnamese, so stacked accents stay clear |

Both typefaces are free (SIL Open Font License 1.1) and embedded in `mockup.html`, so nothing loads from another site. The lowest text contrast is 7.1:1.

## Required notice

The site is public and the shop is not real. This exact line appears twice, in dark text on fruit yellow:

> Trang mẫu: quán này không có thật, đặt bàn chỉ để thử.

1. A bar at the very top of the page, above the shop name.
2. Inside the booking panel, right above the first field. It stays visible after a booking succeeds.

Never hide it, shrink it below 16 px or make it dismissible.

## Order of sections

1. Notice bar
2. Yard: name, headline, one-sentence introduction, "Đặt bàn" button, opening hours, tree
3. Veranda: six tables, and the sentence that 6 of the 9 tables are there
4. Drinks: coffee, then the two starfruit drinks
5. Hours and address
6. Booking: what to expect, notice, form
7. Footer: name, address, phone

## Layout

- **360 px:** one column. The tree sits below the button and hangs over the veranda edge. Time and guests share a row.
- **From 600 px:** the tree moves to the right of the headline, the full menu appears, and form fields sit side by side.
- **From 900 px:** drinks sit beside hours; booking notes sit beside the form.
- **Text never touches the tree.** From 600 px, one dividing line (`--split`) sets both where the headline text must end and where the tree starts. Do not position either of them separately.
- The tree is cropped by the right edge on purpose. Only the yard clips it, so the page never scrolls sideways.
- The tree sways slowly, and stays still for visitors who ask their device for less motion.

## Form

Names, options and rules follow `contract.json`. The dashed box marked "Bản mẫu" switches between four states: empty, wrong input, no connection, booked. It is marked `data-mockup-only`; **leave it out of the real website**.

- An error sits under its field and says how to fix it. The first wrong field gets the focus.
- After a booking, the form is replaced by a summary with the name, guests, time, date and phone number.
- The browser decides how the date field looks, so it may show `mm/dd/yyyy` on a device set to English.

## Not shown

- The list of bookings is a file that opens in Excel, so it has no screen to design.
- There are no photos, because the brief has none. The drawings are illustrations, not a floor plan.
