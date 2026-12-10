// GumballZ Studio — Tách kênh màu đỏ / xanh lệch nhau (kiểu glitch), cả khung hình.
uniform float do_manh<string label = "Độ lệch"; string widget_type = "slider"; float minimum = 0.0; float maximum = 1.0; float step = 0.001;> = 0.0;

float4 mainImage(VertData v_in) : TARGET
{
    float2 lech = float2(0.025 * do_manh, 0.006 * do_manh);
    float4 g = image.Sample(textureSampler, v_in.uv);
    float r = image.Sample(textureSampler, v_in.uv + lech).r;
    float b = image.Sample(textureSampler, v_in.uv - lech).b;
    return float4(r, g.g, b, g.a);
}
