with open("visual_logic.js", "r", encoding="utf-8") as f:
    text = f.read()

idx = text.find("if (getReusableConfiguratorUIActionField('category') == 'sofa_style')")
idx_end = text.find("if (getReusableConfiguratorUIActionField('category') == 'arms')")
print(text[idx:idx+2000])
