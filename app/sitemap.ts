import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site';
import { tools } from '@/lib/tools';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const page = (path: string, priority: number) => ({ url: new URL(path, siteUrl).toString(), lastModified: now, changeFrequency: 'monthly' as const, priority });
  return [
    page('/', 1),
    ...tools.map((t) => page(`/${t.slug}`, 0.9)),
    page('/about', 0.3),
    page('/contact', 0.3),
    page('/privacy', 0.2),
    page('/terms', 0.2),
  ];
}
