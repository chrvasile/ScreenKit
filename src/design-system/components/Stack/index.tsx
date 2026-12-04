import React from 'react';
import { Spacing } from '../../tokens';
import type { StackProps } from './types';

const ALIGN = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch' } as const;
const JUSTIFY = { start: 'flex-start', center: 'center', end: 'flex-end', between: 'space-between' } as const;

const makeStack = (direction: 'row' | 'column'): React.FC<StackProps> => {
  const Stack: React.FC<StackProps> = ({
    gap = 'ZERO',
    align = 'stretch',
    justify = 'start',
    wrap = false,
    className = '',
    style,
    children,
  }) => (
    <div
      className={className}
      style={{
        display: 'flex',
        flexDirection: direction,
        gap: Spacing[gap],
        alignItems: ALIGN[align],
        justifyContent: JUSTIFY[justify],
        flexWrap: wrap ? 'wrap' : undefined,
        ...style,
      }}
    >
      {children}
    </div>
  );
  return Stack;
};

/** Vertical stack — children laid out top to bottom with a token gap. */
export const VStack = makeStack('column');
/** Horizontal stack — children laid out left to right with a token gap. */
export const HStack = makeStack('row');

export type { StackProps };
