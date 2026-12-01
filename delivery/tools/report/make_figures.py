"""Crops/scales the REAL Playwright screenshots in delivery/screenshots into report figures (no mock-ups)."""
import os
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); SHOTS = os.path.join(HERE, "..", "..", "screenshots"); OUT = os.path.join(HERE, "figures")
os.makedirs(OUT, exist_ok=True)
def crop(name, out, top=0, height=None, width=1100):
    im = Image.open(os.path.join(SHOTS, name)).convert("RGB")
    h = height or im.height - top
    im = im.crop((0, top, im.width, min(im.height, top + h)))
    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(os.path.join(OUT, out), optimize=True); print(out, im.size)
crop("1920x1080-02-play-betting.png", "f_play_1920.png", width=1300)
crop("1440x900-03-play-settled.png", "f_play_settled_1440.png")
crop("1440x900-04-game-rules.png", "f_game_rules.png", top=0, height=900)
crop("1440x900-06-lucky-sic-bo-setup.png", "f_lucky_setup.png")
crop("1440x900-07-lucky-sic-bo-shooter.png", "f_lucky_shooter.png")
crop("1440x900-08-brisbane-setup.png", "f_brisbane_setup.png")
crop("1440x900-09-qld-statutory-table.png", "f_qld_table.png")
crop("1440x900-05-session-report.png", "f_report.png")
crop("1280x800-analytics.png", "f_analytics_top.png", top=0, height=1500, width=1100)
crop("1280x800-analytics-exact.png", "f_analytics_exact.png", top=1990, height=560, width=1100)
crop("1440x900-lab-results.png", "f_lab_results.png", top=880, height=1500)
crop("1440x900-rules.png", "f_rules.png", top=0, height=1300)
# narrow layouts side by side
a = Image.open(os.path.join(SHOTS, "768x1024-02-play-betting.png")).convert("RGB"); b = Image.open(os.path.join(SHOTS, "390x844-02-play-betting.png")).convert("RGB")
H = 1500; a = a.crop((0, 0, a.width, min(a.height, H))); b = b.crop((0, 0, b.width, min(b.height, H)))
canvas = Image.new("RGB", (a.width + b.width + 30, max(a.height, b.height)), (16, 24, 40)); canvas.paste(a, (0, 0)); canvas.paste(b, (a.width + 30, 0))
canvas = canvas.resize((1000, round(canvas.height * 1000 / canvas.width)), Image.LANCZOS); canvas.save(os.path.join(OUT, "f_narrow.png"), optimize=True); print("f_narrow.png", canvas.size)
