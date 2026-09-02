import { siteConfig, contactPhoneHref } from '@/lib/site-config';

type ContactInfoProps = {
  className?: string;
  showLabels?: boolean;
};

export function ContactInfo({ className = '', showLabels = true }: ContactInfoProps) {
  return (
    <div className={`space-y-3 text-sm ${className}`}>
      <div>
        {showLabels && (
          <p className="font-heading text-xs font-semibold uppercase tracking-wide text-[var(--color-medium-gray)]">
            Email
          </p>
        )}
        <a
          href={`mailto:${siteConfig.contactEmail}`}
          className="text-[var(--color-soft-gray)] transition-colors hover:text-[var(--color-qrio-teal)]"
        >
          {siteConfig.contactEmail}
        </a>
      </div>
      <div>
        {showLabels && (
          <p className="font-heading text-xs font-semibold uppercase tracking-wide text-[var(--color-medium-gray)]">
            Phone
          </p>
        )}
        <ul className="mt-1 space-y-1">
          {siteConfig.contactPhones.map((phone) => (
            <li key={phone}>
              <a
                href={contactPhoneHref(phone)}
                className="text-[var(--color-soft-gray)] transition-colors hover:text-[var(--color-qrio-teal)]"
              >
                {phone}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
