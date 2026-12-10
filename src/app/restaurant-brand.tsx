import { MessageCircle } from "lucide-react";

type Branding = { logoUrl: string | null; bannerUrl: string | null; brandColor: string; whatsapp: string | null };

export function RestaurantBrand({ name, settings, menu = false }: { name: string; settings?: Branding; menu?: boolean }) {
  return <div className="menu-heading restaurant-brand" style={{ borderBlockStartColor: settings?.brandColor }}>
    {menu && settings?.bannerUrl && (
      // Restaurant-provided images are loaded by the browser.
      // eslint-disable-next-line @next/next/no-img-element
      <img className="restaurant-banner" src={settings.bannerUrl} alt="" referrerPolicy="no-referrer" />
    )}
    <div className="heading">
      <div className="restaurant-identity">
        {settings?.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="restaurant-logo" src={settings.logoUrl} alt="" referrerPolicy="no-referrer" />
        )}
        {menu ? <h1>{name}</h1> : <p>{name}</p>}
      </div>
      {settings?.whatsapp && <a className="button secondary" href={`https://wa.me/${settings.whatsapp}`} rel="noreferrer">
        <MessageCircle size={17} aria-hidden /> Falar pelo WhatsApp
      </a>}
    </div>
  </div>;
}
