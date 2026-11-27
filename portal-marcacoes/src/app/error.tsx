'use client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md space-y-4 text-center">
      <h1 className="text-2xl font-bold">Algo correu mal</h1>
      <p className="text-muted">Não foi possível carregar esta página. Tenta novamente dentro de momentos.</p>
      <button type="button" onClick={reset} className="cursor-pointer rounded-md bg-brand-strong px-4 py-2 font-semibold text-white">
        Tentar novamente
      </button>
    </div>
  );
}
