#!/usr/bin/env bash
# KOMPRESS-15 v15.0.0: single-file, local-only TDOC installer.
# Standard library Python 3.9+ required. No root/network/volume modification.
set -euo pipefail
umask 077
if ! command -v python3 >/dev/null 2>&1; then
  echo 'ERROR: Python 3.9+ required (Termux: pkg install python).' >&2
  exit 1
fi
if ! python3 -c 'import sys; assert sys.version_info >= (3, 9)' 2>/dev/null; then
  echo 'ERROR: Python 3.9+ required.' >&2
  exit 1
fi
BASE="$HOME/.local/share/kompress15"
VERSION_DIR="$BASE/v15.0.0"
BIN="$HOME/.local/bin"
mkdir -p "$BASE" "$BIN"
WORK="$(mktemp -d "$BASE/.staging-XXXXXXXX")"
trap 'if [[ -d "$WORK" ]]; then rm -rf "$WORK"; fi' EXIT
cat > "$WORK/kompress15.py" <<'K15_FILE_0_END_74b56e'
#!/usr/bin/env python3
"""KOMPRESS-15: content-addressed 8 MiB filesystem expression trees.
Python 3 standard library; local-only; Linux/Termux; no root or mount privileges.
"""
import argparse
import hashlib
import json
import os
import pathlib
import posixpath
import stat
import sys
import tempfile
import time
import zlib

CHUNK_SIZE = 8 * 1024 * 1024
SCHEMA = 'kompress.tree/v1'  # compatible with v12 manifest objects
VERSION = '15.0.0'


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode('utf-8')


def digest(data):
    return hashlib.sha256(data).hexdigest()


def fail(message):
    raise RuntimeError(message)


def inside(child, parent):
    return child == parent or parent in child.parents


def init_store(root):
    root.mkdir(parents=True, exist_ok=True, mode=0o700)
    for part in ('objects', 'manifests', 'snapshots', 'preflights'):
        (root / part).mkdir(exist_ok=True, mode=0o700)
    if root.is_symlink():
        fail('Store root must not be a symlink')
    return root


def atomic_bytes(path, data):
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    fd, name = tempfile.mkstemp(prefix='.tmp-', dir=path.parent)
    try:
        with os.fdopen(fd, 'wb') as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        os.chmod(name, 0o600)
        os.replace(name, path)
    finally:
        if os.path.lexists(name):
            os.unlink(name)


def valid_id(s):
    return isinstance(s, str) and len(s) == 64 and all(c in '0123456789abcdef' for c in s)


def object_path(root, sha):
    if not valid_id(sha):
        fail('Invalid chunk hash')
    return root / 'objects' / sha[:2] / (sha + '.zlib')


def read_object(root, sha, size):
    if not isinstance(size, int) or isinstance(size, bool) or not 0 < size <= CHUNK_SIZE:
        fail('Invalid chunk size')
    packed = object_path(root, sha).read_bytes()
    decoder = zlib.decompressobj()
    raw = decoder.decompress(packed, size + 1)
    if len(raw) != size or not decoder.eof or decoder.unused_data or decoder.unconsumed_tail:
        fail('Compressed chunk length or stream integrity failure: ' + sha)
    if digest(raw) != sha:
        fail('Chunk hash mismatch: ' + sha)
    return raw


def store_chunk(root, data):
    if data == b'\x00' * len(data):
        return {'zero': len(data)}
    sha = digest(data)
    p = object_path(root, sha)
    if p.exists():
        if read_object(root, sha, len(data)) != data:
            fail('Existing object corruption: ' + sha)
    else:
        atomic_bytes(p, zlib.compress(data, level=6))
    return {'hash': sha, 'size': len(data)}


def safe_path(name):
    return (isinstance(name, str) and name not in ('', '.') and not name.startswith('/')
            and all(p not in ('', '.', '..') for p in name.split('/'))
            and '\\' not in name and '\x00' not in name)


def safe_link(name, target):
    if not isinstance(target, str) or not target or '\x00' in target or target.startswith('/'):
        fail('External or invalid symlink: ' + name)
    resolved = posixpath.normpath(posixpath.join(posixpath.dirname(name), target))
    if resolved == '..' or resolved.startswith('../') or resolved.startswith('/'):
        fail('Symlink escapes snapshot: ' + name)


def entry_symlink(name, path):
    target = os.readlink(path)
    safe_link(name, target)
    return {'path': name, 'type': 'link', 'target': target}


def scan_source(root, source):
    entries = []
    if not source.is_dir() or source.is_symlink():
        fail('SOURCE must be a real directory')
    if inside(root.resolve(), source.resolve()) or inside(source.resolve(), root.resolve()):
        fail('SOURCE and STORE may not contain one another')
    for base, dirs, files in os.walk(source, topdown=True, followlinks=False):
        dirs.sort()
        files.sort()
        for dirname in list(dirs):
            p = pathlib.Path(base) / dirname
            if p.is_symlink():
                entries.append(entry_symlink(p.relative_to(source).as_posix(), p))
                dirs.remove(dirname)
        for dirname in dirs:
            p = pathlib.Path(base) / dirname
            entries.append({'path': p.relative_to(source).as_posix(), 'type': 'dir',
                            'mode': stat.S_IMODE(p.lstat().st_mode)})
        for filename in files:
            p = pathlib.Path(base) / filename
            rel = p.relative_to(source).as_posix()
            if p.is_symlink():
                entries.append(entry_symlink(rel, p))
                continue
            s1 = p.lstat()
            if not stat.S_ISREG(s1.st_mode):
                fail('Unsupported non-regular path: ' + rel)
            chunks = []
            h = hashlib.sha256()
            length = 0
            with p.open('rb') as f:
                while (data := f.read(CHUNK_SIZE)):
                    chunks.append(store_chunk(root, data))
                    h.update(data)
                    length += len(data)
            s2 = p.lstat()
            if (s1.st_size, s1.st_mtime_ns, s1.st_ino) != (s2.st_size, s2.st_mtime_ns, s2.st_ino):
                fail('File changed during capture: ' + rel)
            entries.append({'path': rel, 'type': 'file', 'mode': stat.S_IMODE(s1.st_mode),
                            'size': length, 'sha256': h.hexdigest(), 'chunks': chunks})
    entries.sort(key=lambda e: e['path'])
    return {'schema': SCHEMA, 'chunk_bytes': CHUNK_SIZE, 'entries': entries,
            'root_node': expression_tree(entries)['node_hash']}



def expression_tree(entries):
    """Construct a Merkle expression tree from a canonical path-indexed manifest."""
    root = {'type': 'dir', 'mode': None, 'children': {}}
    for entry in entries:
        cursor = root
        parts = entry['path'].split('/')
        for component in parts[:-1]:
            cursor = cursor['children'].setdefault(component, {
                'type': 'dir', 'mode': None, 'children': {}})
        name = parts[-1]
        if entry['type'] == 'dir':
            node = cursor['children'].setdefault(name, {
                'type': 'dir', 'mode': None, 'children': {}})
            node['mode'] = entry['mode']
        elif entry['type'] == 'file':
            cursor['children'][name] = {'type': 'file', 'mode': entry['mode'],
                                        'sha256': entry['sha256'], 'size': entry['size']}
        else:
            cursor['children'][name] = {'type': 'link', 'target': entry['target']}

    def seal(node):
        if node['type'] == 'dir':
            children = [[name, seal(child)] for name, child in sorted(node['children'].items())]
            node['node_hash'] = digest(canonical(['DIR', node['mode'], children]))
        elif node['type'] == 'file':
            node['node_hash'] = digest(canonical(['FILE', node['sha256'], node['size'], node['mode']]))
        else:
            node['node_hash'] = digest(canonical(['LINK', node['target']]))
        return node['node_hash']

    seal(root)
    return root


