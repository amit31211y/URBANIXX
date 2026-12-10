/**
 * Pure SSRF-hardened HLS allowlist & manifest rewriter for URBANIX Live CCTV Proxy
 * (Modeled on bilawalsidhu/gods-eye-view CCTV_INTEGRATION.md & stream.js security policy).
 */

export const ALLOWED_HLS_HOSTS = new Set([
  'kamera.vegvesen.no',
  'cwwp2.dot.ca.gov',
  'wzmedia.dot.ca.gov',
]);

const ALLOWED_HLS_EXT_RE = /\.(m3u8|ts|m4s|mp4)$/i;

export function isAllowedHlsUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password || parsed.port) return null;
    if (!ALLOWED_HLS_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    if (!ALLOWED_HLS_EXT_RE.test(parsed.pathname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function rewriteHlsManifestForProxy(manifestText: string, baseUrl: URL): string {
  return manifestText
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        if (!trimmed.includes('URI="')) return line;
        return line.replace(/URI="([^"]+)"/g, (full, uriVal: string) => {
          try {
            const resolved = new URL(uriVal, baseUrl.href);
            if (!isAllowedHlsUrl(resolved.href) || resolved.origin !== baseUrl.origin) return full;
            return `URI="/api/cctv/live-media?hlsUrl=${encodeURIComponent(resolved.href)}"`;
          } catch {
            return full;
          }
        });
      }
      try {
        const resolved = new URL(trimmed, baseUrl.href);
        if (resolved.origin !== baseUrl.origin) return line;
        if (!isAllowedHlsUrl(resolved.href)) return line;
        return `/api/cctv/live-media?hlsUrl=${encodeURIComponent(resolved.href)}`;
      } catch {
        return line;
      }
    })
    .join('\n');
}
