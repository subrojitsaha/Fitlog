"""Builds public/ocr from the PP-OCRv6 small models (Apache-2.0) in the `rapidocr` wheel.

Weights are stored as 8 bits and turned back into floats when loaded, and the reader keeps
only the characters found on food labels. 31 MB becomes about 6 MB.

    pip install rapidocr onnx && python tools/shrink-ocr.py
"""
import json
from pathlib import Path

import numpy as np
import onnx
import rapidocr
from onnx import helper, numpy_helper

MODELS = Path(rapidocr.__file__).parent / 'models'
OUT = Path(__file__).parent.parent / 'public' / 'ocr'
KEEP = {chr(c) for c in range(33, 127)} | set('µμ°®™£₹–—’é')


def store_as_int8(model):
    graph = model.graph
    conv = {n.input[1] for n in graph.node if n.op_type == 'Conv'}
    weights, restore = [], []
    for t in graph.initializer:
        a = numpy_helper.to_array(t)
        if a.dtype != np.float32 or a.ndim < 2 or a.size < 2000:
            weights.append(t)
            continue
        axis = 0 if t.name in conv else a.ndim - 1
        step = np.maximum(np.abs(a).max(axis=tuple(i for i in range(a.ndim) if i != axis), keepdims=True), 1e-8) / 127
        weights += [numpy_helper.from_array(np.round(a / step).astype(np.int8), t.name + '_q'), numpy_helper.from_array(step.astype(np.float32), t.name + '_s')]
        restore += [helper.make_node('Cast', [t.name + '_q'], [t.name + '_f'], to=1), helper.make_node('Mul', [t.name + '_f', t.name + '_s'], [t.name])]
    nodes = restore + list(graph.node)
    del graph.node[:], graph.initializer[:]
    graph.node.extend(nodes)
    graph.initializer.extend(weights)


def keep_label_characters(model):
    chars = [''] + next(p.value for p in model.metadata_props if p.key == 'character').split('\n') + [' ']
    ids = [i for i, c in enumerate(chars) if i == 0 or c in KEEP or c == ' ']
    for t in model.graph.initializer:
        if t.dims and t.dims[-1] == len(chars):
            t.CopyFrom(numpy_helper.from_array(numpy_helper.to_array(t)[..., ids].copy(), t.name))
    del model.metadata_props[:], model.graph.value_info[:]
    for d in model.graph.output[0].type.tensor_type.shape.dim[-1:]:
        d.dim_value = len(ids)
    return [chars[i] for i in ids]


OUT.mkdir(parents=True, exist_ok=True)
det = onnx.load(MODELS / 'PP-OCRv6_det_small.onnx')
store_as_int8(det)
onnx.save(det, OUT / 'find.onnx')
rec = onnx.load(MODELS / 'PP-OCRv6_rec_small.onnx')
chars = keep_label_characters(rec)
store_as_int8(rec)
onnx.save(rec, OUT / 'read.onnx')
(OUT.parent.parent / 'src' / 'lib' / 'ocr' / 'chars.json').write_text(json.dumps(chars, ensure_ascii=False))
print(len(chars), 'characters')
