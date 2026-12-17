import type { Metadata } from "next";
import { db } from "@/lib/db";
import { ItemTags, itemExtraDescription, itemTitle } from "@/components/ui/badges";

export const dynamic = "force-dynamic";

async function load(token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  // Somente dados do próprio item: nada de empréstimos, membros ou histórico.
  return db.vaultItem.findUnique({
    where: { shareToken: token },
    select: { name: true, imageUrl: true, category: true, level: true, classGroup: true, subclass: true, description: true },
  });
}

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const item = await load((await params).token);
  return {
    title: item ? `${item.name} · Arden` : "Item não encontrado",
    robots: { index: false, follow: false },
    openGraph: item?.imageUrl ? { title: item.name, images: [item.imageUrl] } : undefined,
  };
}

export default async function SharedItemPage({ params }: { params: Promise<{ token: string }> }) {
  const item = await load((await params).token);
  if (!item) {
    return (
      <main className="flex min-h-dvh items-center justify-center p-4">
        <div className="max-w-sm rounded-xl border border-line-strong bg-surface p-8 text-center">
          <h1 className="font-display text-lg text-accent-strong">Link indisponível</h1>
          <p className="mt-2 text-sm text-muted">Este item não está mais compartilhado.</p>
        </div>
      </main>
    );
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col items-center px-4 py-8">
      <p className="font-display text-sm tracking-[0.3em] text-accent-strong">ARDEN</p>
      <div className="mt-6 w-full overflow-hidden rounded-xl border border-line-strong bg-surface shadow-2xl">
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt={item.name} className="max-h-[75vh] w-full bg-black/40 object-contain" />
        ) : (
          <div className="flex h-48 items-center justify-center text-sm text-muted">Sem imagem</div>
        )}
        <div className="space-y-1 p-5">
          <h1 className="font-display text-lg text-accent-strong">{itemTitle(item)}</h1>
          <div className="pt-1"><ItemTags item={item} /></div>
          {itemExtraDescription(item) && <p className="whitespace-pre-line pt-2 text-sm text-ink">{itemExtraDescription(item)}</p>}
        </div>
      </div>
    </main>
  );
}
