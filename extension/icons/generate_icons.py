"""
Utility to generate PNG icons for the Chrome extension.
Run: python generate_icons.py
"""
import struct
import zlib
import os


def create_png(width, height, color_rgb):
    """Create a minimal valid PNG file with a solid color."""
    r, g, b = color_rgb
    
    def make_chunk(chunk_type, data):
        chunk = chunk_type + data
        return struct.pack('>I', len(data)) + chunk + struct.pack('>I', zlib.crc32(chunk) & 0xffffffff)
    
    # IHDR
    ihdr_data = struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)
    
    # IDAT
    raw_data = b''
    for y in range(height):
        raw_data += b'\x00'  # filter byte
        for x in range(width):
            # Create gradient effect
            ratio = (x + y) / (width + height)
            pr = int(r * (1 - ratio * 0.3))
            pg = int(g * (1 - ratio * 0.2))
            pb = int(b * (1 - ratio * 0.1))
            raw_data += struct.pack('BBB', min(pr, 255), min(pg, 255), min(pb, 255))
    
    compressed = zlib.compress(raw_data)
    
    # Build PNG
    png = b'\x89PNG\r\n\x1a\n'
    png += make_chunk(b'IHDR', ihdr_data)
    png += make_chunk(b'IDAT', compressed)
    png += make_chunk(b'IEND', b'')
    
    return png


def main():
    sizes = [16, 32, 48, 128]
    color = (129, 140, 248)  # Indigo/purple
    
    icons_dir = os.path.dirname(os.path.abspath(__file__))
    
    for size in sizes:
        png_data = create_png(size, size, color)
        filepath = os.path.join(icons_dir, f'icon{size}.png')
        with open(filepath, 'wb') as f:
            f.write(png_data)
        print(f'Created {filepath} ({size}x{size})')
    
    print('Done! All icons generated.')


if __name__ == '__main__':
    main()
