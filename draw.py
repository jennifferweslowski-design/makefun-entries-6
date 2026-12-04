#!/usr/bin/env python3
"""Draw a dense newspaper front page summing up Thursday 3 December 2026."""
from PIL import Image, ImageDraw, ImageFont

W = H = 1024
CREAM = (247, 242, 231)
NAVY = (18, 32, 64)
RED = (178, 24, 32)
INK = (24, 24, 28)
GREY = (92, 92, 98)
CARD = (255, 253, 248)
SERIF = "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf"
SANS = "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"
SANSB = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"


def font(path, size):
    return ImageFont.truetype(path, size)


def wrap(draw, text, fnt, width):
    lines, cur = [], ""
    for word in text.split():
        trial = (cur + " " + word).strip()
        if draw.textlength(trial, font=fnt) <= width:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def block(draw, x, y, text, fnt, width, fill, leading):
    for line in wrap(draw, text, fnt, width):
        draw.text((x, y), line, font=fnt, fill=fill)
        y += leading
    return y


def centred(draw, y, text, fnt, fill):
    w = draw.textlength(text, font=fnt)
    draw.text(((W - w) / 2, y), text, font=fnt, fill=fill)


img = Image.new("RGB", (W, H), CREAM)
d = ImageDraw.Draw(img)

# Masthead and date bar
d.rectangle([0, 0, W, 116], fill=NAVY)
centred(d, 14, "G L O B A L   F R O N T   P A G E", font(SANSB, 17), (240, 200, 90))
centred(d, 38, "THE WORLD IN ONE DAY", font(SERIF, 56), (255, 255, 255))
d.rectangle([0, 116, W, 174], fill=RED)
centred(d, 126, "THURSDAY, 3 DECEMBER 2026", font(SANSB, 42), (255, 255, 255))
centred(d, 182, "Kyiv  •  Hormuz  •  Washington  •  Kathmandu  •  Lagos  •  Ankara  •  Gaza  •  Hong Kong",
        font(SANSB, 18), NAVY)
d.line([28, 212, 996, 212], fill=INK, width=3)

# Lead story card
d.rectangle([28, 224, 622, 476], fill=CARD, outline=(190, 182, 165), width=2)
d.rectangle([28, 224, 622, 234], fill=RED)
d.text((46, 246), "EUROPE — UKRAINE WAR", font=font(SANSB, 18), fill=RED)
y = block(d, 46, 274, "Russian strike hits Kyiv shopping centre, kills four",
          font(SERIF, 38), 558, INK, 44)
block(d, 46, y + 8,
      "Mayor Vitali Klitschko confirmed four dead after a strike hit the roof in the "
      "Obolon district — a third straight day of daytime attacks. Germany summoned "
      "Russia's ambassador after its Kyiv embassy was damaged.",
      font(SANS, 20), 558, (52, 52, 58), 27)

# Map card with simplified continents and pins
mx0, my0, mx1, my1 = 638, 224, 996, 476
d.rectangle([mx0, my0, mx1, my1], fill=(203, 226, 238), outline=(150, 175, 195), width=2)
d.text((mx0 + 16, my0 + 10), "WHERE IT HAPPENED", font=font(SANSB, 18), fill=NAVY)
land = (126, 168, 110)
# North America, South America, Europe/Africa, Asia, Australia (stylised)
d.polygon([(660, 300), (700, 272), (748, 282), (742, 322), (712, 348), (684, 336)], fill=land)
d.polygon([(706, 360), (736, 356), (744, 396), (722, 438), (706, 402)], fill=land)
d.polygon([(790, 282), (838, 268), (866, 292), (842, 322), (806, 318)], fill=land)
d.polygon([(812, 326), (858, 326), (872, 378), (840, 432), (816, 384)], fill=(196, 168, 96))
d.polygon([(866, 282), (946, 266), (978, 304), (940, 352), (884, 344), (862, 314)], fill=land)
d.polygon([(922, 396), (966, 390), (978, 420), (936, 434)], fill=(196, 168, 96))
pins = [("Washington", 714, 316, 9), ("Kyiv", 826, 296, 9), ("Turkiye", 838, 314, 9),
        ("Hormuz", 866, 344, -62), ("Lagos", 818, 378, 9), ("Nepal", 916, 332, 9)]
for label, px, py, dx in pins:
    d.ellipse([px - 6, py - 6, px + 6, py + 6], fill=RED, outline=(255, 255, 255), width=2)
    d.text((px + dx, py - 9), label, font=font(SANSB, 15), fill=NAVY)
d.text((mx0 + 16, my1 - 30), "3 Dec 2026 datelines", font=font(SANS, 15), fill=GREY)

# Nine story cards in a 3 x 3 grid
stories = [
    ("MIDDLE EAST", "Tanker explodes on mine in Strait of Hormuz",
     "Iran's IRGC said a tanker caught fire leaving via the southern route as US blockade tensions rose.", RED),
    ("WASHINGTON", "Nvidia chief grilled by Senate over China",
     "Jensen Huang testified for over three hours and said some chips were smuggled to China.", NAVY),
    ("MARKETS", "Bitcoin plunges below $55,000",
     "Crypto fell 12-14% to near $50,900, its lowest in over two years, after an encryption warning.", (146, 96, 10)),
    ("ASIA — NEPAL", "Nepal declares 4,000 flood missing dead",
     "Families can now obtain death certificates after August's floods, officials said.", (20, 110, 90)),
    ("ASIA — INDIA", "India backs a bigger parliament",
     "The upper house approved expansion as delimitation and women's reservation bills advanced.", (176, 92, 20)),
    ("TURKIYE", "M5.5 quake shakes Ankara",
     "A Corum province tremor was felt in the capital; no casualties or major damage reported.", (110, 60, 140)),
    ("GAZA", "Winter storms flood 20,000 tents",
     "Heavy rain and wind swamped displaced families' shelters across the Gaza Strip.", (30, 90, 150)),
    ("SPORT — LAGOS", "Hakimi & Chawinga win CAF awards",
     "Morocco's Achraf Hakimi retained the men's prize; Malawi's Temwa Chawinga took the women's.", (20, 130, 60)),
    ("CLIMATE", "Strongest El Nino on record",
     "WMO says it will peak in Dec-Jan; Hong Kong logged its hottest December day ever.", (190, 80, 30)),
]
col_w, row_h, gap, top = 312, 158, 12, 490
for i, (kicker, headline, summary, accent) in enumerate(stories):
    x = 28 + (i % 3) * (col_w + gap)
    yy = top + (i // 3) * (row_h + gap)
    d.rectangle([x, yy, x + col_w, yy + row_h], fill=CARD, outline=(190, 182, 165), width=2)
    d.rectangle([x, yy, x + col_w, yy + 8], fill=accent)
    d.text((x + 14, yy + 16), kicker, font=font(SANSB, 15), fill=accent)
    hy = block(d, x + 14, yy + 38, headline, font(SERIF, 24), col_w - 28, INK, 28)
    block(d, x + 14, hy + 4, summary, font(SANS, 16), col_w - 28, (58, 58, 64), 21)

centred(d, 990, "Thursday 3 December 2026  •  Sources: Reuters, AP, Dow Jones, WMO, AFAD",
        font(SANS, 16), GREY)
img.save("entry.png", optimize=True)
print("wrote entry.png", img.size)
