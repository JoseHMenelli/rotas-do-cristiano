# Rotas do Cristiano

App de celular para representante: clientes no mapa, melhor ordem do dia, registro de visita sem internet e venda fechada pronta para o WhatsApp.
Desenvolvido por José Henrique Menelli. **Não usa inteligência artificial para funcionar.**

| Pasta | O que tem |
|---|---|
| `app/` | O que abre no celular (HTML, CSS, JavaScript puro) |
| `servidor/` | Os robôs, que rodam no Google Apps Script dentro da planilha |
| `testes/` | A prova dos nove, com um Google de mentira |
| `ferramentas/` | Geradores do mapa e do ícone (não vão para o celular) |
| `docs/` | Instalação e manual do representante |

## Mudou alguma coisa? Três passos
1. `node --test testes/*.test.js` (contas e robôs) e `node testes/ponta-a-ponta.js` (app inteiro; pede `npm i playwright` uma vez).
2. Mudou algo em `app/`: aumente a `VERSAO` em `app/sw.js`, senão o celular continua com a versão antiga.
3. Mudou algo em `servidor/`: cole no Apps Script e vá em Implantar, Gerenciar implantações, Editar, **Nova versão**. Assim o endereço continua o mesmo.
   O arquivo `Regras.gs` do Apps Script é uma cópia de `app/js/regras.js`.

O endereço do app é servido pelo GitHub Pages, da raiz da branch `main`; o `index.html` da raiz só leva para `app/`.

## Regras que não podem ser quebradas
- Um registro só sai da fila do celular depois que a planilha confirma.
- Nenhum dado de cliente, chave ou código de ativação entra neste repositório.
- Ponto aproximado (sede da cidade) nunca vai para a DCN Solar como endereço do cliente.

Mapa: Leaflet (BSD-2) e OpenStreetMap. Contornos dos municípios: luizpedone/municipal-brazilian-geodata e kelvins/municipios-brasileiros (MIT).
