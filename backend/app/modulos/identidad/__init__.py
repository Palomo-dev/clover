"""Identidad: el lector propio de la cédula y la comprobación del rostro, dentro del servidor de Clover.

Nada sale a un tercero: el código de barras se lee con zxing-cpp, el texto con RapidOCR y el rostro con los modelos
abiertos de `modelos_ia/` (ver su LEEME.md). No consulta la Registraduría: dice si la foto es de una cédula colombiana
completa y coherente, no si el documento está vigente en sus archivos.
"""
