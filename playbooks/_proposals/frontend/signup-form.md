---
target: frontend/signup-form.md
reason: On the coffee-shop site, the old steps let five form faults through. A chosen date lost its year at some widths, an 80-letter name made the page 912 px wide, a scroll still running pushed a required line off screen after sending, errors stayed after the field was corrected, and phone links were too short to tap. The new version has a rule for each, and says how to test so that they show up.
---
# Sign-up form

Use when: the page has a form that sends data to the server.

## Build

1. Copy each field's `name` from `contract.json` exactly. Never rename or change the casing.
2. Every field has a `<label for>`. Text inside fields is at least 16 px, otherwise iPhones zoom the page. Links and buttons to tap are at least 44 px high, phone numbers included.
3. Error messages sit right under the field they are about and come from `errors.<field name>` in the server's reply. Move focus to the first bad field. Remove an error as soon as its field is right. If one field's rule depends on another (an hour that has passed depends on the day), recheck both.
4. After success, hide the form and show an element with `data-result="success"` that repeats what was sent. Give text typed by visitors `overflow-wrap: anywhere`, so a long word cannot widen the page.
5. When the network drops, keep everything the visitor typed and say what to do next. Do the same when the reply is not the JSON in the contract, such as an error page from a proxy. Ignore a second press while sending.
6. Give a date field room for a chosen date plus its icon: about 170 px at 17 px text in Chrome. When fields share a row, let the width of the form decide (`@container`), not the width of the screen. A form beside other text can be narrower on a laptop than on a tablet.
7. If a line must stay on screen after sending, scroll to it with `behavior: 'instant'` and keep `scroll-behavior: smooth` off while the form has focus. A smooth scroll still running carries on afterwards and pushes the line away.

## Check before handing in

- Open it yourself at 360 px, then measure every width from 320 to 1920 px in steps of 20, **with the date and every list filled in**. An empty field hides clipped text. Clipped text inside a field does not cause sideways scrolling either, so compare the field's width with the width its content needs.
- Send the longest values the contract allows, without spaces.
- Test with animations on as well. Turning them off makes screenshots steady but hides scroll faults. Repeat the sending step about 30 times, because such faults come and go.
- Run each measuring script once on a version that has the fault. If it finds nothing there, the script is wrong.
