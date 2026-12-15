// Dekoder WASM (zxing-wasm) w Web Workerze — fallback dla Safari/iOS i Firefoksa (brak BarcodeDetector).
import { readBarcodes, setZXingModuleOverrides } from 'zxing-wasm/reader';
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

// Plik .wasm serwujemy sami (CSP nie pozwala na CDN).
setZXingModuleOverrides({ locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) });

self.onmessage = async ({ data: { id, width, height, buffer } }) => {
  try {
    const imageData = new ImageData(new Uint8ClampedArray(buffer), width, height);
    const results = await readBarcodes(imageData, {
      formats: ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E'],
      tryHarder: true,
      maxNumberOfSymbols: 1,
    });
    self.postMessage({ id, results: results.map((r) => ({ text: r.text, format: r.format })) });
  } catch (err) {
    self.postMessage({ id, results: [], error: String(err?.message || err) });
  }
};
