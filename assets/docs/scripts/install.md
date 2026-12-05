# Guia de Instalação em Produção — OPNServer (Ubuntu Server 26.04)

Este guia descreve o processo oficial de instalação do **OPNServer** em um servidor **Ubuntu Server 26.04 (Minimal)** limpo utilizando o instalador unificado [`installer/install.sh`](../installer/install.sh).

> **Modo de execução:** O script instala o sistema em **modo produção** por padrão: o backend FastAPI escuta apenas em `127.0.0.1:8000` (loopback) e todo o tráfego externo ocorre via **Nginx com HTTPS na porta `8001`**.

---

## Pré-requisitos

- **Sistema Operacional:** Ubuntu Server 26.04 (Minimal) limpo.
- **Privilégios:** Execução como `root` (`sudo`).
- **Conectividade:** Acesso à internet para atualização do `apt`, clone do repositório GitHub e download dos pacotes Python.
- **Rede / Firewall:** Porta TCP `8001` liberada para acesso administrativo ao painel web.

---

## Como Executar a Instalação

Em um servidor Ubuntu Server 26.04 limpo, execute:

```bash
sudo apt-get update && sudo apt-get install -y git
git clone --depth 1 https://github.com/andrelinooficial/opnserver-latest.git /tmp/opnserver-setup
sudo bash /tmp/opnserver-setup/installer/install.sh
```

> Ou, caso já possua o repositório clonado localmente:
> ```bash
> sudo bash installer/install.sh
> ```

---

## Etapas Executadas pelo Instalador (STEP 1 a STEP 9)

O script executa cada etapa de forma isolada. Caso ocorra falha em alguma etapa, ela é registrada sem interromper a geração do log final nem o diagnóstico no terminal.

```mermaid
flowchart LR
    S1["STEP 1<br/>APT + Git"] --> S2["STEP 2<br/>Clone /opt/opnserver-latest"]
    S2 --> S3["STEP 3<br/>Nginx + /app -> /var/www/html (:8001)"]
    S3 --> S4["STEP 4<br/>SSL Autoassinado + HTTPS"]
    S4 --> S5["STEP 5<br/>SQLite + Usuários/Grupos"]
    S5 --> S6["STEP 6<br/>FastAPI + systemd (127.0.0.1:8000)"]
    S6 --> S7["STEP 7<br/>Auditoria de Requisitos"]
    S7 --> S8["STEP 8<br/>Gera log.txt"]
    S8 --> S9["STEP 9<br/>Status Final no Terminal"]
```

### STEP 1 — Atualização de repositórios e Git
- Atualiza os índices de pacotes (`apt-get update`).
- Verifica se `git`, `curl` e `ca-certificates` estão instalados; caso contrário, instala apenas o necessário.

### STEP 2 — Clone do repositório oficial
- Prepara o diretório `/opt/opnserver-latest/` (caso já exista com conteúdo, move para `/var/www/backups/repo-bkp-<data>`).
- Executa `git clone --depth 1 https://github.com/andrelinooficial/opnserver-latest.git /opt/opnserver-latest/`.
- Valida a presença de `app/index.html` e `backend/`.

### STEP 3 — Nginx e publicação do Frontend
- Instala o `nginx` (caso não esteja instalado).
- Move o conteúdo padrão de `/var/www/html/` para `/var/www/backups/html-bkp-<data>`.
- Copia o build de produção de `/opt/opnserver-latest/app/` para `/var/www/html/` com permissões `root:www-data` (`755` para diretórios, `644` para arquivos).
- Cria o virtual host `/etc/nginx/sites-available/opnserver` na porta **HTTPS `8001`**:
  - `location /api/` → proxy reverso para `http://127.0.0.1:8000`.
  - `location /` → entrega a SPA React (`try_files $uri $uri/ /index.html;`).
  - `location ~ /\.` → bloqueia acesso a arquivos ocultos.
- Remove o site `default` de `/etc/nginx/sites-enabled/` e ativa a regra `8001/tcp` no `ufw` (se estiver ativo).

### STEP 4 — Certificado SSL autoassinado e ativação HTTPS
- Instala `openssl` se necessário e cria `/etc/nginx/ssl/` (`chmod 700`).
- Detecta o IP principal do servidor (`hostname -I`) e gera certificado RSA 3072 bits válido por 825 dias:
  - Certificado: `/etc/nginx/ssl/opnserver.crt` (`644`)
  - Chave privada: `/etc/nginx/ssl/opnserver.key` (`600`)
  - `subjectAltName`: `IP:<IP_DO_SERVIDOR>,DNS:localhost`
- Valida a sintaxe com `nginx -t`, habilita e reinicia o serviço `nginx`.

### STEP 5 — SQLite, usuários de sistema e schema inicial
- Instala `sqlite3` e `libsqlite3-0`.
- Cria o grupo e usuários de sistema sem login interativo (`/usr/sbin/nologin`):
  - Grupo: `dbopnserver`
  - Usuário proprietário do banco: `dbopnserver`
  - Usuário do serviço FastAPI: `apiopnserver` (membro de `dbopnserver`)
- Cria `/var/lib/opnserver/` (`0770`, `dbopnserver:dbopnserver`) e aplica [`database/migrations/001_initial_schema.sql`](../database/migrations/001_initial_schema.sql) em `/var/lib/opnserver/opnserver.db`.
- Ativa `PRAGMA journal_mode = WAL;` e `PRAGMA foreign_keys = ON;`, restringindo os arquivos do banco para `0660`.

