// Tyler's own travel photos. They fill the photo card on Home and any hole the grid
// leaves. Never generated images.
export interface Photo {
  src: string;
  alt: string;
  caption: string;
  /** Which side to keep when the photo is cropped square. */
  keep?: 'left' | 'right';
}

export const PHOTOS: Photo[] = [
  { src: '/photos/798-facade.webp', alt: 'Brick facade at the 798 Art District, Beijing, shot looking up.', caption: '798, Beijing · 2015' },
  { src: '/photos/798-chimney.webp', alt: 'Brick chimney and signage at the 798 Art District, Beijing.', caption: '798, Beijing · 2015', keep: 'right' },
  { src: '/photos/temple-of-heaven.webp', alt: 'Temple of Heaven, Beijing, at sunset.', caption: 'Temple of Heaven · 2015' },
  { src: '/photos/gyeongbokgung.webp', alt: 'Painted eaves of Gyeongbokgung Palace, Seoul, against blue sky.', caption: 'Gyeongbokgung · 2015' },
  { src: '/photos/art-factory-timber.webp', alt: 'Stacked timber in a workshop at a Korean art factory.', caption: 'Art factory, Korea · 2015' },
  { src: '/photos/ayutthaya.webp', alt: 'Brick temple ruin at Ayutthaya, Thailand.', caption: 'Ayutthaya · 2016', keep: 'left' },
];
