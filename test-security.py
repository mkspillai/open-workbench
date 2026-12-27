import re,hashlib,base64,unittest
from pathlib import Path
class Security(unittest.TestCase):
    def test_csp(self):
        html=(Path(__file__).parent/'index.html').read_text()
        scripts=re.findall(r'<script id="(core|ui)">(.*?)</script>',html,re.S)
        self.assertEqual([x[0] for x in scripts],['core','ui'])
        policy=re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"',html).group(1)
        directives=dict(x.strip().split(maxsplit=1) for x in policy.split(';') if x.strip())
        expected={"'sha256-"+base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()+"'" for _,s in scripts}
        self.assertEqual(set(directives['script-src'].split()),expected)
        for field in ('default-src','connect-src','script-src-attr','object-src','base-uri','form-action'):
            self.assertEqual(directives[field],"'none'")
if __name__=='__main__':unittest.main()
