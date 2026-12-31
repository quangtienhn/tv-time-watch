"""Check the actual distribution formats and exercise a fresh, isolated install."""

import gzip
import json
import os
import re
import stat
import struct
import subprocess
import sys
import tarfile
import tempfile
import unittest
from io import BytesIO
from pathlib import Path, PurePosixPath
from unittest.mock import patch
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'tools'))
import release as r
from archives import APP, SRC, TV, archive, as_json, ipk, portable_gzip, read, sha, sums


def unpack(data):
    with tarfile.open(fileobj=BytesIO(data), mode='r:gz') as tar:
        files = {}
        seen = set()
        for m in tar:
            name = m.name.removeprefix('./')
            assert not name.startswith('/') and '..' not in PurePosixPath(name).parts and '\\' not in name
            assert name not in seen and m.uid == m.gid == 0
            seen.add(name)
            if m.isdir():
                assert m.mode == 0o755
                continue
            assert m.isfile() and m.mode == (0o755 if name.endswith('.sh') else 0o644)
            files[name] = tar.extractfile(m).read()
        return files


def members(data):
    assert data[:8] == b'!<arch>\n'
    pos = 8
    parts = {}
    for name in ('debian-binary','control.tar.gz','data.tar.gz'):
        h = data[pos:pos+60]
        assert h[:16].strip().decode() == name and h[58:] == b'`\n'
        size = int(h[48:58])
        pos += 60
        parts[name] = data[pos:pos+size]
        pos += size + size % 2
    assert pos == len(data) and parts['debian-binary'] == b'2.0\n'
    return unpack(parts['control.tar.gz']), unpack(parts['data.tar.gz'])


