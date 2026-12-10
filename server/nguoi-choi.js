// Bộ lọc "Người chơi" của luật kích hoạt (10-11-2026).
//
// Mỗi luật có thêm cột trigger_rules.nguoi_choi:
//   ''            → tất cả người chơi (mặc định — luật cũ giữ nguyên hành vi)
//   'tim-doi'     → chỉ người có huy hiệu tim đội cấp ≥ 1
//   'super-fan'   → chỉ Super Fan
//   'user:a,b'    → chỉ các @ID TikTok liệt kê (không '@', chữ thường)
//
// Dữ liệu người tặng đi trong evt.meta do browser-connection.js điền:
// uniqueId, capTimDoi, superFan. Thiếu dữ liệu thì coi như KHÔNG đạt (luật lọc
// người là để chặn — mở cửa vì thiếu tin là sai ý người dùng).

const LOAI = ["", "tim-doi", "super-fan", "user"];

// Tách ô nhập @ID: dấu phẩy, chấm phẩy, xuống dòng, khoảng trắng; bỏ '@', chữ thường.
function tachId(chu) {
  return [
    ...new Set(
      String(chu ?? "")
        .split(/[\s,;]+/)
        .map((s) => s.trim().replace(/^@+/, "").toLowerCase())
        .filter(Boolean)
    ),
  ];
}

// Chuẩn hoá giá trị lưu DB. Trả null khi không hợp lệ (route báo lỗi).
function chuanNguoiChoi(giaTri) {
  if (giaTri === undefined || giaTri === null) return "";
  const s = String(giaTri).trim();
  if (!s) return "";
  if (s === "tim-doi" || s === "super-fan") return s;
  if (s.startsWith("user:")) {
    const ds = tachId(s.slice(5));
    return ds.length ? `user:${ds.join(",")}` : null;
  }
  return null;
}

// Mô tả lỗi cho route; null = hợp lệ.
function loiNguoiChoi(giaTri) {
  if (giaTri === undefined || giaTri === null || giaTri === "") return null;
  const s = String(giaTri).trim();
  if (s.startsWith("user:") && !tachId(s.slice(5)).length) return "Chọn \"Theo user\" thì phải nhập ít nhất một @ID TikTok";
  return chuanNguoiChoi(s) === null ? "Người chơi không hợp lệ" : null;
}

// Luật có cho sự kiện này qua không. Bắn thử (meta.thu) luôn qua; luật like
// theo ngưỡng tổng tim CẢ PHÒNG không gắn với một người nên không lọc.
function khopNguoiChoi(rule, evt) {
  const loc = String(rule?.nguoi_choi || "").trim();
  if (!loc) return true;
  const meta = evt?.meta || {};
  if (meta.thu) return true;
  if (rule.event_type === "like") return true;
  if (loc === "tim-doi") return (Number(meta.capTimDoi) || 0) >= 1;
  if (loc === "super-fan") return Boolean(meta.superFan);
  if (loc.startsWith("user:")) {
    const id = String(meta.uniqueId || "").replace(/^@+/, "").toLowerCase();
    if (!id) return false;
    return loc.slice(5).split(",").includes(id);
  }
  // Giá trị lạ (bản sau thêm loại mới rồi quay về bản cũ): chặn cho chắc.
  return false;
}

module.exports = { LOAI, tachId, chuanNguoiChoi, loiNguoiChoi, khopNguoiChoi };
