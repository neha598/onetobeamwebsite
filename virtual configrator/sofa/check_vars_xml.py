import xml.etree.ElementTree as ET

ns = {'x': 'http://www.w3.org/1999/xhtml', 'b': 'https://developers.google.com/blockly/xml'}
tree = ET.parse('visual_logic.xml')

root = tree.getroot()
vars_elem = root.find('.//b:variables', ns)
for v in vars_elem.findall('b:variable', ns):
    print(v.attrib.get('id'), ":", v.text)
