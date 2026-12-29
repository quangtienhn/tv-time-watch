"""Deterministic webOS packages. No deployment or device access."""
import hashlib
import json
import re
import struct
import tarfile
import xml.etree.ElementTree as ET
import zlib
from io import BytesIO
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1] / "webos"
APP = 'com.local.tvtimewatch'
EPOCH = 1798243200
TV = ['appinfo.json', 'icon.png', 'largeIcon.png', 'index.html', 'mountains.svg', 'night.svg', 'ocean.svg', 'screen.css', 'screen.js']
SRC = ['api.cjs', 'apps.cjs', 'backoff.sh', 'boot.cjs', 'check.cjs', 'ctl.cjs', 'device.cjs',
       'installed-ui.cjs', 'luna.cjs', 'navigation.cjs', 'pairing.cjs', 'parent.sh', 'pin.cjs',
       'policy.cjs', 'quota.cjs', 'run.cjs', 'storage.cjs', 'supervise.sh', 'watch.cjs', 'catalog.cjs', 'wallpaper.cjs']


def check(ok, what):
    if not ok:
        raise ValueError(what)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def as_json(obj):
    return (json.dumps(obj, indent=2, ensure_ascii=False, sort_keys=True) + '\n').encode()


def sums(files):
    return ''.join(f'{sha(data)}  {name}\n' for name, data in sorted(files.items())).encode()


def read(folder, names):
    result = {}
    for name in names:
        f = folder / name
        check(f.resolve() == f and f.is_file(), 'non-regular source: ' + name)
        raw = f.read_bytes()
        if not name.endswith('.png'):
            raw = raw.replace(b'\r\n', b'\n')
            raw.decode('utf8')
            check(b'-----BEGIN ' not in raw and b'\0' not in raw, 'unexpected material: ' + name)
        result[name] = raw
    return result


def portable_gzip(raw):
    """RFC 1952 with stored DEFLATE blocks: identical on zlib and zlib-ng."""
    # Both payloads are small. Use fixed block boundaries instead of relying on
    # library-specific compression decisions, timestamps or platform bytes.
    data = bytearray(struct.pack('<BBBBIBB', 0x1f, 0x8b, 8, 0, EPOCH, 0, 255))
    for offset in range(0, max(1, len(raw)), 65535):
        chunk = raw[offset:offset + 65535]
        final = int(offset + len(chunk) == len(raw))
        data.extend(struct.pack('<BHH', final, len(chunk), len(chunk) ^ 0xffff))
        data.extend(chunk)
    data.extend(struct.pack('<II', zlib.crc32(raw), len(raw) & 0xffffffff))
    return bytes(data)


def archive(files, dot=False):
    dirs = {str(d) for name in files for d in PurePosixPath(name).parents if str(d) != '.'}
    raw = BytesIO()
    with tarfile.open(fileobj=raw, mode='w', format=tarfile.GNU_FORMAT) as tar:
        for name in sorted(dirs) + sorted(files):
            check('..' not in name and not name.startswith('/') and '\\' not in name, name)
            ti = tarfile.TarInfo(('./' if dot else '') + name)
            ti.mtime = EPOCH
            if name in dirs:
                ti.type = tarfile.DIRTYPE
                ti.mode = 0o755
                tar.addfile(ti)
            else:
                ti.mode = 0o755 if name.endswith('.sh') else 0o644
                ti.size = len(files[name])
                tar.addfile(ti, BytesIO(files[name]))
    data = portable_gzip(raw.getvalue())
    with tarfile.open(fileobj=BytesIO(data), mode='r:gz') as tar:
        seen = set()
        for item in tar:
            name = item.name.removeprefix('./')
            check(name not in seen and item.uid == item.gid == 0, name)
            seen.add(name)
            if name in dirs:
                check(item.isdir() and item.mode == 0o755, name)
            else:
                check(item.isfile() and item.mode == (0o755 if name.endswith('.sh') else 0o644), name)
                check(tar.extractfile(item).read() == files[name], name)
        check(seen == dirs | files.keys(), 'incomplete archive')
    return data


def ar(members):
    result = b'!<arch>\n'
    for name, data in members.items():
        result += f'{name:<16}{EPOCH:<12}{0:<6}{0:<6}{0o100644:<8o}{len(data):<10}`\n'.encode()
        result += data + (b'\n' if len(data) % 2 else b'')
    pos = 8
    for name, expected in members.items():
        hdr = result[pos:pos+60]
        check(hdr[:16].decode().strip() == name and hdr[-2:] == b'`\n', name)
        length = int(hdr[48:58]); pos += 60
        check(result[pos:pos+length] == expected, name)
        pos += length + length%2
    check(pos == len(result), 'extra IPK members')
    return result


def ipk(version, app=None):
    if app is None:
        app = read(ROOT/'tv', TV)
    check(set(app) == set(TV), 'unexpected TV files')
    info = json.loads(app['appinfo.json'])
    check(info['id'] == APP and info['type'] == 'web' and info['version'] == version and
          info['main'] == 'index.html' and info['disableBackHistoryAPI'] is True, 'webOS metadata')
    check(info['vendor'] and info['title'] and re.fullmatch(r'\d+\.\d+\.\d+', version), 'version')
    for key, size in [('icon',80), ('largeIcon',130)]:
        b = app[info[key]]
        check(b[:8] == b'\x89PNG\r\n\x1a\n' and struct.unpack('>II', b[16:24]) == (size,size), key)
    for name in ('mountains.svg','ocean.svg','night.svg'):
        ET.fromstring(app[name])
    check(all(ref.decode() in app for ref in re.findall(rb'(?:src|href)="([^"]+)"',app['index.html'])), 'missing asset')
    check(b'127.0.0.1:17831' in app['screen.js'] and b'127.0.0.1:17831' in app['index.html'], 'UI address')
    meta = {'app': APP,'id': APP,'loc_name': info['title'],'package_format_version':2,'services':[],
            'vendor':info['vendor'],'version':version}
    files = {'usr/palm/applications/'+APP+'/'+name:b for name,b in app.items()}
    files['usr/palm/packages/'+APP+'/packageinfo.json'] = as_json(meta)
    size = sum(map(len,files.values()))
    control = (f'Package: {APP}\nVersion: {version}\nSection: misc\nPriority: optional\nArchitecture: all\n'
               f'Installed-Size: {size}\nMaintainer: {info["vendor"]}\nDescription: {info["title"]}\n'
               'webOS-Package-Format-Version: 2\nwebOS-Packager-Version: 1.0.0\n')
    return ar({'debian-binary':b'2.0\n', 'control.tar.gz':archive({'control':control.encode()},True),
               'data.tar.gz':archive(files,True)})
