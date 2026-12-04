const channelName = (database: string) => `${database}-changes`;
function openChannel(database: string): BroadcastChannel | undefined {
  try {
    return typeof BroadcastChannel === "undefined"
      ? undefined
      : new BroadcastChannel(channelName(database));
  } catch {
    console.warn(
      "Writing notifications unavailable; authoritative polling remains active.",
    );
    return undefined;
  }
}

export function publishWritingChange(database: string): void {
  const channel = openChannel(database);
  try {
    channel?.postMessage("changed");
  } catch {
    console.warn(
      "Writing notification failed; authoritative polling remains active.",
    );
  } finally {
    channel?.close();
  }
}

export function watchWritingChanges(
  database: string,
  refresh: () => void,
): () => void {
  const channel = openChannel(database);
  channel?.addEventListener("message", refresh);
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  // Notifications can be missed, including when a background tab is suspended.
  const timer = setInterval(refresh, 2000);
  return () => {
    channel?.close();
    clearInterval(timer);
    window.removeEventListener("focus", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}
