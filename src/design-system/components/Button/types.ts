import type { ReactNode } from 'react';
import type { LineIconName } from '../LineIcon/types';

export type ButtonSize = 'S' | 'M' | 'L';
export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'text' | 'link';

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  size?: ButtonSize;
  variant?: ButtonVariant;
  isDisabled?: boolean;
  startIcon?: LineIconName;
  endIcon?: LineIconName;
  fullWidth?: boolean;
  className?: string;
  children?: ReactNode;
};
