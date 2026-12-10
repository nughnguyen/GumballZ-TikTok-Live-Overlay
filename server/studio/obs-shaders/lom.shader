// GumballZ Studio — Lõm / móp: ngược với phồng, kéo điểm lấy mẫu RA XA tâm.
uniform float tam_x<string label = "Tâm X"; string widget_type = "slider"; float minimum = 0.0; float maximum = 1.0; float step = 0.001;> = 0.5;
uniform float tam_y<string label = "Tâm Y"; string widget_type = "slider"; float minimum = 0.0; float maximum = 1.0; float step = 0.001;> = 0.5;
uniform float ban_kinh<string label = "Bán kính"; string widget_type = "slider"; float minimum = 0.01; float maximum = 0.8; float step = 0.001;> = 0.15;
uniform float do_manh<string label = "Độ lõm"; string widget_type = "slider"; float minimum = 0.0; float maximum = 1.0; float step = 0.001;> = 0.0;

float4 mainImage(VertData v_in) : TARGET
{
    float2 px = v_in.uv * uv_size;
    float2 tam = float2(tam_x, tam_y) * uv_size;
    float r = max(1.0, ban_kinh * uv_size.y);
    float2 d = px - tam;
    float k = length(d) / r;
    float2 uv = v_in.uv;
    if (k < 1.0 && do_manh > 0.0) {
        float k2 = pow(k, 1.0 / (1.0 + do_manh * 1.6));
        uv = (tam + d * (k2 / max(k, 0.0001))) / uv_size;
    }
    float4 mau = image.Sample(textureSampler, uv);
    float toi = (k < 1.0) ? (1.0 - k) * do_manh * 0.25 : 0.0;
    mau.rgb *= 1.0 - toi;
    return mau;
}
