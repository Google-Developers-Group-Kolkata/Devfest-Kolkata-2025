// Browser-only: render the first page of a PDF to a PNG, for previews.
//
// An <iframe> of the PDF is not an option: Android Chrome and in-app browsers
// (WhatsApp, Instagram, LinkedIn) don't display PDFs inline. A PNG in an <img>
// shows everywhere, and on phones it can be long-pressed and saved even where
// file downloads are blocked.
//
// pdf.js is imported on first use so it stays out of the homepage bundle. The
// legacy build carries polyfills for the older phone browsers many attendees
// use.

let pdfjsPromise;
const loadPdfjs = () =>
    (pdfjsPromise ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((pdfjs) => {
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
            "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
            import.meta.url
        ).toString();
        return pdfjs;
    }));

/**
 * @param {Blob} pdf
 * @param {number} [width] output width in pixels
 * @returns {Promise<Blob>} image/png
 */
export async function renderPdfPreview(pdf, width = 2000) {
    const pdfjs = await loadPdfjs();
    // pdf.js takes ownership of the bytes it is given, so hand it its own copy.
    const task = pdfjs.getDocument({ data: new Uint8Array(await pdf.arrayBuffer()) });
    try {
        const doc = await task.promise;
        const page = await doc.getPage(1);
        const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvas, viewport, background: "#ffffff" }).promise;
        return await new Promise((resolve, reject) =>
            canvas.toBlob((png) => (png ? resolve(png) : reject(new Error("canvas.toBlob failed"))), "image/png")
        );
    } finally {
        // Frees the worker-side document. pdf.js 6 has destroy() on the
        // loading task only; a cleanup failure must not discard a finished render.
        task.destroy().catch(() => {});
    }
}
