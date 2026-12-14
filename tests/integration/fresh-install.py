"""Install a local CoCalculator release archive on a disposable Nextcloud 35."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
from xml.etree import ElementTree


def install(archive, php, source):
    source = source.resolve()
    with tempfile.TemporaryDirectory(prefix='cocalculator-package-') as temp:
        root = Path(temp)
        server = root / 'server'
        # A fresh configuration and data directory belong to this test alone.
        shutil.copytree(source, server, ignore=lambda directory, names:
                        {'config', 'data'} if Path(directory) == source else set())
        (server / 'config').mkdir()
        (server / 'config/CAN_INSTALL').touch()
        app = server / 'apps/cocalculator'
        if app.exists():
            raise RuntimeError('The Nextcloud reference already contains CoCalculator')
        env = {**os.environ, 'CI': 'true', 'NEXTCLOUD_CONFIG_DIR': str(server / 'config')}

        def occ(*args):
            return subprocess.check_output(
                [php, '-d', 'memory_limit=512M', 'occ', *args], cwd=server, env=env, text=True,
            ).strip()

        occ('maintenance:install', '--database', 'sqlite', '--disable-admin-user',
            '--data-dir', str(root / 'data'), '--no-interaction')
        status = json.loads(occ('status', '--output=json'))
        if not status['installed'] or status['versionstring'].split('.')[0] != '35':
            raise RuntimeError('Expected a new Nextcloud 35 installation')

        with tarfile.open(archive, 'r:gz') as package:
            members = package.getmembers()
            for entry in members:
                parts = Path(entry.name).parts
                if parts[:1] != ('cocalculator',) or '..' in parts or not (entry.isfile() or entry.isdir()):
                    raise ValueError(f'Unexpected package entry: {entry.name}')
            package.extractall(server / 'apps', members=members, filter='data')
            expected = ElementTree.parse(app / 'appinfo/info.xml').findtext('version')
            occ('app:enable', 'cocalculator')
            enabled = json.loads(occ('app:list', '--output=json'))['enabled']
            if not expected or enabled.get('cocalculator') != expected:
                raise RuntimeError(f'CoCalculator {expected} did not enable')
            files = [entry for entry in members if entry.isfile()]
            for entry in files:
                if (server / 'apps' / entry.name).read_bytes() != package.extractfile(entry).read():
                    raise RuntimeError(f'Installed file differs from archive: {entry.name}')
        return {'server': status['versionstring'], 'version': expected, 'runtimeFiles': len(files),
                'sha256': hashlib.sha256(archive.read_bytes()).hexdigest()}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('--php', default=os.environ.get('PHP_BIN', 'php'))
    parser.add_argument('--source', type=Path, default=os.environ.get('COCALC_NC_SOURCE'),
                        required=not os.environ.get('COCALC_NC_SOURCE'), help='Clean Nextcloud 35 distribution')
    args = parser.parse_args()
    print(json.dumps(install(args.archive.resolve(), args.php, args.source)))
