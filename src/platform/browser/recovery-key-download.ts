/** Offer a book recovery key file. The text exists only in this download. */
export function downloadRecoveryKey(file: {
  fileName: string;
  text: string;
}): void {
  const url = URL.createObjectURL(
    new Blob([file.text], { type: "application/json;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = file.fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
