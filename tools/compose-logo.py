"""Compose the horizontal wordmark and the favicon from the drawn mark.

The mark itself is hand-authored SVG (`public/brand/mark.svg`) rendered to PNG by
`tools/render-mark.mjs`; the Chinese name is set here with the system typeface,
because a text-rendering model would mangle the glyphs.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path("D:/OpenMAIC/public/brand")
FONT_BOLD = "C:/Windows/Fonts/msyhbd.ttc"
FONT_REGULAR = "C:/Windows/Fonts/msyh.ttc"

NAME = "明课"
TAGLINE = "把资料讲成一堂课"

INK = (24, 21, 42, 255)          # near-black with a violet cast
MUTED = (110, 112, 128, 255)

mark = Image.open(OUT / "mark.png").convert("RGBA")

# --- horizontal wordmark -------------------------------------------------
name_font = ImageFont.truetype(FONT_BOLD, 96)
tag_font = ImageFont.truetype(FONT_REGULAR, 30)

probe = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
name_w = int(probe.textlength(NAME, font=name_font))
tag_w = int(probe.textlength(TAGLINE, font=tag_font))

MARK = 128
GAP = 30
PAD = 6
text_w = max(name_w, tag_w)
width = PAD + MARK + GAP + text_w + PAD
height = MARK + PAD * 2

canvas = Image.new("RGBA", (width, height), (0, 0, 0, 0))
canvas.alpha_composite(mark.resize((MARK, MARK), Image.LANCZOS), (PAD, PAD))

draw = ImageDraw.Draw(canvas)
left = PAD + MARK + GAP

# Name on top, tagline beneath, the pair optically centred against the mark.
block_h = 96 + 10 + 30
top = PAD + (MARK - block_h) // 2
draw.text((left, top - 8), NAME, font=name_font, fill=INK)
draw.text((left + 4, top + 96 + 6), TAGLINE, font=tag_font, fill=MUTED)

# Trim to the drawn pixels so the page can size it by height alone.
bbox = canvas.getbbox()
canvas = canvas.crop(bbox)
canvas.save(OUT / "logo-horizontal.png")
print("logo-horizontal.png", canvas.size, (OUT / "logo-horizontal.png").stat().st_size, "bytes")

# --- favicon -------------------------------------------------------------
sizes = [(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
mark.save("D:/OpenMAIC/app/favicon.ico", sizes=sizes)
print("app/favicon.ico", Path("D:/OpenMAIC/app/favicon.ico").stat().st_size, "bytes")
