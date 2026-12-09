import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site';
export default function sitemap(): MetadataRoute.Sitemap { return [{ url: siteUrl.toString(), lastModified: new Date(), changeFrequency: 'monthly', priority: 1 }, { url: new URL('/money', siteUrl).toString(), lastModified: new Date(), changeFrequency: 'monthly', priority: 0.6 }]; }
