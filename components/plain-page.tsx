export function PlainPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-4 pt-10">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">{title}</h1>
      <div className="prose-tool mt-6">{children}</div>
    </main>
  );
}
