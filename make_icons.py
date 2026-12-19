"""生成扩展图标（16/32/48/128 PNG），无需外部素材。

思路：形状用"正上方箭头 → 旋转 45°"的方式构建，保证 ↗ 造型比例标准；
每个尺寸按 4 倍超采样单独渲染，并为小尺寸加粗笔画，避免 16px 时糊成一团。
"""
import os

from PIL import Image, ImageDraw

C1 = (13, 105, 190)
C2 = (72, 170, 242)
WHITE = (255, 255, 255, 255)
SS = 4  # 超采样倍数


def _mix(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def build_base(size):
    n = size * SS
    small = Image.new("RGB", (2, 2))
    small.putpixel((0, 0), C1)
    small.putpixel((1, 0), _mix(C1, C2, 0.55))
    small.putpixel((0, 1), _mix(C1, C2, 0.35))
    small.putpixel((1, 1), C2)
    grad = small.resize((n, n), Image.BICUBIC)

    mask = Image.new("L", (n, n), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [0, 0, n - 1, n - 1], radius=int(n * 0.23), fill=255
    )

    img = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    img.paste(grad, (0, 0), mask)
    return img


def build_glyph(size, shaft, head, coverage):
    n = size * SS
    k = n / 512
    art = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(art)

    half = shaft * k / 2
    # 箭头杆（圆头）
    d.rounded_rectangle(
        [256 * k - half, 190 * k, 256 * k + half, 408 * k],
        radius=half,
        fill=WHITE,
    )
    # 实心三角箭头
    d.polygon(
        [
            (256 * k, 88 * k),
            (256 * k + 100 * k * head, 208 * k),
            (256 * k - 100 * k * head, 208 * k),
        ],
        fill=WHITE,
    )

    art = art.rotate(-45, resample=Image.BICUBIC, center=(n / 2, n / 2))

    bbox = art.getchannel("A").getbbox()
    glyph = art.crop(bbox)
    scale = (n * coverage) / max(glyph.size)
    glyph = glyph.resize(
        (max(1, round(glyph.width * scale)), max(1, round(glyph.height * scale))),
        Image.LANCZOS,
    )

    canvas = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    canvas.paste(glyph, ((n - glyph.width) // 2, (n - glyph.height) // 2), glyph)
    return canvas


# 尺寸 -> (杆宽, 箭头宽系数, 画面占比)
SPECS = {
    16: (64, 1.18, 0.70),
    32: (52, 1.10, 0.64),
    48: (42, 1.04, 0.60),
    128: (36, 1.00, 0.56),
}


def main():
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "icons")
    os.makedirs(out, exist_ok=True)

    for size, (shaft, head, coverage) in SPECS.items():
        img = build_base(size)
        img.alpha_composite(build_glyph(size, shaft, head, coverage))
        img = img.resize((size, size), Image.LANCZOS)
        img.save(os.path.join(out, f"icon{size}.png"), optimize=True)

    # 预览图
    big = build_base(256)
    big.alpha_composite(build_glyph(256, 34, 1.0, 0.55))
    big.resize((256, 256), Image.LANCZOS).save(
        os.path.join(out, "preview.png"), optimize=True
    )


if __name__ == "__main__":
    main()
