with open("visual_logic.js", "r", encoding="utf-8") as f:
    text = f.read()

idx = text.find("function refreshRail()")
print("refreshRail definition:")
print(text[idx:idx+1200])

idx2 = text.find("function renderCurrentCategory()")
print("\nrenderCurrentCategory definition:")
print(text[idx2:idx2+1200])
