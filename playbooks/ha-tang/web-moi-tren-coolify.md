# Đưa website mới lên Coolify trên Raspberry Pi

Dùng khi: website lần đầu lên bản thử hoặc bản chính thức.

Tên miền, địa chỉ Coolify và sức máy chủ nằm trong `cau-hinh.json`. Chưa có file này thì báo điều phối.

**Kiểm tra trước, thiếu thì dừng và báo điều phối**

- Máy chủ còn đủ RAM và thẻ nhớ. Mọi website dùng chung một máy.
- Tunnel có route `*.<tên miền>` trỏ về `https://localhost:443`, bật Disable TLS certificate verification.
- Token GitHub (`read:packages`) và token Coolify còn hạn. Cả hai thường chỉ có hạn 30 ngày.

**Làm**

1. Image build trên GitHub Actions cho `linux/arm64`, đẩy lên GHCR. Không build trên Pi.
2. Chạy `node scripts/trien-khai.mjs --du-an <tên>` để xem trước các bước.
3. Database, nếu có: `postgres:16-alpine`. Lấy Postgres URL (internal) gắn vào `DATABASE_URL`, không dán vào file nào.
4. Cổng trong Coolify phải trùng với cổng ứng dụng nghe.
5. Gắn ổ đĩa vào thư mục dữ liệu, nếu không mỗi lần triển khai lại là mất sạch.
6. Webhook lấy từ **ứng dụng**, không phải từ database, và dùng địa chỉ HTTPS của Coolify, không dùng IP.
7. Mở địa chỉ thật, phải trả về 200. Mở lại các website cũ, chúng cũng phải còn chạy.
