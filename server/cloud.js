// Nói chuyện với GumballZ Cloud (mặc định: placeholder trung tính — đặt URL thật vào env CLOUD_URL).
//
// Đám mây ở đây là thứ CÓ THÌ TỐT, không phải thứ app cần để chạy. Máy chủ chết,
// mạng nhà rớt, hay người dùng chưa từng đăng nhập — buổi live vẫn phải diễn ra
// y nguyên. Nên mọi hàm trong file này đều có hạn chờ, và không chỗ nào trong
// đường chạy của hiệu ứng được phép gọi tới đây.
//
// TỪ BẢN NÀY: app không còn tài khoản đám mây nữa — bản quyền là key GumballZ
// xác minh local (server/license.js). Mọi hàm ở đây (sao lưu, cửa hàng, đồng bộ
// Donate/Chùa) đều cần một token tài khoản mà giờ không còn đường nào cấp được,
// nên chúng sẽ báo "chưa khả dụng" cho tới khi có hệ thống tài khoản GumballZ
// mới. Giữ lại code để lúc đó chỉ cần nối lại đường đăng nhập, không viết lại
// từ đầu.
//
// Cái app gửi lên chỉ là file cấu hình JSON mà routes/settings-io.js đã xuất
// được — vài chục KB. Video thì không, và sẽ không bao giờ: mỗi clip 50–60MB và
// OBS đọc thẳng từ đĩa, đó là lý do overlay không giật.
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { settings } = require("./models");
const quyenKhung = require("./quyen-khung");

const DEFAULT_BASE_URL = process.env.CLOUD_URL || "https://gumballz.example"; // placeholder trung tính (.example không phân giải)

// 15 giây: đủ cho một đường truyền tệ, mà vẫn ngắn hơn mức người dùng kịp nghĩ
// là app treo. Không có hạn chờ thì một máy chủ không trả lời sẽ giữ nút "Sao
// lưu" quay mãi mãi.
const TIMEOUT_MS = 15000;

const KEYS = {
  baseUrl: "cloud_base_url",
  token: "cloud_token",
  username: "cloud_username",
  expiresAt: "cloud_expires_at",
  lastBackupAt: "cloud_last_backup_at",
  // Partner (10-10-2026): vai trò tài khoản (user | partner | owner) và mã partner,
  // lưu để updater chọn kênh bản sớm và giao diện vẽ huy hiệu PARTNER.
  role: "tai_khoan_vai_tro",
  maPartner: "tai_khoan_ma_partner",
};

const baseUrl = () => (settings.get(KEYS.baseUrl) || DEFAULT_BASE_URL).replace(/\/+$/, "");

// Mọi đường của app đều nằm dưới /api/app — cả khi gọi thẳng website lẫn khi
// gọi qua máy chủ GumballZ, vì lớp chuyển tiếp ở fx nhận cả hai dạng và luôn
// đưa về đúng tiền tố này.
//
// Cố ý KHÔNG đoán theo tên miền: một quy tắc "nếu địa chỉ bắt đầu bằng fx thì…"
// sẽ sai ngay lần đầu chạy thử với 127.0.0.1, và sai theo kiểu 404 khó lần.
const duong = (p) => (p.startsWith("/api/") ? "/api/app" + p.slice(4) : p);
const token = () => settings.get(KEYS.token);
const isLoggedIn = () => Boolean(token());

function forget() {
  quyenKhung.reset();
  for (const key of [KEYS.token, KEYS.username, KEYS.expiresAt, KEYS.role, KEYS.maPartner]) settings.set(key, null);
}

// Lỗi mang sẵn câu tiếng Việt để hiện thẳng cho người dùng. `needLogin` cho giao
// diện biết phải mở lại ô đăng nhập thay vì chỉ báo đỏ một dòng.
function cloudError(message, extra = {}) {
  return Object.assign(new Error(message), extra);
}

