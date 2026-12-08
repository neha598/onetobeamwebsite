with open("visual_logic.js", "r", encoding="utf-8") as f:
    text = f.read()

import re
for m in re.finditer(r'[\'"][^\'"]*pillow[^\'"]*[\'"]', text, re.I):
    idx = m.start()
    print(text[max(0, idx-50):min(len(text), idx+100)])
