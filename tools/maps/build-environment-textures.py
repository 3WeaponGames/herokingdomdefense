"""Check or rebuild the shipped Medium and Low battlefield texture variants."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import json
from pathlib import Path
import re
from uuid import NAMESPACE_URL, uuid5

from PIL import Image


ASSETS = Path(__file__).resolve().parents[2] / 'assets'
MAPS = ASSETS / 'KinghtFallIconMap'
DESTINATION = ASSETS / 'resources' / 'environment-textures'
PRESETS = {'medium': (3, 4, 86), 'low': (1, 2, 82)}
UUID = r'[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
VARIANT = re.compile(rf'{UUID}_\d+x\d+\.webp(?:\.meta)?')


def metadata(data):
    return json.dumps(data, indent=2).encode()


def asset_uuid(path):
    return str(uuid5(NAMESPACE_URL, 'hkd:' + path.relative_to(ASSETS).as_posix()))


def folder_meta(path):
    return metadata({
        'ver': '1.1.3', 'uuid': asset_uuid(path), 'importer': 'folder',
        'isBundle': False, 'bundleName': '', 'priority': 1, 'compressionType': {},
        'optimizeHotUpdate': {}, 'inlineSpriteFrames': {}, 'isRemoteBundle': {}, 'subMetas': {},
    })


def transparent_pixels(alpha):
    return alpha.point([255] + [0] * 255)


def image_variants(path):
    meta = json.loads(path.with_suffix(path.suffix + '.meta').read_text(encoding='utf-8-sig'))
    with Image.open(path) as image:
        width, height = image.size
        if (width, height) != (meta['width'], meta['height']) or not re.fullmatch(UUID, meta['uuid']):
            raise ValueError(f'Source texture metadata differs from {path}')
        image = image.convert('RGBA')
        opaque = image.getchannel('A').getextrema() == (255, 255)
        if opaque:
            image = image.convert('RGB')
        # Box sampling keeps the filter footprint within the atlas pages' gutters.
        resample = Image.Resampling.LANCZOS if opaque else Image.Resampling.BOX
        edge_colors = None
        if not opaque and path.name.startswith('objects-'):
            rgb = image.convert('RGB')
            if Image.composite(rgb, Image.new('RGB', image.size), transparent_pixels(image.getchannel('A'))).getbbox():
                edge_colors = rgb
        variants = {}
        for preset, (numerator, denominator, quality) in PRESETS.items():
            size = tuple(max(1, (edge * numerator + denominator // 2) // denominator) for edge in image.size)
            variant = DESTINATION / preset / f'{meta["uuid"]}_{width}x{height}.webp'
            output = BytesIO()
            resized = image.resize(size, resample)
            if edge_colors is not None:
                # Pillow's RGBA resize clears RGB at zero alpha. Restore the
                # baked edge colors before encoding the reduced atlas.
                alpha = resized.getchannel('A')
                resized.paste(edge_colors.resize(size, resample), mask=transparent_pixels(alpha))
                resized.putalpha(alpha)
            resized.save(output, format='WEBP', quality=quality, method=4, exact=edge_colors is not None)
            variants[variant] = output.getvalue()
            variants[variant.with_suffix('.webp.meta')] = metadata({
                'ver': '2.3.7', 'uuid': asset_uuid(variant), 'importer': 'texture', 'type': 'raw',
                'wrapMode': 'clamp', 'filterMode': 'bilinear', 'premultiplyAlpha': False,
                'genMipmaps': False, 'packable': False, 'width': size[0], 'height': size[1],
                'platformSettings': {}, 'subMetas': {},
            })
        return variants


def revision(paths):
    return [(stat.st_size, stat.st_mtime_ns) for stat in (path.stat() for path in paths)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true', help='Update the shipped variants in assets/resources.')
    args = parser.parse_args()
    generated = MAPS / 'Generated' / 'Maps'
    sources = list(generated.glob('*/ground-*.png')) + list(generated.glob('*/objects-*.png'))
    for path in MAPS.glob('Map[0-9][0-9]/map/*'):
        if path.suffix.lower() in {'.png', '.jpg', '.jpeg'}:
            with Image.open(path) as image:
                if max(image.size) >= 512:
                    sources.append(path)
    inputs = sources + [path.with_suffix(path.suffix + '.meta') for path in sources]
    before = revision(inputs)

    folders = [DESTINATION] + [DESTINATION / preset for preset in PRESETS]
    desired = {folder.with_suffix('.meta'): folder_meta(folder) for folder in folders}
    with ThreadPoolExecutor(max_workers=4) as executor:
        for variants in executor.map(image_variants, sorted(sources)):
            desired.update(variants)
    if revision(inputs) != before:
        raise RuntimeError('Map art changed during generation. Re-run with the saved textures.')

    changed = [path for path, data in desired.items() if not path.is_file() or path.read_bytes() != data]
    obsolete = [path for folder in folders[1:] for path in folder.glob('*')
                if VARIANT.fullmatch(path.name) and path not in desired]
    if args.write:
        for folder in folders:
            folder.mkdir(exist_ok=True)
        for path in changed:
            path.write_bytes(desired[path])
        for path in obsolete:
            path.unlink()

    total = sum(len(data) for path, data in desired.items() if path.suffix == '.webp')
    print(f'{len(sources)} source textures, {len(sources) * len(PRESETS)} variants ({total / 2**20:.2f} MiB)')
    print(f'{len(changed)} files {"updated" if args.write else "to update"}, '
          f'{len(obsolete)} obsolete files{" removed" if args.write else ""}')
    return int(not args.write and bool(changed or obsolete))


if __name__ == '__main__':
    raise SystemExit(main())
