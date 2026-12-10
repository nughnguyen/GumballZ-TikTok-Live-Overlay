# Khung vinh danh — thả khung mới vào đây

Mỗi khung là MỘT thư mục con, tên thư mục = mã khung (chữ thường, không dấu, gạch nối):

```
public/vinh-danh/khung/rong-vang/
  khung.json
  khung.webm        (WebM có kênh alpha — chuyển động; hoặc .png / .webp / .gif tĩnh / động)
  xem-truoc.png     (tuỳ chọn — ảnh nhỏ cho ô chọn khung trong app)
```

`khung.json`:

```json
{
  "ten": "Rồng Vàng",
  "anh": "khung.webm",
  "xemTruoc": "xem-truoc.png",
  "rong": 512,
  "cao": 512,
  "lo": { "cx": 256, "cy": 266, "r": 145 },
  "mau": "vang"
}
```

- `rong` × `cao`: cỡ điểm ảnh của file khung.
- `lo`: ô tròn chứa avatar (tâm `cx`, `cy`, bán kính `r`, cùng hệ điểm ảnh). Avatar nằm DƯỚI khung, nên phần giữa khung phải trong suốt.
- `mau`: màu bảng tên + dòng dưới — `vang`, `bac`, `dong`, `hong`.

Không cần sửa mã: server đọc thư mục này mỗi lần trang cài / trang OBS hỏi danh sách khung (`server/vinh-danh.js` → `dsKhung()`).
