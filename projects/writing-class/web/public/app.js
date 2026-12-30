const form = document.querySelector('form');
const done = document.querySelector('.done');

function showErrors(errors) {
  for (const el of form.elements) {
    if (!el.name) continue;
    const message = errors[el.name] ?? '';
    const slot = document.getElementById(`error-${el.name}`);
    slot.textContent = message;
    if (message) { el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', slot.id); }
    else { el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); }
  }
  document.getElementById('error-general').textContent = errors._general ?? '';
  form.querySelector('[aria-invalid="true"]')?.focus();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = form.querySelector('button');
  const data = Object.fromEntries(new FormData(form));
  button.disabled = true;
  showErrors({});
  try {
    const res = await fetch('/api/signups', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
    const result = await res.json();
    if (!result.ok) return showErrors(result.errors);
    done.textContent = `${data.student_name} is booked. We will call ${data.parent_phone} to confirm the lesson.`;
    form.hidden = true;
    done.hidden = false;
  } catch {
    showErrors({ _general: 'Not sent because the connection dropped. Check your network and try again. What you typed is still here.' });
  } finally {
    button.disabled = false;
  }
});