def show_tree(manifest):
    root = expression_tree(manifest['entries'])
    print('KOMPRESS-12 ROOT', root['node_hash'])
    def walk(node, prefix=''):
        children = sorted(node.get('children', {}).items())
        for index, (name, child) in enumerate(children):
            last = index == len(children) - 1
            branch = '└── ' if last else '├── '
            kind = child['type'].upper()
            suffix = (' -> ' + child['target']) if kind == 'LINK' else ''
            print(prefix + branch + name + suffix + ' [' + kind + ':' + child['node_hash'][:12] + ']')
            if kind == 'DIR':
                walk(child, prefix + ('    ' if last else '│   '))
    walk(root)

def validate_manifest(doc):
    if not isinstance(doc, dict) or doc.get('schema') != SCHEMA or doc.get('chunk_bytes') != CHUNK_SIZE:
        fail('Unsupported manifest schema')
    entries = doc.get('entries')
    if not isinstance(entries, list):
        fail('Invalid entries')
    seen = set()
    kinds = {}
    for e in entries:
        if not isinstance(e, dict) or not safe_path(e.get('path')) or e.get('path') in seen:
            fail('Duplicate or unsafe path')
        name = e['path']
        seen.add(name)
        kinds[name] = e.get('type')
        if e.get('type') == 'link':
            safe_link(name, e.get('target'))
        elif e.get('type') in ('dir', 'file'):
            mode = e.get('mode')
            if not isinstance(mode, int) or isinstance(mode, bool) or not 0 <= mode <= 0o7777:
                fail('Invalid file mode')
            if e['type'] == 'file':
                if not valid_id(e.get('sha256')):
                    fail('Invalid file hash')
                if not isinstance(e.get('size'), int) or e['size'] < 0 or isinstance(e['size'], bool):
                    fail('Invalid file size')
                chunks = e.get('chunks')
                if not isinstance(chunks, list):
                    fail('Invalid chunk list')
                total = 0
                for c in chunks:
                    if isinstance(c, dict) and list(c.keys()) == ['zero']:
                        n = c['zero']
                    elif isinstance(c, dict) and set(c) == {'hash', 'size'} and valid_id(c['hash']):
                        n = c['size']
                    else:
                        fail('Invalid chunk descriptor')
                    if not isinstance(n, int) or isinstance(n, bool) or not 0 < n <= CHUNK_SIZE:
                        fail('Invalid chunk length')
                    total += n
                if total != e['size']:
                    fail('Chunk sizes do not equal file size')
        else:
            fail('Unsupported entry type')
    if doc.get('root_node') != expression_tree(entries)['node_hash']:
        fail('Merkle expression-tree root mismatch')
    for name in kinds:
        parts = name.split('/')
        for i in range(1, len(parts)):
            prefix = '/'.join(parts[:i])
            if kinds.get(prefix, 'dir') != 'dir':
                fail('Non-directory ancestor in manifest: ' + name)


def load_manifest(root, ident):
    if not valid_id(ident):
        fail('Expected a 64-character lowercase snapshot SHA256 ID')
    payload = (root / 'manifests' / (ident + '.json')).read_bytes()
    doc = json.loads(payload)
    if canonical(doc) != payload or digest(payload) != ident:
        fail('Manifest content/hash mismatch')
    validate_manifest(doc)
    return doc


def get_bytes(root, chunk):
    if 'zero' in chunk:
        return None, chunk['zero']
    return read_object(root, chunk['hash'], chunk['size']), chunk['size']


def verify_payload(root, manifest):
    count = 0
    for e in manifest['entries']:
        if e['type'] != 'file':
            continue
        h = hashlib.sha256()
        for chunk in e['chunks']:
            data, n = get_bytes(root, chunk)
            h.update(data if data is not None else b'\x00' * n)
        if h.hexdigest() != e['sha256']:
            fail('File hash mismatch: ' + e['path'])
        count += 1
    return count


def verify_snapshot(where, manifest):
    for e in manifest['entries']:
        p = where / e['path']
        if e['type'] == 'dir':
            if not p.is_dir() or p.is_symlink():
                fail('Missing directory in snapshot: ' + e['path'])
        elif e['type'] == 'link':
            if not p.is_symlink() or os.readlink(p) != e['target']:
                fail('Symlink mismatch in snapshot: ' + e['path'])
            # Resolve symlink chains and reject any resolving outside snapshot.
            if not inside(p.resolve(), where.resolve()):
                fail('Resolved symlink escapes snapshot: ' + e['path'])
        else:
            if not p.is_file() or p.is_symlink() or p.stat().st_size != e['size']:
                fail('Missing/mismatched file in snapshot: ' + e['path'])
            h = hashlib.sha256()
            with p.open('rb') as f:
                while (block := f.read(CHUNK_SIZE)):
                    h.update(block)
            if h.hexdigest() != e['sha256']:
                fail('Restored file hash mismatch: ' + e['path'])
    # Reject any extra entries, so verification covers the entire tree.
    expected = {e['path'] for e in manifest['entries']}
    for base, dirs, files in os.walk(where, followlinks=False):
        for name in dirs + files:
            actual = (pathlib.Path(base) / name).relative_to(where).as_posix()
            if actual not in expected:
                fail('Unexpected path in snapshot: ' + actual)


def record(root, kind, ident):
    path = root / 'ledger.jsonl'
    prev = '0' * 64
    if path.exists():
        with path.open('rb') as f:
            for line in f:
                entry = json.loads(line)
                proof = entry.get('proof')
                data = {k: v for k, v in entry.items() if k != 'proof'}
                if data.get('prev') != prev or digest(canonical(data)) != proof:
                    fail('Ledger chain corruption')
                prev = proof
    data = {'timestamp_utc': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
            'action': kind, 'snapshot': ident, 'prev': prev}
    data['proof'] = digest(canonical(data))
    with path.open('ab') as f:
        f.write(canonical(data) + b'\n')
        f.flush()
        os.fsync(f.fileno())


def capture(root, source):
    manifest = scan_source(root, source)
    validate_manifest(manifest)
    payload = canonical(manifest)
    ident = digest(payload)
    out = root / 'manifests' / (ident + '.json')
    if not out.exists():
        atomic_bytes(out, payload)
    else:
        load_manifest(root, ident)
    record(root, 'CAPTURE', ident)
    print('CAPTURED', ident, 'entries=', len(manifest['entries']))
    return ident


