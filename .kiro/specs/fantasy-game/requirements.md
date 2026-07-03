# Requirements Document

## Introduction

O KickMint Fantasy Game é um jogo de fantasy esportivo Web3 integrado ao KickMint Album existente.
Os usuários utilizam suas figurinhas NFT (ERC-1155, tokenIds 1–16, deployadas no contrato
`0x57C26AFC8422c22cA1f9Ba7eE74faAe31Cbe5021` na Sepolia) para montar times de 11 jogadores,
competir em ligas públicas ou privadas, e acumular pontos baseados em estatísticas reais de futebol
fornecidas pela API-Football.

A experiência se apoia em dois novos contratos Solidity:
- `FantasyTeamNFT` (ERC-721): representa o time montado por um usuário como um NFT único e mutável.
- `FantasyLeague` (ERC-721 + custódia ETH): representa ligas, entry fees e distribuição de prêmios.

O backend Node.js existente é estendido com novas rotas e tabelas Tableland para gerenciar
times, ligas, rodadas e pontuações de fantasy.

---

## Glossary

- **KickMintAlbum**: Smart contract ERC-1155 existente na Sepolia (`0x57C26AFC8422c22cA1f9Ba7eE74faAe31Cbe5021`) que emite figurinhas NFT via `buyPack()`.
- **Figurinha_NFT**: Token ERC-1155 com tokenId entre 1 e 16, representando um jogador do álbum KickMint.
- **Jogador_Fantasy**: Entidade que corresponde a um tokenId do KickMintAlbum, possuindo nome, posição, raridade e estatísticas de fantasy.
- **Time_Fantasy**: Um conjunto de exatamente 11 Figurinha_NFT organizadas em uma formação tática, representado por um token ERC-721 do contrato `FantasyTeamNFT`.
- **FantasyTeamNFT**: Smart contract ERC-721 que representa e armazena o Time_Fantasy de um usuário on-chain.
- **Formação**: Configuração tática do Time_Fantasy — uma das três suportadas: 4-3-3, 4-4-2 ou 3-5-2.
- **Capitão**: O Jogador_Fantasy designado como capitão do Time_Fantasy, que recebe multiplicador de 1.5x nos pontos da rodada.
- **Rodada**: Período de competição, tipicamente uma rodada do campeonato real, com início e fim definidos pelo operador.
- **Pontuação_Fantasy**: Valor numérico inteiro acumulado por um Time_Fantasy em uma Rodada, calculado com base nos eventos de partida obtidos da API-Football.
- **Liga**: Competição entre múltiplos Times_Fantasy, podendo ser pública (aberta) ou privada (acesso por código ou convite).
- **Liga_Pública**: Liga com acesso irrestrito, sem entry fee obrigatória, gerenciada pelo contrato `FantasyLeague`.
- **Liga_Privada**: Liga criada por um usuário com código de acesso exclusivo e entry fee opcional em ETH, gerenciada pelo contrato `FantasyLeague`.
- **FantasyLeague**: Smart contract que gerencia criação de ligas, inscrições, custódia de entry fees em ETH e distribuição do Prize_Pool.
- **Entry_Fee**: Valor em ETH pago pelo usuário ao se inscrever em uma Liga, custodiado pelo contrato `FantasyLeague`.
- **Prize_Pool**: Soma de todos os Entry_Fees de uma Liga, distribuída aos vencedores ao fim da competição.
- **API-Football**: Serviço externo (`v3.football.api-sports.io`) utilizado pelo backend para obter eventos e estatísticas de partidas reais.
- **Tableland**: Banco de dados relacional descentralizado na Sepolia utilizado para persistência off-chain de dados de fantasy (tabelas existentes: `kickmint_players_11155111_2067`, `kickmint_leaderboard_11155111_2065`, `kickmint_packs_11155111_2066`).
- **Fantasy_Backend**: Módulo do servidor Node.js + Express que estende o backend existente com rotas de fantasy.
- **Fantasy_Frontend**: Seção "Fantasy" da aplicação Next.js 14 que permite ao usuário montar times, ingressar em ligas e visualizar pontuações.
- **Score_Config**: Conjunto de pesos de pontuação configuráveis pelo operador: Gol, Assistência, Clean_Sheet, Cartão_Amarelo, Cartão_Vermelho.
- **Operador**: Conta com privilégios de administrador nos contratos (`onlyOwner`) e no backend, responsável por iniciar/encerrar Rodadas e distribuir prêmios.

