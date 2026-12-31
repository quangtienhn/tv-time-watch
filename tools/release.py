"""Reproducible TV Time Watch release. Outputs are exclusive to one clean Git commit."""

import argparse
import json
import re
import subprocess
import tarfile
from io import BytesIO
from pathlib import Path
from zipfile import ZIP_STORED, ZipFile, ZipInfo

from archives import APP, SRC, TV, archive, as_json, check, ipk, read, sha, sums

ROOT = Path(__file__).resolve().parents[1]
DOMAIN = 'tv_time_watch'
PREFIX = f'custom_components/{DOMAIN}/'
VERSION = '1.3.6'
TV_VERSION = '1.3.0'
MONITOR_VERSION = '1.3.5'
MONITOR = f'tv-time-watch-monitor-{MONITOR_VERSION}.tar.gz'
TAG = 'v' + VERSION
REPO = 'https://github.com/quangtienhn/tv-time-watch'
DOWNLOAD = f'{REPO}/releases/download/{TAG}/'
HA = f'tv-time-watch-{VERSION}.zip'
TV_RELEASE = f'{REPO}/releases/tag/v{TV_VERSION}'
HOOK = '70-tv-time-watch'
# Published v1.3.0 compatibility hashes, also retained in the v1.3.1 manifest.
# Only the UI inventory stays pinned to 1.3.0 for this Monitor update.
TV_HASHES = {
    'startupSha256': '487d41f3261fbfb0c26aac25e820877e0577c85767c4a725d19a5206312e00cb',
    'inventorySha256': '1149ceb4d20ddf5b35109e667bff04795bb479a897536e2201436ee9e665ac94',
    'uiInventorySha256': '007fc2d4ef2691802fce41ba4e09af596f4c0034f7ee4643473b1bd27d66d3d3',
}
RUNTIME = ('__init__.py', 'cache.py', 'client.py', 'config_flow.py', 'const.py', 'manifest.json', 'pairing.py', 'panel.js',
           'sensor.py', 'binary_sensor.py', 'entity.py', 'services.yaml', 'wallpaper.py',
           'brand/dark_icon.png', 'brand/dark_icon@2x.png',
           'translations/en.json', 'translations/vi.json', 'brand/icon.png', 'brand/icon@2x.png',
           'brand/logo.png', 'brand/logo@2x.png', 'brand/dark_logo.png', 'brand/dark_logo@2x.png')


def inputs(folder, names):
    base = ROOT / folder
    inventory = {p.relative_to(base).as_posix() for p in base.rglob('*') if p.is_file() and '__pycache__' not in p.parts}
    check(inventory == set(names), f'Unexpected file set: {folder}')
    files = read(base, names)
    for name, data in files.items():
        check((base / name).stat().st_nlink == 1, name)
        if not name.endswith('.png'):
            check(not re.search(rb'github_pat_|gh[pousr]_[a-z0-9_]{20,}|[\'"]\d{6}[\'"]|[a-z]:\\(?:users|workspace)\\|'
                                rb'\b(?:pin|password|token|digest|salt)[\'"]?\s*[:=]\s*[\'"][a-z0-9_+/=-]{6,}[\'"]',
                                data, re.IGNORECASE), 'Review sensitive data in '+name)
    return files


