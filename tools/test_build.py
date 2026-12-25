import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
import build

class Builds(unittest.TestCase):
    def test_public_assets_match_demo(self):
        data = json.loads((build.ROOT / 'data/demo.json').read_text(encoding='utf8'))
        build.validate(data)
        js = (build.ROOT / 'docs/deck.js').read_text(encoding='utf8')
        self.assertEqual(js, 'const DATA = ' + json.dumps(data, ensure_ascii=False, indent=2) + ';\n')
        self.assertEqual(data['instance'], 'demo')
        for d in data['decks']:
            self.assertTrue(all(c['word'] in c['example'] for c in d['cards']))

    def test_archive(self):
        with TemporaryDirectory() as folder:
            path = Path(folder) / 'SUMMARY.md'
            block = '- Слово — word\n  > UK: Два **слова**.\n  > EN: Two words.\n  > Source: test\n'
            path.write_text(block, encoding='utf8')
            data = build.archive(path)
            build.validate(data)
            self.assertEqual(data['decks'][0]['cards'][0]['target'], 'слова')
            path.write_text(block * 2, encoding='utf8')
            with self.assertRaises(ValueError):
                build.validate(build.archive(path))
            path.write_text(block.replace('UK:', 'XX:'), encoding='utf8')
            with self.assertRaises(ValueError):
                build.archive(path)

if __name__ == '__main__':
    unittest.main()