---

## Requirements

---

### Requirement 1: Montagem do Time Fantasy com Figurinhas NFT

**User Story:** Como jogador do KickMint, quero montar um time de fantasy usando as figurinhas NFT que já possuo, para participar de ligas e competir com outros jogadores.

#### Acceptance Criteria

1. WHEN o usuário acessa a seção de montagem de time, THE Fantasy_Frontend SHALL exibir apenas as Figurinha_NFT que o usuário possui no endereço conectado (consultando `balanceOf` no KickMintAlbum).
2. WHEN o usuário seleciona 11 Figurinha_NFT distintas e uma Formação válida (4-3-3, 4-4-2 ou 3-5-2), THE Fantasy_Frontend SHALL habilitar a ação de salvar o Time_Fantasy.
3. IF o usuário tenta salvar um Time_Fantasy com menos ou mais de 11 Figurinha_NFT, THEN THE Fantasy_Frontend SHALL exibir uma mensagem de erro indicando que exatamente 11 jogadores são necessários.
4. IF o usuário tenta incluir uma Figurinha_NFT com tokenId que não está em seu saldo on-chain, THEN THE FantasyTeamNFT SHALL rejeitar a transação de criação ou atualização do time.
5. WHEN o usuário salva um Time_Fantasy válido pela primeira vez, THE FantasyTeamNFT SHALL emitir (mint) um token ERC-721 vinculado ao endereço do usuário representando o time.
6. THE FantasyTeamNFT SHALL permitir que cada endereço possua no máximo um Time_Fantasy ativo por vez.
7. WHEN o usuário já possui um Time_Fantasy ativo e salva alterações, THE FantasyTeamNFT SHALL atualizar os metadados do token ERC-721 existente sem emitir um novo token.
8. THE Fantasy_Frontend SHALL permitir que o usuário altere a Formação e a seleção de jogadores a qualquer momento fora de uma Rodada ativa.
9. IF o usuário tenta alterar o Time_Fantasy enquanto uma Rodada está ativa, THEN THE Fantasy_Frontend SHALL exibir um aviso indicando que alterações são bloqueadas durante Rodadas ativas.

---

### Requirement 2: Formações Táticas e Capitão

**User Story:** Como jogador, quero escolher uma formação tática e designar um capitão no meu time, para que minha estratégia seja refletida na pontuação.

#### Acceptance Criteria

1. THE Fantasy_Frontend SHALL apresentar exatamente três opções de Formação: 4-3-3, 4-4-2 e 3-5-2.
2. WHEN o usuário seleciona uma Formação, THE Fantasy_Frontend SHALL renderizar um campo de futebol visual com as posições correspondentes (1 goleiro + defensores + meio-campistas + atacantes conforme a formação).
3. THE Fantasy_Frontend SHALL exigir que o usuário designe exatamente um Capitão dentre os 11 jogadores selecionados antes de salvar o Time_Fantasy.
4. WHEN o Time_Fantasy é salvo, THE FantasyTeamNFT SHALL armazenar a Formação escolhida e o tokenId do Capitão como metadados do token ERC-721.
5. WHEN a Pontuação_Fantasy de uma Rodada é calculada, THE Fantasy_Backend SHALL aplicar o multiplicador de 1.5x sobre os pontos do Capitão antes de somar ao total do Time_Fantasy.
6. IF o Capitão não marcou pontos positivos em uma Rodada, THEN THE Fantasy_Backend SHALL aplicar o multiplicador de 1.5x mesmo sobre pontos negativos (sem piso de zero).

