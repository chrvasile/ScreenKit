import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button, HStack, LineIcon, Typography, VStack, allIconNames } from '../components';
import type { ButtonVariant } from '../components';
import {
  BorderWidth,
  MotionSpring,
  Radii,
  Shadows,
  Spacing,
  colorRoles,
  typographySizeMap,
} from '../tokens';
import type { TypographySize, TypographyType } from '../tokens';
import { lightThemeVars } from '../theme';

type Category = 'colors' | 'type' | 'components' | 'icons';

const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'colors', label: 'Colours' },
  { value: 'type', label: 'Type' },
  { value: 'components', label: 'Components' },
  { value: 'icons', label: 'Icons' },
];

const TYPE_ORDER = Object.keys(typographySizeMap.M) as TypographyType[];
const SIZE_ORDER: TypographySize[] = ['L', 'M', 'S'];
const BUTTON_VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'tertiary', 'text', 'link'];
const PANEL_MIN_WIDTH = Spacing.XXL * 6;
const SWATCH_SIZE = Spacing.L;

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <VStack gap="XS">
    <Typography type="labelStrong" size="M" color="var(--content-tertiary)" uppercase>
      {title}
    </Typography>
    {children}
  </VStack>
);

const RoleSwatches: React.FC<{ group: 'background' | 'content' | 'border' }> = ({ group }) => (
  <VStack gap="XXS">
    {Object.keys(colorRoles[group]).map((role) => (
      <HStack key={role} gap="XS" align="center">
        <div
          style={{
            width: SWATCH_SIZE,
            height: SWATCH_SIZE,
            borderRadius: Radii.INPUT,
            border: `${BorderWidth.S}px solid var(--border-default)`,
            background: group === 'content' || group === 'border' ? 'var(--bg-primary)' : `var(--bg-${role})`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {group === 'content' && (
            <Typography type="bodyStrong" size="M" color={`var(--content-${role})`}>
              Aa
            </Typography>
          )}
          {group === 'border' && (
            <div
              style={{
                width: SWATCH_SIZE - Spacing.XS,
                height: SWATCH_SIZE - Spacing.XS,
                borderRadius: Radii.CHECKBOX,
                border: `${BorderWidth.L}px solid var(--border-${role})`,
              }}
            />
          )}
        </div>
        <Typography type="label" size="L">
          {role}
        </Typography>
      </HStack>
    ))}
  </VStack>
);

/** Slide-in panel showing the tokens and components in this design system. */
export const DesignSystemGallery: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const [category, setCategory] = useState<Category>('colors');

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          // Docked to the right edge of the browser window (not inside the phone), so it is mounted
          // OUTSIDE the scaled phone frame.
          className="fixed inset-y-0 right-0 z-50 overflow-y-auto"
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={MotionSpring.default}
          style={{
            // Screens render in light mode, so the gallery does too.
            ...lightThemeVars,
            width: `max(30vw, ${PANEL_MIN_WIDTH}px)`,
            backgroundColor: 'var(--bg-primary)',
            borderLeft: `${BorderWidth.S}px solid var(--border-default)`,
            boxShadow: Shadows.L,
          }}
        >
          <VStack gap="M" style={{ padding: Spacing.M }}>
            <HStack justify="between" align="center">
              <Typography type="headline" size="M">
                Design System
              </Typography>
              <motion.button
                type="button"
                aria-label="Close design system"
                onClick={onClose}
                whileTap={{ scale: 0.97 }}
                style={{
                  width: Spacing.XL,
                  height: Spacing.XL,
                  borderRadius: Radii.ICON,
                  background: 'var(--bg-tertiary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                <LineIcon name="cross" size="S" />
              </motion.button>
            </HStack>

            <HStack gap="XXS" wrap>
              {CATEGORIES.map(({ value, label }) => (
                <Button
                  key={value}
                  label={label}
                  size="S"
                  variant={category === value ? 'primary' : 'tertiary'}
                  onPress={() => setCategory(value)}
                />
              ))}
            </HStack>

            {category === 'colors' && (
              <VStack gap="L">
                <Section title="Background">
                  <RoleSwatches group="background" />
                </Section>
                <Section title="Content">
                  <RoleSwatches group="content" />
                </Section>
                <Section title="Border">
                  <RoleSwatches group="border" />
                </Section>
              </VStack>
            )}

            {category === 'type' && (
              <VStack gap="L">
                {TYPE_ORDER.map((type) => (
                  <Section key={type} title={type}>
                    {SIZE_ORDER.map((size) => (
                      <HStack key={size} gap="S" align="center">
                        <div style={{ width: Spacing.M, flexShrink: 0 }}>
                          <Typography type="label" size="S" color="var(--content-tertiary)">
                            {size}
                          </Typography>
                        </div>
                        <Typography type={type} size={size}>
                          The quick brown fox
                        </Typography>
                      </HStack>
                    ))}
                  </Section>
                ))}
              </VStack>
            )}

            {category === 'components' && (
              <VStack gap="L">
                <Section title="Button">
                  <VStack gap="XS" align="start">
                    {BUTTON_VARIANTS.map((variant) => (
                      <Button key={variant} label={variant} variant={variant} />
                    ))}
                    <Button label="With icon" startIcon="plus" />
                    <Button label="Disabled" isDisabled />
                    <Button label="Full width" fullWidth />
                  </VStack>
                </Section>
              </VStack>
            )}

            {category === 'icons' && (
              <Section title={`${allIconNames.length} icons`}>
                <HStack gap="S" wrap>
                  {allIconNames.map((name) => (
                    <VStack key={name} gap="XXXS" align="center" style={{ width: Spacing.XXL + Spacing.XS }}>
                      <LineIcon name={name} size="L" />
                      <Typography type="label" size="S" color="var(--content-tertiary)" align="center">
                        {name}
                      </Typography>
                    </VStack>
                  ))}
                </HStack>
              </Section>
            )}
          </VStack>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
