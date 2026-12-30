"""O robô a giz é o ícone do site e a imagem dos links (ADR 0052)."""
import re
import struct


def _png_size(data):
    assert data[:8] == b'\x89PNG\r\n\x1a\n'
    return struct.unpack('>II', data[16:24])


def test_home_points_to_icons_that_exist(client):
    html = client.get('/').get_data(as_text=True)
    assert 'sato-logo' not in html
    links = dict(re.findall(r'<link rel="(icon|apple-touch-icon|manifest)" href="([^"]+)"', html))
    assert set(links) == {'icon', 'apple-touch-icon', 'manifest'}
    for url in re.findall(r'<link rel="(?:icon|apple-touch-icon|manifest)" href="([^"]+)"', html):
        assert client.get(url).status_code == 200, url
    assert _png_size(client.get(links['apple-touch-icon']).data) == (180, 180)


def test_shared_link_picture_survives_the_next_deploy(client):
    html = client.get('/').get_data(as_text=True)
    for tag in ('property="og:image"', 'name="twitter:image"'):
        url = re.search(tag + r' content="https?://[^/]+(/[^"]+)"', html).group(1)
        assert url.startswith('/static/')
        assert _png_size(client.get(url).data) == (1200, 630)


def test_root_icons_and_manifest(client):
    icon = client.get('/favicon.ico')
    assert icon.status_code == 200 and icon.data[:4] == b'\x00\x00\x01\x00'
    assert _png_size(client.get('/apple-touch-icon.png').data) == (180, 180)
    manifest = client.get('/site.webmanifest')
    assert manifest.mimetype == 'application/manifest+json'
    assert manifest.json['name'] == 'Sato Agents'
    for item in manifest.json['icons']:
        assert 'x'.join(map(str, _png_size(client.get(item['src']).data))) == item['sizes']


def test_visitor_never_reads_the_old_name(client):
    for path in ('/', '/llms.txt', '/llms-full.txt', '/site.webmanifest'):
        assert not re.search(r'agents\s+lab', client.get(path).get_data(as_text=True), re.I), path