---

### Requirement 3: Pontuação Automática Baseada em Estatísticas Reais

**User Story:** Como jogador, quero que meu time receba pontos automaticamente com base no desempenho real dos jogadores durante as partidas, para que o jogo reflita o futebol real.

#### Acceptance Criteria

1. WHEN uma Rodada está ativa e a API-Football retorna eventos de partida, THE Fantasy_Backend SHALL processar cada evento e calcular os pontos correspondentes usando o Score_Config.
2. THE Fantasy_Backend SHALL aplicar a seguinte tabela de pontuação por evento de partida:
   - Gol marcado: +5 pontos por gol
   - Assistência: +3 pontos por assistência
   - Clean Sheet (goleiro/defensor sem sofrer gols): +2 pontos
   - Cartão Amarelo: -1 ponto
   - Cartão Vermelho: -3 pontos
3. WHEN um evento de partida é processado, THE Fantasy_Backend SHALL identificar o Jogador_Fantasy correspondente pelo `api_player_id` na tabela `kickmint_players_11155111_2067` e acumular os pontos na Rodada corrente.
4. THE Fantasy_Backend SHALL sincronizar com a API-Football em intervalos de no máximo 30 minutos durante uma Rodada ativa.
5. IF a API-Football retornar erro ou timeout, THEN THE Fantasy_Backend SHALL registrar o erro em log e retomar a sincronização no próximo intervalo sem interromper o serviço.
6. IF o `API_FOOTBALL_KEY` não estiver configurado, THEN THE Fantasy_Backend SHALL operar em modo de simulação, gerando eventos aleatórios de pontuação para fins de demonstração.
7. WHEN o `API_FOOTBALL_KEY` estiver configurado, THE Fantasy_Backend SHALL utilizar automaticamente os dados reais da API-Football sem necessidade de configuração adicional.
7. WHEN uma Rodada é encerrada pelo Operador, THE Fantasy_Backend SHALL calcular a Pontuação_Fantasy final de cada Time_Fantasy participante e persistir os resultados na tabela Tableland correspondente.
8. THE Fantasy_Backend SHALL calcular a Pontuação_Fantasy de um Time_Fantasy como a soma dos pontos de todos os 11 jogadores na Rodada, com o ponto do Capitão multiplicado por 1.5.
9. WHEN a pontuação de um jogador é atualizada, THE Fantasy_Backend SHALL atualizar o ranking dos Times_Fantasy na Liga correspondente em até 60 segundos.

---

### Requirement 4: Ligas Públicas

**User Story:** Como jogador, quero participar de ligas públicas sem necessidade de convite, para competir com outros usuários da plataforma.

#### Acceptance Criteria

1. THE FantasyLeague SHALL disponibilizar pelo menos uma Liga_Pública ativa por temporada, criada pelo Operador.
2. WHEN o usuário possui um Time_Fantasy ativo e há pelo menos uma Liga_Pública disponível, THE Fantasy_Frontend SHALL permitir que o usuário se inscreva na Liga_Pública.
3. IF não houver nenhuma Liga_Pública disponível no momento, THEN THE Fantasy_Frontend SHALL informar o usuário que nenhuma liga pública está disponível e desabilitar o botão de inscrição.
4. THE FantasyLeague SHALL aceitar inscrições em Liga_Pública sem cobrar Entry_Fee.
5. WHEN o usuário se inscreve em uma Liga_Pública, THE FantasyLeague SHALL registrar o endereço do usuário e o tokenId do seu Time_Fantasy na liga.
6. THE Fantasy_Frontend SHALL exibir o ranking atualizado de todas as equipes inscritas na Liga_Pública, ordenado por Pontuação_Fantasy total decrescente.
7. WHEN a Liga_Pública encerra uma Rodada, THE Fantasy_Backend SHALL atualizar os pontos acumulados de cada Time_Fantasy inscrito na liga.

