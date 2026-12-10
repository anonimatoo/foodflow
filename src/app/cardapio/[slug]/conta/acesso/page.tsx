import { notFound } from "next/navigation";
import { publicRestaurant } from "@/lib/menu";
import { ConsumerAccessForm } from "./forms";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function ConsumerAccess({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ modo?: string }>;
}) {
  const { slug } = await params;
  if (!await publicRestaurant(slug)) notFound();
  const { modo } = await searchParams;
  return <ConsumerAccessForm key={String(modo)} slug={slug} mode={modo === "cadastro" ? "register" : modo === "recuperar" ? "recover" : "login"} />;
}
