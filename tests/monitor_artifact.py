"""Run unmodified lifecycle tests against only the shipped Monitor tar for HEAD."""

import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

from package import ROOT, SRC, r, sha, sums, unpack


def main():
    if not __debug__:
        raise SystemExit('Assertions required')
    commit = r.git('rev-parse', 'HEAD')
    out = ROOT / 'dist' / r.VERSION / commit
    assets = {p.name: p.read_bytes() for p in out.iterdir()}
    manifest = json.loads(assets['release-manifest.json'])
    assert manifest['commit'] == commit and manifest['tag'] == r.TAG
    assert assets['SHA256SUMS'] == sums({k: v for k, v in assets.items() if k != 'SHA256SUMS'})
    tv = manifest['webOS']
    assert tv['monitorAsset'] == r.MONITOR and tv['monitorVersion'] == r.MONITOR_VERSION
    raw = assets[r.MONITOR]
    assert sha(raw) == manifest['assets'][r.MONITOR]['sha256']
    files = unpack(raw)
    hook = tv['startupAsset']
    assert hook == '70-tv-time-watch.example' and files[hook] == assets[hook]
    assert set(files) == {'src/'+n for n in SRC} | {'src/installed-ui.json', 'VERSION', 'UI.SHA256SUMS', 'SHA256SUMS', hook}
    assert len(files) == 26 and files['VERSION'] == (r.MONITOR_VERSION+'\n').encode()
    assert files['SHA256SUMS'] == sums({k: v for k, v in files.items() if k not in ('SHA256SUMS', hook)})
    assert sha(files['SHA256SUMS']) == tv['inventorySha256'] and tv['inventorySha256'].encode() in files[hook]
    assert sha(files[hook]) == tv['startupSha256'] and sha(files['UI.SHA256SUMS']) == tv['uiInventorySha256']

    # Only tests/fixtures come from Git. ../src in the sandbox contains exclusively
    # tar members, even when a source checkout is present on the same machine.
    tmp = ROOT / '.test-data'
    tmp.mkdir(exist_ok=True)
    lab = Path(tempfile.mkdtemp(prefix='monitor-artifact-', dir=tmp))
    for name, data in files.items():
        path = lab / name
        assert path.resolve().is_relative_to(lab)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    for name in SRC:
        original = subprocess.check_output(['git', 'show', f'{commit}:webos/src/{name}'], cwd=ROOT)
        assert (lab / 'src' / name).read_bytes() == original, name
    suites = {'rest.test.cjs': 17, 'session-lifecycle.test.cjs': 10, 'schedule.test.cjs': 23}
    (lab / 'test').mkdir()
    for name in ['helpers.cjs', 'tv.cjs', *suites]:
        test = subprocess.check_output(['git', 'show', f'{commit}:webos/test/{name}'], cwd=ROOT)
        (lab / 'test' / name).write_bytes(test)
    env = {k: v for k, v in os.environ.items() if k not in ('NODE_OPTIONS', 'NODE_PATH')}
    env.update({key: str(lab) for key in ('TEMP', 'TMP', 'TMPDIR', 'XDG_CACHE_HOME')})
    print(f'Monitor {out.name}/{r.MONITOR} SHA256 {sha(raw)}; 21/21 source files match Git')
    for suite, count in suites.items():
        result = subprocess.run(['node', '--test', '--test-reporter=tap', 'test/'+suite],
                                cwd=lab, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=90, check=False)
        (lab / (suite+'.tap')).write_bytes(result.stdout)
        text = result.stdout.decode('utf-8')
        summary = dict(re.findall(r'^# (tests|pass|fail|cancelled|skipped|todo) (\d+)\s*$', text, re.MULTILINE))
        if result.returncode or any(summary.get(k) != str(count) for k in ('tests', 'pass')) or any(
                summary.get(k) != '0' for k in ('fail', 'cancelled', 'skipped', 'todo')):
            raise AssertionError(f'{suite}: {summary}, exit {result.returncode}; inspect {lab.name}/{suite}.tap')
        print(f'PASS {suite}: {count}/{count}, no skips')
    print('PASS artifact lifecycle. TAP evidence:', lab.relative_to(ROOT))


if __name__ == '__main__':
    main()