---

### Requirement 5: Ligas Privadas com Entry Fee e Prize Pool

**User Story:** Como jogador, quero criar ligas privadas com taxa de entrada em ETH e prêmio para os vencedores, para competir com amigos em grupos fechados.

#### Acceptance Criteria

1. WHEN o usuário solicita a criação de uma Liga_Privada, THE FantasyLeague SHALL registrar a liga com um código de acesso único de 8 caracteres alfanuméricos gerado on-chain.
2. WHEN uma Liga_Privada é criada, THE FantasyLeague SHALL armazenar o endereço do criador, o valor da Entry_Fee em wei, o número máximo de participantes e o código de acesso.
3. THE FantasyLeague SHALL definir o Entry_Fee mínimo de 0 wei (gratuita) e sem limite máximo definido em contrato.
4. WHEN o usuário fornece o código de acesso correto de uma Liga_Privada com Entry_Fee > 0 e envia o valor exato da Entry_Fee em ETH, THE FantasyLeague SHALL registrar a inscrição e custodiar o ETH recebido.
5. WHEN o usuário fornece o código de acesso correto de uma Liga_Privada com Entry_Fee igual a 0 wei, THE FantasyLeague SHALL registrar a inscrição independentemente do valor de ETH enviado.
6. IF o valor de ETH enviado for inferior ao Entry_Fee de uma Liga_Privada com Entry_Fee > 0, THEN THE FantasyLeague SHALL rejeitar a transação e devolver o ETH ao remetente.
7. THE FantasyLeague SHALL manter o Prize_Pool como a soma de todos os Entry_Fees recebidos, custodiado no próprio contrato.
8. WHEN a Liga_Privada é encerrada pelo Operador, THE FantasyLeague SHALL distribuir o Prize_Pool da seguinte forma: 70% ao primeiro colocado, 20% ao segundo colocado e 10% ao terceiro colocado.
9. IF a Liga_Privada terminar com menos de 3 participantes, THEN THE FantasyLeague SHALL distribuir 100% do Prize_Pool ao primeiro colocado.
10. IF a Liga_Privada terminar com exatamente 2 participantes, THEN THE FantasyLeague SHALL distribuir 80% do Prize_Pool ao primeiro colocado e 20% ao segundo.
11. THE FantasyLeague SHALL emitir um evento `PrizeDistributed` contendo endereços dos vencedores e valores pagos após cada distribuição.
12. IF a chamada de transferência ETH para um vencedor falhar, THEN THE FantasyLeague SHALL manter o saldo disponível para saque manual pelo vencedor via função `claimPrize()`.

---

### Requirement 6: Smart Contracts FantasyTeamNFT e FantasyLeague

**User Story:** Como desenvolvedor, quero smart contracts seguros e auditáveis para gerenciar times e ligas on-chain, garantindo a integridade do jogo e a custódia segura de ETH.

#### Acceptance Criteria

1. THE FantasyTeamNFT SHALL implementar o padrão ERC-721 com metadados armazenando a Formação, os 11 tokenIds das Figurinha_NFT e o tokenId do Capitão.
2. THE FantasyTeamNFT SHALL verificar, no momento do mint e de cada atualização, que o chamador possui saldo ≥ 1 de cada Figurinha_NFT incluída no time via chamada `balanceOf` ao KickMintAlbum.
3. THE FantasyLeague SHALL implementar o padrão ERC-721 para representar cada liga como um NFT de propriedade do seu criador.
4. THE FantasyLeague SHALL utilizar o padrão `Ownable` do OpenZeppelin com enforcement funcional: toda função administrativa SHALL verificar em runtime que o chamador é o Operador e reverter a transação caso contrário.
5. THE FantasyLeague SHALL implementar o padrão `ReentrancyGuard` do OpenZeppelin e aplicar o modificador `nonReentrant` em todas as funções que executam transferências ETH.
6. WHEN o Operador chama `withdrawFees()`, THE FantasyLeague SHALL transferir a taxa de plataforma acumulada (5% de cada Prize_Pool) ao endereço do Operador.
7. THE FantasyTeamNFT SHALL ser não-transferível (soulbound): WHEN qualquer transferência de token for tentada, THE FantasyTeamNFT SHALL reverter a transação, exceto para minting (from == address(0)).
8. THE FantasyLeague SHALL registrar endereço do KickMintAlbum no construtor e utilizá-lo para validações de posse de figurinhas.

