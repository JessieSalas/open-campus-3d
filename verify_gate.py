"""Count openings in the three Sather Gate screens of a distributed Berkeley.glb.

The surface mesh has independent indexed primitives for the front, reverse
and bronze edges. Weld equal 3D coordinates across materials, select only
the edge faces connecting the two sides, then count handles.
No earlier versions, alignment data or camera images are required.

A handle is interpreted as a through-opening in these thin panels.
The result describes the modeled screens only. The checks cover topology,
without testing geometric self-intersection, matching the physical gate,
or certifying the rest of the scene.
"""
import argparse
import json
from pathlib import Path
import struct

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components


def require(condition, message):
    if not condition:
        raise ValueError(message)


def load_triangles(path):
    """Read tightly packed position and index buffers in the project GLB."""
    with path.open('rb') as fp:
        magic, version, total, size, kind = struct.unpack('<4s4I', fp.read(20))
        require(magic == b'glTF' and version == 2 and total == path.stat().st_size,
                'Expected GLB version 2')
        require(kind == 0x4E4F534A and size + 28 <= total, 'Missing JSON chunk')
        model = json.loads(fp.read(size))
        length, kind = struct.unpack('<2I', fp.read(8))
        require(kind == 0x004E4942 and length + size + 28 == total, 'Invalid binary chunk')

    def read(index, kind):
        accessor = model['accessors'][index]
        view = model['bufferViews'][accessor['bufferView']]
        require(view['buffer'] == 0 and 'byteStride' not in view and 'sparse' not in accessor,
                'Use the unmodified project GLB with tightly packed attributes')
        offset = accessor.get('byteOffset', 0)
        valid = {'VEC3': (5126,), 'SCALAR': (5125, 5123)}
        require(accessor['type'] == kind and accessor['componentType'] in valid[kind],
                'Unexpected attribute type')
        width = {'VEC3': 3, 'SCALAR': 1}[kind]
        dtype = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2'}[accessor['componentType']])
        count = accessor['count']
        start = view.get('byteOffset', 0)
        require(start >= 0 and start + view['byteLength'] <= length, 'Invalid buffer view')
        require(offset >= 0 and offset + count * width * dtype.itemsize <= view['byteLength'],
                'Invalid accessor extent')
        return np.memmap(path, dtype=dtype, mode='r', offset=28 + size + start + offset,
                         shape=(count, width))

    def faces(material):
        matches = [p for p in model['meshes'][0]['primitives']
                   if model['materials'][p['material']]['name'] == material]
        require(len(matches) == 1, 'Expected one mesh primitive for ' + material)
        prim = matches[0]
        require(prim.get('mode', 4) == 4, 'Expected triangles')
        xyz = read(prim['attributes']['POSITION'], 'VEC3')
        indices = read(prim['indices'], 'SCALAR').reshape(-1, 3)
        require(indices.size and indices.max() < len(xyz), 'Invalid triangle index')
        return xyz[indices]

    return faces('FiligreeSouth'), faces('FiligreeNorth'), faces('Oxide')


def check_links(faces, vertex_count):
    """Check that the neighbors around every vertex form a single simple cycle."""
    # At vertex a, an oriented triangle (a, b, c) gives the directed link
    # edge b -> c. Encode each link node as (center, neighbor), so links
    # of different center vertices can never meet in the same graph.
    center = faces.ravel()
    before = faces[:, [1, 2, 0]].ravel()
    after = faces[:, [2, 0, 1]].ravel()
    source = center * vertex_count + before
    target = center * vertex_count + after
    nodes, row = np.unique(source, return_inverse=True)
    require(len(nodes) == len(source) and np.array_equal(nodes, np.sort(target)),
            'A vertex link branches or is open')
    require(np.all(np.bincount(center, minlength=vertex_count) >= 3),
            'A vertex has fewer than three neighbors')

    # Every node has one incoming and one outgoing edge, so each connected
    # component is a cycle. Each vertex has at least one cycle. If two shells
    # meet only at a vertex, that vertex contributes an extra cycle.
    col = np.searchsorted(nodes, target)
    graph = coo_matrix((np.ones(len(row), dtype=np.uint8), (row, col)),
                       shape=(len(nodes), len(nodes)))
    cycles = connected_components(graph, directed=False, return_labels=False)
    require(cycles == vertex_count, 'Disconnected vertex link at a pinched vertex')


def inspect_surface(vertices, faces):
    """Test a closed oriented mesh, then compute its genus per connected panel."""
    require(np.isfinite(vertices).all(), 'Nonfinite vertex')
    xyz = vertices[faces].astype(np.float64)
    normals = np.cross(xyz[:, 1] - xyz[:, 0], xyz[:, 2] - xyz[:, 0])
    require(np.all(np.any(normals != 0, axis=1)), 'Zero-area triangle')
    start = faces.ravel()
    end = faces[:, [1, 2, 0]].ravel()
    require(np.all(start != end), 'Collapsed edge')

    # Each undirected edge has one canonical ID. A closed, consistently
    # oriented surface traverses each edge once in each direction.
    edges = np.minimum(start, end) * len(vertices) + np.maximum(start, end)
    keys, counts = np.unique(edges, return_counts=True)
    require(np.all(counts == 2), 'Boundary or nonmanifold edge')
    require(np.array_equal(np.sort(edges[start < end]), np.sort(edges[end < start])),
            'Inconsistent face orientation')

    check_links(faces, len(vertices))

    # A closed, connected, orientable surface has Euler characteristic
    # V - E + F = 2 - 2g, where g counts handles.
    graph = coo_matrix((np.ones(len(start)), (start, end)), shape=(len(vertices),) * 2)
    components, labels = connected_components(graph, directed=False)
    v = np.bincount(labels)
    e = np.bincount(labels[keys // len(vertices)])
    f = np.bincount(labels[faces[:, 0]])
    chi = v - e + f
    require(np.all(chi % 2 == 0) and np.all(chi <= 2), 'Unexpected Euler characteristic')
    centers = np.bincount(labels, weights=vertices[:, 0]) / v
    order = np.argsort(centers)
    panels = []
    for i in order:
        panels.append(dict(vertices=int(v[i]), edges=int(e[i]), triangles=int(f[i]),
                           euler=int(chi[i]), handles=int(1 - chi[i] // 2)))
    return dict(components=int(components), vertex_links_checked=len(vertices),
                panels_in_x_order=panels, modeled_openings=sum(p['handles'] for p in panels))


def check(path):
    front, back, bronze = load_triangles(path)
    surface_count = len(front) + len(back)
    coords = np.concatenate([front, back, bronze]).reshape(-1, 3)
    positions, inverse = np.unique(coords, axis=0, return_inverse=True)
    triangles = inverse.reshape(-1, 3)
    surfaces, other = triangles[:surface_count], triangles[surface_count:]

    # The Oxide material is shared with the rest of the gate. Its perimeter
    # triangles reuse vertex positions belonging to the two visible faces.
    perimeter = np.isin(other, np.unique(surfaces)).all(axis=1)
    shell = np.concatenate([surfaces, other[perimeter]])
    ids, inverse = np.unique(shell, return_inverse=True)
    faces = inverse.reshape(-1, 3)
    vertices = positions[ids]
    result = inspect_surface(vertices, faces)
    require(result['components'] == 3, 'Expected three screen components')
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model', type=Path, nargs='?', default=Path('out/Models/Berkeley.glb'),
                        help='Path to the distributed or locally built Berkeley.glb')
    print(json.dumps(check(parser.parse_args().model), indent=2))
