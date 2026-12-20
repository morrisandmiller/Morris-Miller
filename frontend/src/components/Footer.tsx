import { Link } from "react-router-dom";
import { BrandLogo } from "./BrandLogo";
import { useSettings } from "../context/SettingsContext";
import { formatINR } from "../lib/format";

function buildWhatsAppHref(customUrl: string | undefined): string {
  const trimmed = customUrl?.trim();
  if (trimmed) return trimmed;
  return "https://wa.me/916202477456";
}

export function Footer() {
  const { settings } = useSettings();
  const currentYear = new Date().getFullYear();

  const socialLinks = [
    {
      name: "WhatsApp",
      href: buildWhatsAppHref(settings.whatsappUrl),
      hoverClass: "hover:border-[#25D366] hover:text-[#128C7E]",
      icon: (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.78 14.08c-.24.68-1.42 1.3-1.97 1.38-.52.08-1.18.11-1.91-.12-.44-.14-1.01-.33-1.74-.65-3.06-1.32-5.06-4.41-5.21-4.61-.15-.2-1.24-1.65-1.24-3.15 0-1.5.79-2.24 1.07-2.55.28-.3.61-.38.82-.38.2 0 .41 0 .59.01.19.01.44-.07.69.53.24.61.82 2.11.89 2.26.07.15.12.33.02.53-.1.2-.15.33-.3.51-.15.18-.32.4-.46.53-.15.15-.31.31-.13.61.18.3.8 1.32 1.71 2.13 1.18 1.05 2.17 1.38 2.48 1.53.3.15.48.13.66-.08.18-.2.76-.89.96-1.19.2-.3.41-.25.69-.15.28.1 1.78.84 2.09.99.3.15.51.23.58.36.08.13.08.74-.16 1.42z" />
        </svg>
      )
    },
    {
      name: "Instagram",
      href: settings.instagramUrl?.trim() || "https://www.instagram.com/",
      hoverClass: "hover:border-[#E1306C] hover:text-[#C13584]",
      icon: (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      )
    },
    {
      name: "Facebook",
      href: settings.facebookUrl?.trim() || "https://www.facebook.com/",
      hoverClass: "hover:border-[#1877F2] hover:text-[#1877F2]",
      icon: (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.87.24-1.46 1.5-1.46h1.6V5c-.28-.04-1.23-.12-2.34-.12-2.32 0-3.9 1.42-3.9 4.02V11H7.7v3h2.66v8h3.14z" />
        </svg>
      )
    },
    {
      name: "Twitter",
      href: settings.twitterUrl?.trim() || "https://x.com/",
      hoverClass: "hover:border-ink hover:text-ink",
      icon: (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M22.46 6c-.77.35-1.6.58-2.46.69a4.3 4.3 0 001.88-2.38 8.59 8.59 0 01-2.72 1.04 4.28 4.28 0 00-7.29 3.9A12.15 12.15 0 013.06 4.79a4.28 4.28 0 001.32 5.71 4.24 4.24 0 01-1.94-.54v.05a4.28 4.28 0 003.43 4.2 4.3 4.3 0 01-1.93.07 4.29 4.29 0 004 2.97A8.6 8.6 0 012 19.04a12.13 12.13 0 006.56 1.92c7.88 0 12.2-6.53 12.2-12.2 0-.19 0-.37-.01-.56A8.7 8.7 0 0022.46 6z" />
        </svg>
      )
    }
  ];

  return (
    <footer className="border-t border-ruleLine bg-newsprintWarm">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-8 border-b border-ruleLine text-xs">
          <div>
            <h4 className="uppercase tracking-wider font-semibold text-ink mb-2">Collections</h4>
            <ul className="space-y-1.5 text-inkMuted">
              <li>
                <Link to="/men" className="hover:text-ink cursor-pointer">
                  Mens (280 GSM)
                </Link>
              </li>
              <li>
                <Link to="/women" className="hover:text-ink cursor-pointer">
                  Women (210 GSM)
                </Link>
              </li>
              <li>
                <Link to="/accessories" className="hover:text-ink cursor-pointer">
                  Accessories
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <BrandLogo variant="footer" />
            <p className="text-inkMuted leading-relaxed">
              Engineered cargos &amp; everyday utility trousers built for rides, treks, flights, and long workdays.
            </p>
            <div className="pt-1 flex items-center gap-2.5" aria-label="Social Media Links">
              {socialLinks.map((item) => (
                <a
                  key={item.name}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={item.name}
                  title={item.name}
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-full border border-ruleLine bg-newsprint text-inkMuted transition-colors ${item.hoverClass}`}
                >
                  {item.icon}
                </a>
              ))}
            </div>
          </div>

          <div>
            <h4 className="uppercase tracking-wider font-semibold text-ink mb-2">Dispatch &amp; Support</h4>
            <ul className="space-y-1.5 text-inkMuted">
              <li>24-hour weekday dispatch</li>
              <li>
                <Link to="/shipping-returns" className="hover:text-ink underline underline-offset-2">
                  7-day hassle-free return or exchange
                </Link>
              </li>
              <li>Free shipping on orders above {formatINR(settings.freeShippingThreshold)}</li>
              <li>
                <Link to="/track" className="hover:text-ink underline underline-offset-2">
                  Track your order
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="uppercase tracking-wider font-semibold text-ink mb-2">Customer Desk</h4>
            <p className="text-inkMuted">{settings.supportEmail}</p>
            <p className="text-inkMuted mt-1">{settings.supportPhone}</p>
            <p className="text-inkMuted mt-1">Mon – Sat: 10:00 AM – 7:00 PM IST</p>
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="inline-block mt-3 underline underline-offset-4 text-rust font-medium"
            >
              Back to top &uarr;
            </a>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-inkMuted">
          <p>
            &copy; <span id="footer-year">{currentYear}</span> {settings.storeName}. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/shipping-returns" className="hover:text-ink">
              Shipping &amp; Returns
            </Link>
            <Link to="/privacy" className="hover:text-ink">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-ink">
              Terms
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