---

### Requirement 7: Ranking de Times por Rodada e Acumulado

**User Story:** Como jogador, quero visualizar o ranking dos times em tempo quase real durante as rodadas e o ranking acumulado da temporada, para acompanhar minha posição na competição.

#### Acceptance Criteria

1. THE Fantasy_Frontend SHALL exibir uma tela de ranking com duas abas: "Rodada Atual" e "Temporada".
2. WHEN a aba "Rodada Atual" está selecionada, THE Fantasy_Frontend SHALL exibir os Times_Fantasy ordenados pela Pontuação_Fantasy da Rodada ativa corrente, em ordem decrescente.
3. WHEN a aba "Temporada" está selecionada, THE Fantasy_Frontend SHALL exibir os Times_Fantasy ordenados pela soma de Pontuação_Fantasy de todas as Rodadas da temporada, em ordem decrescente.
4. THE Fantasy_Frontend SHALL atualizar o ranking automaticamente a cada 60 segundos enquanto uma Rodada estiver ativa.
5. THE Fantasy_Backend SHALL expor o endpoint `GET /api/fantasy/ranking/:leagueId` retornando a lista de times com posição, nome do time, pontos da rodada e pontos totais da temporada.
6. THE Fantasy_Backend SHALL expor o endpoint `GET /api/fantasy/ranking/:leagueId/round/:roundId` retornando o ranking de uma Rodada específica.
7. WHEN o usuário visualiza o ranking, THE Fantasy_Frontend SHALL destacar visualmente a posição do time do usuário conectado na lista.
8. THE Fantasy_Backend SHALL persistir os resultados de cada Rodada em uma tabela Tableland dedicada (`fantasy_round_scores`) para consultas históricas.

---

### Requirement 8: Integração com o Frontend KickMint Existente

**User Story:** Como usuário do KickMint, quero acessar o Fantasy Game diretamente pela interface existente sem instalar novos aplicativos, para ter uma experiência integrada e fluida.

#### Acceptance Criteria

1. THE Fantasy_Frontend SHALL ser integrado como uma nova aba "Fantasy" na `BottomNav` existente do KickMint, mantendo a identidade visual atual (Tailwind, Framer Motion, glassmorphism).
2. WHEN o usuário navega para a aba "Fantasy" sem ter a carteira conectada, THE Fantasy_Frontend SHALL exibir um prompt de conexão usando o componente RainbowKit já configurado.
3. WHEN o usuário navega para a aba "Fantasy" com a carteira conectada e com saldo igual a zero Figurinha_NFT, THE Fantasy_Frontend SHALL exibir uma mensagem orientando o usuário a comprar pacotes na aba "Mercado".
4. THE Fantasy_Frontend SHALL utilizar wagmi v2 e os hooks `useContractRead` e `useContractWrite` para interagir com os contratos `FantasyTeamNFT` e `FantasyLeague`.
5. THE Fantasy_Frontend SHALL reutilizar o componente `NFTCard` existente para renderizar as figurinhas disponíveis durante a montagem do time.
6. WHEN o usuário abre a aba "Fantasy" pela primeira vez, THE Fantasy_Frontend SHALL exibir as subseções: "Meu Time", "Ligas" e "Ranking" de forma acessível via navegação secundária.

---

### Requirement 9: API e Persistência no Backend

