# Pedra do Reino — RPG de Ação Armorial

Protótipo pessoal de RPG de ação isométrico, no estilo de Exiled Kingdoms e Diablo, inspirado em *Romance d'A Pedra do Reino*, de Ariano Suassuna, e ambientado no sertão.

## Estado atual

Este repositório guarda o código-fonte da versão web que serve de molde visual e de jogabilidade. A direção atual é a de um RPG de mundo aberto: o jogador cria um personagem novo, com nome, aparência, origem, atributos e uma das classes Cangaceiro, Cantador, Beato ou Decifrador, e explora a região a partir de um mapa-múndi armorial em xilogravura, com Taperoá jogável e a Pedra do Reino no centro, São José do Belmonte, Carnaúba e Recife nomeadas como destinos futuros.

Quaderna não é mais o personagem jogável: ele é o NPC central, na porta da Cadeia de Taperoá, contando o relato e pregando o Quinto Império. O jogador decide acreditar, investigar, ajudar ou desmascarar, e isso mexe nos medidores de Fama, Loucura, Fé e Culpa. A Estranha Cavalgada só aparece quando a narrativa chega nela, na cena "A cavalgada passa", do Folheto II.

O progresso é separado por pessoa, cada um com seu personagem, nível e reputação; o progresso antigo compartilhado ficou guardado como opção de continuar. Também fazem parte do estado atual o mapa isométrico em losangos, personagens em 8 direções, tocar ou segurar para andar e atacar, loot com raridade, furna escura com raio de luz, minimapa explorado alargado na horizontal, abas de painéis como plaquinhas bordadas de arte popular nordestina, HUD em xilogravura translúcida, fonte branca com borda preta e otimizações de fluidez para celular.

O porte para Android em LibGDX só começa depois da aprovação do visual. Ainda não há APK neste repositório.

## Como o código está organizado

- `client/src` — interface e jogo (React e TypeScript), com as imagens em `client/src/assets`
- `server/src` — ações do servidor e esquema dos dados
- `drizzle` — migrações do banco de dados

## Atenção ao clonar

Esta versão roda como um Space do Muse e depende do SDK de Spaces (`@hatch/space-sdk`), referenciado no `package.json` por um caminho local (`/opt/hatch`) que não existe fora desse ambiente. Por isso, clonar este repositório e rodar a instalação não basta para executar o jogo por conta própria, por enquanto. O código está aqui para leitura, estudo e colaboração no molde; a versão executável fora do Muse virá com o porte em LibGDX.

O progresso salvo do jogo não está neste repositório.

## Créditos e licenças

- Obra de referência: *Romance d'A Pedra do Reino*, de Ariano Suassuna. Este é um protótipo pessoal de fã, sem afiliação com o autor, seus herdeiros ou a editora, e sem autorização para uso comercial.
- Imagens e sprites adaptados dos assets abertos do projeto Flare, sob a licença Creative Commons Attribution-ShareAlike 3.0 (CC-BY-SA 3.0): https://creativecommons.org/licenses/by-sa/3.0/
  Quem reutilizar esses assets, adaptados ou não, deve creditar o projeto Flare e distribuir as adaptações sob a mesma licença.
- O código deste repositório ainda não tem uma licença própria definida pelo autor.
