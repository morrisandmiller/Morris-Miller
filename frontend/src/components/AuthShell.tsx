import type { ReactNode } from "react";
import { MEDIA_URLS } from "../lib/media";

interface AuthShellProps {
  children: ReactNode;
}

export function AuthShell({ children }: AuthShellProps) {
  return (
    <section className="bg-newsprint py-14 sm:py-20 px-4 sm:px-6 lg:px-10">
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Editorial Left Panel (Desktop Only) */}
        <div className="hidden lg:flex lg:col-span-6 relative rounded overflow-hidden border border-ruleLine bg-[#2A2926] min-h-[540px]">
          <img
            src={MEDIA_URLS.authEditorial}
            alt="Model in dark tailored suit and long overcoat walking along an evening cobblestone boulevard"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        </div>

        {/* Form Card Column */}
        <div className="lg:col-span-6 flex items-center justify-center">
          <div className="w-full max-w-md bg-newsprint border border-ruleLine rounded p-6 sm:p-8">
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}
