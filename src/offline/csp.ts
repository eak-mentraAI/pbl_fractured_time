// Content-Security-Policy for the <meta http-equiv> tag in index.html (ARCHITECTURE §8).
// Blocks every request that leaves the origin.
export const CSP =
  "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; connect-src 'self'; worker-src 'self'";
