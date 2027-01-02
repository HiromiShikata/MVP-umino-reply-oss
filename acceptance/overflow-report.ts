export type OverflowOffender = {
  readonly tag: string;
  readonly role: string | null;
  readonly className: string;
  readonly text: string;
  readonly left: number;
  readonly right: number;
};

export type OverflowSnapshot = {
  readonly url: string;
  readonly openDialogs: readonly string[];
  readonly scrollWidth: number;
  readonly clientWidth: number;
  readonly offenders: readonly OverflowOffender[];
};

const maxTextLength = 40;

const shortenText = (text: string): string => {
  const characters = Array.from(text.replace(/\s+/g, ' ').trim());
  return characters.length > maxTextLength ? `${characters.slice(0, maxTextLength).join('')}...` : characters.join('');
};

const describeOffender = (offender: OverflowOffender): string => {
  const role = offender.role ? ` role=${offender.role}` : '';
  const className = offender.className ? ` class="${offender.className.slice(0, 80)}"` : '';
  return `  <${offender.tag}${role}${className}> text="${shortenText(offender.text)}" left=${Math.round(offender.left)}px right=${Math.round(offender.right)}px`;
};

export const formatOverflowReport = (snapshot: OverflowSnapshot): string => {
  const lines = [
    `scrollWidth=${snapshot.scrollWidth}px clientWidth=${snapshot.clientWidth}px`,
    `url=${snapshot.url}`,
    `openDialogs=${snapshot.openDialogs.length > 0 ? snapshot.openDialogs.map((name) => `"${shortenText(name)}"`).join(', ') : 'none'}`,
  ];
  if (snapshot.offenders.length === 0) {
    lines.push('elements whose right edge passes the viewport: none found');
  } else {
    lines.push('elements whose right edge passes the viewport (widest first):');
    lines.push(...snapshot.offenders.map(describeOffender));
  }
  return lines.join('\n');
};