### STEP 6 — Backend FastAPI e serviço `systemd`
- Instala `python3`, `python3-venv` e `python3-pip`.
- Copia `backend/` para `/opt/opnserver/backend/`, cria o ambiente virtual `.venv` e instala as dependências de `requirements.txt`.
- Gera `/etc/opnserver/backend.env` (`OPNSERVER_DB_PATH`, `OPNSERVER_HOST=127.0.0.1`, `OPNSERVER_PORT=8000`).
- Cria `/etc/systemd/system/opnserver-backend.service` executando como `apiopnserver:dbopnserver` com hardening (`NoNewPrivileges=yes`, `PrivateTmp=yes`, `ProtectSystem=strict`, `ProtectHome=yes`, `ReadWritePaths=/var/lib/opnserver`).
- Habilita, inicia o serviço e valida `GET /api/health` tanto localmente (`127.0.0.1:8000`) quanto via proxy HTTPS (`https://127.0.0.1:8001/api/health`).

### STEP 7 — Comparação de requisitos vs. recursos instalados
- Verifica sistema operacional, `git`, `nginx`, certificado SSL, `/var/www/html/index.html`, banco SQLite e tabelas, usuários/grupos de serviço, status do `opnserver-backend.service`, pacotes Python instalados no `.venv` comparados ao `requirements.txt` e resposta do healthcheck HTTPS.

### STEP 8 — Geração do log completo
- Cria o arquivo **`/opt/opnserver-latest/log.txt`** contendo:
  - Data/hora, hostname, IP do servidor, versão do Ubuntu/Kernel e URL de acesso.
  - Status individual de cada etapa (`OK`, `ATENCAO` ou `ERRO` com indicação **`REVISE STEP X`**).
  - Versões instaladas de `git`, `nginx`, `openssl`, `sqlite3`, `python3`, `curl` e lista completa de pacotes do `.venv`.
  - Resultado da comparação de requisitos (STEP 7) e saída detalhada da execução.

### STEP 9 — Resultado no terminal
- Exibe um resumo final claro no terminal com um dos três estados:
  - **`SUCESSO`**: Todos os STEPs concluídos sem erros ou avisos.
  - **`ATENCAO`**: Instalação concluída com avisos registrados no `log.txt`.
  - **`ERRO`**: Falha em uma ou mais etapas, listando exatamente quais revisar (`REVISE STEP X`) e o caminho do log.

---

## Informações Úteis para o Administrador

### Acesso ao Painel e Credenciais Iniciais
- **URL:** `https://<IP-DO-SERVIDOR>:8001` *(aceite o aviso do certificado autoassinado no primeiro acesso)*
- **Usuário inicial:** `Administrator`
- **Senha inicial:** `opnserver`
- **Alerta de segurança:** Enquanto a senha inicial não for alterada no Samba AD, o painel exibirá um lembrete periódico a cada 5 minutos no canto inferior direito.

### Mapa de Diretórios, Usuários e Portas

| Recurso | Caminho / Valor | Observação |
|---|---|---|
| Repositório e log | `/opt/opnserver-latest/` | Contém `log.txt` gerado na instalação |
| Frontend publicado | `/var/www/html/` | Servido pelo Nginx (`root:www-data`) |
| Backups automáticos | `/var/www/backups/` | Backups de HTML/repositório anteriores |
| Certificados SSL | `/etc/nginx/ssl/` | `opnserver.crt` e `opnserver.key` |
| VirtualHost Nginx | `/etc/nginx/sites-available/opnserver` | Porta `8001` HTTPS + proxy `/api/` |
| Backend FastAPI | `/opt/opnserver/backend/` | Virtualenv em `.venv` |
| Variáveis do Backend | `/etc/opnserver/backend.env` | Escuta em `127.0.0.1:8000` |
| Banco SQLite | `/var/lib/opnserver/opnserver.db` | Modo WAL, `dbopnserver:dbopnserver` (`0660`) |
| Serviço Backend | `opnserver-backend.service` | Executado pelo usuário `apiopnserver` |

### Comandos Úteis de Operação e Diagnóstico

```bash
# Consultar o log completo da instalação
cat /opt/opnserver-latest/log.txt

# Verificar status dos serviços
sudo systemctl status nginx
sudo systemctl status opnserver-backend.service

# Acompanhar logs em tempo real do backend
sudo journalctl -u opnserver-backend.service -f

# Testar API diretamente e via proxy HTTPS Nginx
curl -s http://127.0.0.1:8000/api/health
curl -sk https://127.0.0.1:8001/api/health

# Inspecionar tabelas do SQLite
sudo sqlite3 /var/lib/opnserver/opnserver.db ".tables"

# Reiniciar serviços após alterações
sudo systemctl restart opnserver-backend.service
sudo systemctl reload nginx
```

---

## Atualização do Sistema (`update.sh`)

Para atualizar uma instalação existente do OPNServer sem perder dados do banco SQLite, certificados SSL nem configurações de `/etc/opnserver/backend.env`, utilize [`installer/update.sh`](../installer/update.sh):

```bash
sudo bash /opt/opnserver-latest/installer/update.sh
```

O script executa backup prévio (Frontend, backup online do SQLite via `.backup` e código do Backend em `/var/www/backups/update-<data>/`), atualiza o repositório em `/opt/opnserver-latest/`, publica o novo build de `/app`, aplica apenas migrações pendentes em `database/migrations/`, atualiza o Backend/dependências, reinicia os serviços e gera o relatório `/opt/opnserver-latest/update-log.txt`.
