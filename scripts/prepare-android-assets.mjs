import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const pdfjsRoot = path.join(root, 'node_modules', 'pdfjs-dist');
const distPdfjs = path.join(root, 'dist', 'pdfjs');

const folders = ['cmaps', 'standard_fonts', 'wasm'];

if (!fs.existsSync(pdfjsRoot)) {
  console.error('pdfjs-dist not found in node_modules. Run npm install first.');
  process.exit(1);
}

fs.mkdirSync(distPdfjs, { recursive: true });

for (const folder of folders) {
  const src = path.join(pdfjsRoot, folder);
  const dest = path.join(distPdfjs, folder);
  if (fs.existsSync(src)) {
    fs.cpSync(src, dest, { recursive: true, force: true });
    console.log(`Copied pdfjs-dist/${folder} -> dist/pdfjs/${folder}`);
  } else {
    console.warn(`Warning: ${src} not found, skipping.`);
  }
}
