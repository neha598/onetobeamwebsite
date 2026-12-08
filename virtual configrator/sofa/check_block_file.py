with open(r'C:\Program Files\Verge3D_for_Blender\puzzles\plugins\ReusableConfiguratorUI\buildConfiguratorUI.block', 'r', encoding='utf-8') as f:
    text = f.read()

print("Length of buildConfiguratorUI.block:", len(text))
print("First 500 chars:")
print(text[:500])
