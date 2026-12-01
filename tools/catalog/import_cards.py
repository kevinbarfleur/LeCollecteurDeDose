"""Build a reviewed static catalogue. Images are downloaded only at import time."""
import argparse
import hashlib
import io
import json
import os
import re
import time
import unicodedata
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import Request, urlopen
from urllib.error import HTTPError

from bs4 import BeautifulSoup
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
INPUT = ROOT / 'tools/catalog'
OUTPUT = ROOT / 'public/catalog'
ART = OUTPUT / 'art'
HOSTS = {'poedb.tw', 'poe2db.tw', 'cdn.poedb.tw', 'cdn.poe2db.tw',
         'www.poewiki.net', 'iili.io', 'cdn.7tv.app', 'pkhwgiwafehlsgrnhxyv.supabase.co'}
LIMIT = 16 * 1024 * 1024
FALLBACK = '/catalog/missing.png'
TIER_WEIGHTS = {'T0': .05, 'T1': .1, 'T2': .25, 'T3': .6}


def read(path):
    return json.loads(path.read_text('utf-8-sig'))


def fetch(url):
    if urlparse(url).scheme != 'https' or urlparse(url).hostname not in HOSTS:
        raise ValueError('Unapproved catalogue source: ' + url)
    request = Request(url, headers={'User-Agent': 'LeCollecteurDeDose/1.0 catalog import'})
    with urlopen(request, timeout=20) as response:
        if urlparse(response.url).hostname not in HOSTS:
            raise ValueError('Unknown redirect for ' + url)
        data = response.read(LIMIT + 1)
        if not data or len(data) > LIMIT:
            raise ValueError('Empty or oversized response: ' + url)
        return data


def digest(data):
    return hashlib.sha256(data).hexdigest()


def index(host, directory):
    path = directory / (host + '-unique-index.html') if directory else None
    html = path.read_bytes() if path else fetch('https://' + host + '/us/Unique_item')
    soup = BeautifulSoup(html.decode('utf-8'), 'html.parser')
    result = {}
    for icon in soup.select('a.UniqueItems img'):
        row = icon.parent.parent.parent
        name = row.select_one('.uniqueName')
        if not name:  # compact index entries repeat full entries below
            continue
        slug = icon.parent['href']
        detail = row.select_one('.flex-grow-1')
        fields = detail.find_all('div', recursive=False)
        entry = dict(name=name.get_text(strip=True), img=icon['src'],
                     baseType=row.select_one('.uniqueTypeLine').get_text(strip=True) if row.select_one('.uniqueTypeLine') else '',
                     itemClass=fields[1].get_text(' ', strip=True) if len(fields) > 1 else '',
                     wikiUrl='https://' + host + '/us/' + slug)
        if slug in result and result[slug] != entry:
            raise ValueError('Conflicting source records: ' + slug)
        result[slug] = entry
    if not result or set(result) != {img.parent['href'] for img in soup.select('a.UniqueItems img')}:
        raise ValueError('Incomplete or unrecognised catalogue: ' + host)
    return result


def key(name):
    return re.sub('[^a-z0-9]', '', name.lower())


def lore_fingerprint(text):
    normalized = unicodedata.normalize("NFC", text).replace("\u2019", "\u0027").casefold()
    return digest(" ".join(normalized.split()).encode())


def verified_lore(legacy, poe2_index):
    local_text = {card['id']: card.get('flavourText') for card in legacy}
    result = {}
    for item_id, verification in read(INPUT / 'poe2-lore-reuse.json').items():
        text = local_text.get(verification['sourceId'])
        if not item_id.startswith('poe2:') or item_id.removeprefix('poe2:') not in poe2_index:
            raise ValueError('Unknown PoE 2 lore target: ' + item_id)
        if not text or lore_fingerprint(text) != verification['fingerprint']:
            raise ValueError('Reviewed lore has changed: ' + item_id)
        result[item_id] = text
    return result


