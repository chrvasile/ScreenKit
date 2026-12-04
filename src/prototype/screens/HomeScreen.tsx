import React from 'react';
import { config } from '../../config';
import { useFrame, useSafeArea } from '../../shell';
import { Typography, VStack } from '../../design-system/components';
import { Spacing } from '../../design-system/tokens';


export const HomeScreen: React.FC = () => {
  const insets = useSafeArea();
  const frame = useFrame();

  // When the Duo is partially folded, the middle folding region splits the display into two
  // separate screens — content must not cross it. Keep this screen's content in the FIRST pane so it
  // stops before the fold instead of floating over it:
  //   - landscape folded (vertical fold) → the LEFT pane, bounded via the right padding.
  //   - portrait folded (horizontal fold) → the TOP pane, bounded via the bottom padding.
  // When unfolded there is no fold region, so we fall back to the normal safe-area insets and content
  // spans the full screen.
  const fold = frame?.spec.foldRegion;
  const rightSafe =
    fold?.axis === 'vertical' ? (frame?.spec.width ?? 0) - (fold.center - fold.thickness / 2) : insets.right;
  const bottomSafe =
    fold?.axis === 'horizontal' ? (frame?.spec.height ?? 0) - (fold.center - fold.thickness / 2) : insets.bottom;

  return (
    <VStack
      gap="XXS"
      justify="center"
      align="start"
      className="bg-primary"
      style={{
        height: '100%',
        boxSizing: 'border-box',
        paddingTop: insets.top + Spacing.S,
        paddingRight: rightSafe + Spacing.M,
        // Keep the text a comfortable distance off the bottom even on a device with no bottom
        // safe-area inset, so it never sits right on the edge.
        paddingBottom: Math.max(bottomSafe, Spacing.M) + Spacing.S,
        paddingLeft: insets.left + Spacing.M,
      }}
    >
      <Typography type="display" size="L">
        {config.appName}
      </Typography>
      <Typography type="body" size="L" color="var(--content-secondary)">
        This is your first screen. Replace it with your own.
      </Typography>
    </VStack>
  );
};
