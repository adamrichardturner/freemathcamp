#!/usr/bin/env python3
"""
Cuts the welcome tour's pictures (src/app/onboarding.tsx) from the raw simulator
captures.

    SHOTS_ONLY="testLearn testLesson testCourse testLeagues testProgress" store/capture/capture.sh iphone <udid>
    SHOTS_APPEARANCE=dark SHOTS_ONLY=… store/capture/capture.sh iphone <udid>     # and the same two for ipad
    python3 store/capture/tour-images.py

The tour shows the top of each screen in a device that runs off the bottom of the
picture area, so only the top of each capture is kept: assets/images/tour/
<iphone|ipad>/<step>-<light|dark>.webp. Needs Pillow.
"""
from pathlib import Path
from PIL import Image

mobile = Path(__file__).resolve().parents[2]
raw = mobile / "store/screenshots/raw"
out = mobile / "assets/images/tour"

# Step of the tour -> the capture it shows.
STEPS = {"lesson": "lesson", "plan": "learn", "path": "course", "leagues": "leagues", "reminders": "progress"}
# Per device: the size to save at (the ASPECT in onboarding.tsx) and WebP quality.
DEVICES = {"iphone": ((660, 1000), 82), "ipad": ((1376, 1200), 80)}

for device, ((width, height), quality) in DEVICES.items():
    for theme in ("light", "dark"):
        folder = raw / (device if theme == "light" else f"{device}-dark")
        for step, capture in STEPS.items():
            image = Image.open(folder / f"{capture}.png").convert("RGB")
            scale = width / image.width
            image = image.crop((0, 0, image.width, round(height / scale))).resize((width, height), Image.LANCZOS)
            target = out / device / f"{step}-{theme}.webp"
            target.parent.mkdir(parents=True, exist_ok=True)
            image.save(target, "WEBP", quality=quality, method=6)
            print(target.relative_to(mobile), f"{target.stat().st_size // 1024} KB")
