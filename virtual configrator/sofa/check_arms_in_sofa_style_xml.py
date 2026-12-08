with open("visual_logic.xml", "r", encoding="utf-8") as f:
    text = f.read()

import re
# check hide blocks inside sofa_style block (,P[Aa1yZfU+UN0$5`Kr~)
idx = text.find(',P[Aa1yZfU+UN0$5`Kr~')
sofa_style_xml = text[idx:idx+80000]

print("sofa_style_xml length:", len(sofa_style_xml))
for arm in ['sofa_two_arms_standard', 'sofa_two_arms_low', 'sofa_two_arms_wide']:
    print(f"{arm} in sofa_style block: {sofa_style_xml.count(arm)}")
