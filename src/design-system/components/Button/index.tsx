import React from 'react';
import { motion } from 'framer-motion';
import { BorderWidth, MotionTransitions, Radii, Spacing, framerFromDef } from '../../tokens';
import { Typography } from '../Typography';
import { LineIcon } from '../LineIcon';
import { Ripple } from '../Ripple';
import { usePlatform } from '../../../shell';
import type { ButtonProps, ButtonSize, ButtonVariant } from './types';

const HEIGHT: Record<ButtonSize, number> = {
  S: Spacing.L,
  M: Spacing.XL,
  L: Spacing.XL + Spacing.XS,
};

const PADDING_X: Record<ButtonSize, number> = {
  S: Spacing.XS,
  M: Spacing.S,
  L: Spacing.M,
};

const ICON_SIZE = { S: 'S', M: 'S', L: 'M' } as const;

const VARIANT_STYLE: Record<ButtonVariant, { background: string; color: string; border?: string }> = {
  primary: { background: 'var(--bg-primaryInverse)', color: 'var(--content-primaryInverse)' },
  secondary: {
    background: 'var(--bg-transparent)',
    color: 'var(--content-primary)',
    border: 'var(--border-strong)',
  },
  tertiary: { background: 'var(--bg-tertiary)', color: 'var(--content-primary)' },
  text: { background: 'var(--bg-transparent)', color: 'var(--content-primary)' },
  link: { background: 'var(--bg-transparent)', color: 'var(--content-accent)' },
};

export const Button: React.FC<ButtonProps> = ({
  label,
  onPress,
  size = 'M',
  variant = 'primary',
  isDisabled = false,
  startIcon,
  endIcon,
  fullWidth = false,
  className = '',
  children,
}) => {
  const style = VARIANT_STYLE[variant];
  const isBare = variant === 'text' || variant === 'link';
  // Touch feedback follows the selected device: iOS shrinks slightly, Android shows a ripple.
  const isAndroid = usePlatform() === 'Android';

  return (
    <motion.button
      type="button"
      onClick={isDisabled ? undefined : onPress}
      disabled={isDisabled}
      whileTap={isDisabled || isAndroid ? undefined : { scale: 0.97 }}
      transition={framerFromDef(MotionTransitions.scaleIn.fast)}
      className={className}
      style={{
        position: isAndroid ? 'relative' : undefined,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.XXS,
        width: fullWidth ? '100%' : undefined,
        height: HEIGHT[size],
        paddingLeft: isBare ? Spacing.ZERO : PADDING_X[size],
        paddingRight: isBare ? Spacing.ZERO : PADDING_X[size],
        borderRadius: Radii.BUTTON,
        border: style.border ? `${BorderWidth.S}px solid ${style.border}` : 'none',
        background: isDisabled && !isBare ? 'var(--bg-disabled)' : style.background,
        color: isDisabled ? 'var(--content-disabled)' : style.color,
        cursor: isDisabled ? 'default' : 'pointer',
      }}
    >
      {startIcon && <LineIcon name={startIcon} size={ICON_SIZE[size]} color="currentColor" />}
      <Typography
        type={variant === 'link' ? 'bodyLink' : 'buttonLabel'}
        size={size}
        color="currentColor"
        as="span"
      >
        {label}
      </Typography>
      {endIcon && <LineIcon name={endIcon} size={ICON_SIZE[size]} color="currentColor" />}
      {children}
      {isAndroid && <Ripple isDisabled={isDisabled} />}
    </motion.button>
  );
};

export type { ButtonProps };
