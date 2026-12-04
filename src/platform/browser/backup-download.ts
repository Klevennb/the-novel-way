export function downloadBackup(bytes: Uint8Array<ArrayBuffer>): void {
  const url = URL.createObjectURL(
    new Blob([bytes], { type: "application/zip" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "the-novel-way.novelway";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
