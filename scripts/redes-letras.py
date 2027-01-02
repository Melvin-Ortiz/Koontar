"""Recorta las redes PP-OCRv6 small para que quepan en el navegador (ver apps/app/lector/LEEME.md).

Uso: python3 scripts/redes-letras.py <carpeta con los .onnx de rapidocr 3.10.1>
Necesita onnx y numpy.
"""

import onnx, numpy as np, unicodedata, json, sys
from onnx import numpy_helper as nh, helper as h, TensorProto as T

B = sys.argv[1].rstrip("/") + "/"
SALIDA = "apps/app/lector/"


def pesos8(m, minimo=2048):
    g = m.graph
    nuevos = []
    quita = []
    nod = []
    for i in g.initializer:
        a = nh.to_array(i)
        if a.dtype != np.float32 or a.size < minimo or a.ndim < 2:
            continue
        ax = 1 if (a.ndim == 2) else 0  # MatMul: por columna; Conv: por canal
        otros = tuple(k for k in range(a.ndim) if k != ax)
        s = np.abs(a).max(axis=otros, keepdims=True) / 127.0
        s[s == 0] = 1
        q = np.clip(np.round(a / s), -127, 127).astype(np.int8)
        nuevos += [
            nh.from_array(q, i.name + "_q"),
            nh.from_array(s.astype(np.float32), i.name + "_s"),
        ]
        nod += [
            h.make_node("Cast", [i.name + "_q"], [i.name + "_f"], to=T.FLOAT),
            h.make_node("Mul", [i.name + "_f", i.name + "_s"], [i.name]),
        ]
        quita.append(i)
    for i in quita:
        g.initializer.remove(i)
    g.initializer.extend(nuevos)
    viejos = list(g.node)
    del g.node[:]
    g.node.extend(nod + viejos)


def sin_identidad(m):
    g = m.graph
    sal = {o.name for o in g.output}
    alias = {}
    q = []
    for n in g.node:
        if n.op_type == "Identity" and n.output[0] not in sal:
            alias[n.output[0]] = n.input[0]
        else:
            q.append(n)

    def r(x):
        while x in alias:
            x = alias[x]
        return x

    for n in q:
        for k, x in enumerate(n.input):
            n.input[k] = r(x)
    del g.node[:]
    g.node.extend(q)


def letras():
    m = onnx.load(B + "PP-OCRv6_rec_small.onnx")
    cs = [p for p in m.metadata_props if p.key == "character"][0].value.split("\n")
    cs = [""] + cs + ([" "] if len(cs) + 2 == 18710 else [])
    print(len(cs))
    assert len(cs) == 18710, len(cs)
    extra = set("°º½¼¾×•·–—“”‘’…€£¢«»±✓✔→★●☐☑®©")

    def sirve(c):
        if c == "" or c == " " or c in extra:
            return True
        if len(c) != 1:
            return False
        return 33 <= ord(c) < 127 or c in "áéíóúüñÁÉÍÓÚÜÑçÇàèìòùâêîôûãõäëïöÀÈÌÒÙÂÊÎÔÛÃÕÄËÏÖ¿"

    idx = [i for i, c in enumerate(cs) if sirve(c)]
    g = m.graph
    for n in ("linear_8.w_0", "linear_8.b_0"):
        i = [x for x in g.initializer if x.name == n][0]
        a = nh.to_array(i)
        a = a[..., idx]
        g.initializer.remove(i)
        g.initializer.append(nh.from_array(a.copy(), n))
    del g.output[0].type.tensor_type.shape.dim[2:]
    g.output[0].type.tensor_type.shape.dim.add().dim_value = len(idx)
    del g.value_info[:]
    sin_identidad(m)
    return m, [cs[i] for i in idx]


mr, abc = letras()
md = onnx.load(B + "PP-OCRv6_det_small.onnx")
del md.graph.value_info[:]
sin_identidad(md)
del mr.metadata_props[:]
p = mr.metadata_props.add()
p.key = "character"
p.value = "\n".join(abc[1:-1] if abc[-1] == " " else abc[1:])
pesos8(mr)
pesos8(md)
onnx.checker.check_model(mr)
onnx.checker.check_model(md)
onnx.save(mr, SALIDA + "letras.onnx")
onnx.save(md, SALIDA + "renglones.onnx")
print(json.dumps(abc, ensure_ascii=False))
