import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { LucideIcon } from './LucideIcons';
import * as LucideIcons from './LucideIcons';

type Geometry = ReadonlyArray<readonly [string, Record<string, string>]>;

const legacyIcons: ReadonlyArray<{ readonly name: string; readonly Icon: LucideIcon; readonly geometry: Geometry }> = [
  {
    name: 'BookOpen',
    Icon: LucideIcons.BookOpen,
    geometry: [
      ['path', { d: 'M12 7v14' }],
      [
        'path',
        {
          d: 'M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z',
        },
      ],
    ],
  },
  {
    name: 'Building2',
    Icon: LucideIcons.Building2,
    geometry: [
      ['path', { d: 'M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z' }],
      ['path', { d: 'M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2' }],
      ['path', { d: 'M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2' }],
      ['path', { d: 'M10 6h4' }],
      ['path', { d: 'M10 10h4' }],
      ['path', { d: 'M10 14h4' }],
      ['path', { d: 'M10 18h4' }],
    ],
  },
  {
    name: 'Calendar',
    Icon: LucideIcons.Calendar,
    geometry: [
      ['path', { d: 'M8 2v4' }],
      ['path', { d: 'M16 2v4' }],
      ['rect', { width: '18', height: '18', x: '3', y: '4', rx: '2' }],
      ['path', { d: 'M3 10h18' }],
    ],
  },
  {
    name: 'CircleAlert',
    Icon: LucideIcons.CircleAlert,
    geometry: [
      ['circle', { cx: '12', cy: '12', r: '10' }],
      ['line', { x1: '12', x2: '12', y1: '8', y2: '12' }],
      ['line', { x1: '12', x2: '12.01', y1: '16', y2: '16' }],
    ],
  },
  {
    name: 'CircleCheck',
    Icon: LucideIcons.CircleCheck,
    geometry: [
      ['circle', { cx: '12', cy: '12', r: '10' }],
      ['path', { d: 'm9 12 2 2 4-4' }],
    ],
  },
  {
    name: 'CirclePause',
    Icon: LucideIcons.CirclePause,
    geometry: [
      ['circle', { cx: '12', cy: '12', r: '10' }],
      ['line', { x1: '10', x2: '10', y1: '15', y2: '9' }],
      ['line', { x1: '14', x2: '14', y1: '15', y2: '9' }],
    ],
  },
  {
    name: 'FileText',
    Icon: LucideIcons.FileText,
    geometry: [
      ['path', { d: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z' }],
      ['path', { d: 'M14 2v4a2 2 0 0 0 2 2h4' }],
      ['path', { d: 'M10 9H8' }],
      ['path', { d: 'M16 13H8' }],
      ['path', { d: 'M16 17H8' }],
    ],
  },
  {
    name: 'Filter',
    Icon: LucideIcons.Filter,
    geometry: [
      [
        'path',
        {
          d: 'M10 20a1 1 0 0 0 .553.895l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .517-1.341L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.742 1.67l7.225 7.989A2 2 0 0 1 10 14z',
        },
      ],
    ],
  },
  {
    name: 'History',
    Icon: LucideIcons.History,
    geometry: [
      ['path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }],
      ['path', { d: 'M3 3v5h5' }],
      ['path', { d: 'M12 7v5l4 2' }],
    ],
  },
  {
    name: 'Inbox',
    Icon: LucideIcons.Inbox,
    geometry: [
      ['polyline', { points: '22 12 16 12 14 15 10 15 8 12 2 12' }],
      [
        'path',
        {
          d: 'M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
        },
      ],
    ],
  },
  {
    name: 'LoaderCircle',
    Icon: LucideIcons.LoaderCircle,
    geometry: [['path', { d: 'M21 12a9 9 0 1 1-6.219-8.56' }]],
  },
  {
    name: 'Send',
    Icon: LucideIcons.Send,
    geometry: [
      [
        'path',
        {
          d: 'M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z',
        },
      ],
      ['path', { d: 'm21.854 2.147-10.94 10.939' }],
    ],
  },
  {
    name: 'Sparkles',
    Icon: LucideIcons.Sparkles,
    geometry: [
      [
        'path',
        {
          d: 'M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z',
        },
      ],
      ['path', { d: 'M20 2v4' }],
      ['path', { d: 'M22 4h-4' }],
      ['circle', { cx: '4', cy: '20', r: '2' }],
    ],
  },
  {
    name: 'Trash2',
    Icon: LucideIcons.Trash2,
    geometry: [
      ['path', { d: 'M10 11v6' }],
      ['path', { d: 'M14 11v6' }],
      ['path', { d: 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6' }],
      ['path', { d: 'M3 6h18' }],
      ['path', { d: 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' }],
    ],
  },
  {
    name: 'TriangleAlert',
    Icon: LucideIcons.TriangleAlert,
    geometry: [
      ['path', { d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3' }],
      ['path', { d: 'M12 9v4' }],
      ['path', { d: 'M12 17h.01' }],
    ],
  },
  {
    name: 'UserRound',
    Icon: LucideIcons.UserRound,
    geometry: [
      ['circle', { cx: '12', cy: '8', r: '5' }],
      ['path', { d: 'M20 21a8 8 0 0 0-16 0' }],
    ],
  },
  {
    name: 'Users',
    Icon: LucideIcons.Users,
    geometry: [
      ['path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }],
      ['path', { d: 'M16 3.128a4 4 0 0 1 0 7.744' }],
      ['path', { d: 'M22 21v-2a4 4 0 0 0-3-3.87' }],
      ['circle', { cx: '9', cy: '7', r: '4' }],
    ],
  },
];

const renderedGeometry = (Icon: LucideIcon): Geometry => {
  const { container, unmount } = render(<Icon />);
  const svg = container.querySelector('svg');
  const geometry = Array.from(svg?.children ?? []).map((element): readonly [string, Record<string, string>] => [
    element.tagName.toLowerCase(),
    Object.fromEntries(Array.from(element.attributes).map((attribute) => [attribute.name, attribute.value])),
  ]);
  unmount();
  return geometry;
};

describe('LucideIcons', () => {
  it.each(legacyIcons)('draws $name with the 0.544.0 geometry', ({ Icon, geometry }) => {
    expect(renderedGeometry(Icon)).toEqual(geometry.map(([tag, attrs]) => [tag, expect.objectContaining(attrs)]));
  });
});
