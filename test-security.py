import re,hashlib,base64,unittest,os,shutil,subprocess,sys,tempfile
from pathlib import Path
class Security(unittest.TestCase):
    def test_csp(self):
        self.assert_csp((Path(__file__).parent/'index.html').read_text(encoding='utf-8'))

    def test_csp_rejects_external_sources(self):
        html=(Path(__file__).parent/'index.html').read_text(encoding='utf-8')
        for field in ('img-src','style-src'):
            with self.subTest(field=field):
                changed=html.replace(field+' ',field+' https: ',1)
                with self.assertRaisesRegex(AssertionError,field):
                    self.assert_csp(changed)

    def test_csp_rejects_element_overrides(self):
        html=(Path(__file__).parent/'index.html').read_text(encoding='utf-8')
        for field in ('script-src-elem','style-src-elem'):
            with self.subTest(field=field):
                changed=html.replace("default-src 'none';",f"default-src 'none';{field} https:;",1)
                with self.assertRaisesRegex(AssertionError,field):
                    self.assert_csp(changed)

    def assert_csp(self,html):
        scripts=re.findall(r'<script id="(core|ui)">(.*?)</script>',html,re.S)
        self.assertEqual([x[0] for x in scripts],['core','ui'])
        policy=re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"',html).group(1)
        directives={}
        for part in policy.split(';'):
            if not part.strip():continue
            name,value=part.strip().split(maxsplit=1)
            self.assertNotIn(name.lower(),directives)
            directives[name.lower()]=value
        allowed={'default-src','script-src','script-src-attr','style-src','connect-src',
                 'img-src','object-src','base-uri','form-action','frame-src','worker-src'}
        self.assertEqual(set(directives),allowed)
        self.assertEqual(directives.get('img-src'),'data:','img-src')
        self.assertEqual(directives.get('style-src'),"'unsafe-inline'",'style-src')
        expected={"'sha256-"+base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()+"'" for _,s in scripts}
        self.assertEqual(set(directives['script-src'].split()),expected)
        self.assertIn('<meta name="referrer" content="no-referrer">',html)
        for field in ('default-src','connect-src','script-src-attr','object-src','base-uri','form-action','frame-src','worker-src'):
            self.assertEqual(directives[field],"'none'")
    def test_build_in_ascii_locale(self):
        root=Path(__file__).parent
        with tempfile.TemporaryDirectory() as d:
            dest=Path(d)
            for name in ('build.py','app.html','style.css','core.js','cv-model.js','cv-ui.js','cv-guide.js','job-model.js','job-ui.js','ui.js'):
                shutil.copyfile(root/name,dest/name)
            env=dict(os.environ,LC_ALL='C',LANG='C',PYTHONUTF8='0',PYTHONCOERCECLOCALE='0')
            subprocess.run([sys.executable,str(dest/'build.py')],env=env,check=True)
            self.assertEqual((dest/'index.html').read_bytes(),(root/'index.html').read_bytes())
if __name__=='__main__':unittest.main()
