# Guia de uso do Notas à margem

[English](guide.md) · [简体中文](guide.zh.md) · [日本語](guide.ja.md) · [Español](guide.es.md) · [Français](guide.fr.md) · [Deutsch](guide.de.md) · **Português** · [Русский](guide.ru.md)

[Voltar às instruções de instalação e aos primeiros passos](../README.pt.md)

## Perguntas frequentes

### E se eu não conseguir acessar o GitHub durante a instalação?

Em um dispositivo com acesso ao GitHub, [baixe o ZIP](https://github.com/starryexplorer91-spec/dsh-margin-notes/archive/refs/heads/main.zip) e copie-o para o computador em que você usa o DSH.

Extraia o ZIP e coloque a pasta `dsh-margin-notes-main` em um local permanente. Abra **Plug-ins → Adicionar plug-in**, digite o caminho completo dessa pasta no campo **Nome do pacote de plug-ins**, clique em **Instalar** e depois em **Ativar agora**. Não use o caminho do ZIP. Mantenha a pasta no mesmo local após a instalação.

Se usar um pacote `.tgz`, extraia o conteúdo e selecione a pasta `package` que está dentro dele. Nenhum dos dois métodos exige compilação.

### Por que a opção “Comentar” não aparece quando seleciono um texto?

- **Em documentos:** no menu de prévia à direita, escolha **Notas · Markdown** ou **Notas · Código-fonte** e selecione um trecho do texto. Você pode selecionar texto em Markdown, texto simples e arquivos de código comuns, mas não diretamente em PDFs, documentos do Word ou imagens.
- **Em conversas:** comece selecionando um trecho no corpo de uma única mensagem. Você pode selecionar suas mensagens e as respostas concluídas do agente, mas não o raciocínio, os resultados de ferramentas nem os anexos.
- **Em nenhum dos dois:** em **Plug-ins**, confirme se o plugin Notas à margem está ativado. Se o DSH pedir para reiniciar, não basta atualizar a página.

### Como faço uma pergunta sobre várias mensagens de uma só vez?

Na barra superior, clique em **Notas → Selecionar mensagens**. Marque as mensagens uma a uma ou use **Iniciar intervalo** e **Terminar intervalo**. Depois, desmarque as mensagens do intervalo que não quiser enviar. Para enviar apenas uma frase, clique em **Expandir** e selecione a frase.

Assim, as mensagens formam um único texto para a sua pergunta. Se quiser respostas separadas, escreva uma nota em cada trecho, clique em **Adicionar à revisão** e envie todas as notas juntas no final. Só é possível agrupar notas de um mesmo documento ou de uma mesma conversa. Em **Para revisão**, escolha um destinatário para o lote inteiro.

### Fechei a caixa de comentário sem terminar de escrever. Onde encontro o rascunho?

Se houver texto na caixa de comentário quando você a fechar, o plugin salvará um rascunho. Os rascunhos de documentos ficam acima da prévia. Para os de conversas, abra **Notas** na barra superior e vá até o fim da caixa de entrada. Nem os rascunhos nem as notas em **Para revisão** foram enviados ao agente.

Os rascunhos, as respostas e o status de leitura ficam salvos neste navegador, neste dispositivo. Não há sincronização entre dispositivos. Se você trocar de navegador, mudar a porta de acesso à interface web ou limpar os dados do site, os registros anteriores podem deixar de aparecer.

### Ainda não recebi resposta. Devo enviar de novo?

Primeiro, confira a conversa de destino. O agente pode ainda estar trabalhando ou ter dado uma resposta geral apenas na conversa. Volte à discussão e clique em **Atualizar respostas**. Nos envios em lote, o plugin não repete a mesma resposta geral em cada pergunta.

Se o envio foi interrompido, confirme primeiro que o destinatário não recebeu a revisão. Depois, abra **Para revisão** e clique em **Revogar compartilhamento e restaurar rascunhos**. O plugin não reenvia nada automaticamente.

### Como peço a outro agente que continue o trabalho?

Suponha que o primeiro agente tenha sugerido trocar “portão oeste” por “portão sul”. Na discussão original, clique em **Responder**, escreva “Por favor, altere o aviso do evento conforme essa sugestão” e escolha uma conversa com permissão de edição.

Clique em **Conferir compartilhamento**, verifique o destinatário e as perguntas e respostas que serão incluídas e clique em **Confirmar envio**. Se não quiser incluir o contexto anterior, desmarque **Incluir perguntas e respostas desta discussão** e explique o pedido na nova nota. A troca de agente não transfere automaticamente a conversa inteira.

### Clicar em “Resolver” altera o texto original?

Não. **Resolver** só indica que a discussão foi encerrada. Para retomá-la, abra **Resolvidas** e clique em **Reabrir**. Você continuará recebendo avisos de novas respostas mesmo em discussões resolvidas.

### Ainda consigo encontrar a frase que comentei se o texto original mudou?

Clique na citação na caixa de entrada. O plugin procura primeiro a frase original. Se ela mudou e o Git rastreia o arquivo, o plugin tenta localizar a região da alteração. A nota antiga conserva o texto da época. Para discutir a nova versão, selecione novamente a frase alterada.

Expanda **Diferenças no Git** para ver as linhas adicionadas ou removidas perto da frase desde o último commit. A lista inclui as alterações de todos, tanto as que já estão preparadas para o próximo commit quanto as que ainda não estão. Não dá para saber por essa lista quem fez cada alteração. O plugin não inicializa repositórios, não prepara alterações para commit nem faz commits por você.

A opção não aparece se não houver alterações relevantes, se o Git não rastrear o arquivo, se faltar permissão de leitura ou se não for possível identificar o trecho com segurança. Esse recurso só funciona com repositórios Git locais comuns que a sessão atual pode ler. Se alguma das versões do arquivo ou a diferença entre elas ultrapassar 1 MiB, a comparação também será ignorada.

## O que é compartilhado?

**Antes do envio**, os rascunhos ficam salvos localmente. **Ao enviar**, o plugin entrega ao destinatário o texto selecionado, as notas, o nome da fonte, a localização do trecho e as orientações gerais que você escreveu. O arquivo inteiro, os parágrafos vizinhos, outros rascunhos e as diferenças no Git não são incluídos automaticamente.

- **Agente comum:** continua com acesso ao contexto e às ferramentas que já tinha na sessão. A nota limita apenas o que acompanha o envio, sem restringir as permissões anteriores do agente.
- **Revisor temporário:** trabalha em uma nova sessão somente para leitura. Só pode consultar o material de revisão que você enviou e responder às notas. Não pode abrir outros arquivos nem executar comandos. A sessão não é apagada automaticamente.
- **Novas perguntas na mesma discussão:** você pode incluir perguntas anteriores e suas respostas, mas não outras perguntas do lote nem as orientações gerais do envio anterior. Essas trocas servem apenas como referência. Quando o acesso expira ou é revogado, elas deixam de ser incluídas automaticamente. Antes de enviar, clique em **Prévia** para conferir o texto exato.

### Como interrompo o compartilhamento?

Abra a revisão enviada e clique em **Mais ações → Revogar acesso à revisão**. O destinatário não poderá mais ler nem responder pelo plugin a nenhuma das notas daquele lote. A autorização dura no máximo 30 dias.

Revogar o acesso não retira as mensagens já recebidas. Se você compartilhou as perguntas e respostas em outra revisão, revogue o acesso a cada revisão separadamente. Clicar em **Resolver**, apagar o arquivo original ou limpar os dados do navegador não revoga o acesso.

### Quanto posso enviar de uma vez?

| Conteúdo | Limite |
| --- | --- |
| Por envio | 80 notas, cerca de 1,5 MiB no total |
| Por citação | 1 MiB |
| Cada nota e as orientações gerais | 6.000 unidades de código UTF-16 por item |
| Histórico incluído em cada nova pergunta | Os 32 pares completos de perguntas e respostas mais recentes, até 128 KiB no total |

O agente recebe textos longos em seções. Se precisar que ele confira cada seção, peça isso explicitamente na nota e verifique na discussão quantas seções ele leu. Se o material ultrapassar os limites, divida o envio em lotes menores.

## Desenvolvimento e testes

Uma instalação normal dispensa as etapas abaixo. O plugin foi desenvolvido com base nas interfaces do DSH 0.3.0-rc.2. Para modificar o código-fonte, você precisa do Node.js 22 ou superior e do npm.

```sh
npm ci
npm test
npm run build && npm pack
```

O repositório inclui o cliente pré-compilado. Depois de alterar o código-fonte do cliente, compile-o novamente e inclua os arquivos gerados no mesmo commit.

Os testes opcionais usam dados isolados e não exigem seu histórico pessoal de conversas:

```sh
# Execute testes adicionais de integração com a versão correspondente do SDK do DSH
DSH_NOTE_MODULES="/path/to/dsh/node_modules/@deepseek-ai" npm test

# Execute testes de interação com o Chrome instalado neste computador
CHROME_BIN="/path/to/chrome" npm run test:browser
```

Esses testes não verificam as respostas em sessões reais. Após a instalação, envie uma nota curta e confira se a resposta correspondente aparece na caixa de entrada. Consulte as licenças das dependências nos [avisos de terceiros](../NOTICE.md).

## Idioma

O plugin usa o idioma selecionado no DSH. Se não reconhecer o idioma ou se a tradução não estiver disponível, usa o inglês. O plugin não traduz o seu conteúdo.
