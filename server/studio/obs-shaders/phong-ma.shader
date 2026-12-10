// GumballZ Studio — Phồng má (bulge) cho plugin obs-shaderfilter (exeldro).
//
// Phóng to vùng tròn quanh (tam_x, tam_y): điểm ảnh trong vùng lấy mẫu ở chỗ GẦN
// TÂM hơn → trông như má phồng lên. Ở mép vùng (k = 1) độ phóng về đúng 1, nên
// không có đường viền gãy. Thêm chút ửng đỏ cho giống bị đập thật.
//
// App đổi các tham số dưới đây qua obs-websocket (SetSourceFilterSettings),
// tên khoá trong cài đặt filter = tên uniform.

uniform float tam_x<
    string label = "Tâm X (0..1)";
    string widget_type = "slider";
    float minimum = 0.0;
    float maximum = 1.0;
    float step = 0.001;
> = 0.5;

uniform float tam_y<
    string label = "Tâm Y (0..1)";
    string widget_type = "slider";
    float minimum = 0.0;
    float maximum = 1.0;
    float step = 0.001;
> = 0.5;

uniform float ban_kinh<
    string label = "Bán kính (phần chiều cao ảnh)";
    string widget_type = "slider";
    float minimum = 0.01;
    float maximum = 0.6;
    float step = 0.001;
> = 0.12;

uniform float do_manh<
    string label = "Độ phồng (0 = không)";
    string widget_type = "slider";
    float minimum = 0.0;
    float maximum = 1.5;
    float step = 0.001;
> = 0.0;

uniform float do_do<
    string label = "Độ ửng đỏ";
    string widget_type = "slider";
    float minimum = 0.0;
    float maximum = 1.0;
    float step = 0.001;
> = 0.5;

float4 mainImage(VertData v_in) : TARGET
{
    float2 px = v_in.uv * uv_size;
    float2 tam = float2(tam_x, tam_y) * uv_size;
    float r = max(1.0, ban_kinh * uv_size.y);
    float2 d = px - tam;
    float k = length(d) / r;

    float2 uv = v_in.uv;
    float trong = 0.0;
    if (k < 1.0 && do_manh > 0.0) {
        // pow(k, s) với s > 1 kéo điểm lấy mẫu vào gần tâm = phóng to.
        float s = 1.0 + do_manh * 1.6;
        float k2 = pow(k, s);
        uv = (tam + d * (k2 / max(k, 0.0001))) / uv_size;
        trong = 1.0 - k;
    }

    float4 mau = image.Sample(textureSampler, uv);
    float ung = trong * trong * do_do * min(do_manh, 1.0);
    mau.rgb = lerp(mau.rgb, mau.rgb * float3(1.18, 0.82, 0.82), ung);
    return mau;
}
