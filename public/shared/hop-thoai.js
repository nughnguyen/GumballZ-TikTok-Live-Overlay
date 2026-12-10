// Hai hộp thoại thay cho alert() và confirm() của trình duyệt.
//
// Vì sao không dùng đồ có sẵn: alert()/confirm() là hộp thoại của HỆ ĐIỀU HÀNH.
// Chúng khoá cứng cả cửa sổ cho tới khi có người bấm OK — mà máy đang live thì
// OBS chiếm hết màn hình, cái hộp đó rơi ra sau lưng OBS (hoặc sang màn hình
// phụ) và người dùng không hề thấy nó. Triệu chứng họ báo ngày 23-09-2026: tải
// một hiệu ứng từ cửa hàng xong (chỗ duy nhất báo thành công bằng alert) rồi
// bấm Thêm luật thì "app đứng", không sửa được tên nữa.
//
// Hai hàm dưới đây vẽ bằng chính DOM của trang: không khoá cửa sổ, không nấp
// sau OBS, và mang đúng màu của app.
//
//   thongBao(chu, kieu)              — một dòng ở góc, tự tắt
//   await hoiDialog(chu, nutOk, do)  — hỏi Có/Không, trả về true/false
//
// prompt() thì đã có bản riêng ở từng trang (promptDialog) vì Electron KHÔNG
// hỗ trợ prompt() — gọi nó là ném lỗi thẳng.

// Báo một dòng cho người dùng, KHÔNG khoá cửa sổ.
//
// Nằm ở góc dưới phải, tự tắt sau vài giây, bấm vào thì tắt ngay. Lỗi thì ở lại
// lâu hơn và mang viền đỏ — một câu báo lỗi trôi mất trước khi người ta kịp đọc
// cũng vô dụng như không báo.
window.thongBao = function (chu, kieu = "thuong") {
  let kho = document.getElementById("kho-thong-bao");
  if (!kho) {
    kho = document.createElement("div");
    kho.id = "kho-thong-bao";
    kho.className = "fixed bottom-4 right-4 z-[120] flex flex-col items-end gap-2";
    kho.style.pointerEvents = "none";
    document.body.appendChild(kho);
  }

  const o = document.createElement("div");
  o.className = "card card-pad fade-in max-w-sm text-sm";
  o.style.padding = "10px 14px";
  o.style.pointerEvents = "auto";
  o.style.cursor = "pointer";
  o.style.whiteSpace = "pre-wrap";
  o.style.boxShadow = "var(--shadow-lift)";
  if (kieu === "loi") o.style.borderColor = "var(--danger)";
  if (kieu === "xong") o.style.borderColor = "var(--ok)";
  o.textContent = String(chu);
  kho.appendChild(o);
  window.chotHoatAnhVao?.(o);

  const tat = () => {
    clearTimeout(hen);
    o.remove();
  };
  o.addEventListener("click", tat);
  const hen = setTimeout(tat, kieu === "loi" ? 9000 : 4500);
}

// Hỏi Có/Không, trả về Promise. Thay cho confirm() của trình duyệt, cùng lý do.
// Giữ xuống dòng của câu hỏi: mấy lời cảnh báo trước khi ghi đè thiết lập là
// một danh sách, không phải một dòng.
window.hoiDialog = function (chu, nutOk = "Đồng ý", nguyHiem = false) {
  return new Promise((resolve) => {
    const nen = document.createElement("div");
    nen.className = "fixed inset-0 z-[110] flex items-center justify-center p-4";
    nen.style.background = "rgba(0, 0, 0, 0.55)";

    const hop = document.createElement("div");
    hop.className = "card card-pad fade-in w-96 max-w-full";
    hop.innerHTML = `
      <p class="dlg-msg mb-4 text-sm" style="color: var(--ink); white-space: pre-wrap; max-height: 60vh; overflow-y: auto"></p>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn btn-quiet btn-sm dlg-huy">Huỷ</button>
        <button type="button" class="btn btn-sm dlg-ok"></button>
      </div>`;
    nen.appendChild(hop);

    hop.querySelector(".dlg-msg").textContent = String(chu);
    const ok = hop.querySelector(".dlg-ok");
    ok.textContent = nutOk;
    ok.classList.add(nguyHiem ? "btn-danger" : "btn-primary");

    const xong = (tra) => {
      document.removeEventListener("keydown", phim);
      nen.remove();
      resolve(tra);
    };
    function phim(e) {
      if (e.key === "Escape") xong(false);
      else if (e.key === "Enter") xong(true);
    }

    hop.querySelector(".dlg-huy").addEventListener("click", () => xong(false));
    ok.addEventListener("click", () => xong(true));
    nen.addEventListener("click", (e) => {
      if (e.target === nen) xong(false);
    });
    document.addEventListener("keydown", phim);

    document.body.appendChild(nen);
    window.chotHoatAnhVao?.(nen);
    ok.focus();
  });
}
