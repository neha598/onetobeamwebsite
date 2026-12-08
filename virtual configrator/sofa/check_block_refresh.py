with open(r'C:\Program Files\Verge3D_for_Blender\puzzles\plugins\ReusableConfiguratorUI\buildConfiguratorUI.block', 'r', encoding='utf-8') as f:
    text = f.read()

idx = text.find("function refreshRail()")
print(text[idx:idx+800])
