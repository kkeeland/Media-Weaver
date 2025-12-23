export function normalizeImageUrl(url: string): string {
  if (!url) return '';
  if (url.startsWith('data:')) return url;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('/')) {
    return `${window.location.origin}${url}`;
  }
  return url;
}

export function getDisplayImageUrl(thumbnail: string | null | undefined, url: string): string {
  const source = thumbnail || url;
  return normalizeImageUrl(source);
}
