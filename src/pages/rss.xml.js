import rss from '@astrojs/rss';
import { SITE, postHref } from '../lib/site';
import { getListedPosts } from '../lib/library';

export async function GET(context) {
  // The feed spans the whole Library — guides and musings alike, published only.
  const posts = await getListedPosts();
  return rss({
    title: `${SITE.title} — writing`,
    description: SITE.description,
    site: context.site,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.date,
      link: postHref(post),
      categories: [post.data.type, ...post.data.topics],
    })),
    customData: '<language>en-us</language>',
  });
}
