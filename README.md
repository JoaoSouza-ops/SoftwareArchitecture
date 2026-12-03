# EasyFood

API para consulta e cadastro de restaurantes e pratos, com autenticação de usuários via JWT e upload de imagens
(foto de perfil do usuário e foto dos pratos). Este projeto está em fase de prototipação/validação — as decisões de
arquitetura tomadas até aqui estão documentadas em `docs/adr/`.

## Stack

- **Node.js** + **Express 5**
- **Prisma ORM** + **SQLite** para persistência de dados
- **JWT** (`jsonwebtoken`) para autenticação
- **bcrypt** para hash de senhas
- **Multer** para recebimento de arquivos (`multipart/form-data`)
- **Sharp** para otimização de imagens (redimensionamento e conversão para WebP)

---
## Arquitetura Easyfood

```mermaid
flowchart LR
    CLIENT["Cliente HTTP / Postman\nou UI (public/index.html)"]

    subgraph Express["Express 5 (src/app.js)"]
        MW_AUTH["authMiddleware\nJWT Bearer"]
        MW_UP["upload.middleware\nMulter (<= 5MB)"]

        subgraph Modules["Módulos (Router → Controller → Service)"]
            AUTH["auth\n/register • /login • /me"]
            REST["restaurants\nGET / POST"]
            DISH["dishes\nGET / POST + imagem"]
        end

        IMG["shared/image.service\nSharp: EXIF + Resize 800px + WebP"]
    end

    subgraph Infra["Persistência & Arquivos"]
        PRISMA["Prisma ORM"]
        SQLITE[("SQLite\nUser • Restaurant • Dish")]
        UPLOADS["/uploads\nImagens WebP (UUID)"]
    end

    CLIENT --> AUTH
    CLIENT --> MW_AUTH
    MW_AUTH --> REST
    MW_AUTH --> DISH
    MW_AUTH --> MW_UP --> IMG --> UPLOADS
    AUTH --> PRISMA
    REST --> PRISMA
    DISH --> PRISMA
    PRISMA <--> SQLITE
```
---

## Estrutura do projeto

```
EASYFOOD/
├── prisma/
│   ├── schema.prisma        # Modelagem das tabelas (Restaurant, User, Dish)
│   ├── seed.js               # Script para limpar e popular o banco com dados de teste
│   └── migrations/           # Histórico de migrações do banco
├── public/
│   └── index.html             # Página estática servida pela API
├── uploads/                   # Imagens enviadas (gerada em execução, não versionada)
│   ├── profile/               # Fotos de perfil dos usuários
│   └── dishes/                # Fotos dos pratos
├── src/
│   ├── app.js                 # Configuração do Express, rotas e arquivos estáticos (/uploads)
│   ├── server.js               # Ponto de entrada da aplicação
│   ├── lib/
│   │   └── prisma.js           # Instância compartilhada do PrismaClient
│   ├── middlewares/
│   │   └── authMiddleware.js   # Middleware de verificação de token JWT
│   └── modules/
│       ├── auth/                # Cadastro, login, perfil e foto de perfil do usuário
│       ├── restaurants/         # Consulta e cadastro de restaurantes
│       ├── dishes/              # Cardápio: cadastro, consulta e imagem dos pratos
│       └── shared/              # Componentes reutilizados por mais de um módulo
│           ├── image.service.js     # Otimiza (Sharp) e armazena imagens
│           └── upload.middleware.js # Configuração do Multer (formatos e tamanho máximo)
├── docs/
│   ├── adr/                     # Registro das decisões arquiteturais (ADRs)
│   └── design/                  # Contexto de produto/UX para o redesign da interface (sugestão de local)
│       ├── CONTEXTO-FRONTEND-EASYFOOD.md   # Funcionalidades, contratos de API e fluxo atual, para guiar o redesign
│       └── easyfood-novo.html               # Protótipo visual da nova interface (dados fictícios, sem integração real com a API)
└── postman/                     # Coleções do Postman para testar a API
```

> A pasta `docs/design/` é uma sugestão de organização para os artefatos de UX gerados durante o trabalho de
> redesign da interface; ajuste o caminho conforme a convenção que o time preferir.

## Pré-requisitos

- Node.js instalado
- npm

## Instalação

```bash
git clone <url-do-repositorio>
cd EASYFOOD
npm install
```

## Configuração

Crie um arquivo `.env` na raiz do projeto (baseado em `.env.exemple`) com as seguintes variáveis:

```env
DATABASE_URL="file:./dev.db"
JWT_SECRET="uma-chave-secreta-forte-aqui"
```

