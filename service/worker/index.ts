import { createService } from "./service";

/** The deployed service, on Cloudflare's clock. */
export default createService(() => new Date());
