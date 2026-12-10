const form = document.getElementById("login-form");
const passwordInput = document.getElementById("password");
const submitBtn = document.getElementById("submit");
const errorBox = document.getElementById("error");

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  errorBox.hidden = true;
  submitBtn.disabled = true;
  submitBtn.textContent = "Đang kiểm tra...";

  try {
    const res = await fetch("/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: passwordInput.value }),
    });

    if (res.ok) {
      // Chỉ nhận đường dẫn nội bộ, tránh bị chuyển hướng sang trang ngoài qua
      // tham số ?next=
      const next = new URLSearchParams(location.search).get("next");
      const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/admin/";
      location.replace(safeNext);
      return;
    }

    const body = await res.json().catch(() => null);
    showError(body?.error ?? "Đăng nhập thất bại");
    passwordInput.select();
  } catch {
    showError("Không kết nối được tới server");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Đăng nhập";
  }
});