class Packages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.commit = r.git('rev-parse','HEAD')
        cls.assets = r.build(cls.commit)
        if '--check' not in sys.argv:
            out = ROOT/'dist'/r.VERSION/cls.commit
            disk = {f.name:f.read_bytes() for f in out.iterdir()}
            if disk != cls.assets:
                raise AssertionError('Rebuild in a clean checkout before verifying')
            cls.assets = disk
        if '--ha-only' not in sys.argv:
            cls.ipk, files = r.webos_reference()
            cls.tar = archive(files)
            cls.monitor = unpack(cls.tar)
            cls.control, cls.palm = members(cls.ipk)
        with ZipFile(BytesIO(cls.assets[r.HA])) as z:
            assert z.testzip() is None and len(z.namelist()) == len(set(z.namelist()))
            assert all(stat.S_ISREG(i.external_attr >> 16) for i in z.infolist())
            cls.runtime = {n:z.read(n) for n in z.namelist()}
        cls.meta = json.loads(cls.assets['release-manifest.json'])

    def test_portable_gzip(self):
        for size in [0,1,65534,65535,65536,131070,131071]:
            payload = bytes(range(256)) * (size//256) + bytes(range(size%256))
            self.assertEqual(gzip.decompress(portable_gzip(payload)), payload)

    def test_distribution(self):
        self.assertEqual(self.assets, r.build(self.commit))
        self.assertEqual(set(self.assets), {'tv-time-watch-1.3.6.zip', 'tv-time-watch-monitor-1.3.5.tar.gz',
                                         '70-tv-time-watch.example', 'release-manifest.json', 'SHA256SUMS'})
        self.assertEqual(self.assets['SHA256SUMS'], sums({k:v for k,v in self.assets.items() if k!='SHA256SUMS'}))
        self.assertEqual(self.meta['commit'], self.commit)
        self.assertEqual(self.meta['tag'], 'v1.3.6')
        self.assertEqual(self.meta['version'], '1.3.6')
        self.assertEqual(self.meta['homeAssistant']['version'], '1.3.6')
        self.assertFalse(self.meta['cleanInstallRequired'])
        self.assertEqual((self.meta['upgradeFrom'], self.meta['stateSchema'], self.meta['protocol']), ('1.3.5',2,3))
        self.assertEqual(self.meta['rollback'], r.REPO+'/releases/tag/v1.3.5')
        self.assertEqual(set(self.meta['assets']), self.assets.keys()-{'release-manifest.json','SHA256SUMS'})
        for name, info in self.meta['assets'].items():
            self.assertEqual(info, {'bytes':len(self.assets[name]), 'sha256':sha(self.assets[name]),
                                    'url':r.DOWNLOAD+name, 'version':'1.3.6' if name==r.HA else '1.3.5'})

    def test_separate_component_build(self):
        with patch.object(r, 'webos_reference', side_effect=AssertionError('must not rebuild TV packages')):
            self.assertEqual(self.assets, r.build(self.commit))
        tv = self.meta['webOS']
        self.assertEqual(tv['version'], '1.3.0')
        self.assertIs(tv['updateRequired'], False)
        self.assertIs(tv['appUpdateRequired'], False)
        self.assertIs(tv['monitorUpdateRequired'], False)
        self.assertEqual(tv['monitorVersion'], '1.3.5')
        self.assertEqual(tv['appRelease'], r.REPO+'/releases/tag/v1.3.0')
        self.assertEqual(tv['monitorRelease'], r.REPO+'/releases/tag/v1.3.5')
        self.assertEqual(tv['monitorAsset'], 'tv-time-watch-monitor-1.3.5.tar.gz')
        self.assertEqual(tv['startupAsset'], '70-tv-time-watch.example')
        for key in ('monitorAsset', 'startupAsset'):
            self.assertEqual(self.meta['assets'][tv[key]]['url'], r.DOWNLOAD+tv[key])
        files=unpack(self.assets[r.MONITOR])
        self.assertEqual(len(files), 26)
        self.assertEqual(set(files), {'src/'+n for n in SRC} | {'src/installed-ui.json', 'VERSION', 'UI.SHA256SUMS', 'SHA256SUMS', tv['startupAsset']})
        self.assertEqual(files['VERSION'], b'1.3.5\n')
        self.assertEqual(files['SHA256SUMS'], sums({n:b for n,b in files.items() if n not in ('SHA256SUMS','70-tv-time-watch.example')}))
        self.assertEqual(sha(files['SHA256SUMS']), tv['inventorySha256'])
        self.assertEqual(sha(files['UI.SHA256SUMS']), r.TV_HASHES['uiInventorySha256'])
        self.assertEqual(sha(files['70-tv-time-watch.example']), tv['startupSha256'])
        self.assertEqual(files['70-tv-time-watch.example'], self.assets['70-tv-time-watch.example'])
        self.assertIn(tv['inventorySha256'].encode(), files[tv['startupAsset']])
        published_ui = {name:subprocess.check_output(['git','show',f'refs/tags/v1.3.0:webos/tv/{name}'],cwd=ROOT) for name in TV}
        self.assertEqual(files['UI.SHA256SUMS'], sums(published_ui))
        self.assertEqual(json.loads(files['src/installed-ui.json']), r.installed_files(ipk('1.3.0', published_ui)))
        for name in SRC:
            self.assertEqual(files['src/'+name], (ROOT/'webos/src'/name).read_bytes())

    def test_unchanged_webos(self):
        # Official HA manifests still reference published webOS 1.3.0, not the
        # unreleased lock-screen candidate. Reconstruct that reference in memory.
        tv = self.meta['webOS']
        self.assertEqual(tv['version'], '1.3.0')
        self.assertEqual(tv['release'], r.REPO+'/releases/tag/v1.3.0')
        self.assertIs(tv['appUpdateRequired'], False)
        published = 'e81b3a3'
        original = lambda name: subprocess.check_output(['git','show',f'{published}:{name}'],cwd=ROOT)
        ui = {n:original('webos/tv/'+n) for n in TV}
        package = ipk('1.3.0', ui)
        files = {'src/'+n:original('webos/src/'+n) for n in SRC}
        changed = {'quota.cjs', 'policy.cjs', 'watch.cjs'}
        for name in SRC:
            self.assertEqual(files['src/'+name] == (ROOT/'webos/src'/name).read_bytes(), name not in changed, name)
        files['src/installed-ui.json'] = as_json(r.installed_files(package))
        files['VERSION'] = b'1.3.0\n'
        files['UI.SHA256SUMS'] = sums(ui)
        files['SHA256SUMS'] = sums(files)
        files['70-tv-time-watch.example'] = original('webos/70-tv-time-watch.sh').replace(
            b'@MANIFEST_SHA256@',sha(files['SHA256SUMS']).encode())
        self.assertEqual(sha(package), 'e5c20fedb2764742904edd70f1b97920d9bc1d793482a19b7190ea1d42f74624')
        self.assertEqual(sha(archive(files)), '1fc3e1e5e74e01a468bc0d5ebfeb900d8309e2f11151547612b73afed3e200e2')

    def test_ha_metadata(self):
        self.assertEqual(len(self.runtime), 23)
        self.assertEqual(set(self.runtime), {'custom_components/tv_time_watch/'+n for n in r.RUNTIME})
        for name, data in self.runtime.items():
            self.assertEqual(data, (ROOT/name).read_bytes())
        m = json.loads(self.runtime[r.PREFIX+'manifest.json'])
        self.assertEqual([m['domain'],m['version'],m['name']], ['tv_time_watch','1.3.6','TV Time Watch'])
        self.assertEqual(m['codeowners'], ['@quangtienhn'])
        self.assertEqual(m['dependencies'], ['frontend','http','panel_custom','brands'])
        self.assertTrue(m['config_flow'] and m['single_config_entry'] and not m['requirements'])
        self.assertIn(b'"ha_monitor"', self.runtime[r.PREFIX+'__init__.py'])
        self.assertIn(b'"session_rest"', self.runtime[r.PREFIX+'client.py'])
        self.assertIn(b'id="connection"', self.runtime[r.PREFIX+'panel.js'])
        for raw in self.runtime.values():
            self.assertNotIn(b'tv-time-watch-monitor-', raw)
            self.assertNotIn(b'/releases/download/', raw)
        self.assertEqual(m['categories'], ['media_entertainment.tv_streaming'])
        self.assertEqual(m['connectivity'], ['network'])
        self.assertEqual(json.loads((ROOT/'hacs.json').read_bytes()), {'name':'TV Time Watch','homeassistant':'2026.10.0'})

    def test_panel(self):
        def keys(d):
            if isinstance(d, dict):
                return {k:keys(v) for k,v in d.items()}
            assert isinstance(d,str) and d.strip()
            return True
        en,vi = (json.loads(self.runtime[r.PREFIX+'translations/'+lang+'.json']) for lang in ('en','vi'))
        self.assertEqual(keys(en), keys(vi))
        for suffix, scale in [('',1),('@2x',2)]:
            for name, width in [('icon',256),('dark_icon',256),('logo',1028),('dark_logo',1028)]:
                data = self.runtime[r.PREFIX+f'brand/{name}{suffix}.png']
                self.assertEqual(struct.unpack('>II',data[16:24]), (width*scale,256*scale))
                self.assertTrue(data[25]==6 and data[-8:-4]==b'IEND')
        js = self.runtime[r.PREFIX+'panel.js']
        self.assertTrue(all(v in js for v in (b'tv-time-watch-panel', b'"tv_time_watch"',b'role="switch"',b'id="saveApps"')))
        credit = f'By Quang Tien - <a href="{r.REPO}" target="_blank" rel="noopener noreferrer">{r.REPO}</a>'.encode()
        self.assertEqual(js.count(credit), 1)
        # Only the static credit may link out. The panel must still work offline.
        self.assertNotRegex(js.replace(credit, b''), rb'(?i)https?://')
        self.assertFalse(any(v in js for v in (b'console.',b'localStorage',b'sessionStorage',b'fetch(')))
        self.assertIn(b'mdi:television', self.runtime[r.PREFIX+'__init__.py'])

    def test_ipk(self):
        self.assertEqual(set(self.control), {'control'})
        fields = dict(line.split(': ',1) for line in self.control['control'].decode().splitlines())
        self.assertEqual([fields[k] for k in ('Package','Version','Architecture','Description')],
                         ['com.local.tvtimewatch','1.3.0','all','TV Time Watch'])
        self.assertEqual(int(fields['Installed-Size']),sum(map(len,self.palm.values())))
        self.assertEqual(len(self.palm),10)
        ui = {n:self.palm[f'usr/palm/applications/{APP}/{n}'] for n in TV}
        self.assertEqual(ui, {n:(ROOT/'webos/tv'/n).read_bytes() for n in TV})
        self.assertEqual(ui['index.html'].count(f'By Quang Tien - {r.REPO}'.encode()), 1)
        self.assertEqual(self.monitor['UI.SHA256SUMS'],sums(ui))
        package = json.loads(self.palm[f'usr/palm/packages/{APP}/packageinfo.json'])
        self.assertEqual((package['app'],package['id'],package['version'],package['services']), (APP,APP,'1.3.0',[]))
        inventory = json.loads(self.monitor['src/installed-ui.json'])
        for path, data in self.palm.items():
            n = path.removeprefix('usr/palm/')
            self.assertEqual(inventory['ui'][n],sha(data))
            self.assertEqual(inventory['uiMeta'][n],{'uid':0,'gid':0,'mode':0o644,'size':len(data)})

    def test_monitor(self):
        hook = '70-tv-time-watch.example'
        files = self.monitor
        self.assertEqual(set(files), {'src/'+n for n in SRC} | {'src/installed-ui.json', 'VERSION', 'UI.SHA256SUMS', 'SHA256SUMS',hook})
        self.assertEqual(files['VERSION'],b'1.3.5\n')
        self.assertEqual(files['SHA256SUMS'],sums({k:v for k,v in files.items() if k not in (hook,'SHA256SUMS')}))
        # Candidate UI metadata changes the hook's pin, not monitor policy code.
        self.assertNotEqual(self.meta['webOS']['startupSha256'],sha(files[hook]))
        self.assertIn(sha(files['SHA256SUMS']).encode(),files[hook])
        for name in SRC:
            raw = files['src/'+name]
            self.assertEqual(raw,(ROOT/'webos/src'/name).read_bytes())
            for dep in re.findall(rb'require\("\./([\w.-]+)"\)',raw):
                self.assertIn('src/'+dep.decode(),files)
        for name in [hook,'src/check.cjs','src/run.cjs','src/installed-ui.cjs']:
            self.assertIn(b'/var/lib/webosbrew/tv-time-watch',files[name])
        self.assertIn(b'127.0.0.1:17831',self.palm[f'usr/palm/applications/{APP}/index.html'])
        self.assertIn(b'17831', files['src/api.cjs'])
        for port in (b'17832',b'17833'):
            self.assertIn(port,self.runtime[r.PREFIX+'const.py'])
            self.assertIn(port,files['src/pairing.cjs'])

    def test_runtime_hygiene(self):
        # Old identifiers are permitted only in the removal guide and the read-only exclusion checks.
        forbidden = re.compile(rb'(?i)yguard|youtube[-_]?guard|yt-screen-guard|\b1782[123]\b|-----BEGIN [A-Z ]+-----|github_pat_|gh[pousr]_[a-z0-9_]{20,}|[\'"]\d{6}[\'"]')
        groups = (self.runtime,) if '--ha-only' in sys.argv else (self.runtime,self.monitor,self.control,self.palm)
        for group in groups:
            for name, raw in group.items():
                self.assertFalse(forbidden.search(name.encode()+b'\n'+raw), name)
                self.assertFalse(name.endswith(('.key','.pem','.pyc','.log','.bak')) or 'data' in PurePosixPath(name).parts)

    def test_ha_import(self):
        tmp = ROOT/'.test-data'
        tmp.mkdir(mode=0o700,exist_ok=True)
        lab = Path(tempfile.mkdtemp(dir=tmp,prefix='ha-package-'))
        for name, content in self.runtime.items():
            path = lab/name
            self.assertTrue(path.resolve().is_relative_to(lab))
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(content)
        probe = ('from custom_components.tv_time_watch import config_flow, const, client; '
                 'assert (const.DOMAIN, const.PANEL, const.VERSION)==("tv_time_watch","tv-time-watch","1.3.6"); '
                 'assert const.PORT == 17832 and const.PAIR_PORT == 17833')
        env = {**os.environ,'PYTHONPATH':os.pathsep.join([str(lab),os.environ.get('PYTHONPATH','')])}
        subprocess.run([sys.executable,'-B','-c',probe],cwd=lab,check=True,env=env,timeout=90)

    def test_clean_install(self):
        tmp = ROOT/'.test-data'
        tmp.mkdir(mode=0o700,exist_ok=True)
        lab = Path(tempfile.mkdtemp(dir=tmp,prefix='clean-'))
        for folder, group in [('config',self.runtime),('monitor',self.monitor)]:
            for name, content in group.items():
                path = lab/folder/name
                self.assertTrue(path.resolve().is_relative_to(lab/folder))
                path.parent.mkdir(parents=True,exist_ok=True)
                path.write_bytes(content)
        probe = ('from custom_components.tv_time_watch import config_flow, const, client; '
                   'assert (const.DOMAIN, const.PANEL, const.VERSION)==("tv_time_watch","tv-time-watch","1.3.6"); '
                 'assert const.PORT == 17832 and const.PAIR_PORT == 17833')
        env = {**os.environ,'PYTHONPATH':os.pathsep.join([str(lab/'config'),os.environ.get('PYTHONPATH','')])}
        subprocess.run([sys.executable,'-B','-c',probe],cwd=lab/'config',check=True,env=env,timeout=90)
        subprocess.run([os.getenv('TV_TIME_WATCH_NODE','node'),ROOT/'tests/installed.cjs',lab],
                       cwd=lab,check=True,timeout=30)

    def test_documentation(self):
        docs = read(ROOT, ('README.md', 'CLEAN-INSTALL.md', 'TROUBLESHOOTING.md', 'IDENTIFIERS.md', 'TEST-REPORT.md',
                           'RELEASE-NOTES.md', 'UPDATE-INSTRUCTIONS.md', 'SECURITY.md', 'CHANGELOG.md', 'MIGRATION.md',
                           'RELEASE-CHECKLIST.md'))
        for name, data in docs.items():
            if name in ('README.md', 'RELEASE-NOTES.md', 'UPDATE-INSTRUCTIONS.md', 'CHANGELOG.md', 'RELEASE-CHECKLIST.md'):
                self.assertIn(r.VERSION.encode(), data, name)
            for target in re.findall(r'\]\(([^)]+)\)',data.decode()):
                if target.startswith(('https://','#')):
                    if target.startswith(r.DOWNLOAD):
                        self.assertIn(target.removeprefix(r.DOWNLOAD),self.assets)
                else:
                    self.assertTrue((ROOT/target.split('#')[0]).is_file(),target)


if __name__ == '__main__':
    if not __debug__ or len(set(sys.argv[1:])) != len(sys.argv[1:]) or set(sys.argv[1:]) - {'--check', '--ha-only'}:
        raise SystemExit('usage: python -B tests/package.py [--check] [--ha-only]')
    selected = ['Packages.'+name for name in ('test_distribution', 'test_separate_component_build', 'test_ha_metadata',
                'test_panel', 'test_runtime_hygiene', 'test_ha_import', 'test_documentation')] if '--ha-only' in sys.argv else None
    unittest.main(argv=sys.argv[:1],defaultTest=selected,verbosity=2)