// giuPhien (04-11-2026, Chùa Công Đức): việc chạy nền (gửi quà, hỏi bảng công đức) gặp 401/403 thì chỉ báo lỗi,
// KHÔNG xoá token — quyết định đăng xuất là việc của các đường người dùng bấm, không phải một nhịp nền.
async function request(path, { method = "GET", body, auth = true, giuPhien = false } = {}) {
  if (auth && !isLoggedIn()) {
    throw cloudError("Tính năng đám mây hiện chưa khả dụng — app không còn dùng tài khoản đám mây nữa.", { needLogin: true });
  }

  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (auth) headers.Authorization = `Bearer ${token()}`;

  let response;
  try {
    response = await fetch(baseUrl() + duong(path), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    // Hết giờ và mất mạng là hai chuyện khác nhau với người đang sửa: một cái
    // bảo họ chờ, một cái bảo họ đi xem lại đường truyền.
    if (error?.name === "TimeoutError") {
      throw cloudError("Máy chủ không trả lời. Thử lại sau ít phút.");
    }
    throw cloudError(`Không kết nối được tới ${baseUrl()}.`);
  }

  const data = await response.json().catch(() => ({}));

  if (auth && !giuPhien && (response.status === 401 || response.status === 403)) {
    // Chủ rút thiết bị này, khoá tài khoản, hoặc tài khoản hết hạn. Xoá token
    // ngay tại chỗ: giữ lại một cái token đã chết chỉ khiến mọi nút bấm sau đó
    // báo lỗi mà không ai hiểu vì sao.
    forget();
    // 403 là máy chủ biết rõ lý do và nói được ("tài khoản đã hết hạn") — giữ
    // nguyên câu đó. Còn 401 chỉ có nghĩa "token này không dùng được nữa", và
    // câu mặc định của máy chủ là "Chưa đăng nhập" — nói vậy với người vừa đăng
    // nhập xong thì họ chỉ biết ngồi nhìn. Tự viết lại cho đúng việc đã xảy ra.
    const message =
      response.status === 403
        ? data.error || "Tài khoản không dùng được nữa."
        : "Phiên đám mây đã hết. Tính năng đám mây hiện chưa khả dụng.";
    throw cloudError(message, { needLogin: true, status: response.status });
  }
  // Kèm status để bên gọi phân biệt được "máy chủ chưa có đường này" (404, lùi
  // về cách hỏi cũ) với "máy chủ hỏng" (không được lùi, phải báo lỗi thật).
  if (!response.ok) {
    throw cloudError(data.error || `Máy chủ trả lỗi ${response.status}.`, {
      status: response.status,
      data,
    });
  }

  return data;
}

// mp3 tiếng đọc donate (04-11-2026): web tạo giọng tiếng Việt bằng AI, trả âm thanh chứ không phải JSON.
// Hạn chờ dài hơn request() vì lần đầu web phải đọc xong cả câu. Không xoá token khi 401/403 —
// đây không phải chỗ quyết định đăng xuất, lớp phủ chỉ lùi về giọng của trình duyệt.
async function amThanh(path) {
  if (!isLoggedIn()) throw cloudError("Tính năng đám mây hiện chưa khả dụng — app không còn dùng tài khoản đám mây nữa.", { needLogin: true });
  let response;
  try {
    response = await fetch(baseUrl() + duong(path), { headers: { Authorization: `Bearer ${token()}` }, signal: AbortSignal.timeout(60000) });
  } catch {
    throw cloudError("Không tải được giọng đọc.");
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw cloudError(data.error || `Máy chủ trả lỗi ${response.status}.`, { status: response.status });
  }
  return Buffer.from(await response.arrayBuffer());
}

// --- Sao lưu và khôi phục ---------------------------------------------------

async function pushBackup(config, note) {
  const data = await request("/api/config", { method: "POST", body: { config, note } });
  settings.set(KEYS.lastBackupAt, new Date().toISOString());
  return data;
}

const listBackups = () => request("/api/config");

const fetchBackup = (id) => request(`/api/config/${Number(id)}`);

const deleteBackup = (id) => request(`/api/config/${Number(id)}`, { method: "DELETE" });

// --- Kho hiệu ứng -----------------------------------------------------------

const listStore = () => request("/api/store");

// Tải một hiệu ứng về đúng đường dẫn đã cho.
//
// Hạn chờ riêng, dài hơn hẳn: 60MB trên đường truyền nhà dân mất vài phút là
// chuyện bình thường, mà 15 giây của các lệnh gọi khác sẽ cắt ngang giữa chừng
// mỗi lần.
const DOWNLOAD_TIMEOUT_MS = 15 * 60 * 1000;

async function downloadProduct(id, targetPath, onProgress) {
  if (!isLoggedIn()) {
    throw cloudError("Tính năng đám mây hiện chưa khả dụng — app không còn dùng tài khoản đám mây nữa.", { needLogin: true });
  }

  let response;
  try {
    response = await fetch(baseUrl() + duong(`/api/store/${Number(id)}/download`), {
      headers: { Authorization: `Bearer ${token()}` },
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
  } catch (error) {
    if (error?.name === "TimeoutError") throw cloudError("Tải quá lâu, đã dừng lại.");
    throw cloudError(`Không kết nối được tới ${baseUrl()}.`);
  }

  if (response.status === 401 || response.status === 403) {
    forget();
    throw cloudError(
      response.status === 403
        ? "Tài khoản không dùng được nữa."
        : "Phiên đám mây đã hết. Tính năng đám mây hiện chưa khả dụng.",
      { needLogin: true }
    );
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw cloudError(data.error || `Máy chủ trả lỗi ${response.status}.`);
  }

  return luuFile(response, targetPath, onProgress);
}

// Ghi một phản hồi đang chảy xuống thành file, rồi mới đặt nó vào thư viện.
//
// Tách riêng vì có HAI nguồn tải đổ về đây: hiệu ứng của dịch vụ tài khoản
// (đi kèm X-Content-Digest, đối chiếu được tận sha256) và hàng mua trên web
// (tải thẳng từ R2 qua một URL ký sẵn, chỉ có Content-Length). Phần nguy hiểm
// — file cụt trông như file lành — giống hệt nhau ở cả hai, nên nó phải là
// cùng một đoạn mã, không phải hai bản chép tay.
async function luuFile(response, targetPath, onProgress, { toiDa = 0 } = {}) {
  const digestMongDoi = response.headers.get("x-content-digest");
  const soByteMongDoi = Number(response.headers.get("content-length")) || null;
  // toiDa (12-11, gói .gumballzfx của GumballZ Studio): chặn TRƯỚC theo content-length, và TRONG khi ghi theo số byte đếm
  // được (máy chủ có thể không gửi content-length, hoặc gửi sai). Bên gọi nhận lỗi có cờ quaCo.
  const quaCo = () => Object.assign(cloudError("File lớn hơn giới hạn cho phép."), { quaCo: true });
  if (toiDa > 0 && soByteMongDoi !== null && soByteMongDoi > toiDa) {
    try { await response.body?.cancel(); } catch { /* đã đóng */ }
    throw quaCo();
  }

  // Ghi ra file tạm rồi mới đổi tên. Một file video đứt giữa chừng vẫn mở được
  // và vẫn phát được mấy giây đầu — nếu để nó nằm thẳng trong thư viện thì cái
  // hỏng chỉ lộ ra giữa buổi live.
  const tempPath = `${targetPath}.dangtai`;
  const out = fs.createWriteStream(tempPath);
  const hash = crypto.createHash("sha256");
  let bytes = 0;

  // Báo tiến trình tối đa 2 lần/giây. Bắn theo từng mẩu dữ liệu thì với một
  // file 60MB là hàng nghìn lượt phát socket, đủ để làm giật chính cái giao
  // diện đang chờ nó.
  let lanBaoCuoi = 0;

  try {
    for await (const chunk of response.body) {
      bytes += chunk.length;
      if (toiDa > 0 && bytes > toiDa) throw quaCo();
      hash.update(chunk);
      if (onProgress && Date.now() - lanBaoCuoi > 500) {
        lanBaoCuoi = Date.now();
        onProgress(bytes, soByteMongDoi);
      }
      if (!out.write(chunk)) {
        await new Promise((resolve) => out.once("drain", resolve));
      }
    }
    await new Promise((resolve, reject) =>
      out.end((error) => (error ? reject(error) : resolve()))
    );
  } catch (error) {
    out.destroy();
    fs.rmSync(tempPath, { force: true });
    if (error?.quaCo) throw error;
    // Chi tiết ("terminated", ECONNRESET…) ghi vào log cho mình, không đưa ra
    // màn hình: người dùng không làm gì được với chúng, mà một câu tiếng Anh
    // lạc lõng chỉ khiến họ nghĩ app hỏng chứ không phải mạng.
    console.error("[cloud] Tải hiệu ứng thất bại:", error);
    throw cloudError("Tải bị gián đoạn giữa chừng. Hãy thử lại.");
  }

  const digest = hash.digest("hex");
  const hong =
    (soByteMongDoi !== null && bytes !== soByteMongDoi) ||
    (digestMongDoi && digest !== digestMongDoi);

  if (hong) {
    fs.rmSync(tempPath, { force: true });
    throw cloudError("File tải về không khớp với bản trên máy chủ. Hãy thử lại.");
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.renameSync(tempPath, targetPath);
  return { bytes, digest };
}

// Tải từ một URL ký sẵn — hàng mua trên web nằm ở R2 của Cloudflare, và app
// lấy thẳng từ đó chứ không qua máy chủ tài khoản.
//
// Đường này KHÔNG mang token của app: URL đã tự chứng minh quyền và chỉ sống 5
// phút. Cũng vì thế mà không có 401 để bắt — link hết hạn thì R2 trả 403 kèm
// XML, và câu trả lời đúng là xin link mới chứ không phải đăng nhập lại.
// Đứng im quá lâu (09-10-2026): một kết nối khựng giữa chừng không báo lỗi gì,
// vòng đọc cứ chờ mãi tới hạn tổng — người dùng thấy thanh % đứng yên. Không
// có byte nào mới trong DUNG_IM_MS thì cắt, để bên gọi xin link mới và thử lại.
// Hạn tổng nới ra cho gói combo vài trăm MB trên mạng chậm: đã có canh đứng im.
const DUNG_IM_MS = 30 * 1000;
const GOI_TIMEOUT_MS = 60 * 60 * 1000;

async function downloadFromUrl(url, targetPath, onProgress, { toiDa = 0 } = {}) {
  const dk = new AbortController();
  let hen = null;
  const canh = () => {
    clearTimeout(hen);
    hen = setTimeout(() => dk.abort(Object.assign(new Error("dung im"), { name: "DungIm" })), DUNG_IM_MS);
  };
  const tong = setTimeout(() => dk.abort(Object.assign(new Error("qua lau"), { name: "TimeoutError" })), GOI_TIMEOUT_MS);
  canh();
  let response;
  try {
    response = await fetch(url, { signal: dk.signal });
  } catch (error) {
    clearTimeout(hen);
    clearTimeout(tong);
    if (dk.signal.aborted) throw cloudError("Kết nối tới kho bị đứng, đang thử lại…", { dungIm: true });
    throw cloudError("Không tải được file từ kho của cửa hàng.", { dungIm: true });
  }
  if (!response.ok) {
    // Thân lỗi của R2 là XML, không phải JSON — đừng bày nó ra cho người dùng.
    console.error("[cloud] Kho cửa hàng trả lỗi", response.status, "cho", targetPath);
    throw cloudError(
      response.status === 403
        ? "Đường tải đã hết hạn. Bấm tải lại một lần nữa."
        : `Kho của cửa hàng trả lỗi ${response.status}.`
    );
  }
  try {
    return await luuFile(response, targetPath, (b, t) => {
      canh();
      onProgress?.(b, t);
    }, { toiDa });
  } catch (error) {
    // Quá cỡ không phải chuyện mạng: thử lại cũng vô ích, và phải ngắt kết nối kẻo máy chủ đổ tiếp.
    if (error?.quaCo) {
      dk.abort();
      throw error;
    }
    // Đứt giữa chừng (đứng im, mạng chớp): bên gọi được phép thử lại.
    throw Object.assign(error, { dungIm: true });
  } finally {
    clearTimeout(hen);
    clearTimeout(tong);
  }
}

// --- Cửa hàng gộp (hàng của dịch vụ tài khoản + hàng bán trên web) ----------

// Máy chủ cũ chưa có /api/cua-hang. Không lùi được về đường cũ thì người dùng
// cập nhật app xong sẽ thấy kho hiệu ứng trống trơn — trong khi thứ họ vừa mất
// vẫn nằm nguyên ở đó, chỉ là hỏi bằng một câu khác.
async function listCuaHang() {
  try {
    // hoTro=goi: app này biết giải nén gói .zip nhiều clip (combo), nên máy
    // chủ được phép đưa loại hàng đó vào danh sách. App cũ không gửi cờ này và
    // không bao giờ thấy combo — nó sẽ nhét nguyên file zip vào thư viện.
    // video-user (09-10-2026): app này có kho riêng của Vào phòng, nên nhận
    // được "Bộ video User" — app cũ thì không, kẻo cả bộ đổ vào Phát Video.
    const owner = settings.get(KEYS.token);
    const kq = await request("/api/cua-hang?hoTro=goi,video-user");
    if (owner && owner === settings.get(KEYS.token)) quyenKhung.capNhat(kq.products, owner);
    return kq;
  } catch (error) {
    if (error.needLogin || error.status !== 404) throw error;
    const { products } = await listStore();
    return {
      products: products.map((p) => ({
        id: "fx:" + p.id,
        nguon: "fx",
        title: p.title,
        description: p.description || "",
        originalName: p.originalName,
        bytes: p.bytes,
        digest: p.digest,
        gia: 0,
        mienPhi: true,
        daMua: true,
      })),
      web: { noi: false, cu: true },
    };
  }
}

// Id ở đây là chuỗi có tiền tố ("fx:12", "web:hieu-ung-abc") chứ không phải số.
// Nhờ vậy một cái id không bao giờ trỏ nhầm sang kho bên kia, kể cả khi hai bên
// tình cờ có cùng một con số.
const soCuaFx = (id) => Number(String(id).replace(/^fx:/, ""));

const datDon = (id) => request("/api/cua-hang/dat-don", { method: "POST", body: { id } });

const traDon = (ma) => request(`/api/cua-hang/don/${encodeURIComponent(ma)}`);

const xinQuyenTai = (id) => request("/api/cua-hang/quyen-tai", { method: "POST", body: { id } });

module.exports = {
  baseUrl,
  duocDungKhung: (id) => quyenKhung.duocDung(id, isLoggedIn() ? settings.get(KEYS.token) : null),
  quyenKhung: () => quyenKhung.baoCao(isLoggedIn() ? settings.get(KEYS.token) : null),
  pushBackup, listBackups, fetchBackup, deleteBackup,
  listStore, downloadProduct, downloadFromUrl,
  listCuaHang, datDon, traDon, xinQuyenTai, soCuaFx,
  huQuaAi: (duongDan = "", options = {}) => request("/api/hu-qua-ai" + duongDan, options),
  // Chợ hiệu ứng FX của GumballZ Studio (web /api/app/fx/*). giuPhien: một 403 từ chợ (chưa mua, bộ bị gỡ)
  // không được làm app tự đăng xuất giữa buổi live.
  fx: (duongDan = "", options = {}) => request("/api/fx" + duongDan, { ...options, giuPhien: true }),
  // Donate dùng cùng phiên thiết bị; trang điều khiển không giữ token cloud.
  donate: (duongDan = "", options = {}) => request("/api/donate" + duongDan, options),
  donateAmThanh: (duongDan) => amThanh("/api/donate" + duongDan),
  // Chùa Công Đức (04-11-2026): /api/chua/qua, /api/chua/trang-thai → /api/app/chua/... (xem duong()).
  chua: (duongDan = "", options = {}) => request("/api/chua" + duongDan, { ...options, giuPhien: true }),
  // mp3 giọng chùa cảm ơn quà TikTok (06-11-2026) — /api/app/chua/tieng-qua.
  chuaAmThanh: (duongDan) => amThanh("/api/chua" + duongDan),
};
