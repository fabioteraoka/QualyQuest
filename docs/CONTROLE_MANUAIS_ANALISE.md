# Controle de manuais — como funciona e o princípio único

Análise pedida pelo Fabio em 30/12/2026: funcionamento e campos do
controle de manuais, como acessamos atualizações, como registramos,
carta, sites da autoridade e do cliente, relatório final — e a
atualização do QualyQuest para o mesmo princípio, com menos campos e
automação máxima para reduzir carga operacional.

## Como o controle funciona na Impacto (princípio real)

1. **Registro mínimo (F 001-02-1):** Publicação | Título | Proprietário |
   Cessor | Revisão | Data da revisão. É isso que se mantém; o resto é
   evidência de verificação ou pendência.
2. **Atualização chega por 4 vias:**
   - **Site da autoridade** (ANAC RBAC/IS, FAA, EASA): consulta online da
     revisão vigente contra o registro; documento da ANAC não precisa
     baixar, basta conferir a revisão no site oficial.
   - **Site público da empresa:** leitura pública, sem login.
   - **Portal restrito do cliente/fabricante** (CMA CGM, Kalitta,
     euroAtlantic, Korean): quem tem o login confere; credencial nunca
     fica no sistema. euroAtlantic exige login em popup do Fabio; Korean
     aguarda business certificate.
   - **Carta/termo de concessão** (Avion, Placar, Braspress): o cliente
     envia o termo com as publicações e revisões; controla-se pela carta
     e pela validade dela (Avion atual: termo 29/12/2026, validade
     29/03/2027, MEL Rev. 06).
   - **Interno Impacto** (MOMQ, PTM, procedimentos): sem fonte externa.
3. **Verificação mensal** (rotina dia 5): compara fonte × registro,
   registra data/resultado como evidência e **divergência vira pendência
   para validação** — nunca altera o registro sozinha.
4. **Relatório final:** F 001-02-1 gerado do registro (6 colunas, ativos),
   assinado após validação. Pendência não some dentro de estatística.

## O que estava errado no QualyQuest

- **Dois sistemas paralelos:** `DocumentoControlado` (com ~90 campos,
  muitos sinônimos: emissor/proprietário/assessor/proprietárioCessor,
  três datas de revisão/vigência/aprovação/próxima) e a matriz
  multi-cessor com catálogo F 001-02-1 fixo no código.
- **Formulário de edição com 13 campos**, pedindo "assessor" e **sem
  campo de cessor** — justamente uma coluna do relatório.
- **Modal de fonte redundante:** botões AUTOMÁTICO/MANUAL + seletor de
  fonte + duas URLs + acesso + contato + instruções + 5 campos de carta.
- **Falso conforme:** catálogo com revisão fixa no código (RBAC 121
  "Emenda 17", já superada) declarava conforme sem ler a fonte quando a
  página não trazia a revisão; relatório contava "sem verificação" como
  conforme, exibia hash de "autenticidade" inventado, declaração de que
  tudo foi verificado e assinaturas de pessoas fictícias.
- **Verificação só manual:** nada rodava sozinho; frequência/próxima
  verificação existiam como campos mortos.

## O que mudou (mesmo princípio, menos campos, mais automação)

- `src/services/controleManuais.ts` — fonte única do princípio:
  linha de 6 colunas com um fallback só; **inferência da via** pelo
  proprietário/cessor (Avion/Placar/Braspress → carta; CMA/Kalitta/
  euroAtlantic/Korean/fabricantes → portal restrito; ANAC/FAA/EASA →
  autoridade; Impacto → interno), sem mapear documento a documento;
  próxima verificação mensal calculada; situação honesta
  (conforme/pendência/a verificar/interno); relatório + CSV de 6 colunas.
- **Edição em 5 campos** (título, proprietário, cessor, revisão, data);
  emissor e demais derivados na gravação, resto preservado.
- **Fonte em 1 seletor** pré-preenchido pela inferência + só o campo da
  via (URL, ou revisão+validade da carta).
- **Servidor:** catálogo virou só localizador de endereço; conforme só
  com revisão lida na página perto do código da publicação; sem leitura
  conclusiva = pendência. Carta e portal restrito como antes.
- **Automação:** ao abrir o controle, o que está devido (mensal) nas vias
  públicas e cartas é conferido sozinho, uma vez por sessão.
- **Relatório:** 6 colunas ordenadas, contadores honestos, anexo de
  pendências/a verificar, CSV idêntico, assinaturas em branco
  (Gerente da Qualidade / Responsável Técnico).

## Limites honestos

- Portal restrito continua humano (login/MFA/popup) — o sistema gera a
  pendência e registra o resultado, não acessa nem guarda credencial.
- Página pública sem revisão identificável perto do código vira
  "não conclusiva", não chute: a carga cai, mas não a zero.
- **Unificação feita (30/12/2026, bloco seguinte):** planilha F 001-02-1
  e matriz multi-cessor são visão derivada do registro canônico
  (`publicacoesDoRegistro` em `controleManuais.ts`: ativos, uma linha por
  publicação+cessor+frota, duplicado colapsa no mais recente). Edição na
  matriz grava no `DocumentoControlado` via `aplicarEdicaoMatriz` +
  `saveDocumentoControlado`. Catálogo fixo/localStorage só aparece se o
  registro estiver vazio e serve de conferência (`conferirUnificacao`:
  total registro × legado, só-no-legado e divergentes exibidos na tela).
  Linha que só existe no legado não entra sozinha no registro: importar
  pelo arquivo F 001-02-1 é o caminho, com prévia.
- Sem deploy por aqui (Render suspenso); Fabio vê pelo AI Studio
  sincronizando do GitHub. AI Studio preservado.

## Proprietário × Cessor no banco e impressão (30/12/2026)

- Lista final F 001-02-1 tem Proprietário e Cessor como colunas
  separadas; o banco agora grava as 6 colunas separadas
  (`codigo, titulo, proprietario, cessor, numeroRevisao, dataRevisao`,
  mais `frota` quando houver). Antes a importação fundia
  proprietário/cessor em `responsavel/emissor` e não gravava
  revisão/data como colunas próprias.
- Identidade do registro: publicação + cessor + frota — o mesmo manual
  (ex.: AMM/MEL) em cessores diferentes não se sobrescreve mais.
- Impressão: F 001-02-1 em A4 retrato e lista de designação da roster
  em A4 paisagem, cabeçalho de tabela repetido e linha sem quebra
  (`src/index.css`; o CSS de impressão do sub-app roster não era
  carregado no app principal).
- Roster de designação: relatório por base (filtro + ordenação por
  base) e por empresa (seletor de empresa no cabeçalho impresso).
  Empresa FAA (Atlas/Polar/Kalitta) não mostra dados ANAC/EASA:
  somem CANAC, CHT AVI/CEL/GMP e EASA Type, fica FAA AMP.
