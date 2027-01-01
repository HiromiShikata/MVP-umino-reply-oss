import { forwardRef } from 'react';

export const GoogleSignInArea = forwardRef<HTMLDivElement>((_props, ref) => (
  <div ref={ref} className="flex min-h-11 justify-center" />
));
GoogleSignInArea.displayName = 'GoogleSignInArea';
