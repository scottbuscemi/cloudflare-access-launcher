#!/usr/bin/env python3
"""Generate PNG icons for the Cloudflare Access Launcher extension.
Requires no third-party packages — uses only the Python standard library.
Run from the project root: python3 scripts/generate-icons.py
"""

import struct
import zlib
import math
import os

CF_ORANGE = (244, 129, 32)
SIZES = [16, 32, 48, 128]


def encode_rgba_png(pixels, size):
    def chunk(tag, data):
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', crc)

    # IHDR: width, height, bit_depth=8, color_type=6 (RGBA), compress=0, filter=0, interlace=0
    ihdr = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)

    raw = bytearray()
    for row in pixels:
        raw.append(0)  # filter: None
        for (r, g, b, a) in row:
            raw.extend([r, g, b, a])

    compressed = zlib.compress(bytes(raw), 9)

    sig = b'\x89PNG\r\n\x1a\n'
    return sig + chunk(b'IHDR', ihdr) + chunk(b'IDAT', compressed) + chunk(b'IEND', b'')


def make_icon(size):
    r, g, b = CF_ORANGE
    cr = max(2, int(size * 0.22))  # corner radius

    # Simple cloud-like bump on top (only for larger sizes)
    cloud_center_x = size * 0.5
    cloud_center_y = size * 0.38
    cloud_rx = size * 0.22
    cloud_ry = size * 0.14

    # Arrow-down symbol positioned in bottom half
    arrow_top_y    = size * 0.52
    arrow_bot_y    = size * 0.80
    arrow_left_x   = size * 0.35
    arrow_right_x  = size * 0.65
    arrow_tip_x    = size * 0.50
    arrow_w        = max(1, size * 0.12)

    pixels = []
    for y in range(size):
        row = []
        for x in range(size):
            # ── Rounded rectangle shape ──────────────────
            in_rect = True
            fx, fy = float(x), float(y)
            if fx < cr and fy < cr:
                if math.hypot(fx - cr, fy - cr) > cr:
                    in_rect = False
            elif fx > size - 1 - cr and fy < cr:
                if math.hypot(fx - (size - 1 - cr), fy - cr) > cr:
                    in_rect = False
            elif fx < cr and fy > size - 1 - cr:
                if math.hypot(fx - cr, fy - (size - 1 - cr)) > cr:
                    in_rect = False
            elif fx > size - 1 - cr and fy > size - 1 - cr:
                if math.hypot(fx - (size - 1 - cr), fy - (size - 1 - cr)) > cr:
                    in_rect = False

            if not in_rect:
                row.append((0, 0, 0, 0))
                continue

            # Default: orange background
            pr, pg, pb, pa = r, g, b, 255

            if size >= 32:
                # ── Cloud shape (white) ──────────────────
                in_cloud = False
                # Main body ellipse
                ex = (fx - cloud_center_x) / cloud_rx
                ey = (fy - cloud_center_y) / cloud_ry
                if ex * ex + ey * ey <= 1.0:
                    in_cloud = True
                # Left bump
                lx = cloud_center_x - cloud_rx * 0.55
                ly = cloud_center_y + cloud_ry * 0.1
                lr = cloud_rx * 0.45
                if math.hypot(fx - lx, fy - ly) <= lr:
                    in_cloud = True
                # Right bump
                rx2 = cloud_center_x + cloud_rx * 0.55
                ry2 = cloud_center_y + cloud_ry * 0.1
                rr = cloud_rx * 0.42
                if math.hypot(fx - rx2, fy - ry2) <= rr:
                    in_cloud = True

                if in_cloud and fy < cloud_center_y + cloud_ry * 1.05:
                    pr, pg, pb = 255, 255, 255

                # ── Down arrow (white) ───────────────────
                shaft_left  = arrow_tip_x - arrow_w * 0.5
                shaft_right = arrow_tip_x + arrow_w * 0.5

                in_shaft = (shaft_left <= fx <= shaft_right and
                            arrow_top_y <= fy <= arrow_bot_y - arrow_w * 1.5)

                # Chevron head
                progress = (fy - (arrow_bot_y - arrow_w * 2)) / (arrow_w * 2)
                in_head = False
                if 0 <= progress <= 1:
                    half_width = (arrow_right_x - arrow_left_x) * 0.5 * (1 - progress)
                    mid = arrow_tip_x
                    if abs(fx - mid) <= half_width and fy >= arrow_bot_y - arrow_w * 2:
                        in_head = True

                if in_shaft or in_head:
                    pr, pg, pb = 255, 255, 255

            row.append((pr, pg, pb, pa))
        pixels.append(row)

    return encode_rgba_png(pixels, size)


def main():
    out_dir = os.path.join(os.path.dirname(__file__), '..', 'icons')
    os.makedirs(out_dir, exist_ok=True)

    for size in SIZES:
        data = make_icon(size)
        path = os.path.join(out_dir, f'icon{size}.png')
        with open(path, 'wb') as f:
            f.write(data)
        print(f'  ✓ icons/icon{size}.png  ({size}×{size})')

    print('\nDone. Load the extension in Chrome: chrome://extensions → Load unpacked')


if __name__ == '__main__':
    main()
