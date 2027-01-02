# Las redes que leen una foto

`renglones.onnx` encuentra los renglones y `letras.onnx` los lee. Corren en el equipo de la persona con
onnxruntime-web; `scripts/lector.mjs` las copia a `public/lector/letras` y se descargan al usarlas.

Salen de PP-OCRv6 small, de PaddlePaddle (Baidu), con licencia Apache 2.0, en la versión ONNX que
distribuye RapidOCR 3.10.1. Cambios hechos aquí con `scripts/redes-letras.py`:

- La salida de `letras` se recorta de 18,710 símbolos a los 175 que usa el español.
- Los pesos se guardan en 8 bits y se expanden al abrir. Pasan de 31 MB a 6 MB y leen igual.

El orden de los símbolos es el de `ABECEDARIO` en `features/importar/lectura/letras.ts`.
