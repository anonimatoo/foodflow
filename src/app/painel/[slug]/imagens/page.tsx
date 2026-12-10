import Link from "next/link";
import { notFound } from "next/navigation";
import { mayEditMenu, restaurantAccess } from "@/lib/access";
import { listMenuAssets, mediaConfig } from "@/lib/media";
import { requireUser } from "@/lib/session";
import { MediaForm, PhotoUpload } from "./forms";

export default async function Images({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await restaurantAccess(await requireUser(), slug);
  if (!access || !mayEditMenu(access.role)) notFound();
  const enabled = Boolean(mediaConfig());
  const assets = await listMenuAssets(access.tenant.id);
  return <section className="menu">
    <Link href={`/painel/${slug}`}>Voltar ao painel</Link>
    <h1>Galeria de imagens</h1>
    <p>{assets.length} de 40 imagens do restaurante.</p>
    {enabled ? <PhotoUpload slug={slug} /> : <p>O armazenamento de imagens ainda não foi configurado. O cardápio aceita URLs HTTPS.</p>}
    <ul className="menu-grid">{assets.map((asset, index) => <li key={asset.id} className="panel menu-item">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={asset.thumbnailUrl} alt="" loading="lazy" />
      <div><h2>Imagem {assets.length - index}</h2>{enabled && <MediaForm slug={slug} id={asset.id} />}</div>
    </li>)}</ul>
  </section>;
}
