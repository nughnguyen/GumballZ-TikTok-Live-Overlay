// GumballZ Studio — Khảm / vỡ hạt (pixelate) cả khung hình.
uniform float do_manh<string label = "Độ vỡ hạt"; string widget_type = "slider"; float minimum = 0.0; float maximum = 1.0; float step = 0.001;> = 0.0;

float4 mainImage(VertData v_in) : TARGET
{
    if (do_manh <= 0.001) return image.Sample(textureSampler, v_in.uv);
    float o = 2.0 + do_manh * 60.0;
    float2 kich = o / uv_size;
    float2 uv = (floor(v_in.uv / kich) + 0.5) * kich;
    return image.Sample(textureSampler, uv);
}
