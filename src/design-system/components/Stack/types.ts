import type { CSSProperties, ReactNode } from 'react';
import type { SpacingToken } from '../../tokens';

export type StackProps = {
  gap?: SpacingToken;
  align?: 'start' | 'center' | 'end' | 'stretch';
  justify?: 'start' | 'center' | 'end' | 'between';
  wrap?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
};
