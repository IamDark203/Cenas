# Guia do administrador

Entra no portal com o teu email e abre **Administração**, no topo da página. O que vês depende do teu perfil:

| Perfil | Pode |
|---|---|
| Admin de massagens | Gerir datas, horários e marcações de massagens |
| Admin de consultas | Gerir datas, horários e marcações de consultas (não vê as massagens dos outros módulos) |
| Super-admin | Tudo, incluindo configurações, administradores, exceções e auditoria |

## Adicionar datas
1. **Datas e horários**. Se geres os dois módulos, escolhe *Massagens* ou *Consultas*.
2. **Uma data:** em *Adicionar uma data*, escolhe o dia. O horário vem preenchido com o horário padrão e podes ajustá-lo. Clica em **Adicionar data**.
3. **Em série:** em *Adicionar em série*, indica o intervalo (por exemplo, de 1 de janeiro a 31 de março) e os dias da semana (por exemplo, *Ter*). As datas que já existem são ignoradas.
4. Para mudar os valores que vêm pré-preenchidos, usa **Horário padrão deste módulo**.

No calendário, cada data mostra a ocupação (por exemplo *5/7 vagas ocupadas*). As datas esgotadas aparecem a amarelo.

## Alterar horários e bloquear vagas
1. No calendário, clica na data.
2. **Vagas:** usa **Bloquear** para tirar uma hora (por exemplo, uma pausa) e **Desbloquear** para a devolver. Se a vaga já estiver ocupada, a marcação é cancelada e a pessoa recebe um email. O portal pede confirmação antes.
3. **Alterar horário:** muda o início, o fim, a duração ou a capacidade. Se a alteração deixar marcações de fora, o portal diz quantas são. Para continuar, marca a caixa de confirmação: essas marcações são canceladas e cada pessoa recebe um email.

## Remover datas
Na página da data, em **Remover data**, o portal mostra quantas pessoas estão marcadas e pede confirmação. Ao confirmar, a data deixa de estar disponível e **todas as marcações são canceladas, com um email para cada pessoa**. O histórico fica guardado.

## Gerir marcações
Em **Marcações**:
- **Filtrar** por datas, estado e nome ou email.
- **Cancelar:** cancela em nome do colaborador e avisa-o por email. Os administradores não têm prazo para cancelar.
- **Realizada / Falta:** registam a presença depois da sessão. Uma *falta* continua a contar para a regra mensal das massagens.
- **Criar marcação manualmente:** escolhe a data, a hora, o email e o nome. A pessoa recebe o email de confirmação.

### Vista diária para imprimir
Em **Vista diária**, escolhe o dia e clica em **Imprimir**. A lista mostra as horas, os nomes e uma coluna para registar a presença, sem emails, para o massagista ou o médico.

## Exportar marcações
Em **Marcações**, aplica os filtros e clica em **Exportar CSV**. O ficheiro abre diretamente no Excel, com acentos corretos e colunas separadas. Cada exportação fica registada na auditoria.

## Abrir exceções (só super-admin)
A regra mensal das massagens permite uma massagem por mês e impede meses seguidos. Para permitir uma marcação que a regra bloquearia:
1. **Marcações → Criar marcação manualmente**.
2. Preenche a data, a hora, o email e o nome.
3. Em **Exceção à regra de rotação/limite (motivo)**, escreve o motivo, que é obrigatório.
4. A marcação fica com a indicação *Exceção: …* e o motivo fica registado na auditoria.

Para desligar a regra para todos, usa **Configurações → Massagens → Regra de rotação mensal ligada**.

## Feriados e encerramentos
Os feriados nacionais (incluindo a Páscoa, a Sexta-feira Santa e o Corpo de Deus, calculados para cada ano) e o feriado municipal de Oeiras (7 de junho) já estão carregados. Em **Feriados** acrescentas tolerâncias (por exemplo, o Carnaval) ou outros dias de encerramento. Estes dias deixam de contar como dias úteis nos prazos.

## Configurações (super-admin)
Prazos (janela de 3 meses, 4 dias úteis, 2 dias), regra de rotação, capacidades, locais, instruções, mensagem de boas-vindas, lembretes, retenção de dados, cores e domínios autorizados.

## Auditoria (super-admin)
Mostra quem fez o quê e quando: marcações, cancelamentos, exceções, alterações de datas, de configurações e de perfis.
