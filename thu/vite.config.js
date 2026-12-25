const h = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
export default { server: { headers: h, port: 5199, strictPort: true, fs: { allow: ['..'] } }, preview: { headers: h }, optimizeDeps: { include: ['docx', 'tesseract.js', 'pdfjs-dist/legacy/build/pdf.mjs'] }, build: { target: 'es2022' } };
