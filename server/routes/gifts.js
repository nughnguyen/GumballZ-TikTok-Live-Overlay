const express = require("express");
const { gifts } = require("../models");
const TEN_GOC = require("../ten-qua-goc.json");
const TEN_VIET = require("../ten-qua-viet.json");

const router = express.Router();

// 10-11-2026 (chủ: "tên các phần quà thay bằng tên tiếng Việt hết, cả trong tất cả các bảng chọn quà"): `name` là tên
// tiếng Việt chính thức của TikTok khi có (ten-qua-viet.json), kho máy này lưu tên gì cũng vậy. `ten_khac` giữ các tên
// cũ (tên trong kho máy này, tên gốc tiếng Anh) để trang nào tra quà theo TÊN của luật / thiết lập cũ ("Rose") vẫn
// tìm ra đúng món. Không đổi gì trong database.
router.get("/", (_req, res) => {
  res.json(
    gifts.list().map((g) => {
      const id = String(g.id);
      const viet = TEN_VIET[id];
      if (!viet) return g;
      const khac = [...new Set([g.name, TEN_GOC[id]].filter((t) => t && t !== viet))];
      return { ...g, name: viet, ...(khac.length ? { ten_khac: khac } : {}) };
    })
  );
});

module.exports = router;
