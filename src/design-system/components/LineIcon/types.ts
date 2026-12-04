import type { BaseIconName } from './baseIcons';
import type { GeneratedIconName } from './generatedIcons';

export type LineIconName = BaseIconName | GeneratedIconName;

export type LineIconSize = 'XS' | 'S' | 'M' | 'L' | 'XL';

export type LineIconProps = {
  name: LineIconName;
  size?: LineIconSize;
  color?: string;
  strokeWidth?: number;
  className?: string;
  rotate?: 'LEFT' | 'RIGHT' | 'FLIP';
};
