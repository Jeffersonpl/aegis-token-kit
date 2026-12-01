# Aegis Token Kit

[![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**English** · [Português](#português)

An ERC-20 token kit with a **flash-loan-safe holder reward program**, a minimal claim dApp and testnet-first deploy
scripts. Built on OpenZeppelin 4.9 and Hardhat.

> **You are responsible for your token.** This is a tool, not an offer or advice. Whoever deploys a token with it is
> its issuer and must comply with the laws where it is offered. Read [DISCLAIMER.md](DISCLAIMER.md) before any mainnet.

## What you get
| | |
|---|---|
| `contracts/AegisToken.sol` | ERC-20 with hard cap, burn, pause, two-step ownership, per-call mint limit, audit events |
| Reward program (optional) | Pays a configurable rate per period (e.g. yearly) on the balance held **when the period started** |
| `test/` | 17 tests, including a flash-loan attack regression |
| `scripts/deploy.js` | Deploys from a JSON config; refuses non-testnets unless you explicitly accept responsibility |
| `dapp/` | Static claim page (wallet connect, balance, claimable reward, claim) with a strict CSP |

## Why "balance at the period start"?
A common shortcut takes the yearly snapshot **on the first claim** after the year ends. That snapshot is taken inside
the attacker's transaction, so they can borrow tokens from a pool (flash loan), claim a reward on the borrowed balance
and repay — all at once. This kit records each account's balance history by block timestamp and pays on the balance at
the end of the last block **before** the period boundary. The past cannot be borrowed.
See [`test/FlashLoan.test.js`](test/FlashLoan.test.js).

## Quick start (local, 5 minutes)
```bash
npm install
npm test                                  # 17 passing
npx hardhat node                          # terminal 1: local chain
npm run deploy:local                      # terminal 2: deploys with scripts/token.config.example.json
npm run dapp:vendor && npm run dapp:serve # put the address in dapp/config.js, open http://localhost:5173
```

## Configure your token
Copy `scripts/token.config.example.json` to `scripts/token.config.json`:

| Field | Meaning |
|---|---|
| `name`, `symbol` | Token name and ticker |
| `cap`, `initialSupply` | Maximum supply and the amount minted to the owner at deploy (whole tokens) |
| `initialOwner` | Owner address (use a multisig); empty = deployer |
| `maxMintPerTx` | Most the owner can mint per call |
| `periodDays` | Length of a reward period |
| `rewardBps` | Reward per period in basis points; `[500, 500, 50]` = 5%, 5%, 0.5%; `[]` = no rewards |

## Testnet (Sepolia)
1. `cp .env.example .env` and fill in `DEPLOYER_PRIVATE_KEY` (a **test-only** wallet) and `SEPOLIA_RPC_URL`.
2. Get test ETH from a Sepolia faucet.
3. `npm run deploy:sepolia`, then `npx hardhat verify --network sepolia <address> <constructor args>`.

Mainnets are not preconfigured on purpose. Adding one, and running the deploy with `I_AM_RESPONSIBLE=yes`, is your
decision and your responsibility.

## Security
See [SECURITY.md](SECURITY.md). Tests and static analysis are not an audit.

## Contributing
See [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

---

## Português

Kit de token ERC-20 com **programa de recompensas protegido contra flash loan**, uma dApp simples de resgate e scripts
de deploy que começam pela rede de teste. Feito com OpenZeppelin 4.9 e Hardhat.

> **Quem publica o token é o responsável por ele.** Isto é uma ferramenta, não oferta nem consultoria. Quem cria um
> token com este kit é o emissor e responde pelas leis do lugar onde ele é oferecido. Leia o
> [DISCLAIMER.md](DISCLAIMER.md) antes de qualquer rede principal.

### O que vem no kit
- **Contrato** `AegisToken.sol`: ERC-20 com:
  - limite máximo de tokens;
  - queima e pausa;
  - troca de dono em 2 passos;
  - limite de emissão por chamada;
  - eventos de auditoria.
- **Recompensas opcionais:** uma taxa por período (por exemplo, por ano), calculada sobre o saldo que cada pessoa tinha
  **quando o período começou**.
- **17 testes,** incluindo a regressão do ataque de flash loan.
- **Deploy por arquivo JSON:** recusa rede que não seja de teste, a menos que você aceite a responsabilidade de forma
  explícita.
- **dApp estática de resgate** com CSP rígida.

### Por que "saldo no início do período"?
Muitos contratos tiram a foto anual **no primeiro resgate** depois da virada do ano. Essa foto acontece dentro da
transação de quem chama. Então um atacante pega tokens emprestados de um pool (flash loan), resgata a recompensa sobre o
saldo emprestado e devolve tudo na mesma hora.

Aqui o contrato guarda o histórico de saldo de cada conta pelo horário do bloco. A recompensa usa o saldo do fim do
último bloco **antes** da virada. O passado não se pega emprestado.

### Começo rápido (local, 5 minutos)
```bash
npm install
npm test                                  # 17 passando
npx hardhat node                          # terminal 1: blockchain local
npm run deploy:local                      # terminal 2: publica com scripts/token.config.example.json
npm run dapp:vendor && npm run dapp:serve # coloque o endereço em dapp/config.js e abra http://localhost:5173
```

### Rede de teste (Sepolia)
1. Copie `.env.example` para `.env`. Preencha `DEPLOYER_PRIVATE_KEY` com uma carteira **só de teste** e
   `SEPOLIA_RPC_URL`.
2. Pegue ETH de teste numa faucet da Sepolia.
3. Rode `npm run deploy:sepolia`.

As redes principais não vêm configuradas de propósito. Adicionar uma e rodar o deploy com `I_AM_RESPONSIBLE=yes` é
decisão e responsabilidade sua.

## License / Licença
[MIT](LICENSE)