def ha_zip():
    runtime = inputs(PREFIX, RUNTIME)
    meta = json.loads(runtime['manifest.json'])
    check(meta['version'] == VERSION and meta['domain'] == DOMAIN and meta['name'] == 'TV Time Watch' and
          meta['documentation'] == REPO+'#readme' and meta['issue_tracker'] == REPO+'/issues', 'HA metadata')
    data = BytesIO()
    with ZipFile(data, 'w', compression=ZIP_STORED) as z:
        for name, raw in sorted(runtime.items()):
            info = ZipInfo(PREFIX+name, (2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, raw)
    return data.getvalue()


def installed_files(package):
    """Derive the startup inventory from the actual IPK data member, including packageinfo."""
    check(package.startswith(b'!<arch>\n'), 'IPK magic')
    pos = 8
    for member in (b'debian-binary', b'control.tar.gz', b'data.tar.gz'):
        header = package[pos:pos+60]
        check(header[:16].strip() == member and header[-2:] == b'`\n', 'IPK member')
        length = int(header[48:58])
        pos += 60
        data = package[pos:pos+length]
        pos += length + length % 2
    check(pos == len(package), 'IPK length')
    hashes, attrs = {}, {}
    with tarfile.open(fileobj=BytesIO(data), mode='r:gz') as tar:
        for item in tar:
            if item.isdir():
                continue
            name = item.name.removeprefix('./usr/palm/')
            check(item.isfile() and item.uid == item.gid == 0 and item.mode == 0o644 and name not in hashes, name)
            hashes[name] = sha(tar.extractfile(item).read())
            attrs[name] = {'uid': item.uid, 'gid': item.gid, 'mode': item.mode, 'size': item.size}
    expected = {f'applications/{APP}/{name}' for name in TV} | {f'packages/{APP}/packageinfo.json'}
    check(set(hashes) == expected, 'IPK inventory')
    return {'ui': hashes, 'uiMeta': attrs}


def webos_reference():
    """Reproduce the existing TV inventory in memory for compatibility checks."""
    ui = inputs('webos/tv', TV)
    check(json.loads(ui['appinfo.json'])['title'] == 'TV Time Watch', 'app title')
    package = ipk(TV_VERSION, ui)
    files = {'src/'+name: data for name, data in inputs('webos/src', SRC).items()}
    files['src/installed-ui.json'] = as_json(installed_files(package))
    files['VERSION'] = (MONITOR_VERSION+'\n').encode()
    files['UI.SHA256SUMS'] = sums(ui)
    files['SHA256SUMS'] = sums(files)
    template = read(ROOT/'webos', [HOOK+'.sh'])[HOOK+'.sh']
    check(template.count(b'@MANIFEST_SHA256@') == 1, 'startup manifest placeholder')
    hook = template.replace(b'@MANIFEST_SHA256@', sha(files['SHA256SUMS']).encode())
    files[HOOK+'.example'] = hook
    return package, files


def monitor_release():
    """Monitor-only update paired to the unchanged, published TV App 1.3.0.

    The local lock-screen candidate is not the published IPK. Derive its exact
    installation inventory in RAM from the immutable published source instead.
    Never output an IPK or copy deployment data/credentials into a release.
    """
    ui = {name: subprocess.check_output(['git', 'show', f'refs/tags/v{TV_VERSION}:webos/tv/{name}'], cwd=ROOT) for name in TV}
    check(sha(sums(ui)) == TV_HASHES['uiInventorySha256'], 'published TV UI inventory mismatch')
    package = ipk(TV_VERSION, ui)
    files = {'src/'+name: raw for name, raw in inputs('webos/src', SRC).items()}
    files['src/installed-ui.json'] = as_json(installed_files(package))
    files['VERSION'] = (MONITOR_VERSION+'\n').encode()
    files['UI.SHA256SUMS'] = sums(ui)
    files['SHA256SUMS'] = sums(files)
    template = read(ROOT/'webos', [HOOK+'.sh'])[HOOK+'.sh']
    check(template.count(b'@MANIFEST_SHA256@') == 1, 'startup manifest placeholder')
    hook = template.replace(b'@MANIFEST_SHA256@', sha(files['SHA256SUMS']).encode())
    files[HOOK+'.example'] = hook
    return files, hook


def build(commit):
    """Independent HA ZIP and Monitor tar; never deploy or rebuild the TV App."""
    files, hook = monitor_release()
    assets = {HA: ha_zip(), MONITOR: archive(files), HOOK+'.example': hook}
    manifest = {
        'name': 'TV Time Watch', 'version': VERSION, 'tag': TAG, 'commit': commit,
        'repository': REPO, 'source': f'{REPO}/tree/{commit}', 'release': f'{REPO}/releases/tag/{TAG}',
        'cleanInstallRequired': False, 'upgradeFrom': '1.3.5', 'rollback': REPO+'/releases/tag/v1.3.5',
        'upgradeGuide': f'{REPO}/blob/{commit}/UPDATE-INSTRUCTIONS.md', 'stateSchema': 2, 'protocol': 3,
        'realDeviceAcceptance': 'pending',
        'homeAssistant': {'version': VERSION, 'domain': DOMAIN, 'panel': '/tv-time-watch', 'minimumCore': '2026.10.0'},
        'webOS': {'version': TV_VERSION, 'monitorVersion': MONITOR_VERSION,
                  'updateRequired': False, 'appUpdateRequired': False, 'monitorUpdateRequired': False, 'release': TV_RELEASE,
                  'appRelease': TV_RELEASE, 'monitorRelease': f'{REPO}/releases/tag/v{MONITOR_VERSION}',
                  'monitorAsset': MONITOR, 'startupAsset': HOOK+'.example',
                  'appId': APP, 'architecture': 'all', 'firmware': '10.3.2-33', 'node': '16.20.2',
                  'monitor': '/var/lib/webosbrew/tv-time-watch', 'startup': '/var/lib/webosbrew/init.d/'+HOOK,
                  'startupSha256': sha(hook), 'inventorySha256': sha(files['SHA256SUMS']),
                  'uiInventorySha256': sha(files['UI.SHA256SUMS'])},
        'ports': {'loopback': 17831, 'mutualTLS': 17832, 'temporaryPairing': 17833},
        'assets': {name: {'version': VERSION if name == HA else MONITOR_VERSION, 'bytes': len(raw), 'sha256': sha(raw), 'url': DOWNLOAD+name}
                   for name, raw in assets.items()},
        'checksums': DOWNLOAD+'SHA256SUMS', 'manifest': DOWNLOAD+'release-manifest.json',
    }
    assets['release-manifest.json'] = as_json(manifest)
    assets['SHA256SUMS'] = sums(assets)
    return assets


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT, text=True).strip()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--check', action='store_true', help='dry run; never write assets')
    mode.add_argument('--verify', action='store_true', help='compare a previous build of this commit')
    args = parser.parse_args()
    commit = git('rev-parse', 'HEAD')
    if not args.check:
        check(not git('status', '--porcelain'), 'commit changes before building a release')
    assets = build(commit)
    check(assets == build(commit), 'non-reproducible release')
    if not args.check:
        out = ROOT/'dist'/VERSION/commit
        check(out.resolve() == out, 'unexpected output path')
        if not args.verify:
            out.mkdir(parents=True, exist_ok=True)
        for name, raw in assets.items():
            path = out/name
            check(path.resolve() == path, name)
            if not args.verify and not path.exists():
                with path.open('xb') as f:
                    f.write(raw)
            check(path.read_bytes() == raw, 'different asset: '+name)
        check(set(assets) == {p.name for p in out.iterdir()}, 'unexpected release contents')
        print(out.relative_to(ROOT))
    print(sums(assets).decode(), end='')


if __name__ == '__main__':
    main()
