# Pedra do Reino — RPG de Ação Armorial

Protótipo pessoal de RPG de ação isométrico, no estilo de Exiled Kingdoms e Diablo, inspirado em *Romance d'A Pedra do Reino*, de Ariano Suassuna, e ambientado no sertão.

## Estado atual

Este repositório guarda o código-fonte da versão web que serve de molde visual e de jogabilidade: mapa isométrico, personagens em 8 direções, tocar ou segurar para andar e atacar, loot com raridade, furna escura com raio de luz, minimapa explorado e HUD em xilogravura.

O porte para Android em LibGDX só começa depois da aprovação do visual. Ainda não há APK neste repositório.

## Como o código está organizado

- `client/src` — interface e jogo (React e TypeScript), com as imagens em `client/src/assets`
- `server/src` — ações do servidor e esquema dos dados
- `drizzle` — migrações do banco de dados

## Atenção ao clonar

Esta versão roda como um Space do Muse e depende do SDK de Spaces (`@hatch/space-sdk`), referenciado no `package.json` por um caminho local que não existe fora desse ambiente. Por isso, clonar este repositório e rodar a instalação não basta para executar o jogo por conta própria, por enquanto. O código está aqui para leitura, estudo e colaboração no molde; a versão executável fora do Muse virá com o porte em LibGDX.

O progresso salvo do jogo não está neste repositório.

## Créditos e licenças

- Obra de referência: *Romance d'A Pedra do Reino*, de Ariano Suassuna. Este é um protótipo pessoal, sem afiliação com o autor, seus herdeiros ou a editora, e sem autorização para uso comercial.
- Imagens e sprites adaptados dos assets abertos do projeto Flare, sob a licença Creative Commons Attribution-ShareAlike 3.0 (CC-BY-SA 3.0): https://creativecommons.org/licenses/by-sa/3.0/
  Quem reutilizar esses assets, adaptados ou não, deve creditar o projeto Flare e distribuir as adaptações sob a mesma licença.
- O código deste repositório ainda não tem uma licença própria definida pelo autor.
