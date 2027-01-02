// Corre las dos redes que leen una foto, fuera de la pantalla para que no se congele. No decide
// nada: recibe números y devuelve números (features/importar/lectura/letras.ts hace el resto).
import * as ort from './ort/ort.wasm.min.mjs';

ort.env.wasm.wasmPaths = new URL('./ort/', import.meta.url).href;
ort.env.wasm.numThreads = 1;

const redes = {};
const abrir = (red) =>
  (redes[red] ??= ort.InferenceSession.create(new URL(`./${red}.onnx`, import.meta.url).href, {
    graphOptimizationLevel: 'all',
  }));

self.onmessage = async ({ data: { id, red, datos, forma } }) => {
  try {
    const s = await abrir(red);
    if (!datos) return self.postMessage({ id });
    const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', datos, forma) });
    const t = r[s.outputNames[0]];
    self.postMessage({ id, datos: t.data, forma: [...t.dims] }, [t.data.buffer]);
  } catch (e) {
    self.postMessage({ id, error: String(e) });
  }
};
