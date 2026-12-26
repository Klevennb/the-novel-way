const query = new URLSearchParams(location.search);
const setup =
  (location.pathname === "/setup.html" && !query.has("entry")) ||
  (location.pathname === "/writing.html" && query.get("setup") === "first");
if (!query.has("entry") && !setup) location.replace("/");
else {
  switch (location.pathname) {
    case "/setup.html":
    case "/writing.html":
      void import("./writing");
      break;
    case "/reader.html":
      void import("./reader");
      break;
    case "/progress.html":
      void import("./progress");
      break;
    case "/print.html":
      void import("./print");
      break;
    case "/beta-reading.html":
      void import("./beta-reading");
      break;
  }
}