**User Story:** Como desenvolvedor, quero que o backend gerencie os dados de fantasy de forma confiável usando Tableland e a API-Football existente, para garantir consistência e rastreabilidade.

#### Acceptance Criteria

1. THE Fantasy_Backend SHALL criar as seguintes tabelas no Tableland na Sepolia durante o setup: `fantasy_teams`, `fantasy_leagues`, `fantasy_rounds`, `fantasy_round_scores`.
2. THE Fantasy_Backend SHALL expor o endpoint `POST /api/fantasy/team` para registrar ou atualizar o Time_Fantasy de um usuário, validando a assinatura da carteira via mensagem EIP-712.
3. THE Fantasy_Backend SHALL expor o endpoint `GET /api/fantasy/team/:walletAddress` retornando o Time_Fantasy atual do usuário com a formação, jogadores e Pontuação_Fantasy acumulada.
4. THE Fantasy_Backend SHALL expor o endpoint `POST /api/fantasy/league` para criar uma Liga, retornando o código de acesso único e o endereço do contrato da liga.
5. THE Fantasy_Backend SHALL expor o endpoint `POST /api/fantasy/league/:leagueId/join` para inscrever um Time_Fantasy em uma liga, verificando posse de Time_Fantasy ativo.
6. THE Fantasy_Backend SHALL expor o endpoint `GET /api/fantasy/league/:leagueId` retornando detalhes da liga: criador, entry_fee, prize_pool atual, número de participantes e status.
7. THE Fantasy_Backend SHALL expor o endpoint `POST /api/fantasy/round/start` (Operador apenas) para iniciar uma nova Rodada, bloqueando alterações de time durante o período ativo.
8. THE Fantasy_Backend SHALL expor o endpoint `POST /api/fantasy/round/end` (Operador apenas) para encerrar a Rodada ativa, calcular pontuações finais e acionar a distribuição de prêmios das ligas encerradas.
9. WHEN o Fantasy_Backend persiste dados no Tableland, THE Fantasy_Backend SHALL utilizar o signer da carteira do Operador configurada via `PRIVATE_KEY` nas variáveis de ambiente.
10. THE Fantasy_Backend SHALL validar a autenticidade de todas as requisições de escrita verificando que o endereço da carteira corresponde ao assinante da mensagem EIP-712 antes de persistir qualquer dado.

---

### Requirement 10: Segurança e Validações On-Chain

**User Story:** Como operador do KickMint, quero que os contratos e o backend rejeitem entradas inválidas e previnam ataques comuns, para proteger os fundos dos usuários e a integridade do jogo.

#### Acceptance Criteria

1. THE FantasyLeague SHALL validar que todos os tokenIds do Time_Fantasy pertencem ao range 1–16 antes de aceitar uma inscrição.
2. THE FantasyLeague SHALL verificar que o usuário possui saldo ≥ 1 de cada Figurinha_NFT do time no KickMintAlbum no momento da inscrição.
3. IF um endereço tenta se inscrever duas vezes na mesma Liga, THEN THE FantasyLeague SHALL rejeitar a segunda transação e devolver o ETH ao remetente.
4. THE FantasyLeague SHALL implementar um limite máximo de 100 participantes por liga para prevenir consumo excessivo de gas.
5. IF o contrato FantasyLeague receber ETH diretamente (sem chamar função de inscrição), THEN THE FantasyLeague SHALL reverter a transação.
6. THE FantasyTeamNFT SHALL utilizar o modificador `nonReentrant` em todas as funções de estado que interagem com contratos externos.
7. THE Fantasy_Backend SHALL sanitizar todos os parâmetros de entrada das rotas HTTP para prevenir SQL injection nas queries do Tableland.
8. WHEN o Operador distribui prêmios via `FantasyLeague`, THE FantasyLeague SHALL verificar que a Rodada foi encerrada e que os rankings finais foram registrados antes de liberar qualquer transferência ETH, independentemente de ter havido uma solicitação explícita de distribuição.
