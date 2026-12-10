// Tương thích với bản CŨ (trước khi đổi tên thành GumballZ Live).
//
// ĐÂY LÀ FILE DUY NHẤT trong repo còn được phép chứa các định danh cũ dưới
// đây. Chúng KHÔNG phải là brand của app nữa — chúng chỉ là những giá trị mà
// một bản cũ đã cài trên máy người dùng đang dùng, nên bản mới vẫn phải nhận
// diện được để (a) nhường cổng 4000 khi bản cũ giữ chỗ, (b) dọn mục tự chạy
// của bản cũ trong registry khi nâng cấp. Xoá file này = mất khả năng nhận
// diện bản cũ; khi nào không còn máy nào chạy bản cũ nữa thì xoá hẳn.
//
//   - Endpoint giữ chỗ cũ: /__hts/song và /__hts/nhuong (xem server/giu-cho.js
//     và server/index.js — xacDinhChuCong dò cả hai endpoint).
//   - app "htslive": giá trị JSON mà bản cũ trả trên /__hts/song.
//   - Tên exe cũ: HTSLive.exe và HuuTichSop Live.exe (xem
//     electron/main.js — chuyenMucTuChayCu dò registry theo tên này).
//
// Không dùng các hằng này ở bất kỳ chỗ nào khác. Mọi brand, biến, hàm, env
// và định dạng mới đều dùng tiền tố GumballZ / gumballz.
"use strict";

module.exports = Object.freeze({
  // Đường dẫn endpoint giữ chỗ của bản cũ (giữ chỗ trả { app: "giu-cho" }).
  DUONG_SONG_CU: "/__hts/song",
  DUONG_NHUONG_CU: "/__hts/nhuong",
  // Giá trị app mà bản cũ trả khi đang chạy thật.
  APP_CU: "htslive",
  // Giá trị app mà tiến trình giữ chỗ (mới hay cũ) trả.
  APP_GIU_CHO: "giu-cho",
  // Tên exe cũ, dùng để dò mục tự chạy trong registry Windows.
  EXE_CU: ["HTSLive.exe", "HuuTichSop Live.exe"],
});