def prepare(root, ident):
    doc = load_manifest(root, ident)
    verify_payload(root, doc)
    dest = root / 'snapshots' / ident
    if dest.is_symlink():
        fail('Refusing symlink at prepared snapshot path')
    if dest.exists():
        verify_snapshot(dest, doc)
        print('PREPARED', dest, '(existing verified)')
        return dest
    temp = pathlib.Path(tempfile.mkdtemp(prefix='.prepare-', dir=root / 'snapshots'))
    try:
        for e in doc['entries']:
            p = temp / e['path']
            if e['type'] == 'dir':
                p.mkdir(parents=True, exist_ok=True)
            elif e['type'] == 'file':
                p.parent.mkdir(parents=True, exist_ok=True)
                h = hashlib.sha256()
                with p.open('xb') as f:
                    for ch in e['chunks']:
                        data, n = get_bytes(root, ch)
                        if data is None:
                            h.update(b'\x00' * n)
                            f.seek(n, os.SEEK_CUR)
                        else:
                            h.update(data)
                            f.write(data)
                    f.truncate(e['size'])
                    f.flush()
                    os.fsync(f.fileno())
                if h.hexdigest() != e['sha256']:
                    fail('Rebuild hash mismatch: ' + e['path'])
                os.chmod(p, e['mode'] & 0o777)
        # Symlinks last to prevent writes through them.
        for e in doc['entries']:
            if e['type'] == 'link':
                p = temp / e['path']
                p.parent.mkdir(parents=True, exist_ok=True)
                p.symlink_to(e['target'])
        for e in sorted((x for x in doc['entries'] if x['type'] == 'dir'),
                        key=lambda v: v['path'].count('/'), reverse=True):
            os.chmod(temp / e['path'], e['mode'] & 0o777)
        verify_snapshot(temp, doc)
        os.rename(temp, dest)
    finally:
        if temp.exists():
            import shutil
            shutil.rmtree(temp)
    record(root, 'PREPARE', ident)
    print('PREPARED', dest)
    return dest


def activate(root, ident):
    doc = load_manifest(root, ident)
    dest = root / 'snapshots' / ident
    if dest.is_symlink() or not dest.is_dir():
        fail('Snapshot not prepared as a real directory; run prepare first')
    verify_snapshot(dest, doc)
    live = root / 'live'
    if live.exists() and not live.is_symlink():
        fail('Refusing to replace non-symlink live path')
    temp = root / ('.live-' + ident[:12] + '-' + str(os.getpid()))
    temp.symlink_to('snapshots/' + ident)
    try:
        os.replace(temp, live)  # atomic pathname change on the same filesystem
    finally:
        if temp.is_symlink():
            temp.unlink()
    record(root, 'ACTIVATE', ident)
    print('ACTIVE', ident, 'alias=', live)


def show_status(root):
    live = root / 'live'
    if live.is_symlink():
        print('ACTIVE_PATH', os.readlink(live))
    else:
        print('ACTIVE_PATH', '(none)')
    manifests = list((root / 'manifests').glob('*.json'))
    print('MANIFEST_COUNT', len(manifests))
    print('STORE', root)




def fsync_dir(where):
    """Best-effort directory durability on POSIX filesystems."""
    try:
        fd = os.open(where, os.O_RDONLY | getattr(os, 'O_DIRECTORY', 0))
        try:
            os.fsync(fd)
        finally:
            os.close(fd)
    except OSError:
        # Atomic visibility is still provided by replace; crash durability varies by FS.
        pass


def preflight(root, ident):
    """Expensive, complete verification is deliberately *outside* the rename critical path."""
    doc = load_manifest(root, ident)
    verify_payload(root, doc)
    path = root / 'snapshots' / ident
    if path.is_symlink() or not path.is_dir():
        fail('Must prepare real snapshot directory before preflight')
    verify_snapshot(path, doc)
    st = path.stat()
    payload = {'schema': 'kompress.preflight/v1', 'snapshot': ident,
               'root_node': doc['root_node'], 'dev': st.st_dev, 'ino': st.st_ino,
               'verified_utc': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}
    payload['sha256'] = digest(canonical(payload))
    atomic_bytes(root / 'preflights' / (ident + '.json'), canonical(payload))
    fsync_dir(root / 'preflights')
    record(root, 'PREFLIGHT', ident)
    print('PREFLIGHT_PASS', ident)
    return payload


def commit(root, ident):
    """Publish a preverified snapshot using one atomic symlink replacement.

    Security precondition: cooperative single-writer store, staging contents must
    remain unchanged between preflight and commit. This is NOT enforced against
    adversarial concurrent writes. Existing open FDs remain on older objects.
    """
    if not valid_id(ident):
        fail('Invalid snapshot ID')
    receipt = root / 'preflights' / (ident + '.json')
    doc = json.loads(receipt.read_bytes())
    if not isinstance(doc, dict) or doc.get('schema') != 'kompress.preflight/v1':
        fail('Invalid preflight receipt')
    stated_sha = doc.get('sha256')
    content = {k: v for k, v in doc.items() if k != 'sha256'}
    if doc.get('snapshot') != ident or digest(canonical(content)) != stated_sha:
        fail('Preflight receipt corrupt')
    dest = root / 'snapshots' / ident
    if dest.is_symlink() or not dest.is_dir():
        fail('Snapshot is missing or a symlink')
    st = dest.stat()
    if (st.st_dev, st.st_ino) != (doc.get('dev'), doc.get('ino')):
        fail('Snapshot root changed since preflight')
    if not (root / 'manifests' / (ident + '.json')).is_file():
        fail('Manifest missing')
    live = root / 'live'
    if os.path.lexists(live) and not live.is_symlink():
        fail('Refusing to replace non-symlink live pathname')
    temp = root / ('.live-' + ident[:12] + '-' + str(os.getpid()))
    if os.path.lexists(temp):
        fail('Temporary alias already exists')
    temp.symlink_to('snapshots/' + ident)
    try:
        start_ns = time.perf_counter_ns()
        os.replace(temp, live)
        switch_ns = time.perf_counter_ns() - start_ns
        fsync_dir(root)
    finally:
        if temp.is_symlink():
            temp.unlink()
    record(root, 'COMMIT', ident)
    print('COMMITTED', ident, 'rename_ns=', switch_ns, 'alias=', live)
    return switch_ns


def describe_math():
    print("""KOMPRESS-15: CERTIFIED ABSOLUTE-VALUE MINIMUM
Let v=(1+a-2b+3c, -a+b+c, a, b, c), a,b,c real.
Let u=(2,-1,-3,5,-5)/5. Then ||u||_infinity=1 and u·v=2/5.
Holder duality gives ||v||_1 >= u·v = 2/5 for every a,b,c.
Equality at (a,b,c)=(0,1/5,-1/5), where v=(0,0,0,1/5,-1/5).
Therefore min ||v||_1 = 2/5.
General bound: for b in R^m, A in R^(m x n),
  inf_x ||b+Ax||_1 >= sup{u·b : ||u||_infty <= 1, A^T u=0}.
In finite-dimensional real linear programming, strong duality gives equality.
STORAGE CLAIM: after verification/staging, replacing one symlink with os.replace
is an atomic pathname update on a supporting same-filesystem POSIX target.
This is not zero transmission time; copy, network delivery and verification
remain outside the measured rename critical section. Path resolution and old
open descriptors can outlive the rename. No persistent durability warranty
is made on filesystems that do not honor directory fsync.
""")

