#!/usr/bin/env python3
"""Local NC35 acceptance: isolated fixtures, no credentials in output.
Run from any directory. See README.md before running (creates test shares/users).
"""
from pathlib import Path
import argparse, base64, html, json, os, re, secrets, subprocess, tempfile, time
from urllib.parse import quote, urlencode
from xml.etree import ElementTree as ET

os.umask(0o077)

def check(value, message):
    if not value:
        raise AssertionError(message)

class Cloud:
    def __init__(self, version, directory):
        check(version in ('35', '35-fresh'), 'Only local Nextcloud 35 instances are supported')
        self.base = os.environ['COCALC_TEST_URL'].rstrip('/')
        check(self.base.startswith('https://'), 'Test credentials require an HTTPS origin')
        self.directory = Path(directory)
        self.accounts = {user: os.environ[var] for user, var in (
            ('admin', 'COCALC_ADMIN_PASSWORD'), ('testuser', 'COCALC_READER_PASSWORD'))}
        self.tokens = {}

    def request(self, path, user=None, method='GET', data=None, headers=None, auth=None):
        # Secret values are passed on stdin, never in argv, logs or source files.
        args = ['curl', '--silent', '--show-error', '--max-time', '45', '--config', '-', '--request', method,
                '--write-out', '\n%{http_code}\n%{time_total}', self.base + path]
        config = []
        credentials = auth or ((user, self.accounts[user]) if user else None)
        if credentials:
            encoded = base64.b64encode((':'.join(credentials)).encode()).decode()
            config.append('header = ' + json.dumps('Authorization: Basic ' + encoded))
        if user:
            jar = str(self.directory / (user + '.cookies'))
            args += ['--cookie', jar, '--cookie-jar', jar]
        for key, value in (headers or {}).items():
            config.append('header = ' + json.dumps(key + ': ' + value))
        if data is not None: config.append('data = ' + json.dumps(data, ensure_ascii=False))
        result = subprocess.run(args, input='\n'.join(config), text=True, capture_output=True)
        check(result.returncode == 0, 'HTTP transport failed (credentials and response omitted)')
        body, status, seconds = result.stdout.rsplit('\n', 2)
        return int(status), body, float(seconds)

    def login(self, user):
        status, body, _ = self.request('/index.php/apps/cocalculator/', user)
        check(status == 200, 'Authenticated app entry')
        token = re.search(r'data-requesttoken="([^"]+)"', body)
        check(token is not None, 'Request token provided')
        self.tokens[user] = html.unescape(token.group(1))

    def api(self, path, user='admin', method='GET', data=None):
        headers = {'Content-Type': 'application/json'}
        if user: headers['requesttoken'] = self.tokens[user]
        return self.request('/index.php/apps/cocalculator/api/' + path, user, method,
                            json.dumps(data) if data is not None else None, headers)

    def ocs(self, path, method='GET', data=None):
        status, body, _ = self.request('/ocs/v2.php/' + path + '?format=json', 'admin', method,
            urlencode(data) if data is not None else None,
            {'OCS-APIRequest': 'true', 'Content-Type': 'application/x-www-form-urlencoded', 'requesttoken': self.tokens['admin']})
        check(status in (200, 201), 'OCS HTTP success: ' + path.split('/')[0])
        parsed = json.loads(body)['ocs']
        check(parsed['meta']['statuscode'] in (100, 200), 'OCS operation succeeded')
        return parsed['data']

    def dav(self, user, path, method='GET', data=None, headers=None):
        return self.request('/remote.php/dav/files/' + quote(user) + quote(path, safe='/'), user, method, data, headers)

    def metadata(self, user, path):
        status, body, _ = self.dav(user, path, 'PROPFIND', '<d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:prop><oc:fileid/><d:getetag/></d:prop></d:propfind>', headers={'Depth': '0', 'Content-Type': 'application/xml'})
        check(status == 207, 'DAV stat')
        tree = ET.fromstring(body)
        return {'fileId': tree.findtext('.//{http://owncloud.org/ns}fileid'), 'etag': tree.findtext('.//{DAV:}getetag')}


