import xml.etree.ElementTree as ET

ns = {'x': 'http://www.w3.org/1999/xhtml', 'b': 'https://developers.google.com/blockly/xml'}
tree = ET.parse('visual_logic.xml')

root = tree.getroot()
tab = root.find('.//x:tab[@name="Functionality"]', ns)
block = tab.find('.//b:block[@id=",P[Aa1yZfU+UN0$5`Kr~"]', ns)

# find controls_if with id=8htok+n.JP+;wd!:dn#`
# inspect structure
print("Found sofa_style block!")
for child in block.iter():
    if child.tag.endswith('field') and child.attrib.get('name') == 'TEXT':
        if child.text in ('standard_2', 'peru', 'chesterfield', 'mid_century', 'lawson', 'daybed'):
            print("Branch text:", child.text)
