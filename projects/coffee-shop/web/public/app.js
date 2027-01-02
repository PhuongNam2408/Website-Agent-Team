// Booking form of the Quán Hiên page. Field names, path and replies follow ../../contract.json.
const PHONE = '0900 000 000';
const OFFLINE = `Chưa gửi được. Bạn kiểm tra mạng rồi bấm lại, hoặc gọi ${PHONE}.`;
const SERVER_DOWN = `Quán chưa nhận được đặt bàn. Bạn thử lại sau ít phút, hoặc gọi ${PHONE}.`;
const TIMEOUT_MS = 20_000;
const NAMES = ['customer_name', 'phone', 'date', 'time', 'guests', 'note'];

const form = document.querySelector('form');
const f = form.elements;
const button = form.querySelector('button[type="submit"]');
const notice = document.querySelector('.panel .sample');
const done = document.querySelector('[data-result="success"]');
const errorOf = (name) => document.getElementById(`error-${name}`);

// ---------- Dates in Hanoi, whatever the visitor's device is set to ----------

const dayInHanoi = (plus) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(Date.now() + plus * 864e5));
const hourInHanoi = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));

function limitDates() {
  f.date.min = dayInHanoi(0);
  f.date.max = dayInHanoi(30);
}

// ---------- Checking before sending. The server checks again and has the last word. ----------

function check() {
  limitDates(); // The page may have been open since yesterday.
  const e = {};
  const name = [...f.customer_name.value.normalize('NFC').replace(/\s+/g, ' ').trim()];
  if (name.length < 2 || name.length > 80) e.customer_name = 'Bạn nhập tên, từ 2 đến 80 ký tự.';
  if (!/^0\d{9}$/.test(f.phone.value.replace(/[\s.-]/g, ''))) e.phone = 'Số điện thoại cần đủ 10 chữ số và bắt đầu bằng 0.';
  if (!f.date.value) e.date = 'Bạn chọn ngày đến.';
  else if (f.date.value < f.date.min || f.date.value > f.date.max) e.date = 'Bạn chọn ngày từ hôm nay đến 30 ngày tới.';
  if (!f.time.value) e.time = 'Bạn chọn giờ đến.';
  else if (f.date.value === f.date.min) {
    const hour = hourInHanoi();
    if (hour >= 21) e.time = 'Hôm nay quán đã hết giờ nhận đặt bàn, bạn chọn ngày khác.';
    else if (parseInt(f.time.value, 10) <= hour) e.time = 'Giờ này đã qua, bạn chọn giờ muộn hơn.';
  }
  if (!f.guests.value) e.guests = 'Bạn chọn số khách.';
  if ([...f.note.value.normalize('NFC').trim()].length > 300) e.note = 'Ghi chú dài tối đa 300 ký tự.';
  return e;
}

// ---------- Showing errors ----------

function showError(name, message = '') {
  errorOf(name).textContent = message;
  if (message) f[name].setAttribute('aria-invalid', 'true');
  else f[name].removeAttribute('aria-invalid');
}

// Shows every error and moves to the first wrong field. Returns true when there was at least one.
function showErrors(errors) {
  for (const name of NAMES) showError(name, errors[name]);
  errorOf('general').textContent = errors._general ?? '';
  const first = NAMES.find((name) => errors[name]);
  if (first) f[first].focus();
  return Boolean(first || errors._general);
}

// An error goes away as soon as its field is right. Fields without an error are left alone while typing.
function recheck(event) {
  const changed = event.target.name;
  // Whether an hour has passed depends on the day, so changing the day also rechecks the hour.
  const affected = changed === 'date' ? ['date', 'time'] : [changed];
  const wrong = affected.filter((name) => NAMES.includes(name) && f[name].hasAttribute('aria-invalid'));
  if (!wrong.length) return;
  const errors = check();
  for (const name of wrong) showError(name, errors[name]);
}

// ---------- Sending ----------

// Returns null when the booking is saved, otherwise the errors to show.
async function send(booking) {
  let response;
  try {
    response = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(booking),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { _general: OFFLINE };
  }
  // Something between the visitor and the server may answer with a page that is not JSON.
  const reply = await response.json().catch(() => null);
  if (response.status === 201 && reply?.ok === true) return null;
  const errors = reply?.errors ?? {};
  const known = [...NAMES, '_general'].some((name) => errors[name]);
  return known ? errors : { _general: SERVER_DOWN };
}

function showBooked(booking) {
  const [y, m, d] = booking.date.split('-');
  const phone = booking.phone.trim().replace(/\s+/g, '\u00a0');
  document.getElementById('summary').textContent = `${booking.customer_name.trim()}, ${booking.guests} khách, ${Number(booking.time.slice(0, 2))}:00 ngày ${d}/${m}/${y}. Quán sẽ gọi số ${phone} để xác nhận.`;
  form.hidden = true;
  done.hidden = false;
  done.focus({ preventScroll: true });
  // The sample-site line must stay on screen, so it is placed last and wins on small screens.
  done.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  notice.scrollIntoView({ block: 'nearest', behavior: 'instant' });
}

let sending = false;
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (sending || showErrors(check())) return;

  const booking = Object.fromEntries(NAMES.map((name) => [name, f[name].value]));
  const label = button.textContent;
  sending = true;
  button.setAttribute('aria-disabled', 'true');
  button.textContent = 'Đang gửi...';
  const errors = await send(booking);
  sending = false;
  button.removeAttribute('aria-disabled');
  button.textContent = label;

  if (errors) showErrors(errors);
  else showBooked(booking);
});

form.addEventListener('input', recheck);
form.addEventListener('change', recheck);

document.getElementById('again').addEventListener('click', () => {
  form.reset();
  showErrors({});
  limitDates();
  done.hidden = true;
  form.hidden = false;
  f.customer_name.focus();
});

limitDates();
