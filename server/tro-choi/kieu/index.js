// Sổ KIỂU trò chơi (GumballZ Live, 18-11-2026). Mỗi kiểu là một tệp trong thư mục này; thêm trò mới = thêm một tệp +
// một dòng vào DS bên dưới. Mọi kiểu dùng chung: đồng hồ (dong-ho.js), quà từ luồng sự kiện của GumballZ Live (quan-ly.js nhanSuKien / nhanComboBuoc), hiệu
// ứng (cảnh OBS + bộ FX của GumballZ Studio) lúc mở màn – trong lúc đếm – hết giờ, lớp phủ OBS, trang cài /tro-choi-admin (quan-ly.js).
//
// Hợp đồng một kiểu:
//   id, ten, bieuTuong, moTa          chữ hiện ở màn "Tạo trò chơi"
//   macDinh() → cfg                   cấu hình riêng của kiểu (phần `rieng` của một trò)
//   lamSach(p, cu) → cfg              lọc cấu hình gửi lên (không tin giao diện)
//   nhanQua(ctx, qua)                 có quà (dạng chuẩn: quan-ly.js chuanQua). Dùng ctx để điều khiển màn.
//   khiHet?(ctx)                      (tuỳ chọn) đồng hồ vừa về 0, trước khi màn khép
//   hienThi(cfg, duLieu) → {luat, them}
//        luat: [{ anh, chu, loai: "cong"|"tru"|"" }] — dải "quà nào làm gì" cho người xem trên lớp phủ
//        them: dữ liệu riêng cho bộ vẽ của kiểu trên lớp phủ (window.GumballZTroChoi.dangKy trong public/tro-choi/), có thể null
//   veLopPhu?                         tên bộ vẽ thêm trên lớp phủ (mặc định chỉ có đồng hồ chung)
//
// ctx (bộ quản lý đưa vào, xem quan-ly.js taoCtx):
//   cfg            cấu hình riêng của kiểu
//   dangChay()     màn đang chạy?
//   conLaiMs()
//   moMan(giay, info)    mở màn mới với số giây đó (info: {nguoi, avatar, qua, anh, soMon, nguon})
//   doiGio(giay, info)   cộng (âm = trừ) — đang nghỉ thì không làm gì; về 0 là hết màn
//   ketThuc(lyDo)
//   duLieu         object riêng của MỘT màn (mở màn mới là object mới) — kiểu tự cất điểm đội, v.v.
//   khopQua(ds, qua) → phần tử đầu tiên của ds ({maQua, ten, …}) khớp món quà: theo mã, rồi theo tên
//   baoDoi()       vẽ lại lớp phủ (sau khi kiểu tự sửa duLieu)
const DS = [require("./cong-tru-gio")];

const theoId = new Map(DS.map((k) => [k.id, k]));

module.exports = {
  ds: () => DS,
  lay: (id) => theoId.get(id) || null,
  tomTat: () => DS.map(({ id, ten, bieuTuong, moTa }) => ({ id, ten, bieuTuong, moTa })),
};
