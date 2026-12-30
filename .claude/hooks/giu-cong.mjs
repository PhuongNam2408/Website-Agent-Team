// Hook PreToolUse: chặn agent ghi ra ngoài phần của mình, và chặn mọi đường sửa thẳng playbook đang dùng.
// Chỉ canh hai thư mục du-an/ và playbooks/; các file khác theo quyền thường của Claude Code.
import { readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const DAY = dirname(fileURLToPath(import.meta.url));

export const khop = (mau, duong) => new RegExp('^' + mau.split('**').map((p) => p.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*') + '$').test(duong);

export function xet(vao, goc, quyen) {
  const ai = vao.agent_type ? String(vao.agent_type).split(':').pop() : 'dieu-phoi';
  const nhap = vao.tool_input ?? {};

  if (vao.tool_name === 'Bash' || vao.tool_name === 'PowerShell') {
    const lenh = String(nhap.command ?? '');
    if (vao.agent_type && /playbook(\.mjs)?\s+(--\s+)?(duyet|quay-lai|tu-choi|ghi-nhan-ban-dau)\b/.test(lenh)) return `Lệnh này cần người dùng đồng ý. Agent ${ai} hãy báo lại cho điều phối.`;
    if (vao.agent_type && /trien-khai\.mjs\b.*--that\b/.test(lenh) && ai !== 'ha-tang') return 'Chỉ agent ha-tang được triển khai.';
    // Không thể bắt hết mọi cách ghi bằng lệnh; lệnh "playbook kiem-tra" sẽ phát hiện phần lọt qua đây.
    if (/playbooks[\\/](?!_de-xuat)/.test(lenh) && /(>|\btee\b|\bsed\s+-i|\bcp\b|\bmv\b|\brm\b|\bdel\b|Set-Content|Out-File|Copy-Item|Move-Item|Remove-Item|writeFile)/.test(lenh)) return 'Không sửa playbook đang dùng bằng lệnh. Ghi đề xuất vào playbooks/_de-xuat/<tên agent>/ rồi chạy cổng duyệt.';
    return null;
  }

  const file = nhap.file_path ?? nhap.notebook_path;
  if (!file) return null;
  const tuyetDoi = isAbsolute(file) ? file : resolve(vao.cwd ?? goc, file);
  const duong = relative(goc, tuyetDoi).split(sep).join('/');

  if (duong.startsWith('playbooks/')) {
    if (duong.startsWith(`playbooks/_de-xuat/${ai}/`)) return null;
    return `Playbook đang dùng không sửa thẳng được. Agent ${ai} hãy ghi đề xuất vào playbooks/_de-xuat/${ai}/, rồi agent chấm sẽ xét.`;
  }
  if (duong.startsWith('du-an/')) {
    const duoc = quyen[ai];
    if (!duoc) return `Agent ${ai} không có phần việc nào trong du-an/.`;
    // Dockerfile nằm trong web/ nhưng là phần của hạ tầng.
    const cuaNguoiKhac = Object.entries(quyen).find(([t, m]) => t !== ai && Array.isArray(m) && m.some((x) => !x.includes('*/web/*') && khop(x, duong)));
    if (!duoc.some((m) => khop(m, duong)) || cuaNguoiKhac) return `File ${duong} không thuộc phần của ${ai}${cuaNguoiKhac ? `, mà của ${cuaNguoiKhac[0]}` : ''}. Được ghi: ${duoc.join(', ')}. Cần đổi file này thì báo điều phối.`;
  }
  return null;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    let chu = '';
    for await (const d of process.stdin) chu += d;
    const lyDo = xet(JSON.parse(chu), process.env.CLAUDE_PROJECT_DIR ?? resolve(DAY, '../..'), JSON.parse(readFileSync(join(DAY, 'quyen.json'), 'utf8')));
    if (lyDo) { process.stderr.write(lyDo + '\n'); process.exit(2); }
  } catch (e) {
    process.stderr.write('Hook giữ cổng gặp lỗi nên chặn cho an toàn: ' + e.message + '\n');
    process.exit(2);
  }
}
