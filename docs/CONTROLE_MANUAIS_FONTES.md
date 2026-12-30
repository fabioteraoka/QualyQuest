# Controle de manuais — fontes de verificação

Como o QualyQuest confere a revisão de cada publicação do F 001-02-1.
Regra geral: **divergência vira pendência para validação humana; a rotina
nunca altera a revisão controlada e nunca guarda credencial.**

| Fonte | Como confere | Exemplo de uso |
|---|---|---|
| `AUTORIDADE_PUBLICA` | Leitura automática da página pública oficial | ANAC (RBAC/IS), FAA (14 CFR), EASA (Part-145) |
| `PORTAL_CLIENTE_PUBLICO` | Leitura automática do site público da empresa, sem login | Página pública de publicações do cliente |
| `PORTAL_CLIENTE_RESTRITO` | **Não acessa.** Gera pendência para pessoa autorizada conferir com o login dela e registrar o resultado | Portais com login/MFA de cliente ou fabricante |
| `CARTA_CONCESSAO` | Compara revisão escrita na carta/termo × controle e a validade da carta (vencida ou vencendo em 30 dias = pendência) | Cliente controlado pelo termo de concessão que ele envia |
| `INTERNO` | Sem fonte externa | Manuais e procedimentos Impacto |

## Segurança

- Senha, token, cookie e código MFA **não** são cadastrados no QualyQuest.
  No cadastro da fonte entra só o endereço do portal e o tipo de acesso.
- URL com credencial embutida (`usuario:senha@`) ou parâmetro sensível é
  limpa antes de qualquer uso/exibição.
- Leitura automática só em URL pública http(s); endereço interno/local é
  recusado (proteção contra SSRF).
- Resultado de cada verificação fica no log com fonte, revisão encontrada,
  pendência aberta e validação humana pendente quando houver divergência.

## Cadastro

Em **Controle de Manuais & Publicações → Configurar Automação & Fonte**,
escolher a fonte e preencher:

- Autoridade/site público: URL da página oficial.
- Portal restrito: endereço do portal + tipo de acesso (login ou login+MFA)
  + ponto focal do cliente.
- Carta de concessão: número, revisão escrita na carta, emissão, validade
  e periodicidade de renovação (meses), quando houver.

Código: `src/services/fontesVerificacao.ts` (regras),
`POST /api/documentos/verificar-fontes-publicas` (rotina),
`scripts/test_fontes_verificacao.ts` (teste).
