/**
 * The product's own name and marks, in one place.
 *
 * Everything a visitor can read comes from here: the browser tab, the access
 * gate, the logos, the exported files' metadata, and the `{{brand}}` an i18n
 * string may use (injected once in `lib/i18n/config.ts`, so no call site has to
 * pass it). A rebrand is an `.env.local` change, not a source change:
 *
 *   NEXT_PUBLIC_BRAND_NAME=BriefNote
 *   NEXT_PUBLIC_BRAND_TAGLINE=把一份资料变成一堂课
 *   NEXT_PUBLIC_BRAND_LOGO_HORIZONTAL=/brand/logo-horizontal.png
 *   NEXT_PUBLIC_BRAND_LOGO_MARK=/brand/mark.png
 *
 * The `NEXT_PUBLIC_` prefix is what lets a client component read these too: the
 * value is inlined at build time. The defaults keep the upstream name so a
 * checkout without the variables still runs.
 */

function fromEnv(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
}

/** The name shown to visitors: tab title, the gate, exports. */
export const BRAND_NAME = fromEnv(process.env.NEXT_PUBLIC_BRAND_NAME, 'OpenMAIC');

/** One line under the name, where a surface wants one. Empty by default. */
export const BRAND_TAGLINE = fromEnv(process.env.NEXT_PUBLIC_BRAND_TAGLINE, '');

/** Wide logo for the home page; a file under `public/`. */
export const BRAND_LOGO_HORIZONTAL = fromEnv(
  process.env.NEXT_PUBLIC_BRAND_LOGO_HORIZONTAL,
  '/logo-horizontal.png',
);

/** Square mark used inside the project workspace. */
export const BRAND_LOGO_MARK = fromEnv(
  process.env.NEXT_PUBLIC_BRAND_LOGO_MARK,
  '/openmaic-mark.png',
);

/**
 * The upstream project, kept on purpose: the licence obliges us to keep its
 * copyright and permission notice, and an export's generator line is where a
 * derivative build can honestly still say where it came from. Renaming the
 * product does not rename the project it is built on.
 */
export const UPSTREAM_PROJECT = 'OpenMAIC';
