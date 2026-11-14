export async function fileToDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('file-read-failed'));
    reader.readAsDataURL(file);
  });
}

export async function extractTextFromImage(file: File): Promise<string> {
  const dataUrl = await fileToDataUrl(file);
  const mod: any = await import('tesseract.js');
  const recognize = mod?.recognize ?? mod?.default?.recognize;
  if (typeof recognize !== 'function') throw new Error('OCR engine unavailable');
  const result = await recognize(dataUrl, 'eng');
  return String(result?.data?.text ?? '');
}

export async function extractTextFromPdf(file: File): Promise<string> {
  const data = await file.arrayBuffer();
  const pdfjs: any = await import('pdfjs-dist');
  if (pdfjs?.GlobalWorkerOptions) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.mjs',
      import.meta.url,
    ).toString();
  }
  const getDocument = pdfjs?.getDocument ?? pdfjs?.default?.getDocument;
  if (typeof getDocument !== 'function') throw new Error('PDF engine unavailable');
  const doc = await getDocument({ data }).promise;
  let text = '';
  for (let page = 1; page <= doc.numPages; page += 1) {
    const content = await doc.getPage(page).then((pageProxy: any) => pageProxy.getTextContent());
    text += (content?.items ?? []).map((item: any) => item?.str ?? '').join(' ') + '\n\n';
  }
  return text;
}
