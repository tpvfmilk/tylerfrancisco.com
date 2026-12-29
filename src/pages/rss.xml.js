import rss from '@astrojs/rss';
import { getPosts, postHref, SITE } from '../lib/site';

export async function GET(context) {
  const posts = await getPosts();
  return rss({
    title: SITE.title,
    description: SITE.description,
    site: context.site,
    items: posts.map((p) => ({
      title: p.data.title,
      description: p.data.description,
      pubDate: p.data.date,
      link: postHref(p),
      categories: [p.data.kind === 'entry' ? 'Entry' : 'Note', ...p.data.topics],
    })),
  });
}
