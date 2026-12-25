# Backup do banco do DARKORIA (Neon)

O banco real do jogo é o **Neon Postgres** (a linha de conexão fica no Render
como `DATABASE_URL`). O plano grátis do Neon não garante uma cópia diária
restaurável, então o GitHub Actions faz o backup sozinho todo dia à
**01:00 (Brasília)**: um `pg_dump` criptografado, guardado como artefato da
execução por **30 dias**.

## Segredos necessários (uma única vez)

Em **Settings → Secrets and variables → Actions → New repository secret**,
criar os dois segredos abaixo. Nunca colar esses valores em chat, foto ou
código — só dentro do campo de segredo do GitHub.

| Nome do segredo | Valor |
| --- | --- |
| `NEON_DATABASE_URL` | A linha de conexão do Neon, a mesma usada no Render. Prefira a conexão **direta** (sem `-pooler` no endereço): no painel do Neon, em **Connect**, desligue o pooling antes de copiar. |
| `BACKUP_PASSPHRASE` | Uma senha forte criada só para o backup (16+ caracteres). O arquivo do backup é criptografado com ela: **sem essa senha, o backup não abre**. Guarde-a em lugar seguro, fora do GitHub. |

Se um segredo faltar, a execução falha na hora com uma mensagem dizendo qual
falta — nada é gravado pela metade.

## Rodar uma vez para confirmar

1. Aba **Actions** do repositório.
2. Na lista da esquerda, **Darkoria Neon PostgreSQL Backup**.
3. Botão **Run workflow** → **Run workflow** de novo para confirmar.
4. Abrir a execução quando terminar: precisa estar verde e, no fim da página,
   mostrar o artefato `darkoria-pg-<data>.dump.enc` para baixar.

## Restaurar um backup (se um dia precisar)

1. Baixar o artefato `.dump.enc` da execução do dia desejado.
2. Descriptografar com a `BACKUP_PASSPHRASE`:

   ```bash
   openssl enc -d -aes-256-cbc -pbkdf2 -in darkoria-pg-<data>.dump.enc -out darkoria.dump
   ```

3. Restaurar no banco de destino (de preferência um banco novo/vazio para
   conferir antes de apontar o jogo para ele):

   ```bash
   pg_restore --no-owner --no-acl -d "<linha de conexão do destino>" darkoria.dump
   ```

## Observações

- O dump nunca é gravado aberto no servidor do Actions: ele passa direto do
  `pg_dump` para a criptografia, e a integridade é conferida na mesma
  execução (checksum + leitura com `pg_restore --list`).
- Artefatos somem depois de 30 dias. Para guardar uma cópia por mais tempo
  (ex.: antes de uma mudança grande), baixe o artefato e guarde no Drive.
- Este arquivo nasce como `.github/backup-postgres.workflow.yml` porque o
  aplicativo do Muse não pode escrever em `.github/workflows/`; depois do
  merge, ele é renomeado pelo navegador para
  `.github/workflows/backup-postgres.yml`, substituindo o workflow antigo do
  Supabase.
