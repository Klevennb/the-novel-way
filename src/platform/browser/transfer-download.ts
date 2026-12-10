/** Offer a JSON book transfer as a download; no picture bytes are included. */
export function downloadTransfer(bytes: Uint8Array<ArrayBuffer>): void {
  const url = URL.createObjectURL(
    new Blob([bytes], { type: "application/json;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "the-novel-way-transfer.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