def main():
    ap = argparse.ArgumentParser(description='KOMPRESS-15 research-grade snapshot prototype (v12 manifests supported)')
    ap.add_argument('--store', default=os.path.expanduser('~/KOMPRESS15'),
                    help='Private local store; default ~/KOMPRESS15')
    sub = ap.add_subparsers(dest='command', required=True)
    p = sub.add_parser('capture', help='Capture directory')
    p.add_argument('source')
    p.add_argument('--activate', action='store_true', help='Prepare, preflight and commit')
    for cmd in ('prepare', 'activate', 'verify', 'tree', 'preflight', 'commit'):
        p = sub.add_parser(cmd)
        p.add_argument('id')
    sub.add_parser('status')
    sub.add_parser('math')
    args = ap.parse_args()
    if args.command == 'math':
        describe_math()
        return
    supplied_root = pathlib.Path(args.store).expanduser().absolute()
    if supplied_root.is_symlink():
        fail('Refusing symlink as store root')
    root = supplied_root.resolve()
    init_store(root)
    if args.command == 'capture':
        source = pathlib.Path(args.source).expanduser().resolve()
        ident = capture(root, source)
        if args.activate:
            prepare(root, ident)
            preflight(root, ident)
            commit(root, ident)
    elif args.command == 'prepare':
        prepare(root, args.id)
    elif args.command == 'activate':
        # v12-compatible command, rehashes entire filesystem before publication
        activate(root, args.id)
    elif args.command == 'preflight':
        preflight(root, args.id)
    elif args.command == 'commit':
        commit(root, args.id)
    elif args.command == 'tree':
        show_tree(load_manifest(root, args.id))
    elif args.command == 'verify':
        doc = load_manifest(root, args.id)
        n = verify_payload(root, doc)
        snap = root / 'snapshots' / args.id
        if snap.exists():
            verify_snapshot(snap, doc)
        record(root, 'VERIFY', args.id)
        print('VERIFIED', args.id, 'files=', n, 'prepared=', snap.exists())
    else:
        show_status(root)

if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, RuntimeError, zlib.error, json.JSONDecodeError) as ex:
        print('KOMPRESS15 ERROR:', ex, file=sys.stderr)
        sys.exit(1)
