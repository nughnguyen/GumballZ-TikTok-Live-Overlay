# TODO (GumballZ rebrand): bộ layer này vẫn là artwork của brand cũ
#
# name.png ghi chữ "HuuTichSop" 3D, person.png là chân dung tác giả cũ.
# Loader brand-loading.js vẫn ráp các layer này khi mở app, nên animation lúc
# tải vẫn hiện brand cũ cho tới khi có bộ layer GumballZ mới thay vào (giữ
# nguyên tên file base/note/name/live/person.png). Logo chính (loading-logo.png,
# logo.png) đã là logo GumballZ thật. Không tự vẽ lại layer giả.
#
# Nội dung gốc bên dưới giữ nguyên để đối chiếu (tên brand cũ trong đó là lịch sử, không phải tên hiện tại).

# HTS — independent redrawn animation assets

Generated with the built-in image_gen tool, using the user's Logo HTS.png as reference. The files are separate complete objects with real alpha, not polygon slices of the original logo. Original generated PNGs are copied without modifying their pixels.

- base.png: 1254 × 1254, reconstructed sphere and chrome rim.
- name.png: 2172 × 724, complete HuuTichSop 3D wordmark.
- live.png: 1774 × 887, complete Live 3D wordmark.
- person.png: 1313 × 1198, reconstructed portrait bust with glasses and black shirt.
- note.png: 1230 × 1278, complete pearlescent music emblem.

The portrait frame, LIVE badge, stars and orbit are scalable CSS objects. All parts remain separate throughout the final hold. The source logo is retained only as a no-script fallback. The loader does not make image-generation API calls at runtime.

Motion implementation: ../brand-loading.js and ../brand-loading.css.

Preview: http://127.0.0.1:4010/likeboard-admin/loading-preview.html?v=layers3

Validation: tools/thu-loading-logo.js checks alpha, image dimensions, distinct layer sources, absence of original slice masks, launch/planet/assembly stages, reduced motion, pause, mobile overflow and dynamically inserted loaders. tools/thu-hu-designer.js checks the jar designer flow without paid image jobs.
