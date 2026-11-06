# ADR-007 — Foto de perfil do usuário: upload, otimização e armazenamento local

- **Status:** Aceita
- **Data:** 05/11/2026
- **Decisores:** Equipe EasyFood
- **Relacionadas:** ADR-002 (SQLite), ADR-003 (Prisma), ADR-004 (JWT + bcrypt), ADR-005 (papéis — proposta)

## Contexto

A EasyFood já possui cadastro e login de usuários com JWT (ADR-004), mas o usuário não tinha como se identificar
visualmente. Ao mesmo tempo, o cardápio passou a precisar de imagens de pratos, o que exigiu um fluxo de upload,
otimização e armazenamento de imagens.

Requisitos que motivaram a decisão:

- o usuário autenticado deve poder adicionar e consultar sua foto de perfil;
- a imagem deve ser associada ao usuário **do token**, nunca a um identificador informado livremente na requisição;
- imagens enviadas por celular costumam ser grandes e vir com orientação EXIF; é preciso otimizá-las antes de
  armazenar;
- a lógica de processamento de imagens não deve ser duplicada entre o módulo de usuários e o de pratos;
- o projeto está em fase de protótipo, com um único servidor e banco SQLite (ADR-002).

## Decisão

1. **Modelo de dados:** o model `User` ganha o campo opcional `profileImage String?`, que guarda o **caminho
   relativo** da imagem (ex.: `/uploads/profile/<uuid>.webp`), não o arquivo.
2. **Endpoint:** `POST /auth/me/image`, protegido por `verificarJWT`. O id do usuário é lido de `req.usuario.id`
   (preenchido pelo middleware a partir do token). A rota não aceita id em `params` nem em `body`.
3. **Recebimento do arquivo:** Multer em memória (`memoryStorage`), campo `image`, com filtro de tipo
   (JPEG, PNG e WebP) e limite de 5 MB, configurados em `shared/upload.middleware.js`.
4. **Processamento:** serviço compartilhado `shared/image.service.js` (`optimizeImage(buffer, pasta)`), usando Sharp:
   correção de orientação EXIF, redimensionamento para no máximo 800 px de largura (sem ampliar), conversão para WebP
   (qualidade 80) e nome de arquivo com UUID. Esse mesmo serviço é usado pelo módulo de pratos.
5. **Armazenamento:** disco local, em `uploads/profile/` para perfis e `uploads/dishes/` para pratos. O parâmetro
   `pasta` é validado contra uma lista fixa (`profile`, `dishes`), o que impede gravação em diretórios arbitrários.
6. **Acesso:** a pasta `uploads/` é servida de forma estática pelo Express em `/uploads`; o caminho salvo no banco é
   também a URL pública.
7. **Consulta:** `GET /auth/me` passa a ler o usuário no banco (e não apenas o payload do JWT) e retorna
   `profileImage`.
8. **Responsabilidades por camada:**
   - _routes:_ encadeiam `verificarJWT` → `upload.single('image')` → controller;
   - _controller:_ valida a presença do arquivo, lê o id do token e traduz erros em respostas HTTP;
   - _service (`auth.service.js`):_ orquestra o fluxo (chama `image.service` com `'profile'` e atualiza o usuário);
   - _`image.service.js`:_ única responsabilidade de otimizar e gravar imagens.
9. **Erros:** `401` sem token válido, `400` sem arquivo ou formato inválido, `413` acima de 5 MB. Falhas no
   processamento resultam em erro HTTP e não alteram o registro do usuário (a atualização no banco só ocorre após o
   Sharp concluir a gravação).

## Alternativas consideradas

| Alternativa                                                 | Por que não foi adotada                                                                                              |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Guardar a imagem no banco (BLOB ou base64)                  | Aumenta o tamanho do banco SQLite, piora backups e consultas; arquivos estáticos são mais simples de servir.         |
| Object storage (ex.: S3) com URL pré-assinada               | Mais adequado para produção, mas adiciona dependência externa, credenciais e custo desnecessários para um protótipo. |
| Processamento assíncrono (FaaS/Serverless ou fila)          | Foi discutido em aula como opção para escala; para o volume atual a complexidade operacional não se justifica.       |
| Id do usuário na rota (`POST /users/:id/image`)             | Permitiria alterar a foto de outro usuário; o requisito é usar apenas a identidade do token.                         |
| Salvar o arquivo original (Multer `diskStorage`, sem Sharp) | Armazena imagens grandes e em formatos variados, desperdiçando disco e banda.                                        |
| Duplicar a lógica de imagem em cada módulo                  | Gera divergência de regras e retrabalho; o serviço compartilhado reduz acoplamento e facilita novos módulos.         |
| Todas as imagens em uma única pasta                         | Foi a primeira implementação; misturar perfis e pratos dificulta organização, limpeza e eventual migração por tipo.  |

## Consequências

**Positivas**

- Usuário só altera a **própria** foto: a identidade vem do token, não da requisição.
- Imagens menores e padronizadas (WebP, até 800 px), reduzindo disco e tráfego.
- Lógica de imagens em um único lugar: novos módulos (ex.: logotipo de restaurante) apenas chamam
  `optimizeImage` com uma nova pasta permitida.
- Controllers e rotas continuam finos, com responsabilidades separadas.
- Banco guarda apenas texto, mantendo o SQLite leve.
- Pastas separadas por tipo facilitam limpeza e migração futura.

**Negativas / dívidas assumidas**

- **Disco local:** não atende a várias instâncias da aplicação nem a ambientes com sistema de arquivos efêmero;
  arquivos precisam de backup junto com o banco.
- **Arquivos órfãos:** ao trocar a foto, o arquivo anterior não é removido do disco.
- **Validação por tipo declarado:** o filtro do Multer confia no `mimetype` enviado pelo cliente. O Sharp rejeita
  conteúdo que não seja imagem, mas esse erro hoje pode resultar em `500` em vez de `400`.
- **Processamento síncrono:** o Sharp roda dentro da requisição; uploads simultâneos grandes podem aumentar a latência.
- **Acesso público:** qualquer pessoa com a URL consegue ver a imagem; não há controle de acesso aos arquivos.
- **Sem permissões por papel:** a regra "usuário só altera a própria foto" está garantida, mas outras permissões
  dependem da ADR-005 (por exemplo, hoje qualquer usuário autenticado pode enviar imagem para qualquer prato).
- **Dados antigos:** imagens enviadas antes da separação por pastas permanecem na raiz de `uploads/`; mover os
  arquivos exige também atualizar o caminho no banco.

## Critérios de revisão

Esta decisão deve ser reavaliada quando:

- a aplicação rodar em mais de uma instância ou em ambiente com disco efêmero (migrar para object storage/CDN);
- o volume de uploads tornar a latência perceptível (mover o processamento para fila ou função serverless);
- houver necessidade de conteúdo privado ou moderado (URLs assinadas, verificação de conteúdo);
- o consumo de disco por imagens órfãs se tornar relevante (rotina de limpeza ou remoção na substituição);
- a ADR-005 for implementada (revisar quem pode alterar imagens de pratos e restaurantes);
- forem necessárias várias dimensões da mesma imagem (miniaturas, versões responsivas).
