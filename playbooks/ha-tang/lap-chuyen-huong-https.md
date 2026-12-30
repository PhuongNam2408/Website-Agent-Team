# Website bị lặp chuyển hướng HTTPS

Dùng khi: trình duyệt báo ERR_TOO_MANY_REDIRECTS, hoặc curl báo 307 chuyển về chính địa chỉ đó.

**Xác nhận trên Pi:**

```bash
curl -k -I http://localhost:80 -H "Host: <tên miền>"
```

Thấy `307` và `Location: https://<tên miền>/` là đúng bệnh này.

**Nguyên nhân:** tunnel gửi vào `http://localhost:80`, còn ứng dụng trong Coolify bật chuyển HTTP sang HTTPS. Yêu cầu bị đẩy ra ngoài rồi quay lại đúng chỗ cũ.

**Chọn một cách:**

1. Đổi route của tunnel sang `https://localhost:443`, bật Disable TLS certificate verification. Nên dùng, vì áp dụng cho mọi website.
2. Tắt Redirect HTTP to HTTPS trong mục Domains của ứng dụng.

Chạy lại lệnh curl, phải ra 200.
