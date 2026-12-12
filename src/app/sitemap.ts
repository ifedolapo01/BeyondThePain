import { MetadataRoute } from 'next';
import { listPublishedStoryIds } from '@/lib/firestore-rest';
import { getPublishedCollections } from '@/lib/collections-server';
import { getPublishedInitiatives } from '@/lib/initiatives-server';

// Rebuilt at most once an hour, so new stories appear without a redeploy.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://beyondthepain.vercel.app';

  // Published stories only (Firestore rules refuse anything else to an anonymous reader).
  let stories: MetadataRoute.Sitemap = [];
  try {
    stories = (await listPublishedStoryIds()).map(({ id, createdAt }) => ({
      url: `${baseUrl}/stories/${id}`,
      lastModified: createdAt ?? undefined,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }));
  } catch (e) {
    console.error('Sitemap: could not list stories', e);
  }

  // Published collections. A collection whose stories have all been archived
  // still answers 404, which search engines handle fine.
  let collections: MetadataRoute.Sitemap = [];
  try {
    collections = (await getPublishedCollections())
      .filter((c) => c.storyIds.length > 0)
      .map((c) => ({
        url: `${baseUrl}/collections/${c.slug}`,
        changeFrequency: 'weekly' as const,
        priority: 0.6,
      }));
  } catch (e) {
    console.error('Sitemap: could not list collections', e);
  }

  let initiatives: MetadataRoute.Sitemap = [];
  try {
    initiatives = (await getPublishedInitiatives()).map((i) => ({
      url: `${baseUrl}/awareness/${i.id}`,
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    }));
  } catch (e) {
    console.error('Sitemap: could not list initiatives', e);
  }

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${baseUrl}/stories`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/collections`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/awareness`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/encouragement`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/resources`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/submit`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${baseUrl}/guidelines`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.3,
    },
    ...collections,
    ...initiatives,
    ...stories,
  ];
}
