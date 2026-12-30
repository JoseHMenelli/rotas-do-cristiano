# Instalação na conta do Cristiano (cerca de 30 minutos)

Faça logado na conta Google **dele**. Tudo aqui é gratuito.

1. **Planilha.** Crie uma planilha vazia chamada `Rotas do Cristiano (dados)`.
2. **Robôs.** Na planilha: Extensões, Apps Script. Crie cinco arquivos: `Regras`, `Codigo`, `Planilha`, `Robos` e `Instalar`. Cole em `Regras` o conteúdo de `app/js/regras.js` e, nos outros, o arquivo de mesmo nome de `servidor/`.
   Em Configurações do projeto, marque "Mostrar o arquivo de manifesto appsscript.json" e cole nele o `servidor/appsscript.json`.
3. **Autorizar.** Escolha a função `instalar` e clique em Executar. O Google mostra "app não verificado", porque o programa é próprio e não passou pela análise da loja. Quem autoriza é o dono da conta: Avançado, Acessar, Permitir.
4. **Publicar os robôs.** Implantar, Nova implantação, App da Web. Executar como: Eu. Quem acessa: Qualquer pessoa. Copie o endereço que termina em `/exec`. Sem a chave, esse endereço não entrega nada.
5. **Código de ativação.** Recarregue a planilha, menu Rotas, Código de ativação do celular. Trate como senha.
6. **iPhone.** Abra o endereço do app no Safari, toque em Compartilhar e em Adicionar à Tela de Início. **Abra pelo ícone** e cole o código em Mais (o app da tela inicial não enxerga o que foi colado no Safari).
7. **Conferir.** Cadastre um cliente de teste, veja aparecer na planilha, ponha o celular em modo avião, registre uma visita, tire do modo avião e veja a visita chegar.

## Permissões pedidas e por quê
| Permissão | Uso |
|---|---|
| Esta planilha | Ler e gravar os clientes (só ela, não as outras) |
| Arquivos criados pelo app no Drive | Guardar as fotos das visitas |
| Agenda | Marcar os retornos |
| Enviar e-mail | Resumo da manhã, resumo de sexta e venda fechada |
| Conectar a serviço externo | Abrir o link curto do Google Maps |
| Executar sem ninguém olhando | Rodar os robôs nos horários |
| Ver o próprio e-mail | Saber para quem mandar o resumo |

## Limites da conta gratuita
100 destinatários de e-mail, 1.000 rotas e 1.000 buscas de endereço por dia. Um representante sozinho não chega perto.

Celular perdido: planilha, menu Rotas, Trocar a chave. O aparelho antigo perde o acesso à planilha na hora; o que já estava salvo nele continua protegido só pela senha do aparelho.
