// The Resources shelf, grouped by setup. Amazon affiliate and subscription referral
// links live here and nowhere else: never in a post, never in an email.
// No prices: Amazon only allows prices pulled from its own product data.
// Only things Tyler has confirmed he uses. The preview shows exactly what the live site shows.

export const SETUPS = ['Rack', 'Desk', 'Printing', 'Software', 'Subscriptions', 'Books'] as const;
export type Setup = (typeof SETUPS)[number];

export type LinkKind = 'amazon' | 'referral' | 'site';

export interface Resource {
  id: string;
  setup: Setup;
  name: string;
  why: string;
  link: { kind: LinkKind; href: string };
  /** What the reader gets and what Tyler gets. Referral links only. */
  perk?: string;
  /** Post slugs this was used in. */
  posts: string[];
  /** Tyler's own photo in public/, e.g. "/photos/resources/a1.webp". No photo, no picture box. */
  photo?: { src: string; alt: string };
}

export const LINK_TEXT: Record<LinkKind, string> = {
  amazon: 'On Amazon ↗ · affiliate',
  referral: 'Sign up ↗ · referral',
  site: 'Their website ↗',
};

export const RESOURCES: Resource[] = [
  { id: 'extrusion-2020', setup: 'Rack', name: '2020 aluminum T-slot extrusion', why: 'The rack uses 500 and 600 mm lengths with a 6 mm slot.', link: { kind: 'amazon', href: 'https://link.amazon/B0a6KmIbc' }, posts: ['home-sweet-home-lab'] },
  { id: 'rack-rails-12u', setup: 'Rack', name: 'Tecmojo 12U vertical rack rails', why: 'The 12U rails the equipment screws into. The 12-24 screws come with them.', link: { kind: 'amazon', href: 'https://www.amazon.com/dp/B0BPN91HNV?tag=tylerfrancisc-20' }, posts: ['home-sweet-home-lab'] },
  { id: 'interior-l-brackets', setup: 'Rack', name: 'BLCCLOY interior L brackets for 2020, 20-pack', why: 'They sit inside the slots and lock with set screws. The rack uses 28, so plan on two packs.', link: { kind: 'amazon', href: 'https://www.amazon.com/dp/B08D6T9CGN?tag=tylerfrancisc-20' }, posts: ['home-sweet-home-lab'] },
  { id: 'flat-corner-braces', setup: 'Rack', name: 'Flat corner braces', why: 'The rack uses sixteen, along with the L brackets.', link: { kind: 'amazon', href: 'https://link.amazon/B014Fc8LY' }, posts: ['home-sweet-home-lab'] },
  { id: 'm5-nuts-screws', setup: 'Rack', name: 'VICHSAMWY M5 nuts and M5×8 screws, 150 of each', why: 'M5×8 is the length I used for the rails.', link: { kind: 'amazon', href: 'https://www.amazon.com/dp/B0BWHHPHG9?tag=tylerfrancisc-20' }, posts: ['home-sweet-home-lab'] },
  { id: 'casters-2in', setup: 'Rack', name: 'BOSGEOT 2" casters with brakes, set of 4', why: 'Bolted under the base corners. The brake locks the wheel and the swivel.', link: { kind: 'amazon', href: 'https://www.amazon.com/dp/B0D8PW8BQK?tag=tylerfrancisc-20' }, posts: ['home-sweet-home-lab'] },
  { id: 'rhino', setup: 'Software', name: 'Rhino', why: 'Where the rack went through its nineteen versions.', link: { kind: 'site', href: 'https://www.rhino3d.com/' }, posts: [] },
  { id: 'pyrevit', setup: 'Software', name: 'pyRevit', why: 'Free add-in for writing your own Revit tools in Python.', link: { kind: 'site', href: 'https://github.com/pyrevitlabs/pyRevit' }, posts: [] },
];

export function resourceById(id: string | undefined): Resource | undefined {
  return id ? RESOURCES.find((r) => r.id === id) : undefined;
}
