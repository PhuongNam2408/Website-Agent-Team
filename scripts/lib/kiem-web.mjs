// Các phép kiểm tra mà thang điểm có thể gọi. Mỗi phép trả về:
//   { dat: true|false, ly_do }   hoặc ném lỗi có ma = 'THIEU' khi không đủ điều kiện để chấm (BLOCKED).
import { join } from 'node:path';

const thieu = (ly_do) => { throw Object.assign(new Error(ly_do), { ma: 'THIEU' }); };
const css = (ten) => `[name="${ten}"]`;

async function danhSach(c, coMatKhau = true) {
  const r = await fetch(c.web.url + c.giaoKeo.quan_tri.danh_sach.split(' ')[1], coMatKhau ? { headers: { authorization: 'Basic ' + Buffer.from('co:' + c.matKhau).toString('base64') } } : {});
  return { ma: r.status, chu: await r.text() };
}

async function dien(trang, o, giaTri) {
  if (o.chon) {
    return trang.chay(`(()=>{const e=document.querySelector(${JSON.stringify(css(o.ten))});if(!e)throw new Error('Không thấy ô ${o.ten}');e.value=${JSON.stringify(giaTri)};e.dispatchEvent(new Event('change',{bubbles:true}));if(e.value!==${JSON.stringify(giaTri)})throw new Error('Ô ${o.ten} không có lựa chọn ${giaTri}')})()`);
  }
  return trang.go(css(o.ten), giaTri);
}

const HIEN = `(e)=>!!e&&!e.hidden&&e.getClientRects().length>0`;

export const KIEM = {
  async 'tra-ve-200'(c) {
    const r = await fetch(c.web.url);
    return { dat: r.status === 200, ly_do: `Trang chủ trả về mã ${r.status}.` };
  },

  async 'khong-loi-console'(c) {
    const t = await c.trang();
    return { dat: t.loi.length === 0, ly_do: t.loi.length ? `Có ${t.loi.length} lỗi: ${t.loi[0]}` : 'Không có lỗi.' };
  },

  async 'khop-giao-keo'(c) {
    const t = await c.trang();
    const co = await t.chay(`[...document.querySelectorAll('form [name]')].map(e=>e.name)`);
    const can = c.giaoKeo.form.o.map((o) => o.ten);
    const thieuO = can.filter((x) => !co.includes(x)), thuaO = co.filter((x) => !can.includes(x));
    const cau = [thieuO.length && `thiếu ${thieuO.join(', ')}`, thuaO.length && `thừa ${thuaO.join(', ')}`].filter(Boolean).join('; ');
    return { dat: !cau, ly_do: cau ? `Form ${cau}.` : `Đủ ${can.length} ô, đúng tên.` };
  },

  async 'gui-form'(c) {
    const t = await c.trang();
    const { o } = c.giaoKeo.form;
    // Tên riêng cho mỗi lượt chấm, để chắc chắn dòng tìm thấy là dòng vừa gửi.
    const ten = `${o.find((x) => x.ten === 'ho_ten').vi_du} ${c.luot}`;
    try {
      for (const x of o) await dien(t, x, x.ten === 'ho_ten' ? ten : x.vi_du);
      await t.chup(join(c.ra, 'form-da-dien.png'));
      await t.bam('form [type=submit]');
    } catch (e) {
      await t.chup(join(c.ra, 'form-ket-qua.png'));
      return { dat: false, ly_do: `Không điền hoặc gửi được form: ${e.message.split('\n')[0].replace(/^Error: /, '')}.`, anh: 'form-ket-qua.png' };
    }
    const thay = await t.choDen(`(${HIEN})(document.querySelector('[data-ket-qua="thanh-cong"]'))`);
    await t.chup(join(c.ra, 'form-ket-qua.png'));
    const ds = await danhSach(c);
    const luu = ds.chu.includes(ten);
    if (luu) c.daGui = ten;
    if (thay && luu) return { dat: true, ly_do: 'Trang báo thành công và danh sách có đúng dòng vừa gửi.', anh: 'form-ket-qua.png' };
    return { dat: false, ly_do: thay ? 'Trang báo thành công nhưng danh sách không có dòng vừa gửi.' : luu ? 'Dữ liệu đã lưu nhưng trang không báo thành công.' : 'Bấm gửi nhưng không báo thành công, cũng không lưu.', anh: 'form-ket-qua.png' };
  },

  async 'chan-so-sai'(c) {
    const t = await c.trang();
    const { o } = c.giaoKeo.form;
    const sai = o.find((x) => x.vi_du_sai);
    if (!sai) thieu('Bản giao kèo không có vi_du_sai để thử.');
    const truoc = (await danhSach(c)).chu;
    try {
      for (const x of o) await dien(t, x, x === sai ? x.vi_du_sai : x.vi_du);
      await t.bam('form [type=submit]');
    } catch (e) { return { dat: false, ly_do: `Không thử được: ${e.message.split('\n')[0].replace(/^Error: /, '')}.` }; }
    const bao = await t.choDen(`[...document.querySelectorAll('.loi')].some(e=>e.textContent.trim()&&(${HIEN})(e))`, 3000);
    await t.chup(join(c.ra, 'form-so-sai.png'));
    const luu = (await danhSach(c)).chu !== truoc;
    return { dat: bao && !luu, ly_do: luu ? 'Số sai vẫn được lưu.' : bao ? 'Bị chặn và có câu báo lỗi.' : 'Bị chặn nhưng không có câu báo lỗi nào.', anh: 'form-so-sai.png' };
  },

  async 'giu-du-lieu'(c) {
    if (!c.daGui) thieu('Chưa có đăng ký nào gửi được, nên không có gì để kiểm tra.');
    await c.khoiDongLai();
    const con = (await danhSach(c)).chu.includes(c.daGui);
    return { dat: con, ly_do: con ? 'Khởi động lại máy chủ, dòng đăng ký vẫn còn.' : 'Khởi động lại thì mất dữ liệu.' };
  },

  async 'khoa-quan-tri'(c) {
    const { ma, chu } = await danhSach(c, false);
    const dat = [401, 403].includes(ma) && !(c.daGui && chu.includes(c.daGui));
    return { dat, ly_do: `Không có mật khẩu thì trả về mã ${ma}.` };
  },

  async 'vua-dien-thoai'(c, tc) {
    const t = await c.trang(tc.rong);
    const { cuon, rong, thu } = await t.chay(`({cuon:document.documentElement.scrollWidth,rong:document.documentElement.clientWidth,thu:[...document.body.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>document.documentElement.clientWidth+1).slice(0,3).map(e=>e.tagName.toLowerCase()+(e.className?'.'+String(e.className).split(' ')[0]:''))})`);
    await t.chup(join(c.ra, 'dien-thoai.png'), true);
    const dat = cuon <= Math.max(rong, tc.rong);
    return { dat, ly_do: dat ? `Vừa khít ${tc.rong} px.` : `Trang rộng ${cuon} px, tràn ở: ${thu.join(', ')}.`, anh: 'dien-thoai.png' };
  },

  async 'co-nhan'(c) {
    const t = await c.trang();
    const loi = await t.chay(`[...document.querySelectorAll('form input,form select,form textarea')].flatMap(e=>{const l=[];if(!e.labels?.length&&!e.getAttribute('aria-label'))l.push(e.name+' thiếu nhãn');if(parseFloat(getComputedStyle(e).fontSize)<16)l.push(e.name+' chữ nhỏ hơn 16 px');return l})`);
    return { dat: loi.length === 0, ly_do: loi.length ? loi.join('; ') + '.' : 'Đủ nhãn, chữ đủ lớn.' };
  },
};
