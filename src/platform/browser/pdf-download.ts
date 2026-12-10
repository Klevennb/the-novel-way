/** Offer the exact bytes of a generated PDF as a download. */
export function downloadPdf(
  bytes: Uint8Array<ArrayBuffer>,
  fileName: string,
): void {
  const url = URL.createObjectURL(
    new Blob([bytes], { type: "application/pdf" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
