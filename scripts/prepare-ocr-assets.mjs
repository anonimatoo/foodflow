import { copyFile, mkdir } from "node:fs/promises";

const output = new URL("../public/ocr-v7/", import.meta.url);
await mkdir(output, { recursive: true });
const assets = [
  ["tesseract.js/dist/worker.min.js", "worker.min.js"],
  ["tesseract.js/dist/worker.min.js.LICENSE.txt", "worker.LICENSE.txt"],
  ["tesseract.js-core/tesseract-core-lstm.wasm.js", "tesseract-core-lstm.wasm.js"],
  ["tesseract.js-core/LICENSE", "core.LICENSE.txt"],
  ["@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz", "por.traineddata.gz"],
  ["@tesseract.js-data/por/README.md", "model.README.md"],
];
await Promise.all(assets.map(([input, name]) =>
  copyFile(new URL("../node_modules/" + input, import.meta.url), new URL(name, output)),
));
