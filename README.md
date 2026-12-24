# Triagem de alertas do Wazuh com n8n

**Wazuh · n8n · JavaScript · Webhooks · SMTP**

Quando um mesmo agente repete um evento, o analista precisa distinguir a repetição de uma mudança relevante. Estes fluxos selecionam os campos que diferenciam cada tipo de ocorrência, suprimem repetições e montam um e-mail com contexto e links para investigação.

Um exemplo é a fila cheia de um agente. O fluxo de infraestrutura agrupa as ocorrências por agente e regra. Já na alteração de um grupo do Windows, o identificador do registro ajuda a preservar operações distintas.

## Como funciona

```mermaid
flowchart TD
  A["Evento encaminhado pelo Wazuh"] --> B["Webhook da categoria"]
  B --> C{"Evento no escopo?"}
  C -->|Não| D["Encerra sem envio"]
  C -->|Sim| E{"Chave já vista na janela?"}
  E -->|Sim| D
  E -->|Não| F["Monta contexto e links"]
  F --> G["Notificação HTML via SMTP"]
  H["Erro de execução do n8n"] --> I["Agrupa erros repetidos"]
  I --> J["Aviso operacional"]
```

Os webhooks são independentes. O roteamento até a categoria acontece na origem. Uma ocorrência enviada a duas rotas pode gerar dois avisos.

## Fluxos e critérios de triagem

| Fluxo | Quando entra | Exemplo de entrada |
| --- | --- | --- |
| [Crítico](workflows/critico.json) | Regra identificada e nível 15 ou superior | [Alerta crítico](exemplos/critico.json) |
| [Malware e EDR](workflows/malware-edr.json) | Regras selecionadas ou grupos do Defender e VirusTotal | [Detecção de teste](exemplos/malware-edr.json) |
| [Microsoft 365](workflows/microsoft-365.json) | Evento encaminhado como suspeito com entrega ou localização na caixa de entrada | [Mensagem](exemplos/microsoft-365.json) |
| [Grupos do Windows](workflows/grupos-ad.json) | Eventos de inclusão e remoção de membros, com filtros por executor e domínio | [Alteração](exemplos/grupos-ad.json) |
| [Web](workflows/web.json) | Grupos web e de ataque ou regra com prefixo 31 | [Requisição](exemplos/web.json) |
| [Infraestrutura](workflows/infra.json) | Fila cheia, falha de dispositivo ou falta de memória nas regras selecionadas | [Agente](exemplos/infra.json) |
| [Falhas de automação](workflows/falha-workflow.json) | Erro de execução ou de gatilho, agrupado por fluxo, etapa e mensagem | [Erro simulado](exemplos/falha-workflow.json) |

O fluxo de Microsoft 365 pressupõe filtragem de ameaças na origem. A entrega de uma mensagem, sozinha, não comprova phishing. O fluxo de grupos também depende da seleção dos grupos relevantes na origem.

## Teste local

Com Node.js 20 ou superior, execute na pasta do projeto.

```sh
node validar.mjs
node validar.mjs --html
```

A primeira execução confere a estrutura, os filtros, as duplicatas e a formatação. A segunda também gera prévias HTML em [exemplos](exemplos/). Abra, por exemplo, [o alerta de EDR](exemplos/malware-edr.html) no navegador. Os botões de investigação ficam inativos nas prévias.

O teste usa objetos em memória para simular os nós de código. Os exemplos de entrada representam o corpo da requisição. O script monta o campo `body` que o webhook normalmente fornece. O exemplo de erro entra diretamente no gatilho de falhas.

## Configuração em laboratório

1. Importe o JSON da categoria em uma instância de teste. Os fluxos vêm inativos e sem vínculos com credenciais.
2. Associe a autenticação básica ao webhook e uma conta SMTP de laboratório ao nó de envio.
3. Em `Parametros`, revise remetente, destinatários, URL do console e padrão de índice. O domínio de exemplo não aponta para um SIEM real.
4. Encaminhe o JSON correspondente como corpo de um POST autenticado ao webhook de teste. Confira a saída antes de permitir qualquer envio.
5. Para testar a supervisão, importe o fluxo de falha e selecione-o como fluxo de erro dos demais. Se a conta SMTP também falhar, o aviso pode não chegar.

## Limites e decisões da demonstração

- A configuração de laboratório usa dez minutos de deduplicação. Malware e web também oferecem limite de volume, desativado por padrão. O resumo de itens suprimidos depende de um próximo aviso elegível.
- A chave é calculada com campos selecionados. Eventos diferentes podem coincidir na mesma chave. O estado local não oferece garantia de entrega única entre execuções concorrentes.
- O e-mail de laboratório omite o log bruto, parâmetros de consulta da URL web, mensagens detalhadas de erro e pilhas de execução. Um evento real ainda pode conter nomes, endereços e outros dados em campos estruturados.
- Os testes não executam o n8n nem fazem conexões com o Wazuh ou um servidor SMTP.
