# One-off icon generator; not part of the game.
from pathlib import Path
import struct
import zlib

BACKGROUND = (198, 242, 78)
MARK = (19, 22, 25)
SUPERSAMPLE = 4


def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))


def make_icon(size):
    axis = [(i + 0.5) / (size * SUPERSAMPLE) - 0.5 for i in range(size * SUPERSAMPLE)]
    pixels = [axis[i:i + SUPERSAMPLE] for i in range(0, len(axis), SUPERSAMPLE)]
    samples = SUPERSAMPLE ** 2
    total_mark = 0
    rows = bytearray()
    for ys in pixels:
        rows.append(0)  # PNG row filter: None.
        for xs in pixels:
            solid = mark = 0
            for y in ys:
                for x in xs:
                    if max(abs(x) - 0.32, 0) ** 2 + max(abs(y) - 0.32, 0) ** 2 > 0.18 ** 2:
                        continue
                    solid += 1
                    # A diagonal price tag, with a round hole at the pointed end.
                    u, v = x + y, x - y
                    if abs(v) < 0.22 and -0.44 + abs(v) < u < 0.42 and (u + 0.25) ** 2 + v ** 2 > 0.08 ** 2:
                        assert x * x + y * y < 0.4 ** 2  # Maskable safe zone.
                        mark += 1
            total_mark += mark
            if solid:
                rows.extend((bg * (solid - mark) + fg * mark + solid // 2) // solid
                            for bg, fg in zip(BACKGROUND, MARK))
            else:
                rows.extend(BACKGROUND)
            rows.append((255 * solid + samples // 2) // samples)

    assert 0 < total_mark <= size ** 2 * samples * 55 // 100
    header = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header) + chunk(b'IDAT', zlib.compress(rows)) + chunk(b'IEND', b'')
    Path(__file__).with_name(f'icon-{size}.png').write_bytes(png)


if __name__ == '__main__':
    for size in (192, 512, 180):
        make_icon(size)
