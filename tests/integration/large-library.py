#!/usr/bin/env python3
"""Retain 601 new sheets on NC35; exercise cold bounded navigation and pins."""
from pathlib import Path
import importlib.util, argparse, json, os, secrets, tempfile, time
from urllib.parse import unquote
from xml.etree import ElementTree as ET
spec = importlib.util.spec_from_file_location('beta_http', Path(__file__).with_name('beta-http.py'))
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)

parser = argparse.ArgumentParser()
parser.add_argument('--resume-35')
parser.add_argument('--instance', choices=('35', '35-fresh'), default=os.environ.get('COCALC_TEST_INSTANCE', '35'))
args = parser.parse_args()
for version in (args.instance,):
    with tempfile.TemporaryDirectory(prefix='cocalculator-large-library-') as temporary:
        cloud = m.Cloud(version, temporary); cloud.login('testuser')
        label = args.resume_35 or 'Beta-Lasttest-601-' + time.strftime('%Y%m%d-%H%M%S') + '-' + secrets.token_hex(3)
        m.check(label.startswith('Beta-Lasttest-601-') and '/' not in label, 'Only dedicated load fixtures may be resumed')
        status, body, _ = cloud.api('folders', 'testuser', 'POST', {'name': label})
        m.check(status == 200 or status == 409 and args.resume_35, 'Create load-test folder')
        folder = '/CoCalculator/' + label
        status, existing_xml, _ = cloud.dav('testuser', folder, 'PROPFIND', '<d:propfind xmlns:d="DAV:"><d:prop><d:getetag/></d:prop></d:propfind>', {'Depth': '1', 'Content-Type': 'application/xml'})
        m.check(status == 207, 'List own load-test folder')
        existing = {unquote(node.text).rstrip('/').split('/')[-1] for node in ET.fromstring(existing_xml).findall('.//{DAV:}href')}
        document = json.loads(Path(__file__).with_name('fixture.json').read_text())
        document['title'] = 'Beta-Lasttest – Wiederverwendbares Rechenblatt'
        source = json.dumps(document, ensure_ascii=False)
        oldest = folder + '/000-Angeheftetes-Blatt.cocalc'
        status = 201 if oldest.split('/')[-1] in existing else cloud.dav('testuser', oldest, 'PUT', source, {'If-None-Match': '*'})[0]
        m.check(status == 201 or status == 412 and cloud.dav('testuser', oldest)[1] == source, 'Create or verify own pin fixture')
        pin = cloud.metadata('testuser', oldest)['fileId']
        m.check(cloud.api('settings/pins', 'testuser', 'POST', {'fileId': pin, 'pinned': True})[0] == 200, 'Pin oldest fixture')
        def create(index):
            path = folder + '/Lasttest-' + str(index).zfill(4) + '.cocalc'
            if path.split('/')[-1] in existing: return
            status = cloud.dav('testuser', path, 'PUT', source, {'If-None-Match': '*'})[0]
            m.check(status == 201 or status == 412 and cloud.dav('testuser', path)[1] == source, 'Create or verify own load fixture, status ' + str(status))
        try:
            start = time.monotonic()
            # Concurrent creates in the same directory can legitimately return 423.
            for index in range(1, 601): create(index)
            status, body, elapsed = cloud.api('sheets', 'testuser')
            listing = json.loads(body)
            m.check(status == 200 and listing['truncated'] and len(listing['sheets']) == 500, 'Bounded recent-file listing')
            m.check(any(s['fileId'] == pin for s in listing['sheets']), 'Old pin survives storage search limit')
            cold = [s for s in listing['sheets'] if s['path'].startswith(folder + '/')]
            m.check(len(cold) >= 490 and all(s['appearancePending'] for s in cold), 'Cold listing returns metadata without reading bodies')
            m.check(all('firstAreaNote' not in s for s in cold), 'No speculative note previews')
            first = cold[0]
            status, body, opening = cloud.api('sheets/' + first['fileId'] + '?details=false', 'testuser')
            m.check(status == 200, 'Direct opening bypasses large list')
            status, body, hydration = cloud.api('sheets?fileIds=' + ','.join(s['fileId'] for s in cold[:16]), 'testuser')
            m.check(status == 200 and len(json.loads(body)['sheets']) == 16, 'Bounded appearance hydration')
            samples = []
            for _ in range(3):
                status, body, seconds = cloud.api('sheets', 'testuser'); m.check(status == 200, 'Repeated listing')
                samples.append(round(seconds * 1000, 1))
            print(json.dumps({'nextcloud': version, 'created': 601, 'secondsToCreate': round(time.monotonic()-start, 1),
                'coldListMs': round(elapsed*1000, 1), 'warmListMs': samples, 'directMetadataMs': round(opening*1000, 1),
                'hydrate16Ms': round(hydration*1000, 1), 'folder': folder, 'directFileId': first['fileId'], 'oldPinFileId': pin}), flush=True)
        finally:
            cloud.api('settings/pins', 'testuser', 'POST', {'fileId': pin, 'pinned': False})
