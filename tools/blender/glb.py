"""Smaller GLB files."""
import json, struct
import numpy as np

def slim(f):
    """Store the baked light with 8 instead of 16 bits per channel; that is all the car needs and saves a megabyte."""
    d = open(f, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); b = d[28 + n:]; col = {p['attributes']['COLOR_0'] for m in j['meshes'] for p in m['primitives']}; owner = {a['bufferView']: i for i, a in enumerate(j['accessors'])}; out = b''
    for i, v in enumerate(j['bufferViews']):
        q = b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]; a = owner[i]
        if a in col and j['accessors'][a]['componentType'] == 5123: q = ((np.frombuffer(q, '<u2').astype('u4') + 128) // 257).astype('u1').tobytes(); j['accessors'][a]['componentType'] = 5121
        out += b'\0' * (-len(out) % 4); v['byteOffset'], v['byteLength'] = len(out), len(q); out += q
    out += b'\0' * (-len(out) % 4); j['buffers'][0]['byteLength'] = len(out); h = json.dumps(j, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    with open(f, 'wb') as g: g.write(struct.pack('<III', 0x46546C67, 2, 28 + len(h) + len(out)) + struct.pack('<II', len(h), 0x4E4F534A) + h + struct.pack('<II', len(out), 0x004E4942) + out)