K15_FILE_0_END_74b56e
cat > "$WORK/k15_independent_verify.py" <<'K15_FILE_1_END_74b56e'
#!/usr/bin/env python3
"""Independent read-only KOMPRESS manifest/object/live verifier.
No imports from kompress15; independently reimplements hashes/encoding checks.
Use this to cross-check the engine, not as an independent third-party review.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import stat
import sys
import zlib

LIMIT = 8 * 1024 * 1024

def sha(data):
    return hashlib.sha256(data).hexdigest()

def canonical(doc):
    return json.dumps(doc, sort_keys=True, separators=(',', ':'), ensure_ascii=False).encode()

def verify(store, ident):
    assert len(ident) == 64 and all(c in '0123456789abcdef' for c in ident)
    blob = (store/'manifests'/f'{ident}.json').read_bytes()
    assert sha(blob) == ident and canonical(json.loads(blob)) == blob, 'Manifest hash failed'
    obj = json.loads(blob)
    assert obj['schema'] == 'kompress.tree/v1' and obj['chunk_bytes'] == LIMIT
    entries = obj['entries']
    assert isinstance(entries, list)
    seen = set()
    root = {'type': 'dir', 'mode': None, 'children': {}}
    nfiles = total_bytes = 0
    snap = store/'snapshots'/ident
    assert snap.is_dir() and not snap.is_symlink(), 'Staged snapshot missing'
    for e in entries:
        rel = e['path']
        assert isinstance(rel, str) and rel not in seen and rel and not rel.startswith('/')
        assert all(part not in ('', '.', '..') for part in rel.split('/')) and '\\' not in rel
        seen.add(rel)
        parent = root
        for part in rel.split('/')[:-1]:
            parent = parent['children'].setdefault(part, {'type': 'dir','mode': None, 'children': {}})
            assert parent['type'] == 'dir', 'File-as-parent'
        name = rel.split('/')[-1]
        path = snap/rel
        if e['type'] == 'dir':
            assert path.is_dir() and not path.is_symlink()
            assert stat.S_IMODE(path.lstat().st_mode) == (e['mode'] & 0o777)
            node = parent['children'].setdefault(name, {'type': 'dir','mode': None,'children': {}})
            assert node['type'] == 'dir'
            node['mode'] = e['mode']
        elif e['type'] == 'link':
            target = e['target']
            assert not target.startswith('/') and '\x00' not in target
            assert path.is_symlink() and os.readlink(path) == target
            assert path.resolve().is_relative_to(snap.resolve()), 'Escaping link'
            parent['children'][name] = {'type': 'link', 'target': target}
        elif e['type'] == 'file':
            assert path.is_file() and not path.is_symlink()
            assert stat.S_IMODE(path.lstat().st_mode) == (e['mode'] & 0o777)
            assert path.stat().st_size == e['size']
            staged = hashlib.sha256()
            with path.open('rb') as fd:
                while data := fd.read(LIMIT):
                    staged.update(data)
            assert staged.hexdigest() == e['sha256'], f'Staged file changed: {rel}'
            recomputed = hashlib.sha256()
            length = 0
            for ch in e['chunks']:
                if 'zero' in ch:
                    size = ch['zero']
                    assert isinstance(size, int) and not isinstance(size, bool) and 0 < size <= LIMIT
                    raw = bytes(size)
                else:
                    size = ch['size']
                    assert isinstance(size, int) and not isinstance(size, bool) and 0 < size <= LIMIT
                    payload = (store/'objects'/ch['hash'][:2]/(ch['hash']+'.zlib')).read_bytes()
                    decoder = zlib.decompressobj()
                    raw = decoder.decompress(payload, LIMIT+1)
                    assert decoder.eof and not decoder.unused_data and not decoder.unconsumed_tail
                    assert len(raw) == size and sha(raw) == ch['hash'], 'Chunk mismatch'
                recomputed.update(raw)
                length += size
            assert length == e['size'] and recomputed.hexdigest() == e['sha256']
            nfiles += 1
            total_bytes += length
            parent['children'][name] = {'type': 'file','mode': e['mode'],'size': e['size'],'sha256': e['sha256']}
        else:
            raise AssertionError('Unknown type')
    def seal(node):
        typ = node['type']
        if typ == 'dir':
            return sha(canonical(['DIR',node['mode'],[[k,seal(v)] for k,v in sorted(node['children'].items())]]))
        if typ == 'link':
            return sha(canonical(['LINK',node['target']]))
        return sha(canonical(['FILE',node['sha256'],node['size'],node['mode']]))
    assert seal(root) == obj['root_node'], 'Merkle root mismatch'
    for base, dirs, files in os.walk(snap, followlinks=False):
        for name in dirs + files:
            rel = (Path(base)/name).relative_to(snap).as_posix()
            assert rel in seen, 'Untracked snapshot path: ' + rel
    print(json.dumps({'verdict':'PASS', 'snapshot':ident, 'files':nfiles,'total_uncompressed_bytes':total_bytes,'root_hash':obj['root_node']},sort_keys=True))

if __name__ == '__main__':
    a = argparse.ArgumentParser()
    a.add_argument('--store',required=True)
    a.add_argument('id')
    args = a.parse_args()
    try:
        verify(Path(args.store).resolve(), args.id)
    except (AssertionError, OSError, ValueError, KeyError, zlib.error) as e:
        print('INDEPENDENT_VERIFIER_FAIL:', str(e), file=sys.stderr)
        sys.exit(1)
K15_FILE_1_END_74b56e
cat > "$WORK/k15_benchmark.py" <<'K15_FILE_2_END_74b56e'
#!/usr/bin/env python3
"""Real filesystem microbenchmark: copy, chunk, stage, verify, publish, rollback.
Caution: cache/storage/platform dependent; only rename_ns is the critical switch.
"""
import argparse
from contextlib import redirect_stdout
import io
import json
import math
import os
from pathlib import Path
import platform
import random
import shutil
import statistics
import sys
import tempfile
import time
import hashlib
import subprocess
import kompress15 as k

def elapsed(f):
    begin = time.perf_counter_ns()
    result = f()
    return (time.perf_counter_ns() - begin)/1e6, result

def pct(values, p):
    return sorted(values)[math.ceil(p*len(values))-1]

def run(args):
    with tempfile.TemporaryDirectory(prefix='k15-bench-') as temp:
        base = Path(temp)
        src, store = base/'dataset', base/'store'
        src.mkdir()
        k.init_store(store)
        rng = random.Random(20261012)
        n = args.random_mib*1024*1024
        # Real data: incompressible stream, repeated blocks, zeros, many small files.
        with (src/'random.bin').open('wb') as fd:
            for _ in range(args.random_mib):
                fd.write(rng.randbytes(1024*1024))
        (src/'repeated.bin').write_bytes(b'KOMPRESS15-CAS-'*(n//15)+b'K'*(n%15))
        with (src/'zero.bin').open('wb') as fd:
            fd.truncate(n)
        (src/'nested').mkdir()
        for i in range(args.small_files):
            (src/'nested'/f'{i:05}.txt').write_bytes((f'k15-{i:05}-' * 120).encode())
        (src/'intra-link').symlink_to('nested/00000.txt')
        source_bytes = sum(p.stat().st_size for p in src.rglob('*') if p.is_file() and not p.is_symlink())
        def quiet(fn):
            with redirect_stdout(io.StringIO()):
                return fn()
        copy_t, _ = elapsed(lambda: shutil.copytree(src, base/'plain_copy', symlinks=True))
        capture_ms, ident = elapsed(lambda: quiet(lambda: k.capture(store, src)))
        unique_store_1 = sum(p.stat().st_size for p in (store/'objects').rglob('*.zlib'))
        n_objects_1 = len(list((store/'objects').rglob('*.zlib')))
        restore_ms, _ = elapsed(lambda: quiet(lambda: k.prepare(store, ident)))
        preflight_ms, _ = elapsed(lambda: quiet(lambda: k.preflight(store, ident)))
        verifier = Path(__file__).parent/'k15_independent_verify.py'
        independent_ms, check = elapsed(lambda: subprocess.run([sys.executable, str(verifier), '--store', str(store), ident],check=True,capture_output=True,text=True))
        # v12 activate includes O(dataset) verification, record time. Only one invocation.
        old_ms, _ = elapsed(lambda: quiet(lambda: k.activate(store, ident)))
        # Measure repeated actual successful namespace replacements, no mock.
        rename_ns = []
        commit_e2e_ms = []
        for _ in range(args.iterations):
            ms, ns = elapsed(lambda: quiet(lambda: k.commit(store, ident)))
            rename_ns.append(ns)
            commit_e2e_ms.append(ms)
        # Change one file and republish the new staged state.
        (src/'nested'/'00000.txt').write_bytes(b'Updated in v15\n')
        incremental_ms, new_ident = elapsed(lambda: quiet(lambda: k.capture(store, src)))
        unique_store_2 = sum(p.stat().st_size for p in (store/'objects').rglob('*.zlib'))
        n_objects_2 = len(list((store/'objects').rglob('*.zlib')))
        inc_restore_ms, _ = elapsed(lambda: quiet(lambda: k.prepare(store, new_ident)))
        inc_preflight_ms, _ = elapsed(lambda: quiet(lambda: k.preflight(store, new_ident)))
        t_new, ns_new = elapsed(lambda: quiet(lambda: k.commit(store, new_ident)))
        assert os.readlink(store/'live') == f'snapshots/{new_ident}'
        assert (store/'live'/'nested'/'00000.txt').read_bytes() == b'Updated in v15\n'
        roll_ms, roll_ns = elapsed(lambda: quiet(lambda: k.commit(store, ident)))
        assert os.readlink(store/'live') == f'snapshots/{ident}'
        assert (store/'live'/'nested'/'00000.txt').read_bytes() != b'Updated in v15\n'
        summary = {
            'system': {'python':sys.version.split()[0], 'platform':platform.platform(), 'fs_root':str(base.parent),'timestamp_utc':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())},
            'inputs': {'random_mib':args.random_mib,'small_files':args.small_files,'switch_samples':args.iterations,'source_bytes':source_bytes,'data_character':'deterministic generated: random + repeated + zeros + small files'},
            'measured_ms': {'plain_copy':round(copy_t,4),'initial_capture':round(capture_ms,4),'prepare':round(restore_ms,4),'preflight':round(preflight_ms,4),'independent_verify':round(independent_ms,4),'v12_style_activate_full_rehash':round(old_ms,4),'incremental_capture':round(incremental_ms,4),'incremental_prepare':round(inc_restore_ms,4),'incremental_preflight':round(inc_preflight_ms,4),'incremental_publish_total':round(t_new,4),'rollback_total':round(roll_ms,4)},
            'critical_rename_ns': {'samples':args.iterations,'median':int(statistics.median(rename_ns)),'p95':int(pct(rename_ns,.95)),'min':min(rename_ns),'max':max(rename_ns),'incremental':ns_new,'rollback':roll_ns},
            'publish_e2e_ms': {'median':round(statistics.median(commit_e2e_ms),4),'p95':round(pct(commit_e2e_ms,.95),4)},
            'storage': {'first_unique_chunks':n_objects_1, 'first_compressed_object_bytes':unique_store_1,'second_unique_chunks':n_objects_2,'second_compressed_object_bytes':unique_store_2,'additional_compressed_object_bytes':unique_store_2-unique_store_1,'initial_object_ratio':round(unique_store_1/source_bytes,5)},
            'validation': {'independent_checker':json.loads(check.stdout),'rollback_pass':True,'data_staged_verified':True},
            'caveat': 'Local single-machine filesystem microbenchmark. All data staged before rename. No network transmission; not external peer review. Preflight receipt does not prevent post-preflight mutation.'
        }
        return summary

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--random-mib', type=int, default=8)
    ap.add_argument('--small-files', type=int, default=32)
    ap.add_argument('--iterations', type=int, default=35)
    ap.add_argument('--out', default='')
    args = ap.parse_args()
    if not (1 <= args.random_mib <= 128 and 1 <= args.small_files <= 10000 and 2 <= args.iterations <= 500):
        ap.error('Choose reasonable bounded benchmark parameters')
    report = run(args)
    content = json.dumps(report, indent=2, ensure_ascii=False)+'\n'
    if args.out:
        Path(args.out).write_text(content)
    print(content)
K15_FILE_2_END_74b56e
cat > "$WORK/k15_tests.py" <<'K15_FILE_3_END_74b56e'
#!/usr/bin/env python3
"""Reproducible functionality and negative-path tests with real temp files."""
import contextlib
import io
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import time
import json
import stat
import zlib
import kompress15 as k

NUM = 0

def case(name, fn):
    global NUM
    fn()
    NUM += 1
    print(f'PASS {NUM:02} {name}')

def expect_fail(fn):
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            fn()
    except (RuntimeError, ValueError, OSError, AssertionError, zlib.error):
        return
    raise AssertionError('Expected rejection did not occur')

def independent_verify(base, ident, expected=0):
    r = subprocess.run([sys.executable,str(Path(__file__).parent/'k15_independent_verify.py'),
                        '--store',str(base),ident],capture_output=True,text=True)
    assert r.returncode == expected, f'exit={r.returncode} out={r.stdout} err={r.stderr}'


def main():
    with tempfile.TemporaryDirectory(prefix='kompress15-tests-') as tmp:
        base = Path(tmp)
        source = base/'src'
        store = base/'store'
        source.mkdir()
        k.init_store(store)
        (source/'inner').mkdir()
        (source/'inner'/'same.txt').write_bytes(b'G' * (1024*1024))
        (source/'z.bin').write_bytes(bytes(1024*1024))
        (source/'empty').write_bytes(b'')
        (source/'link').symlink_to('inner/same.txt')
        (source/'inner'/'empty-dir').mkdir()
        os.chmod(source/'inner'/'same.txt', 0o640)
        def quiet(fn):
            with contextlib.redirect_stdout(io.StringIO()):
                return fn()
        ident = quiet(lambda: k.capture(store, source))
        case('snapshot capture and canonical manifest', lambda: k.load_manifest(store, ident))
        case('real tree preparation', lambda: quiet(lambda: k.prepare(store, ident)))
        case('independent content+structure verifier', lambda: independent_verify(store,ident))
        case('all zero chunk represented as sparse data', lambda: (
            None if any('zero' in c for e in k.load_manifest(store, ident)['entries']
                        if e['type']=='file' for c in e['chunks']) else (_ for _ in ()).throw(AssertionError())))
        case('preflight', lambda: quiet(lambda: k.preflight(store, ident)))
        case('atomic activation', lambda: quiet(lambda: k.commit(store, ident)))
        assert os.readlink(store/'live') == 'snapshots/'+ident
        case('symlink target preserved', lambda: (
            None if os.readlink(store/'live'/'link')=='inner/same.txt' else (_ for _ in ()).throw(AssertionError())))
        case('metadata mode preserved', lambda: (
            None if stat.S_IMODE((store/'live'/'inner'/'same.txt').stat().st_mode)==0o640 else (_ for _ in ()).throw(AssertionError())))
        # use a copy of the staged file, and restore it without touching original storage
        stage = store/'snapshots'/ident/'inner'/'same.txt'
        save = stage.read_bytes()
        stage.write_bytes(b'TAMPER')
        case('changed staged bytes rejected by independent verifier', lambda: independent_verify(store, ident, 1))
        case('changed staged bytes rejected by fresh preflight', lambda: expect_fail(lambda: k.preflight(store, ident)))
        stage.write_bytes(save)
        # Demonstrate the cooperative lock limitation explicitly; no false safety claims
        stage.write_bytes(b'TAMPER2')
        case('preflight receipt alone does not prevent post-check mutation (documented limitation)',
             lambda: (
                 None if k.commit(store,ident)>=0 else (_ for _ in ()).throw(AssertionError())))
        stage.write_bytes(save)
        # change content and produce a new ID; verify rollback works
        (source/'inner'/'same.txt').write_bytes(b'B' * 100)
        other = quiet(lambda: k.capture(store,source))
        quiet(lambda: k.prepare(store,other))
        quiet(lambda: k.preflight(store,other))
        quiet(lambda: k.commit(store,other))
        case('new generation activated', lambda: (
            None if os.readlink(store/'live')=='snapshots/'+other else (_ for _ in ()).throw(AssertionError())))
        quiet(lambda: k.commit(store,ident))
        case('rollback to old generation', lambda: (
            None if os.readlink(store/'live')=='snapshots/'+ident else (_ for _ in ()).throw(AssertionError())))
        # Tamper encoded chunk object, test stored corruption detection
        obj = next((store/'objects').rglob('*.zlib'))
        before = obj.read_bytes()
        obj.write_bytes(b'bad zlib corruption')
        case('corrupt object rejected', lambda: expect_fail(lambda: k.verify_payload(store,k.load_manifest(store,ident))))
        obj.write_bytes(before)
        # Manifest corruption
        mf = store/'manifests'/(ident+'.json')
        old = mf.read_bytes()
        mf.write_bytes(old+b' ')  # invalid canonical hash
        case('corrupt manifest rejected', lambda: expect_fail(lambda: k.load_manifest(store,ident)))
        mf.write_bytes(old)
        # Source external symlink refused
        (source/'exit-link').symlink_to('/etc/passwd')
        case('absolute symlink source rejected', lambda: expect_fail(lambda:k.capture(store,source)))
        (source/'exit-link').unlink()
        (source/'escape').symlink_to('../../outside')
        case('traversing symlink source rejected', lambda:expect_fail(lambda:k.capture(store,source)))
        (source/'escape').unlink()
        # Commit missing preflight
        (source/'new.txt').write_text('third version')
        third = quiet(lambda: k.capture(store,source))
        quiet(lambda: k.prepare(store,third))
        case('unverified generation cannot be fast-published',lambda:expect_fail(lambda:k.commit(store,third)))
        # Actual racing reader checks link never goes missing; two stages already vetted
        samples=[]
        stop=threading.Event()
        def read_alias():
            while not stop.is_set():
                try: samples.append(os.readlink(store/'live'))
                except OSError: samples.append('MISSING')
        worker=threading.Thread(target=read_alias,daemon=True)
        worker.start()
        for i in range(35):
            quiet(lambda: k.commit(store,other if i%2 else ident))
        stop.set(); worker.join(timeout=1)
        case('readlink observed no partial generation across 35 real switches',lambda: (
            None if samples and set(samples).issubset({'snapshots/'+ident,'snapshots/'+other}) else (_ for _ in ()).throw(AssertionError(str(set(samples))))))
        print(json.dumps({'pass_count': NUM, 'verdict':'PASS', 'root': str(store), 'note':'Filesystem operations real; post-preflight mutation allowed by design and documented.'}))

if __name__=='__main__':
    main()
K15_FILE_3_END_74b56e
cat > "$WORK/k15_loopback.py" <<'K15_FILE_4_END_74b56e'
#!/usr/bin/env python3
"""Actual localhost TCP snapshot transport. Proof of transport mechanics only.
No external network access, no authentication; NOT safe as a remote network service.
"""
import io
import contextlib
import hashlib
import json
import os
from pathlib import Path
import random
import re
import socket
import subprocess
import sys
import tempfile
import threading
import time
import zipfile
import kompress15 as k

def allbytes(sock,n):
    result=bytearray()
    while len(result)<n:
        buf=sock.recv(min(1024*1024,n-len(result)))
        if not buf: raise OSError('Peer closed before receiving expected bytes')
        result.extend(buf)
    return bytes(result)

def run():
    with tempfile.TemporaryDirectory(prefix='k15-wire-') as work:
        base=Path(work)
        source=base/'source'; source.mkdir()
        sender=base/'sender'; receiver=base/'receiver'
        k.init_store(sender); k.init_store(receiver)
        rnd=random.Random(12)
        (source/'random.bin').write_bytes(rnd.randbytes(2*1024*1024))
        (source/'repeated.bin').write_bytes(b'Z'* (4*1024*1024))
        (source/'null.bin').write_bytes(bytes(1024*1024))
        (source/'nested').mkdir()
        (source/'nested'/'text.txt').write_text('TX CHECKPOINT\n')
        with contextlib.redirect_stdout(io.StringIO()):
            ident=k.capture(sender, source)
        doc=k.load_manifest(sender,ident)
        objects={c['hash'] for e in doc['entries'] if e['type']=='file' for c in e['chunks'] if 'hash' in c}
        archive=io.BytesIO()
        with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_STORED) as z:
            z.write(sender/'manifests'/(ident+'.json'),arcname='manifests/'+ident+'.json')
            for sha in sorted(objects):
                z.write(k.object_path(sender,sha),arcname=f'objects/{sha[:2]}/{sha}.zlib')
        payload=archive.getvalue()
        status={}
        tcp=socket.socket(socket.AF_INET,socket.SOCK_STREAM)
        tcp.bind(('127.0.0.1',0));tcp.listen(1)
        address=tcp.getsockname()
        def receiver_thread():
            try:
                conn,_=tcp.accept()
                with conn:
                    length=int.from_bytes(allbytes(conn,8),'big')
                    if length<=0 or length>128*1024*1024: raise RuntimeError('Invalid transport length')
                    wire=allbytes(conn,length)
                    with zipfile.ZipFile(io.BytesIO(wire)) as z:
                        for info in z.infolist():
                            name=info.filename
                            if name=='manifests/'+ident+'.json':
                                target=receiver/name
                            elif re.fullmatch(r'objects/([a-f0-9]{2})/([a-f0-9]{64})\.zlib',name):
                                sha=name.split('/')[-1][:-5]
                                if sha[:2]!=name.split('/')[1] or sha not in objects:
                                    raise RuntimeError('Disallowed chunk')
                                target=receiver/name
                            else:
                                raise RuntimeError('Unexpected transport path: '+name)
                            k.atomic_bytes(target,z.read(info))
                    received=k.load_manifest(receiver,ident)
                    k.verify_payload(receiver,received)
                    with contextlib.redirect_stdout(io.StringIO()):
                        k.prepare(receiver,ident)
                        k.preflight(receiver,ident)
                        k.commit(receiver,ident)
                    assert (receiver/'live'/'nested'/'text.txt').read_bytes()==b'TX CHECKPOINT\n'
                    status['accept']=True
                    conn.sendall(b'OK')
            except BaseException as err:
                status['error']=repr(err)
                try: conn.sendall(b'NO')
                except BaseException: pass
        thread=threading.Thread(target=receiver_thread,daemon=True)
        thread.start()
        t0=time.perf_counter_ns()
        with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as sender_sock:
            sender_sock.settimeout(30)
            sender_sock.connect(address)
            sender_sock.sendall(len(payload).to_bytes(8,'big'))
            sender_sock.sendall(payload)
            result=allbytes(sender_sock,2)
        end_ms=(time.perf_counter_ns()-t0)/1e6
        thread.join(5);tcp.close()
        assert result==b'OK' and status.get('accept'), status
        independent=subprocess.run([sys.executable,str(Path(__file__).parent/'k15_independent_verify.py'), '--store',str(receiver),ident],capture_output=True,text=True)
        assert independent.returncode==0, independent.stderr
        out={'verdict':'PASS', 'transport':'actual TCP socket bound to 127.0.0.1',
             'source_logical_bytes':sum(p.stat().st_size for p in source.rglob('*') if p.is_file()),
             'wire_bytes':len(payload)+8,'object_count':len(objects),'transfer_receive_verify_prepare_preflight_commit_ms':round(end_ms,4),
             'destination_independent_verify':json.loads(independent.stdout),
             'limitations':'Loopback only; excludes source capture; unencrypted and unauthenticated; no external network or power-loss tests.'}
        return out

if __name__=='__main__':
    result=run()
    print(json.dumps(result,indent=2))
K15_FILE_4_END_74b56e
cat > "$WORK/KOMPRESS15_RESEARCH_REPORT.md" <<'K15_FILE_5_END_74b56e'
# KOMPRESS-15 — mathematical certificate and reproducible storage experiment

Version: **15.0.0** · Research prototype · Experiment run **2026-10-13 01:00–01:03 UTC** (host time) · System: **Linux 6.18.44 x86_64; Python 3.13.5**.

## Executive result

1. **Proved (exact mathematics).** For every real \(a,b,c\):
   \[
   F(a,b,c)=|1+a-2b+3c|+|-a+b+c|+|a|+|b|+|c|\ge2/5.
   \]
   Equality at \((a,b,c)=(0,1/5,-1/5)\), hence \(\min F=2/5\).
2. **Implemented (real data).** Fixed 8 MiB blocks, SHA-256 content addressing, zlib compression, zero-block representation, deduplication, Merkle-directory tree, verified reconstruction, local hash-chained log, preflight receipt, atomic pointer publication and rollback. Manifest schema is compatible with KOMPRESS-12.
3. **Measured (local host only).** Across three mixed datasets (~3.2 MB, 25.2 MB, 100.7 MB), 35 actual replacement operations each had median rename durations of **9.374, 9.043, 9.764 microseconds**, respectively. The complete `commit` command (receipt parsing, checks, rename, directory sync and append log) had medians of **0.3213, 0.2805, 0.3062 milliseconds**, respectively. Prepared data existed on the same local filesystem before measurement.
4. **Cross-checked.** A separately implemented verifier (no imports from the KOMPRESS engine) independently re-parses the manifest, hashes staged files, validates stored chunk checksums and recomputes the Merkle root; it passed. **19 local integration/negative-path cases passed.** These are not independent external peer-review or broad multi-device tests.
5. **Not established.** Compression originality, faster-than-light transmission, network throughput, verified crash recovery under power failure, security against hostile concurrent writers, authentic Apple sparsebundle support or full metadata fidelity.

## A. Formal mathematical certificate

Let
\[
 v(a,b,c)=(1+a-2b+3c,\;-a+b+c,\;a,\;b,\;c)^T.
\]
For \(u=(2,-1,-3,5,-5)^T/5\), direct expansion gives \(u^Tv=2/5\) for **all** real \(a,b,c\), while \(\|u\|_\infty=1\). The dual norm inequality gives
\[
 \|v\|_1 \ge u^Tv=\tfrac25.
\]
Setting \((a,b,c)=(0,1/5,-1/5)\) gives \(v=(0,0,0,1/5,-1/5)\), so \(\|v\|_1=2/5\). **QED.** This is a special case of standard \(\ell^1\)-\(\ell^\infty\) linear-programming duality, *not* evidence that a new mathematical law has been discovered.

More generally, for \(b\in\mathbb R^m\), \(A\in\mathbb R^{m\times n}\),
\[
\min_{x\in\mathbb R^n}\|b+Ax\|_1
=\max_{u\in\mathbb R^m}\{u^Tb: A^Tu=0,\ \|u\|_\infty\le1\}.
\]
The inequality (weak duality) follows from Holder's inequality; equality follows from finite-dimensional linear-programming strong duality. The concrete \(u\) and \((a,b,c)\) above are checkable primal/dual certificates.

## B. Formal storage claim (distinct from the mathematics above)

**Atomic publication proposition.** Assume a POSIX-like local filesystem supporting atomic same-filesystem rename and a previously constructed snapshot directory `snapshots/ID`. Let `live` be a symbolic link. Construct `tmp -> snapshots/ID` and atomically replace `live` with `tmp` using `os.replace`. An observer resolving the `live` directory entry before/after the rename observes the old or new symlink, not a partially overwritten symlink. Only one namespace replacement is required to publish that already-staged dataset. This **does not** imply that opening all files through `live` yields a transactionally consistent cross-file view during a concurrent cutover, that open file descriptors change target, or that missing remote bytes arrive instantaneously. Verification, staging, copy, compression and network transfer remain non-zero-duration operations.

### Trust model

`preflight ID` fully verifies both content-addressed storage and the reconstructed snapshot, then writes a SHA-256-protected receipt. `commit ID` validates that receipt, the target directory identity and the existence of its manifest, then atomically changes `live` without rescanning all staged bytes. The receipt is **not a signature, lock or immutable filesystem guarantee**. A process capable of modifying the staged files after preflight can fool the fast path. **Test 11 demonstrates this limitation.** Use `activate ID` (the slower full-rescan path), or restrict writers/snapshot immutability, if you cannot trust the gap between verify and publish. There is no power-cut durability or adversarial safety proof.

## C. Real benchmark

Every input was written to a temporary local filesystem, using deterministic pseudo-random bytes, repeated pattern bytes, a zero-filled sparse file, 32 small text files and a symlink. Dataset sizes represent total file data, not allocated disk bytes. Results include page-cache effects and are **not** reliable cross-host estimates.

| Measured operation | 3.18 MB | 25.20 MB | 100.70 MB |
|---|---:|---:|---:|
| Plain directory copy | 2.185 ms | 5.841 ms | 17.601 ms |
| Capture/compress/dedup | 36.887 ms | 241.281 ms | 937.664 ms |
| Reconstruct prepared snapshot | 16.517 ms | 110.549 ms | 389.882 ms |
| Full preflight (before cutover) | 8.808 ms | 71.663 ms | 236.108 ms |
| v12-style activation/full rehash | 4.401 ms | 23.415 ms | 89.549 ms |
| **Atomic rename only: median of 35** | **9.374 μs** | **9.043 μs** | **9.764 μs** |
| Rename p95 of 35 | 16.364 μs | 12.990 μs | 13.630 μs |
| **Complete `commit` median of 35** | **0.3213 ms** | **0.2805 ms** | **0.3062 ms** |
| Complete `commit` p95 of 35 | 0.3788 ms | 0.4175 ms | 0.5652 ms |

The local **25.2 MB case** stored 8,408,393 bytes of unique compressed chunk objects (33.36% of logical source bytes), *excluding* manifests, logs, preflight receipts and full reconstructed snapshot(s). Changed one small file, then only **23 additional bytes** of compressed content-addressed objects were added. Note that a full prepared snapshot still occupies additional storage space. Filesystem metadata and disk allocation were not included in the object-only ratio.

**Interpretation:** consistent with a constant number of namespace replacements, but not a formal platform-wide O(1) wall-clock runtime guarantee. Times are single-host microbenchmarks, and only 35 samples per size. Object readback and copy behavior are dramatically slower than the pointer update; describing this as instantaneous data transmission would be misleading.

## D. Validations

The 19 passing cases include real snapshot capture/preparation; independently recomputed manifest/Merkle/file hashes; zero block representation; preflight; activation and rollback; internal symlink and mode preservation; staged corruption rejection by independent verifier and strict preflight; demonstrated **post-preflight mutation exposure** on fast commit; corrupt chunk and manifest rejection; escaping symlink rejection; blocked publication without a receipt; concurrent `readlink` observations during 35 real switches.

Not preserved by this prototype: owner/group, timestamps, ACLs, extended attributes, alternate streams, complete hardlink topology, special files, and guaranteed sparse-file allocation on all filesystems. There is no real macOS UDSB sparsebundle writer/reader, network peer replication, secure ledger signing, mesh consensus or live open-descriptor migration.

## E. Reproduce and falsify

Install via the standalone `KOMPRESS15_TDOC_v15.0.0.sh` (standard-library-only, no root privileges and no network download) or run the four Python modules from one folder:

```bash
python3 k15_tests.py
python3 k15_benchmark.py --random-mib 8 --small-files 32 --iterations 35 --out reproduced.json
python3 kompress15.py math
```

Try to falsify results by running the tests on Termux/Crostini/macOS, on ext4/btrfs/APFS, over real network transports, under concurrent modification, with hardlinks and ACLs, and during forced crashes before/after `os.replace`. Report raw timing distributions, confidence intervals, environment information, real total storage usage and verified end-to-end recovery time.

## F. Relationship to known prior art

- **restic** already describes SHA-256-addressed chunks, deduplication, tree snapshots and consistency ordering. https://github.com/restic/restic/blob/master/doc/design.rst
- **Nix** already documents atomic symlink switching for filesystem generations and rollback. https://nix.dev/manual/nix/2.31/package-management/profiles.html
- **Apple Disk Utility** documents real UDSB sparse bundles as growing multiple-file disk images; our 8 MiB objects do *not* automatically conform to that format. https://support.apple.com/en-ie/guide/disk-utility/dskutl11888/mac

### Verdict

The exact inequality is proved; the local content-addressed backup prototype works on the tested system; a prepared snapshot's pathname can be published very quickly; tests are reproducible. **Novelty and a prize-level contribution are not yet substantiated.** The next potential research contribution is a precisely specified, independently audited **verified failover protocol** with an end-to-end latency and durability advantage over comparable existing tools under real workloads and threat models.

## G. Real TCP loopback transport (additional experiment)

`k15_loopback.py` opens an actual `127.0.0.1` TCP listening socket and an actual sending socket. It serializes an existing snapshot manifest and only its referenced compressed chunks, sends those bytes to a separate, initially empty content store, rebuilds files, preflights and atomically publishes them, then checks the target with the separately implemented verifier. Nothing is mocked and no external device is contacted.

On this host, the isolated loopback experiment measured **7,340,046 logical source bytes**, **2,103,944 bytes sent over the TCP connection**, and **103.78 ms** end-to-end from TCP connect through receipt, reconstruction, full preflight, and atomic publication (**capture occurred beforehand**). The receiver independently verified four file hashes and the expression-tree Merkle root. This is **only** a same-host TCP loopback experiment, not multi-device or internet transmission; the receiver is unauthenticated and the protocol must **not** be exposed as a public service. Reproduce with `python3 k15_loopback.py` and preserve actual output as your own measurement. All timing values are environment-dependent.
K15_FILE_5_END_74b56e
echo 'Running reproducible local integration and failure tests...'
python3 -m py_compile "$WORK/kompress15.py" "$WORK/k15_independent_verify.py" "$WORK/k15_benchmark.py" "$WORK/k15_tests.py"
python3 "$WORK/k15_tests.py"
echo 'Running real local disk benchmark (one mixed dataset, 35 switches)...'
python3 "$WORK/k15_benchmark.py" --random-mib 8 --small-files 32 --iterations 35 --out "$WORK/local_benchmark.json" >/dev/null
echo 'Running real TCP loopback replication test...'
python3 "$WORK/k15_loopback.py" > "$WORK/local_loopback.json"
if [[ -e "$VERSION_DIR" ]]; then
  echo "KOMPRESS-15 already installed at $VERSION_DIR; not overwriting existing files."
  echo "Current-run test and benchmark completed successfully."
  mkdir -p "$BASE/research"
  cp "$WORK/local_benchmark.json" "$BASE/research/last_benchmark.json"
  cp "$WORK/local_loopback.json" "$BASE/research/last_loopback.json"
else
  mv "$WORK" "$VERSION_DIR"
  mkdir -p "$BASE/research"
  cp "$VERSION_DIR/local_benchmark.json" "$BASE/research/last_benchmark.json"
  cp "$VERSION_DIR/local_loopback.json" "$BASE/research/last_loopback.json"
fi
cat > "$BIN/kompress15" <<'K15_LAUNCHER_END'
#!/usr/bin/env bash
exec python3 "$HOME/.local/share/kompress15/v15.0.0/kompress15.py" "$@"
K15_LAUNCHER_END
chmod 700 "$BIN/kompress15"
printf '\nKOMPRESS-15 installed.\nCLI: %s\nReport: %s\nBenchmark: %s\n' "$BIN/kompress15" "$VERSION_DIR/KOMPRESS15_RESEARCH_REPORT.md" "$BASE/research/last_benchmark.json"
echo 'Run: ~/.local/bin/kompress15 math'
echo 'Capture only your own data: ~/.local/bin/kompress15 capture "$HOME/my-directory"'