def run(version):
    with tempfile.TemporaryDirectory(prefix='cocalculator-beta-http-') as temporary:
        cloud = Cloud(version, temporary)
        for user in ('admin', 'testuser'): cloud.login(user)
        label = 'Sharing-check-' + time.strftime('%Y%m%d-%H%M%S') + '-' + secrets.token_hex(3)
        fixture = json.loads(Path(__file__).with_name('fixture.json').read_text())
        fixture['title'] = label
        source = json.dumps(fixture, ensure_ascii=False)
        folder = '/CoCalculator/' + label
        status, body, _ = cloud.api('folders', method='POST', data={'name': label})
        check(status == 200, 'Create isolated folder')
        foldermeta = json.loads(body)
        check(foldermeta['deletable'] is False, 'Folder deletion not offered')
        check(cloud.api('folders/' + foldermeta['folderId'], method='DELETE', data={'etag': foldermeta['etag']})[0] == 405, 'Empty-folder DELETE fails closed')
        path = folder + '/' + label + '.cocalc'
        check(cloud.dav('admin', path, 'PUT', source, {'If-None-Match': '*', 'Content-Type': 'application/json'})[0] == 201, 'Create fixture')
        meta = cloud.metadata('admin', path)
        fileid = meta['fileId']
        check(cloud.api('folders/' + foldermeta['folderId'], method='DELETE', data={'etag': foldermeta['etag']})[0] == 405, 'Populated-folder DELETE fails closed')
        check(cloud.dav('admin', path)[1] == source, 'Folder rejection preserves bytes')
        check(cloud.api('sheets/' + fileid, user=None)[0] == 401, 'Anonymous metadata denied')
        check(cloud.api('sheets/' + fileid, 'testuser')[0] == 404, 'Private file denied to other account')
        check(json.loads(cloud.api('sheets?fileIds=' + fileid, 'testuser')[1])['sheets'] == [], 'Hydration cannot bypass permissions')
        check(cloud.api('sheets?fileIds=' + ','.join([fileid]*17))[0] == 400, 'Hydration size bound')
        check(cloud.request('/index.php/apps/cocalculator/api/settings', 'admin', 'POST', '{}', {'Content-Type': 'application/json'})[0] == 412, 'CSRF enforced')
        checks = ['folder-delete-disabled', 'private-isolation', 'anonymous-denial', 'csrf', 'hydration-bounds']
        sharepath = 'apps/files_sharing/api/v1/shares'
        share = cloud.ocs(sharepath, 'POST', {'path': path, 'shareType': 0, 'shareWith': 'testuser', 'permissions': 1})
        shareid = str(share['id'])
        try:
            status, body, _ = cloud.api('sheets/' + fileid, 'testuser')
            shared = json.loads(body)
            check(status == 200 and shared['writable'] is False and shared['shared'] is True, f'Read-only metadata (status={status}, writable={shared.get("writable")}, shared={shared.get("shared")})')
            query = 'sheets?' + urlencode({'query': label})
            def search_finds_fixture(user):
                status, body, _ = cloud.api(query, user)
                check(status == 200, 'Search fixture by name')
                return any(s['fileId'] == fileid for s in json.loads(body)['sheets'])

            check(search_finds_fixture('admin'), 'Search finds the sheet in its owner folder')
            recipient_folder = json.loads(cloud.api('settings', 'testuser')[1])['storage_folder']
            in_folder = shared['path'].startswith(recipient_folder.rstrip('/') + '/')
            check(search_finds_fixture('testuser') == in_folder, 'Recipient search follows the configured folder')
            check(cloud.dav('testuser', shared['path'])[1] == source, 'Read-only share readable')
            check(cloud.dav('testuser', shared['path'], 'PUT', source, {'If-Match': meta['etag']})[0] == 403, 'Read-only write rejected')
            cloud.ocs(sharepath + '/' + shareid, 'PUT', {'permissions': 3})
            status, body, _ = cloud.api('sheets/' + fileid, 'testuser')
            check(status == 200 and json.loads(body)['writable'], 'Editor permission changes visible')
            changed = source + '\n'
            check(cloud.dav('testuser', shared['path'], 'PUT', changed, {'If-Match': meta['etag']})[0] == 204, 'Editor conditional write')
            check(cloud.dav('admin', path, 'PUT', source, {'If-Match': meta['etag']})[0] == 412, 'Stale owner cannot overwrite editor')
            check(cloud.dav('admin', path)[1] == changed, 'Conflict preserves editor bytes')
            # Warm both metadata caches before revoking.
            cloud.api('sheets/' + fileid, 'testuser')
            cloud.api('sheets?fileIds=' + fileid, 'testuser')
        finally:
            cloud.ocs(sharepath + '/' + shareid, 'DELETE')
        check(cloud.api('sheets/' + fileid, 'testuser')[0] == 404, 'Revocation invalidates access to cached metadata')
        check(json.loads(cloud.api('sheets?fileIds=' + fileid, 'testuser')[1])['sheets'] == [], 'Revoked previews not returned')
        check(cloud.dav('testuser', shared['path'])[0] == 404, 'Revoked DAV read rejected')
        check(not search_finds_fixture('testuser'), 'Revoked file is absent from search')
        checks += ['owner', 'read-only-share', 'editor-share', 'etag-conflict', 'revoked-cache-isolation']
        group = 'cocalculator-beta-' + secrets.token_hex(5)
        cloud.ocs('cloud/groups', 'POST', {'groupid': group})
        cloud.ocs('cloud/users/testuser/groups', 'POST', {'groupid': group})
        groupshare = cloud.ocs(sharepath, 'POST', {'path': path, 'shareType': 1, 'shareWith': group, 'permissions': 1})
        try:
            check(cloud.api('sheets/' + fileid, 'testuser')[0] == 200, 'Group grants access')
            cloud.ocs('cloud/users/testuser/groups', 'DELETE', {'groupid': group})
            check(cloud.api('sheets/' + fileid, 'testuser')[0] == 404, 'Group removal revokes access')
        finally:
            cloud.ocs(sharepath + '/' + str(groupshare['id']), 'DELETE')
        checks += ['group-share', 'group-revocation']
        public = cloud.ocs(sharepath, 'POST', {'path': path, 'shareType': 3, 'permissions': 1})
        try:
            check(cloud.request('/public.php/webdav/', auth=(public['token'], ''))[0] == 200, 'Public test share readable through DAV')
            check(cloud.api('sheets/' + fileid, user=None)[0] == 401, 'Public share does not authenticate app API')
            check(cloud.request('/public.php/webdav/', method='PUT', data='must-not-save', auth=(public['token'], ''))[0] == 403, 'Read-only public share rejects writes')
        finally:
            cloud.ocs(sharepath + '/' + str(public['id']), 'DELETE')
        checks += ['public-read-only', 'guest-api-denial']
        # A dedicated provisioned user avoids changing either developer account's quota.
        quotauser = 'cocalculator-quota-' + secrets.token_hex(5)
        cloud.accounts[quotauser] = secrets.token_urlsafe(32)
        cloud.ocs('cloud/users', 'POST', {'userid': quotauser, 'password': cloud.accounts[quotauser], 'displayName': 'CoCalculator quota acceptance'})
        cloud.ocs('cloud/users/' + quotauser, 'PUT', {'key': 'quota', 'value': '1 KB'})
        try:
            check(cloud.dav(quotauser, '/Quota-test.cocalc', 'PUT', source + (' ' * 4096), {'If-None-Match': '*'})[0] == 507, 'Actual Nextcloud quota exhaustion returns 507')
            check(cloud.dav(quotauser, '/Quota-test.cocalc')[0] == 404, 'Quota failure leaves no partial file')
        finally:
            cloud.ocs('cloud/users/' + quotauser, 'PUT', {'key': 'quota', 'value': '1 GB'})
        checks += ['real-quota-507', 'quota-no-partial-file']
        print(json.dumps({'nextcloud': version, 'passed': checks, 'fixtureId': fileid, 'fixturePath': path,
                          'quotaTestAccount': quotauser, 'emptyTestGroup': group}), flush=True)

if __name__ == '__main__':
    parser = argparse.ArgumentParser(); parser.add_argument('--version', choices=['35', '35-fresh'], default=os.environ.get('COCALC_TEST_INSTANCE', '35'))
    args = parser.parse_args()
    run(args.version)