> `JWT_SECRET` é obrigatório — a aplicação não sobe sem essa variável definida.

## Banco de dados

Rode as migrações para criar o banco SQLite local (`prisma/dev.db`) com as tabelas do projeto:

```bash
npm run migrate
```

Popule o banco com dados de teste:

```bash
node prisma/seed.js
```

> ⚠️ **O `seed.js` é destrutivo.** Antes de inserir os dados novos, ele **apaga todos os registros** das tabelas
> `Restaurant` e `User`. Não rode esse comando em um banco com dados que você queira manter.

O script insere:

- 10 restaurantes fictícios, distribuídos em categorias variadas (Pizza, Japonesa, Brasileira, Street food,
  Sobremesas, entre outras);
- 2 usuários de teste, com senha já em hash via `bcrypt`:
  - `admin@easyfood.com` — chamado de "Administrador EasyFood" só no nome, **sem nenhum efeito real de
    permissão** (o schema ainda não tem um campo de papel/role — ver ADR-005);
  - `usuario@easyfood.com` — usuário comum.

> Os pratos (`Dish`) não são populados pelo seed; cadastre-os pelo endpoint `POST /restaurants/:restaurantId/dishes`.

## Executando o projeto

```bash
# modo produção
npm start

# modo desenvolvimento (reinicia sozinho a cada alteração)
npm run dev
```

Por padrão a API sobe em `http://localhost:3000` (ou na porta definida em `PORT`, se houver).

## Endpoints

### Autenticação (`/auth`)

| Método | Rota             | Descrição                                                                                    | Autenticação       |
| ------ | ---------------- | -------------------------------------------------------------------------------------------- | ------------------ |
| POST   | `/auth/register` | Cria um novo usuário (`name`, `email`, `password`)                                           | Não                |
| POST   | `/auth/login`    | Autentica o usuário e retorna um token JWT                                                   | Não                |
| GET    | `/auth/me`       | Retorna os dados do usuário autenticado (`id`, `name`, `email`, `profileImage`, `createdAt`) | Sim (Bearer token) |
| POST   | `/auth/me/image` | Envia a foto de perfil do usuário autenticado (`multipart/form-data`, campo `image`)         | Sim (Bearer token) |

### Restaurantes

| Método | Rota           | Descrição                                                   | Autenticação       |
| ------ | -------------- | ----------------------------------------------------------- | ------------------ |
| GET    | `/restaurants` | Lista todos os restaurantes cadastrados                     | Não                |
| POST   | `/restaurants` | Cadastra um novo restaurante (`name`, `category`, `rating`) | Sim (Bearer token) |

### Pratos (cardápio)

| Método | Rota                                | Descrição                                                         | Autenticação       |
| ------ | ----------------------------------- | ----------------------------------------------------------------- | ------------------ |
| GET    | `/restaurants/:restaurantId/dishes` | Lista os pratos de um restaurante (inclui `imageUrl`)             | Não                |
| POST   | `/restaurants/:restaurantId/dishes` | Cadastra um prato (`name`, `description`, `price`)                | Sim (Bearer token) |
| POST   | `/dishes/:dishId/image`             | Envia a imagem de um prato (`multipart/form-data`, campo `image`) | Sim (Bearer token) |

Para acessar rotas protegidas, envie o token obtido no login no header:

```
Authorization: Bearer <token>
```

Hoje **qualquer usuário autenticado** pode cadastrar restaurantes e pratos e alterar a imagem de qualquer prato —
não existe distinção de papéis/permissões nem verificação de propriedade no backend (ver ADR-005).

### Upload de imagens

As rotas de upload (`POST /auth/me/image` e `POST /dishes/:dishId/image`) compartilham as mesmas regras:

- **Formato de envio:** `multipart/form-data` com o arquivo no campo `image`.
- **Formatos aceitos:** JPEG, PNG e WebP.
- **Tamanho máximo:** 5 MB.
- **Processamento:** a imagem é corrigida quanto à orientação (EXIF), redimensionada para no máximo 800 px de largura
  (sem ampliar imagens menores) e convertida para WebP (qualidade 80), com nome único (UUID).
- **Armazenamento:** arquivos em `uploads/profile/` (perfil) e `uploads/dishes/` (pratos); o caminho relativo
  (ex.: `/uploads/dishes/<uuid>.webp`) é salvo no banco (SQLite) — `User.profileImage` e `Dish.imageUrl`.
- **Acesso:** os arquivos são servidos publicamente em `GET /uploads/<pasta>/<arquivo>`.
- **Identificação do usuário:** a foto de perfil é sempre associada ao usuário do token JWT, nunca a um id enviado
  na requisição.

