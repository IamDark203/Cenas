import type { Metadata } from 'next';
import { getSettings } from '@/lib/server/context';

export const metadata: Metadata = { title: 'Política de privacidade' };

export default async function PrivacyPage() {
  const s = await getSettings();
  return (
    <article className="prose-sm mx-auto max-w-3xl space-y-5 leading-relaxed">
      <h1 className="text-2xl font-bold">Política de privacidade</h1>
      <p>
        Esta política explica como o Portal de Marcações de {s.companyName} trata os teus dados pessoais, nos termos do
        Regulamento Geral sobre a Proteção de Dados (RGPD).
      </p>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Responsável pelo tratamento</h2>
        <p>{s.companyName}. Para qualquer questão contacta <a className="text-brand-strong underline" href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a>.</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Que dados recolhemos</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>Email corporativo e nome completo.</li>
          <li>Data, hora e estado das marcações (confirmada, cancelada, realizada, falta).</li>
          <li>Registos técnicos de segurança (por exemplo, tentativas de entrada).</li>
        </ul>
        <p>
          <strong>Nas consultas médicas não recolhemos o motivo da consulta, sintomas nem qualquer informação clínica.</strong>{' '}
          Apenas o nome, o email, a data e a hora.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Finalidade e fundamento</h2>
        <p>
          Os dados servem apenas para gerir as marcações, enviar confirmações e lembretes e garantir uma distribuição justa
          das vagas. O fundamento é o interesse legítimo da empresa em disponibilizar estes benefícios aos colaboradores.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Quem tem acesso</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>Cada colaborador vê apenas as suas marcações. Os restantes colegas veem só se uma vaga está “Disponível” ou “Ocupada”.</li>
          <li>As marcações de massagens são visíveis para os administradores de massagens.</li>
          <li>As marcações de consultas médicas são visíveis <strong>apenas</strong> para o administrador de consultas (médico ou Recursos Humanos) e para o super-administrador.</li>
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Conservação</h2>
        <p>
          Os dados pessoais das marcações são anonimizados automaticamente {s.retentionMonths} meses depois da data da
          marcação. As marcações não são apagadas, para manter estatísticas agregadas sem identificar pessoas.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Os teus direitos</h2>
        <p>
          Tens direito de acesso, retificação, apagamento, limitação e oposição ao tratamento dos teus dados. Podes corrigir
          o teu nome no perfil. Para os restantes pedidos escreve para {s.contactEmail}. Podes também apresentar reclamação
          à Comissão Nacional de Proteção de Dados (CNPD).
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Segurança</h2>
        <p>
          Os dados estão alojados na União Europeia, com acesso controlado ao nível da base de dados, ligações cifradas e
          registo de auditoria de todas as alterações.
        </p>
      </section>
    </article>
  );
}
