import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site';
export default function robots(): MetadataRoute.Robots { return { rules: { userAgent: '*', allow: '/', disallow: ['/expenses', '/dashboard', '/leads', '/follow-ups', '/login', '/signup', '/auth/'] }, sitemap: new URL('/sitemap.xml', siteUrl).toString(), host: siteUrl.origin }; }
