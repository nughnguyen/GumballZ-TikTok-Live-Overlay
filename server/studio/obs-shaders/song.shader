// GumballZ Studio — Gợn sóng lan từ tâm (như ném đá xuống nước). Dùng elapsed_time của plugin.
uniform float tam_x<string label = "Tâm X"; string widget_type = "slider"; float minimum = 0.0; float maximum = 1.0; float step = 0.001;> = 0.5;
uniform float tam_y<string label = "Tâm Y"; string widget_type = "slider"; float minimum = 0.0; float maximum = 1.0; float step = 0.001;> = 0.5;
uniform float ban_kinh<string label = "Bán kính"; string widget_type = "slider"; float minimum = 0.01; float maximum = 0.8; float step = 0.001;> = 0.15;
uniform float do_manh<string label = "Độ gợn"; string widget_type = "slider"; float minimum = 0.0; float maximum = 1.0; float step = 0.001;> = 0.0;

float4 mainImage(VertData v_in) : TARGET
{
    float2 px = v_in.uv * uv_size;
    float2 tam = float2(tam_x, tam_y) * uv_size;
    float r = max(1.0, ban_kinh * uv_size.y * 2.5);
    float2 d = px - tam;
    float k = length(d) / r;
    float2 uv = v_in.uv;
    if (k < 1.0 && do_manh > 0.0) {
        float lech = sin(k * 28.0 - elapsed_time * 14.0) * do_manh * (1.0 - k) * 0.025 * uv_size.y;
        uv = (px + normalize(d + 0.0001) * lech) / uv_size;
    }
    return image.Sample(textureSampler, uv);
}
