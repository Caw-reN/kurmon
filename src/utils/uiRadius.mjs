const RADIUS_TOKENS = {
  compact: { card: '8px', control: '8px', small: '8px', base: '0.5rem' },
  none: { card: '4px', control: '2px', small: '2px', base: '0.125rem' },
  sm: { card: '16px', control: '8px', small: '8px', base: '0.5rem' },
  md: { card: '24px', control: '12px', small: '12px', base: '0.75rem' },
  lg: { card: '32px', control: '16px', small: '16px', base: '1rem' },
  full: { card: '32px', control: '9999px', small: '9999px', base: '1rem' },
};

export function getUiRadiusTokens(value) {
  const radius = RADIUS_TOKENS[value] || RADIUS_TOKENS.compact;
  return {
    '--ui-radius-card': radius.card,
    '--ui-radius-control': radius.control,
    '--ui-radius-small': radius.small,
    '--ui-radius-badge': radius.small,
    '--ui-radius-pill': radius.small,
    '--radius': radius.base,
  };
}
