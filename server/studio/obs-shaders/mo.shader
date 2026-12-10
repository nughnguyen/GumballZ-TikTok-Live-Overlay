// GumballZ Studio — Làm mờ cả khung hình (mờ hộp 3×3 lấy mẫu thưa, đủ nhẹ để chạy lúc live).
uniform float do_manh<string label = "Độ mờ"; string widget_type = "slider"; float minimum = 0.0; float maximum = 1.0; float step = 0.001;> = 0.0;

float4 mainImage(VertData v_in) : TARGET
{
    float2 b = uv_pixel_interval * (1.0 + do_manh * 14.0);
    float4 tong = float4(0.0, 0.0, 0.0, 0.0);
    for (int x = -1; x <= 1; x++) {
        for (int y = -1; y <= 1; y++) {
            tong += image.Sample(textureSampler, v_in.uv + float2(x, y) * b);
        }
    }
    float4 goc = image.Sample(textureSampler, v_in.uv);
    return lerp(goc, tong / 9.0, min(1.0, do_manh * 3.0));
}
