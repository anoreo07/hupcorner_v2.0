export function isValidYoutubeUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'youtu.be') {
      return parsed.pathname.length > 1;
    }
    if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') return Boolean(parsed.searchParams.get('v'));
      return /^\/(shorts|embed|live)\/[^/?#]+/.test(parsed.pathname);
    }
    return false;
  } catch {
    return false;
  }
}
