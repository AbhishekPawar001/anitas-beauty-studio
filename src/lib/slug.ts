/** "Full Arms (Rica)" -> "full-arms-rica". Same rule the old static site used for service ids. */
export const slugify = (s: string): string =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
