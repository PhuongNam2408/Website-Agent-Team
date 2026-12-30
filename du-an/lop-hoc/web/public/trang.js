const form = document.querySelector('form');
const xong = document.querySelector('.xong');

function baoLoi(loi) {
  for (const o of form.elements) {
    if (!o.name) continue;
    const cau = loi[o.name] ?? '';
    const cho = document.getElementById(`loi-${o.name}`);
    cho.textContent = cau;
    if (cau) { o.setAttribute('aria-invalid', 'true'); o.setAttribute('aria-describedby', cho.id); }
    else { o.removeAttribute('aria-invalid'); o.removeAttribute('aria-describedby'); }
  }
  document.getElementById('loi-chung').textContent = loi._chung ?? '';
  form.querySelector('[aria-invalid="true"]')?.focus();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const nut = form.querySelector('button');
  const duLieu = Object.fromEntries(new FormData(form));
  nut.disabled = true;
  baoLoi({});
  try {
    const tra = await fetch('/api/dang-ky', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(duLieu) });
    const kq = await tra.json();
    if (!kq.ok) return baoLoi(kq.loi);
    xong.textContent = `Đã đăng ký cho ${duLieu.ho_ten}. Cô sẽ gọi số ${duLieu.so_dien_thoai} để xác nhận buổi học.`;
    form.hidden = true;
    xong.hidden = false;
  } catch {
    baoLoi({ _chung: 'Chưa gửi được vì mất kết nối. Kiểm tra mạng rồi bấm lại, thông tin vẫn còn nguyên.' });
  } finally {
    nut.disabled = false;
  }
});
