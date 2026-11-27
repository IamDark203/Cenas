import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md space-y-4 text-center">
      <h1 className="text-2xl font-bold">Página não encontrada</h1>
      <p className="text-muted">A página que procuras não existe ou não tens acesso a ela.</p>
      <Link href="/" className="text-brand-strong underline">Voltar ao início</Link>
    </div>
  );
}
