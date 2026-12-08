import { cn } from '../cn';
import './CountryFlagIcon.scss';

interface CountryFlagIconProps {
  /** ISO country code. Callers map from other domains (e.g. language code ->
   * country) and can legitimately come up empty, so this is optional. */
  countryCode?: string;
  size?: 'sm';
  className?: string;
}

/**
 * A country's flag from the flags.svg sprite. The browser fetches the
 * sprite only when a flag first renders, so an app that never shows one
 * (a micro-app whose user menu stays closed) never downloads it.
 */
export const CountryFlagIcon = ({
  countryCode,
  size,
  className,
}: CountryFlagIconProps) => {
  // No flag beats a crash: an unmapped code used to blow up on toLowerCase and
  // take the whole surrounding layout down with it.
  if (!countryCode) {
    return null;
  }
  return (
    <span
      data-testid="country-flag"
      className={cn(
        `flag-icon flag-${countryCode.toLowerCase()}`,
        size && `flag-icon-${size}`,
        className,
      )}
    />
  );
};
