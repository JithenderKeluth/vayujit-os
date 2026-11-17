"""Read-only stdlib package integrity and source consistency check. No Office."""
import collections
import hashlib
import json
import io
from pathlib import Path
import xml.etree.ElementTree as ET
import zipfile

root = Path('docs/product-handbook')
book = json.loads((root / 'v1.0/book.json').read_text(encoding='utf-8'))
expected = []
chapter = 0
images = []
for block in book['blocks']:
    kind = block['kind']
    if kind == 'paragraph' or kind == 'hyperlink':
        expected.append(block['text'])
    elif kind == 'heading':
        if block['level'] == 1:
            chapter += 1
            expected.append(str(chapter) + ' ' + block['text'])
        else:
            expected.append(block['text'])
    elif kind == 'table':
        expected.extend(str(value) for value in block['headers'])
        expected.extend(str(value) for row in block['rows'] for value in row)
    elif kind == 'image':
        expected.append(block['caption'])
        images.append(block['path'])
    elif kind == 'diagram':
        expected.append('The connected seller journey')
        for index, step in enumerate(block['steps'], 1):
            expected.append(str(index) + '  ' + step)
            if index < len(block['steps']):
                expected.append('\u2193')
        expected.append('Read from top to bottom. A blocked or unsupported stage stops at its evidence or authorization boundary. This is an explanatory journey diagram, not an application screenshot.')
    else:
        raise ValueError('UNSUPPORTED_SOURCE_BLOCK')

target = root / 'VAYUJIT_OS_Complete_Product_Handbook_v1.0.docx'
snapshot = target.read_bytes()
snapshot_digest = hashlib.sha256(snapshot).hexdigest()
with zipfile.ZipFile(io.BytesIO(snapshot)) as package:
    crc = package.testzip()
    document = package.read('word/document.xml')
    xml = ET.fromstring(document)
    actual = [node.text or '' for node in xml.iter('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}t')]
    missing = collections.Counter(expected) - collections.Counter(actual)
    mismatched_images = 0
    for index, path in enumerate(images, 1):
        if hashlib.sha256(package.read('word/media/screenshot-' + str(index) + '.png')).digest() != hashlib.sha256(Path(path).read_bytes()).digest():
            mismatched_images += 1
    xml_errors = 0
    remote_relationships = 0
    for name in package.namelist():
        if name.endswith(('.xml', '.rels')):
            content = package.read(name)
            try:
                if b'<!DOCTYPE' in content.upper() or b'<!ENTITY' in content.upper():
                    raise ValueError('DTD_NOT_PERMITTED')
                part = ET.fromstring(content)
                if name.endswith('.rels'):
                    remote_relationships += sum(1 for node in part if node.attrib.get('TargetMode') == 'External' and node.attrib.get('Target', '').lower().startswith(('http:', 'https:', '//')))
            except (ET.ParseError, ValueError):
                xml_errors += 1
    w = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
    wp = '{http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing}'
    tables = list(xml.iter(w + 'tbl'))
    docpr = list(xml.iter(wp + 'docPr'))
    headings = [p for p in xml.iter(w + 'p') if p.find('./' + w + 'pPr/' + w + 'pStyle') is not None and p.find('./' + w + 'pPr/' + w + 'pStyle').attrib.get(w + 'val') == 'Heading1']
    toc = [n.text or '' for n in xml.iter(w + 'instrText') if 'TOC ' in (n.text or '')]
    package_result = {
        'xml_parse_errors': xml_errors,
        'embedded_images': len(docpr),
        'images_missing_alt': sum(1 for node in docpr if not node.attrib.get('descr')),
        'tables': len(tables),
        'tables_with_repeating_header': sum(1 for table in tables if table.find('.//' + w + 'tblHeader') is not None),
        'toc_fields': len(toc),
        'toc_has_unupdated_placeholder': any('Update this contents field in Word' in text for text in actual),
        'toc_cached_values_verified': False,
        'chapter_headings': len(headings),
        'macro_or_ole_entries': sum(1 for name in package.namelist() if 'vba' in name.lower() or name.startswith('word/embeddings/')),
        'remote_external_relationships': remote_relationships,
        'layout_verified': False,
    }
    result = {
        'crc_bad_member': crc,
        'entries': len(package.namelist()),
        'candidate_label_present': b'1.0 candidate' in document,
        'missing_source_text_records': sum(missing.values()),
        'embedded_image_hash_mismatches': mismatched_images,
        'actual_page_count': None,
        'visual_verification': 'NOT VERIFIED',
        'package': package_result,
        'snapshot_sha256': snapshot_digest,
    }
result['source_file_stable_during_validation'] = snapshot_digest == hashlib.sha256(target.read_bytes()).hexdigest()
print(json.dumps(result))
if crc is not None or missing or mismatched_images or not result['candidate_label_present'] or xml_errors or not result['source_file_stable_during_validation']:
    raise SystemExit(1)
