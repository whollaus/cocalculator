"""NC35 acceptance on a test instance with viewing without download disabled."""
import json
from pathlib import Path
import runpy
import secrets
import tempfile


def verify(cloud, expect_cached_listing=False):
    label = 'Freigabe-Vorschau-' + secrets.token_hex(4)
    path = '/' + label + '.cocalc'
    fixture = json.loads(Path(__file__).with_name('fixture.json').read_text())
    fixture.update(title=label, icon='star', color='blue')
    fixture['containers'][0].update(note='Vorschau-Beispiel', text='#Beispiel')
    status, _, _ = cloud.dav('admin', path, 'PUT', json.dumps(fixture), {'If-None-Match': '*'})
    assert status == 201
    file_id = cloud.metadata('admin', path)['fileId']
    shares = 'apps/files_sharing/api/v1/shares'
    share = cloud.ocs(shares, 'POST', {'path': path, 'shareType': 0, 'shareWith': 'testuser', 'permissions': 1})
    share_route = shares + '/' + str(share['id'])

    def metadata(user):
        status, body, _ = cloud.api('sheets/' + file_id, user)
        assert status == 200
        return json.loads(body)

    try:
        # Warm the recipient's cache on the same file and ETag.
        allowed = metadata('testuser')
        assert allowed['firstAreaNote'] == 'Vorschau-Beispiel' and allowed['tags'] == ['Beispiel']
        if expect_cached_listing:
            status, body, _ = cloud.api('sheets', 'testuser')
            assert status == 200
            warm = next(s for s in json.loads(body)['sheets'] if s['fileId'] == file_id)
            assert not warm['appearancePending'] and warm['firstAreaNote'] == allowed['firstAreaNote']
        attributes = [{'scope': 'permissions', 'key': 'download', 'value': False}]
        cloud.ocs(share_route, 'PUT', {'attributes': json.dumps(attributes)})
        assert cloud.dav('testuser', allowed['path'])[0] == 403, 'The fixture must deny content in NC35 itself'
        restricted = metadata('testuser')
        status, body, _ = cloud.api('sheets?fileIds=' + file_id, 'testuser')
        assert status == 200
        batch, = json.loads(body)['sheets']
        results = [restricted, batch]
        # The regular sidebar also lists shares mounted in the configured sheet folder.
        if allowed['path'].startswith('/CoCalculator/'):
            status, body, _ = cloud.api('sheets', 'testuser')
            assert status == 200
            results.append(next(s for s in json.loads(body)['sheets'] if s['fileId'] == file_id))
        for result in results:
            assert result['fileId'] == file_id and result['etag'] == allowed['etag']
            assert result['firstAreaNote'] == '' and result['tags'] == []
            assert result['icon'] == 'page' and result['color'] is None
        assert metadata('admin')['firstAreaNote'] == 'Vorschau-Beispiel'
        print('PASS: recipient preview allowed, restricted DAV 403, restricted detail and batch neutral, owner preview intact')
    finally:
        cloud.ocs(share_route, 'DELETE')


if __name__ == '__main__':
    Cloud = runpy.run_path(str(Path(__file__).with_name('beta-http.py')))['Cloud']
    with tempfile.TemporaryDirectory() as directory:
        cloud = Cloud('35', directory)
        for user in ('admin', 'testuser'):
            cloud.login(user)
        verify(cloud)
