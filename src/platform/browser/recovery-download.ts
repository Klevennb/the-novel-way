export function downloadRecovery(text: string): void {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/json;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "the-novel-way-recovery.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
