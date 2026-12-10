// Danh mục filter tác động lên NGUỒN (camera idol) — dùng CHUNG cho máy chủ (tạo filter OBS,
// trả về trung tính khi dọn) và Studio (thanh trượt, xem trước WebGL).
//
// loai:  "shader_filter"  → cần plugin obs-shaderfilter, tệp trong obs-shaders/
//        "color_filter_v2" → có sẵn trong OBS, không cần cài gì
// thamSo: tham số đổi được theo keyframe (tên = tên khoá cài đặt của filter OBS).
// trungTinh: giá trị để filter "như không có" — app đặt về đây khi dọn sạch.
// coTam: dùng tâm + bán kính của một điểm khoanh (@ma, @tran…).
(function (xuat) {
  const MAU = {
    "phong-ma": {
      ten: "Phồng / sưng", nhom: "Biến dạng", loai: "shader_filter", tep: "phong-ma.shader", coTam: true, xemTruoc: 1,
      thamSo: { do_manh: { ten: "Độ phồng", min: 0, max: 1.5, buoc: 0.01 } },
      co: { do_do: { ten: "Ửng đỏ", min: 0, max: 1, buoc: 0.01, macDinh: 0.5 } },
      trungTinh: { do_manh: 0 },
    },
    lom: {
      ten: "Lõm / móp", nhom: "Biến dạng", loai: "shader_filter", tep: "lom.shader", coTam: true, xemTruoc: 2,
      thamSo: { do_manh: { ten: "Độ lõm", min: 0, max: 1, buoc: 0.01 } },
      trungTinh: { do_manh: 0 },
    },
    "xoay-xoan": {
      ten: "Xoáy", nhom: "Biến dạng", loai: "shader_filter", tep: "xoay-xoan.shader", coTam: true, xemTruoc: 3,
      thamSo: { do_manh: { ten: "Độ xoáy", min: -3, max: 3, buoc: 0.01 } },
      trungTinh: { do_manh: 0 },
    },
    song: {
      ten: "Gợn sóng", nhom: "Biến dạng", loai: "shader_filter", tep: "song.shader", coTam: true, xemTruoc: 4,
      thamSo: { do_manh: { ten: "Độ gợn", min: 0, max: 1, buoc: 0.01 } },
      trungTinh: { do_manh: 0 },
    },
    "tach-mau": {
      ten: "Tách màu (glitch)", nhom: "Màn hình", loai: "shader_filter", tep: "tach-mau.shader", xemTruoc: 5,
      thamSo: { do_manh: { ten: "Độ lệch", min: 0, max: 1, buoc: 0.01 } },
      trungTinh: { do_manh: 0 },
    },
    mo: {
      ten: "Làm mờ", nhom: "Màn hình", loai: "shader_filter", tep: "mo.shader", xemTruoc: 6,
      thamSo: { do_manh: { ten: "Độ mờ", min: 0, max: 1, buoc: 0.01 } },
      trungTinh: { do_manh: 0 },
    },
    kham: {
      ten: "Khảm (pixel)", nhom: "Màn hình", loai: "shader_filter", tep: "kham.shader", xemTruoc: 7,
      thamSo: { do_manh: { ten: "Độ vỡ hạt", min: 0, max: 1, buoc: 0.01 } },
      trungTinh: { do_manh: 0 },
    },
    "mau-sac": {
      ten: "Màu sắc", nhom: "Màu", loai: "color_filter_v2", xemTruoc: 8, coSan: true,
      thamSo: {
        brightness: { ten: "Sáng / tối", min: -1, max: 1, buoc: 0.01 },
        contrast: { ten: "Tương phản", min: -1, max: 1, buoc: 0.01 },
        saturation: { ten: "Bão hoà", min: -1, max: 2, buoc: 0.01 },
        hue_shift: { ten: "Đổi tông màu", min: -180, max: 180, buoc: 1 },
      },
      trungTinh: { brightness: 0, contrast: 0, saturation: 0, hue_shift: 0 },
    },
  };
  xuat.MAU = MAU;
})(typeof module !== "undefined" && module.exports ? module.exports : (window.MauFilter = {}));