def build_cards(idx1, idx2):
    community = read(INPUT / 'community.json')
    editorial = {c['uid'] for c in community}
    overrides = {c['uid']: c for c in read(INPUT / 'legacy-overrides.json')}
    poe2_ranks = read(INPUT / 'poe2-ranks.json')
    art_by_name = defaultdict(set)
    for item in idx1.values():
        art_by_name[key(item['name'])].add(item['img'])
    cards = []
    legacy = [c for c in read(ROOT / 'data/poe_uniques.json') if c['uid'] not in editorial]
    poe2_lore = verified_lore(legacy, idx2)
    for original in legacy + community:
        card = {**original, **overrides.get(original['uid'], {})}
        card['setId'] = 'community' if card['uid'] in editorial else 'poe1'
        game = card['gameData']
        standard = game.get('img')
        foil = game.get('foilImg')
        options = sorted(art_by_name[key(card['name'])])
        if standard and not options and 'www.poewiki.net/' in standard and card['setId'] == 'poe1':
            slug = card['name'].replace("'", '').replace(' ', '_')
            supplied = BeautifulSoup(fetch('https://poedb.tw/us/' + slug), 'html.parser')
            og = supplied.select_one('meta[property="og:image"]')
            if og and supplied.title and key(supplied.title.get_text().split(' - PoEDB')[0]) == key(card['name']):
                options = [og['content']]
        use_art = standard and 'www.poewiki.net/' in standard and len(options) == 1 and card['setId'] == 'poe1'
        card['_original'] = ([options[0], standard] if use_art else [standard]) if standard else []
        card['_foil'] = [foil] if foil and foil != standard else []
        cards.append(card)
    for slug, entry in sorted(idx2.items()):
        card_id = 'poe2:' + slug
        fingerprint = hashlib.sha256(card_id.encode()).digest()
        uid = 10000000 + int.from_bytes(fingerprint[:4], 'big') % 2000000000
        # Provisional weights until this unique has a reviewed rank.
        percentile = fingerprint[4] * 100 / 256
        fallback = 'T0' if percentile < 6 else 'T1' if percentile < 18 else 'T2' if percentile < 48 else 'T3'
        tier = poe2_ranks.get(card_id, {}).get('tier', fallback)
        cards.append(dict(uid=uid, id=card_id, name=entry['name'], itemClass=entry['itemClass'],
                          baseType=entry['baseType'], rarity='Unique', tier=tier, setId='poe2',
                          wikiUrl=entry['wikiUrl'], flavourText=poe2_lore.get(card_id),
                          gameData={'weight': TIER_WEIGHTS[tier]},
                          _original=[entry['img']], _foil=[]))
    for field in ('uid', 'id'):
        if len({c[field] for c in cards}) != len(cards):
            raise ValueError('Card identity collision: ' + field)
    return sorted(cards, key=lambda c: c['uid'])


def save_art(url, cache, refresh):
    token = digest(url.encode())
    cached = cache / token
    for attempt in range(3):
        try:
            if url.startswith('local:'):
                source = (INPUT / url[6:]).resolve()
                if not source.is_relative_to((INPUT / 'community-art').resolve()) or source.stat().st_size > LIMIT:
                    raise ValueError('Invalid local community artwork')
                data = source.read_bytes()
            else:
                data = cached.read_bytes() if cached.exists() and not refresh else fetch(url)
            with Image.open(io.BytesIO(data)) as img:
                ext = {'GIF': 'gif', 'WEBP': 'webp', 'JPEG': 'jpg', 'PNG': 'png'}[img.format]
                if img.width * img.height > 16000000:
                    raise ValueError('Oversized image')
                img.verify()
            name = digest(data) + '.' + ext
            (ART / name).write_bytes(data)
            if not url.startswith('local:') and (refresh or not cached.exists()):
                cached.write_bytes(data)
            return '/catalog/art/' + name
        except Exception as exc:
            error = str(exc)
            if isinstance(exc, HTTPError) and exc.code in (401, 403, 404, 429):
                break
            if attempt < 2:
                time.sleep(0.4 * (attempt + 1))
    print('Asset unavailable:', url, error, flush=True)
    return None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--index-dir', type=Path, help='Use previously downloaded index pages')
    parser.add_argument('--cache', type=Path, required=True, help='Download cache outside the repository')
    parser.add_argument('--refresh-art', action='store_true', help='Recheck artwork even when a URL is cached')
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    ART.mkdir(parents=True, exist_ok=True)
    cards = build_cards(index('poedb.tw', args.index_dir), index('poe2db.tw', args.index_dir))
    target = ROOT / 'catalog-data/cards.json'
    target.parent.mkdir(exist_ok=True)
    if target.exists():
        previous = {c['id']:c for c in read(target)}
        incoming = {c['id']:c for c in cards}
        for slug in previous.keys() & incoming.keys():
            if (previous[slug]['uid'], previous[slug]['setId']) != (incoming[slug]['uid'], incoming[slug]['setId']):
                raise ValueError('Card identity or set changed: ' + slug)
        missing = previous.keys() - incoming.keys()
        if missing:
            raise ValueError('Items removed upstream. Review before publishing: ' + ', '.join(sorted(missing)))
    urls = {c[k][0] for c in cards for k in ('_original', '_foil') if c[k]}
    with ThreadPoolExecutor(max_workers=6) as pool:
        local = dict(zip(sorted(urls), pool.map(lambda u: save_art(u, args.cache, args.refresh_art), sorted(urls))))
    issues = []
    for card in cards:
        original = card.pop('_original')
        foil = card.pop('_foil')
        image = local.get(original[0]) if original else None
        if not image and len(original) == 2:
            image = save_art(original[1], args.cache, args.refresh_art)
        foil_image = local.get(foil[0]) if foil else None
        if (original and not image) or (foil and not foil_image):
            raise ValueError('Could not mirror declared art for ' + card['name'])
        if not image:
            issues.append(card['name'])
        card['gameData']['img'] = image or foil_image or FALLBACK
        card['gameData']['foilImg'] = foil_image or card['gameData']['img']
    if not (ROOT / 'public' / FALLBACK.lstrip('/')).exists():
        raise ValueError('Missing local fallback')
    encoded = json.dumps(cards, ensure_ascii=False, separators=(',', ':')) + '\n'
    staged = target.with_suffix('.tmp')
    staged.write_text(encoded, encoding='utf8')
    os.replace(staged, target)
    print('Cards:', len(cards), 'Missing original standard illustration:', issues)


if __name__ == '__main__':
    main()
