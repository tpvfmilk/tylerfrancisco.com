// Short topic names, for card labels and for addresses like /entries/?topic=builds.
// Kept apart from lib/site.ts so the browser scripts can use it without the build code.
export const TOPIC_SHORT: Record<string, string> = {
  'Drawings and project knowledge': 'Drawings',
  'Automation and your own tools': 'Automation',
  '3D, printing and builds': 'Builds',
  AI: 'AI',
  'Work and life': 'Life',
};
export const TOPIC_SLUGS: Record<string, string> = Object.fromEntries(
  Object.entries(TOPIC_SHORT).map(([topic, short]) => [topic, short.toLowerCase()]),
);
