# Sign-up form

Use when: the page has a form that sends data to the server.

1. Copy each field's `name` from `contract.json` exactly. Never rename or change the casing.
2. Every field has a `<label for>`. Text inside fields is at least 16 px, otherwise iPhones zoom the page.
3. Error messages sit right under the field they are about and come from `errors.<field name>` in the server's reply. Move focus to the first bad field.
4. After success, hide the form and show an element with `data-result="success"` that repeats what was sent.
5. When the network drops, keep everything the visitor typed and say what to do next.
6. Open it yourself at 360 px before handing it in.
