// GumballZ Studio — Xoáy quanh tâm (do_manh âm = xoáy ngược chiều).
uniform float tam_x<string label = "Tâm X"; string widget_type = "slider"; float minimum = 0.0; float maximum = 1.0; float step = 0.001;> = 0.5;
uniform float tam_y<string label = "Tâm Y"; string widget_type = "slider"; float minimum = 0.0; float maximum = 1.0; float step = 0.001;> = 0.5;
uniform float ban_kinh<string label = "Bán kính"; string widget_type = "slider"; float minimum = 0.01; float maximum = 0.8; float step = 0.001;> = 0.15;
uniform float do_manh<string label = "Độ xoáy"; string widget_type = "slider"; float minimum = -3.0; float maximum = 3.0; float step = 0.001;> = 0.0;

float4 mainImage(VertData v_in) : TARGET
{
    float2 px = v_in.uv * uv_size;
    float2 tam = float2(tam_x, tam_y) * uv_size;
    float r = max(1.0, ban_kinh * uv_size.y);
    float2 d = px - tam;
    float k = length(d) / r;
    float2 uv = v_in.uv;
    if (k < 1.0) {
        float goc = do_manh * (1.0 - k) * (1.0 - k) * 3.14159;
        float s = sin(goc), c = cos(goc);
        uv = (tam + float2(d.x * c - d.y * s, d.x * s + d.y * c)) / uv_size;
    }
    return image.Sample(textureSampler, uv);
}