| Situação                                        | Resposta                        |
| ----------------------------------------------- | ------------------------------- |
| Upload bem-sucedido                             | `200` com o registro atualizado |
| Sem token ou token inválido                     | `401`                           |
| Nenhum arquivo enviado ou formato não permitido | `400`                           |
| Arquivo acima do limite                         | `413`                           |
| Prato inexistente                               | `404`                           |

## Testando a API

O projeto inclui coleções do Postman em `postman/collections/`, prontas para importar e testar os endpoints de
autenticação, restaurantes, pratos e upload de imagens. Nos uploads, use **Body → form-data** com a chave `image` do
tipo **File** (não defina o `Content-Type` manualmente).

## Interface

A interface atual (`public/index.html`) é uma página única em HTML/CSS/JS puro, sem framework. Um trabalho de
redesign está em andamento:

- `docs/design/CONTEXTO-FRONTEND-EASYFOOD.md` documenta o comportamento e os contratos de API da interface atual,
  para orientar quem for desenhar a nova versão sem precisar ler o código.
- `docs/design/easyfood-novo.html` é um protótipo visual da nova interface (linha editorial, paleta "horta
  contemporânea"), com dados fictícios e sem integração real com a API — serve como referência visual e de
  interação, não como implementação final.

## Decisões de arquitetura (ADRs)

As principais decisões técnicas do projeto estão documentadas em `docs/adr/`:

- [ADR-001 — Armazenar restaurantes em memória](./docs/adr/ADR-001-armazenar-restaurantes-em-memoria.md)
- [ADR-002 — Escolha do banco de dados](./docs/adr/ADR-002-escolha-do-banco-de-dados.md)
- [ADR-003 — Persistência com SQLite](./docs/adr/ADR-003-persistencia-com-sqlite.md)
- [ADR-004 — Estratégia de Autenticação](./docs/adr/ADR-004%20-%20Estrat%C3%A9gia-de-Autentica%C3%A7%C3%A3o.md)
- [ADR-005 — Autorização por papéis](./docs/adr/ADR-005%20-%20Autoriza%C3%A7%C3%A3o%20por%20papeis.md)
- [ADR-006 — Processamento de imagens](./docs/adr/ADR-006-processamento-de-imagens.md)
- [ADR-007 — Foto de perfil do usuário](./docs/adr/ADR-007-foto-perfil-usu%C3%A1rio.md)

## Notas técnicas conhecidas

Pontos identificados durante as rodadas de refatoração e evolução, registrados aqui para acompanhamento futuro:

- **Inconsistência de nomenclatura de arquivos**: os módulos de autenticação, pratos e compartilhado usam o padrão
  `nome.camada.js` (com pontos, ex.: `auth.controller.js`, `dish.service.js`, `image.service.js`), enquanto os módulos
  de restaurantes usam uma palavra só, em PascalCase, sem separador (`restaurantControler.js`, `restaurantRoutes.js`,
  `restaurantService.js`) — inclusive com um erro de digitação (`Controler`, faltando um "l"). Os nomes foram mantidos
  como estão; padronizar isso é um bom candidato a uma refatoração futura.
- **Sem papéis de usuário**: como já mencionado, não há campo de permissão no model `User`. A ADR-005 documenta as
  alternativas consideradas para quando essa necessidade se tornar real.
- **Imagens substituídas ficam órfãs**: ao enviar uma nova foto de perfil ou de prato, o arquivo anterior permanece
  em `uploads/` (apenas o caminho no banco é atualizado). Não há rotina de limpeza.
- **Armazenamento local de imagens**: os arquivos ficam no disco do servidor (ver ADR-006); isso não atende a
  ambientes com várias instâncias ou com sistema de arquivos efêmero.
- **Imagens antigas na raiz de `uploads/`**: uploads feitos antes da separação por pasta continuam em `uploads/`
  (e funcionam). Para reorganizá-los, é preciso mover o arquivo **e** atualizar o caminho no banco.

## Status do projeto

Protótipo em fase de validação. Antes de um eventual ambiente de produção, os seguintes pontos devem ser
reavaliados:

- revogação de tokens JWT e escalabilidade do banco de dados (ver critérios de revisão nas ADRs correspondentes);
- implementação de papéis/permissões reais de usuário (ADR-005), hoje inexistente;
- armazenamento de imagens fora do disco local e rotina de limpeza de arquivos órfãos (ADR-006);
- consolidação da nova interface visual, hoje em fase de protótipo (`docs/design/`), ainda sem integração com a
  API real.
